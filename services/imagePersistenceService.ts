import { ref, uploadString, getDownloadURL, getMetadata } from 'firebase/storage';
import { doc, setDoc, getDoc, updateDoc } from 'firebase/firestore';
import { db, storage } from '../lib/firebase';
import { imagePrefetchService } from './imagePrefetchService';

export interface ImageMetadata {
  imageId: string;
  chatId: string;
  userId: string;
  storageUrl: string;
  thumbnailUrl: string;
  prompt: string;
  timestamp: number;
  generationMode: string;
  imageType: string;
  status: 'Generating' | 'Completed' | 'Failed' | 'Restoring';
}

// In-memory cache for loaded Firebase Storage URLs for instant back-and-forth loading
const urlCache: Record<string, { original: string; thumbnail: string; timestamp: number }> = {};

/**
 * Resizes a base64 image string to create a quick-loading JPEG thumbnail.
 */
export function createThumbnail(base64Str: string, maxWidth = 320, maxHeight = 180): Promise<string> {
  return new Promise((resolve) => {
    // If we're on server side or Image is not defined, return base64Str
    if (typeof window === 'undefined' || !window.Image) {
      resolve(base64Str);
      return;
    }
    const img = new Image();
    img.src = base64Str.startsWith('data:') ? base64Str : `data:image/png;base64,${base64Str}`;
    img.onload = () => {
      const canvas = document.createElement('canvas');
      let width = img.width;
      let height = img.height;

      if (width > height) {
        if (width > maxWidth) {
          height = Math.round((height * maxWidth) / width);
          width = maxWidth;
        }
      } else {
        if (height > maxHeight) {
          width = Math.round((width * maxHeight) / height);
          height = maxHeight;
        }
      }

      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#1e1e2e'; // background fill for transparency safety
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);
        // Compress as 75% quality JPEG
        const jpegData = canvas.toDataURL('image/jpeg', 0.75);
        resolve(jpegData.split(',')[1] || base64Str);
      } else {
        resolve(base64Str);
      }
    };
    img.onerror = () => {
      resolve(base64Str);
    };
  });
}

class ImagePersistenceService {
  /**
   * Uploads base64 image data to Firebase Storage and registers metadata in Firestore.
   */
  async uploadAndRegisterImage(
    userId: string,
    chatId: string,
    imageId: string,
    rawBase64: string,
    prompt: string,
    generationMode: string
  ): Promise<ImageMetadata> {
    const cleanBase64 = rawBase64.replace(/^data:image\/\w+;base64,/, '');
    
    // Register initial state in Firestore first
    const metadataRef = doc(db, 'users', userId, 'generated_images', imageId);
    const initialMeta: ImageMetadata = {
      imageId,
      chatId,
      userId,
      storageUrl: '',
      thumbnailUrl: '',
      prompt,
      timestamp: Date.now(),
      generationMode,
      imageType: 'image/png',
      status: 'Generating'
    };
    
    await setDoc(metadataRef, initialMeta);

    try {
      // 1. Upload original and generate/upload thumbnail concurrently to cut persistence latency
      const originalPath = `users/${userId}/images/${imageId}_full.png`;
      const originalRef = ref(storage, originalPath);
      const thumbnailPath = `users/${userId}/images/${imageId}_thumb.jpg`;
      const thumbnailRef = ref(storage, thumbnailPath);

      const uploadOriginalPromise = uploadString(originalRef, cleanBase64, 'base64').then(() =>
        getDownloadURL(originalRef)
      );

      let thumbBase64 = cleanBase64;
      const uploadThumbPromise = createThumbnail(cleanBase64)
        .catch((e) => {
          console.error("Thumbnail generation skipped / failed:", e);
          return cleanBase64;
        })
        .then(async (resolvedThumb) => {
          thumbBase64 = resolvedThumb;
          await uploadString(thumbnailRef, resolvedThumb, 'base64');
          return getDownloadURL(thumbnailRef);
        });

      const [originalUrl, thumbnailUrl] = await Promise.all([uploadOriginalPromise, uploadThumbPromise]);

      // Pre-seed Blob cache directly from local bytes so UI renders immediately without re-downloading
      imagePrefetchService.seedFromBase64(originalUrl, rawBase64, 'image/png');
      imagePrefetchService.seedFromBase64(thumbnailUrl, thumbBase64, 'image/jpeg');

      // 2. Finalize and store metadata in Firestore
      const finalMeta: ImageMetadata = {
        ...initialMeta,
        storageUrl: originalUrl,
        thumbnailUrl: thumbnailUrl,
        status: 'Completed'
      };

      await setDoc(metadataRef, finalMeta);

      // Save into in-memory cache
      urlCache[imageId] = {
        original: originalUrl,
        thumbnail: thumbnailUrl,
        timestamp: Date.now()
      };

      return finalMeta;
    } catch (error) {
      console.warn("Storage upload failed, falling back to base64 inline storage:", error);
      const dataUrl = rawBase64.startsWith('data:') ? rawBase64 : `data:image/png;base64,${cleanBase64}`;
      const fallbackMeta: ImageMetadata = {
        ...initialMeta,
        storageUrl: dataUrl,
        thumbnailUrl: dataUrl,
        status: 'Completed'
      };
      await setDoc(metadataRef, fallbackMeta);
      urlCache[imageId] = {
        original: dataUrl,
        thumbnail: dataUrl,
        timestamp: Date.now()
      };
      return fallbackMeta;
    }
  }

  /**
   * Verifies, retrieves, and automatically recovers Firebase Storage URLs if stale or broken.
   */
  async getOrRestoreImageUrls(
    userId: string,
    imageId: string
  ): Promise<{ original: string; thumbnail: string; status: ImageMetadata['status'] }> {
    // 1. Check in-memory cache first
    const cached = urlCache[imageId];
    if (cached && Date.now() - cached.timestamp < 30 * 60 * 1000) { // 30 minutes cache lifepan
      if (cached.thumbnail) void imagePrefetchService.prefetch(cached.thumbnail, 'high');
      if (cached.original && cached.original !== cached.thumbnail) {
        void imagePrefetchService.prefetch(cached.original, 'normal');
      }
      return { original: cached.original, thumbnail: cached.thumbnail, status: 'Completed' };
    }

    try {
      // 2. Load Firestore Metadata
      const metadataRef = doc(db, 'users', userId, 'generated_images', imageId);
      const snap = await getDoc(metadataRef);
      
      if (!snap.exists()) {
        throw new Error(`No image metadata found in Firestore for ${imageId}`);
      }

      const meta = snap.data() as ImageMetadata;
      if (meta.status === 'Failed') {
        return { original: '', thumbnail: '', status: 'Failed' };
      }
      if (meta.status === 'Generating' || meta.status === 'Restoring') {
        return { original: '', thumbnail: '', status: meta.status };
      }

      let originalUrl = meta.storageUrl;
      let thumbnailUrl = meta.thumbnailUrl;

      // Immediately begin worker prefetching stored URLs while verifying Storage metadata
      if (thumbnailUrl && thumbnailUrl.startsWith('http')) {
        void imagePrefetchService.prefetch(thumbnailUrl, 'high');
      }
      if (originalUrl && originalUrl.startsWith('http') && originalUrl !== thumbnailUrl) {
        void imagePrefetchService.prefetch(originalUrl, 'normal');
      }

      // If already a data URL (inline fallback), bypass Storage check
      if (originalUrl && (originalUrl.startsWith('data:') || originalUrl.startsWith('blob:'))) {
        urlCache[imageId] = {
          original: originalUrl,
          thumbnail: thumbnailUrl || originalUrl,
          timestamp: Date.now()
        };
        return { original: originalUrl, thumbnail: thumbnailUrl || originalUrl, status: 'Completed' };
      }

      // 3. Check if Storage files reside gracefully (in parallel for lower latency)
      const originalRef = ref(storage, `users/${userId}/images/${imageId}_full.png`);
      const thumbnailRef = ref(storage, `users/${userId}/images/${imageId}_thumb.jpg`);

      try {
        await getMetadata(originalRef);
        const [refreshedOriginal, refreshedThumb] = await Promise.all([
          getDownloadURL(originalRef),
          getDownloadURL(thumbnailRef),
        ]);
        originalUrl = refreshedOriginal;
        thumbnailUrl = refreshedThumb;
      } catch (storageError) {
        console.warn("Storage item missing, attempting recovery...", storageError);
        return { original: '', thumbnail: '', status: 'Failed' };
      }

      // Initiate concurrent worker prefetch as soon as verified Storage URLs are returned
      void imagePrefetchService.prefetch(thumbnailUrl, 'high');
      if (originalUrl && originalUrl !== thumbnailUrl) {
        void imagePrefetchService.prefetch(originalUrl, 'normal');
      }

      // Save in cache
      urlCache[imageId] = {
        original: originalUrl,
        thumbnail: thumbnailUrl,
        timestamp: Date.now()
      };

      return { original: originalUrl, thumbnail: thumbnailUrl, status: 'Completed' };
    } catch (e) {
      console.error(`Error loading or restoring image ${imageId}:`, e);
      return { original: '', thumbnail: '', status: 'Failed' };
    }
  }

  /**
   * Clears the in-memory cache
   */
  clearCache() {
    for (const key in urlCache) {
      delete urlCache[key];
    }
    imagePrefetchService.clearCache();
  }
}

export const imagePersistenceService = new ImagePersistenceService();
