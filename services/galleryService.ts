import { ref, uploadString, getDownloadURL, deleteObject } from 'firebase/storage';
import { doc, setDoc, getDocs, deleteDoc, collection, query, orderBy } from 'firebase/firestore';
import { db, storage } from '../lib/firebase';
import { createThumbnail } from './imagePersistenceService';
import { imagePrefetchService } from './imagePrefetchService';

export interface GalleryItem {
  id: string;
  userId: string;
  storageUrl: string;
  thumbnailUrl: string;
  prompt: string;
  createdAt: number;
  aspectRatio: string;
  format: string;
  tags?: string[];
  description?: string;
}

const GUEST_GALLERY_KEY = 'bbox_guest_gallery';

function extractTagsFromPrompt(prompt: string): string[] {
  if (!prompt) return [];
  const words = prompt
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter(w => w.length > 2);
  const stopWords = new Set(['the', 'and', 'for', 'with', 'that', 'this', 'from', 'image', 'picture', 'make', 'create', 'generate', 'show']);
  return Array.from(new Set(words.filter(w => !stopWords.has(w)))).slice(0, 10);
}

class GalleryService {
  /**
   * Saves an image explicitly to the user's private B-Box Gallery (supports Auth and Guest).
   */
  async saveToGallery(
    userId: string | null | undefined,
    imageUrlOrBase64: string,
    prompt: string,
    aspectRatio = '16:9'
  ): Promise<GalleryItem> {
    const isGuest = !userId || userId === 'guest';
    const effectiveUserId = isGuest ? 'guest' : userId;
    const imageId = `gal-${Date.now()}-${Math.random().toString(36).substring(2, 8)}`;
    const tags = extractTagsFromPrompt(prompt);

    let finalStorageUrl = imageUrlOrBase64;
    let finalThumbnailUrl = imageUrlOrBase64;

    // If guest, save locally
    if (isGuest) {
      const item: GalleryItem = {
        id: imageId,
        userId: 'guest',
        storageUrl: finalStorageUrl,
        thumbnailUrl: finalThumbnailUrl,
        prompt: prompt || 'B-Box AI Generated Artwork',
        createdAt: Date.now(),
        aspectRatio,
        format: 'png',
        tags,
        description: prompt
      };

      try {
        const existingRaw = localStorage.getItem(GUEST_GALLERY_KEY);
        const existing: GalleryItem[] = existingRaw ? JSON.parse(existingRaw) : [];
        const updated = [item, ...existing.filter(x => x.id !== imageId)].slice(0, 100);
        localStorage.setItem(GUEST_GALLERY_KEY, JSON.stringify(updated));
      } catch (err) {
        console.warn("Could not save to guest gallery localStorage:", err);
      }
      return item;
    }

    // Authenticated user: If it's a base64 string or data URL, upload to Firebase Storage
    if (imageUrlOrBase64.startsWith('data:') || !imageUrlOrBase64.startsWith('http')) {
      try {
        const cleanBase64 = imageUrlOrBase64.replace(/^data:image\/\w+;base64,/, '');
        const storagePath = `users/${effectiveUserId}/gallery/${imageId}_full.png`;
        const storageRef = ref(storage, storagePath);

        await uploadString(storageRef, cleanBase64, 'base64');
        finalStorageUrl = await getDownloadURL(storageRef);
        imagePrefetchService.seedFromBase64(finalStorageUrl, cleanBase64, 'image/png');

        // Create and upload thumbnail
        try {
          const thumbBase64 = await createThumbnail(cleanBase64, 400, 225);
          const thumbPath = `users/${effectiveUserId}/gallery/${imageId}_thumb.jpg`;
          const thumbRef = ref(storage, thumbPath);
          await uploadString(thumbRef, thumbBase64, 'base64');
          finalThumbnailUrl = await getDownloadURL(thumbRef);
          imagePrefetchService.seedFromBase64(finalThumbnailUrl, thumbBase64, 'image/jpeg');
        } catch (thumbErr) {
          finalThumbnailUrl = finalStorageUrl;
        }
      } catch (storageErr) {
        console.warn("Firebase Storage upload fallback:", storageErr);
      }
    }

    const item: GalleryItem = {
      id: imageId,
      userId: effectiveUserId,
      storageUrl: finalStorageUrl,
      thumbnailUrl: finalThumbnailUrl,
      prompt: prompt || 'B-Box AI Generated Artwork',
      createdAt: Date.now(),
      aspectRatio,
      format: 'png',
      tags,
      description: prompt
    };

    // Store in Firestore users/${effectiveUserId}/gallery/${imageId}
    try {
      const docRef = doc(db, 'users', effectiveUserId, 'gallery', imageId);
      await setDoc(docRef, item);
    } catch (firestoreErr) {
      console.warn("Firestore gallery write warning:", firestoreErr);
      // Fallback: save in local backup
      try {
        const raw = localStorage.getItem(`bbox_gallery_cache_${effectiveUserId}`);
        const items = raw ? JSON.parse(raw) : [];
        localStorage.setItem(`bbox_gallery_cache_${effectiveUserId}`, JSON.stringify([item, ...items]));
      } catch (e) {}
    }

    return item;
  }

  /**
   * Fetches all gallery items for the user (Auth or Guest), ordered newest first.
   */
  async getGalleryItems(userId: string | null | undefined): Promise<GalleryItem[]> {
    if (!userId || userId === 'guest') {
      try {
        const raw = localStorage.getItem(GUEST_GALLERY_KEY);
        if (raw) {
          const items: GalleryItem[] = JSON.parse(raw);
          return items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        }
      } catch (e) {
        console.warn("Error reading guest gallery:", e);
      }
      return [];
    }

    try {
      const galleryRef = collection(db, 'users', userId, 'gallery');
      const q = query(galleryRef, orderBy('createdAt', 'desc'));
      const snap = await getDocs(q);

      const items: GalleryItem[] = [];
      snap.forEach(d => {
        items.push(d.data() as GalleryItem);
      });
      void imagePrefetchService.prefetchBatch(items.map(i => i.thumbnailUrl || i.storageUrl), 'normal');
      return items;
    } catch (err) {
      console.warn("Error fetching user gallery:", err);
      // Fallback: try unsorted query if index is building
      try {
        const galleryRef = collection(db, 'users', userId, 'gallery');
        const snap = await getDocs(galleryRef);
        const items: GalleryItem[] = [];
        snap.forEach(d => {
          items.push(d.data() as GalleryItem);
        });
        const sorted = items.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        void imagePrefetchService.prefetchBatch(sorted.map(i => i.thumbnailUrl || i.storageUrl), 'normal');
        return sorted;
      } catch (fallbackErr) {
        console.warn("Firestore gallery fetch fallback to cache:", fallbackErr);
        try {
          const raw = localStorage.getItem(`bbox_gallery_cache_${userId}`);
          if (raw) return JSON.parse(raw);
        } catch (e) {}
        return [];
      }
    }
  }

  /**
   * Removes an item from the user's B-Box Gallery without affecting the original chat.
   */
  async deleteFromGallery(userId: string | null | undefined, itemId: string): Promise<void> {
    if (!itemId) return;

    if (!userId || userId === 'guest') {
      try {
        const raw = localStorage.getItem(GUEST_GALLERY_KEY);
        if (raw) {
          const items: GalleryItem[] = JSON.parse(raw);
          const filtered = items.filter(x => x.id !== itemId);
          localStorage.setItem(GUEST_GALLERY_KEY, JSON.stringify(filtered));
        }
      } catch (e) {}
      return;
    }

    // Delete Firestore document
    try {
      const docRef = doc(db, 'users', userId, 'gallery', itemId);
      await deleteDoc(docRef);
    } catch (e) {
      console.warn("Firestore gallery delete warning:", e);
    }

    // Attempt to delete storage files in background
    try {
      const fullRef = ref(storage, `users/${userId}/gallery/${itemId}_full.png`);
      await deleteObject(fullRef).catch(() => {});
      const thumbRef = ref(storage, `users/${userId}/gallery/${itemId}_thumb.jpg`);
      await deleteObject(thumbRef).catch(() => {});
    } catch (e) {}
  }
}

export const galleryService = new GalleryService();
