import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import type { VideoAssetRole, VideoProjectAsset } from '../../types/video.ts';

const MEDIA_ROOT = '/tmp/bbox-video-media';
const MAX_UPLOAD_BYTES = 35 * 1024 * 1024; // 35 MB

interface StoredMediaEntry {
  id: string;
  filePath: string;
  mimeType: string;
  originalName: string;
  sizeBytes: number;
  kind: VideoProjectAsset['kind'];
  isSandboxedDocument?: boolean;
  createdAt: number;
}

const mediaIndex = new Map<string, StoredMediaEntry>();

function ensureMediaRoot() {
  if (!fs.existsSync(MEDIA_ROOT)) {
    fs.mkdirSync(MEDIA_ROOT, { recursive: true });
  }
}

const ALLOWED_EXTENSION_MAP: Record<string, { kind: VideoProjectAsset['kind']; mimeTypes: string[] }> = {
  '.png': { kind: 'image', mimeTypes: ['image/png'] },
  '.jpg': { kind: 'image', mimeTypes: ['image/jpeg', 'image/jpg'] },
  '.jpeg': { kind: 'image', mimeTypes: ['image/jpeg', 'image/jpg'] },
  '.webp': { kind: 'image', mimeTypes: ['image/webp'] },
  '.gif': { kind: 'image', mimeTypes: ['image/gif'] },
  '.svg': { kind: 'image', mimeTypes: ['image/svg+xml'] },
  '.mp4': { kind: 'video', mimeTypes: ['video/mp4'] },
  '.webm': { kind: 'video', mimeTypes: ['video/webm'] },
  '.mov': { kind: 'video', mimeTypes: ['video/quicktime', 'video/mov'] },
  '.mp3': { kind: 'audio', mimeTypes: ['audio/mpeg', 'audio/mp3'] },
  '.wav': { kind: 'audio', mimeTypes: ['audio/wav', 'audio/x-wav', 'audio/wave'] },
  '.pdf': { kind: 'pdf', mimeTypes: ['application/pdf'] },
  '.txt': { kind: 'text', mimeTypes: ['text/plain'] },
  '.html': { kind: 'html', mimeTypes: ['text/html'] },
  '.htm': { kind: 'html', mimeTypes: ['text/html'] }
};

export function sanitizeSvgContent(raw: string): string {
  // Strip executable script tags, event handlers, foreignObject, and javascript: URIs
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<foreignObject[\s\S]*?>[\s\S]*?<\/foreignObject>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript\s*:/gi, 'blocked:')
    .replace(/data\s*:\s*text\/html/gi, 'blocked:');
}

export function sanitizeHtmlAsSafeText(raw: string): string {
  // Never execute HTML: strip script/style blocks and decode/extract readable text/structure safely
  const stripped = raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?>[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');
  return stripped.slice(0, 60000);
}

function validateMagicBytes(ext: string, buffer: Buffer): boolean {
  if (buffer.length < 4) return ext === '.txt' || ext === '.html' || ext === '.htm' || ext === '.svg';
  switch (ext) {
    case '.png':
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    case '.jpg':
    case '.jpeg':
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    case '.gif':
      return buffer.subarray(0, 3).toString('ascii') === 'GIF';
    case '.webp':
      return buffer.subarray(0, 4).toString('ascii') === 'RIFF' && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    case '.pdf':
      return buffer.subarray(0, 4).toString('ascii') === '%PDF';
    case '.wav':
      return buffer.subarray(0, 4).toString('ascii') === 'RIFF';
    case '.mp4':
    case '.mov':
      return buffer.subarray(4, 8).toString('ascii') === 'ftyp' || buffer.length > 8;
    case '.webm':
      return buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3;
    default:
      return true;
  }
}

export function validateUploadMetadata(params: {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}): { valid: boolean; reason?: string; kind?: VideoProjectAsset['kind']; normalizedMime?: string; ext?: string } {
  const safeName = path.basename(params.fileName || '').trim();
  const ext = path.extname(safeName).toLowerCase();
  const rule = ALLOWED_EXTENSION_MAP[ext];
  if (!rule) {
    return {
      valid: false,
      reason: `Unsupported file extension "${ext || 'none'}". Supported formats: PNG, JPG, JPEG, WebP, GIF, SVG, MP4, WebM, MOV, MP3, WAV, PDF, TXT, HTML.`
    };
  }
  if (!Number.isFinite(params.sizeBytes) || params.sizeBytes <= 0) {
    return { valid: false, reason: 'File appears to be empty.' };
  }
  if (params.sizeBytes > MAX_UPLOAD_BYTES) {
    return { valid: false, reason: `File exceeds the 35 MB upload limit (${Math.round(params.sizeBytes / (1024 * 1024))} MB).` };
  }
  const normalizedMime = String(params.mimeType || rule.mimeTypes[0]).toLowerCase().split(';')[0].trim();
  if (normalizedMime && normalizedMime !== 'application/octet-stream' && !rule.mimeTypes.includes(normalizedMime)) {
    // Allow minor generic audio/video mime aliases
    const majorMatches = normalizedMime.split('/')[0] === rule.mimeTypes[0].split('/')[0];
    if (!majorMatches) {
      return { valid: false, reason: `MIME type "${normalizedMime}" does not match extension "${ext}".` };
    }
  }
  return {
    valid: true,
    kind: rule.kind,
    normalizedMime: rule.mimeTypes[0],
    ext
  };
}

export function storeUploadedAsset(params: {
  fileName: string;
  mimeType: string;
  base64Data: string;
  role?: VideoAssetRole;
}): { asset: VideoProjectAsset; filePath: string } {
  ensureMediaRoot();

  const cleanBase64 = String(params.base64Data || '').replace(/^data:[^;]+;base64,/, '');
  const buffer = Buffer.from(cleanBase64, 'base64');
  const check = validateUploadMetadata({
    fileName: params.fileName,
    mimeType: params.mimeType,
    sizeBytes: buffer.length
  });

  if (!check.valid || !check.kind || !check.ext || !check.normalizedMime) {
    const err: any = new Error(check.reason || 'Invalid uploaded file.');
    err.status = 400;
    throw err;
  }

  if (!validateMagicBytes(check.ext, buffer)) {
    const err: any = new Error(`File header does not match ${check.ext.toUpperCase()} format.`);
    err.status = 400;
    throw err;
  }

  const mediaId = `vasset-${crypto.randomBytes(10).toString('hex')}`;
  let finalBuffer: Buffer = buffer;
  let extractedText: string | undefined;
  let storedMime = check.normalizedMime;
  let storedExt = check.ext;

  if (check.ext === '.svg') {
    const sanitizedSvg = sanitizeSvgContent(buffer.toString('utf8'));
    finalBuffer = Buffer.from(sanitizedSvg, 'utf8');
  } else if (check.kind === 'html') {
    // Store HTML strictly as inert text/plain preview + untrusted extracted text so it never executes
    const safeHtmlText = sanitizeHtmlAsSafeText(buffer.toString('utf8'));
    extractedText = safeHtmlText;
    finalBuffer = Buffer.from(safeHtmlText, 'utf8');
    storedMime = 'text/plain; charset=utf-8';
    storedExt = '.txt';
  } else if (check.kind === 'text') {
    extractedText = buffer.toString('utf8').slice(0, 60000);
  }

  const filePath = path.join(MEDIA_ROOT, `${mediaId}${storedExt}`);
  fs.writeFileSync(filePath, finalBuffer);

  mediaIndex.set(mediaId, {
    id: mediaId,
    filePath,
    mimeType: storedMime,
    originalName: path.basename(params.fileName).slice(0, 120),
    sizeBytes: finalBuffer.length,
    kind: check.kind,
    isSandboxedDocument: check.kind === 'html' || check.ext === '.svg' || check.kind === 'pdf',
    createdAt: Date.now()
  });

  const defaultRole: VideoAssetRole =
    params.role ||
    (check.kind === 'image'
      ? 'reference_image'
      : check.kind === 'video'
        ? 'reference_video'
        : check.kind === 'audio'
          ? 'audio_track'
          : 'script_document');

  const mediaUrl = `/api/video/media/${mediaId}`;

  return {
    asset: {
      id: mediaId,
      name: path.basename(params.fileName).slice(0, 120),
      mimeType: check.normalizedMime,
      extension: check.ext,
      sizeBytes: buffer.length,
      kind: check.kind,
      role: defaultRole,
      mediaUrl,
      previewUrl: check.kind === 'image' || check.kind === 'video' || check.kind === 'audio' ? mediaUrl : undefined,
      extractedText,
      uploadedAt: Date.now()
    },
    filePath
  };
}

export function storeGeneratedVideoBuffer(buffer: Buffer, mimeType = 'video/mp4', prefix = 'vclip'): {
  mediaId: string;
  filePath: string;
  mediaUrl: string;
} {
  ensureMediaRoot();
  const mediaId = `${prefix}-${crypto.randomBytes(10).toString('hex')}`;
  const ext = mimeType.includes('webm') ? '.webm' : '.mp4';
  const filePath = path.join(MEDIA_ROOT, `${mediaId}${ext}`);
  fs.writeFileSync(filePath, buffer);
  mediaIndex.set(mediaId, {
    id: mediaId,
    filePath,
    mimeType,
    originalName: `${mediaId}${ext}`,
    sizeBytes: buffer.length,
    kind: 'video',
    createdAt: Date.now()
  });
  return {
    mediaId,
    filePath,
    mediaUrl: `/api/video/media/${mediaId}`
  };
}

export function getStoredMediaEntry(mediaId: string): StoredMediaEntry | null {
  if (!/^[a-zA-Z0-9_-]{6,80}$/.test(mediaId)) return null;
  const entry = mediaIndex.get(mediaId);
  if (entry && fs.existsSync(entry.filePath)) {
    return entry;
  }
  // Fallback disk scan inside MEDIA_ROOT in case server restarted during session
  ensureMediaRoot();
  try {
    const files = fs.readdirSync(MEDIA_ROOT);
    const match = files.find(f => f.startsWith(`${mediaId}.`));
    if (match) {
      const full = path.join(MEDIA_ROOT, match);
      const ext = path.extname(match).toLowerCase();
      const stat = fs.statSync(full);
      const kindInfo = ALLOWED_EXTENSION_MAP[ext] || { kind: 'video' as const, mimeTypes: ['video/mp4'] };
      const reconstructed: StoredMediaEntry = {
        id: mediaId,
        filePath: full,
        mimeType: kindInfo.mimeTypes[0],
        originalName: match,
        sizeBytes: stat.size,
        kind: kindInfo.kind,
        createdAt: stat.mtimeMs
      };
      mediaIndex.set(mediaId, reconstructed);
      return reconstructed;
    }
  } catch {}
  return null;
}

export function readStoredMediaBuffer(mediaIdOrUrl: string): { buffer: Buffer; mimeType: string; filePath: string } | null {
  const id = mediaIdOrUrl.replace(/^\/api\/video\/media\//, '').trim();
  const entry = getStoredMediaEntry(id);
  if (!entry) return null;
  return {
    buffer: fs.readFileSync(entry.filePath),
    mimeType: entry.mimeType,
    filePath: entry.filePath
  };
}
