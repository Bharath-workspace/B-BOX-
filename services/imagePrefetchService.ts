import type { Message } from '../types';
import type { WorkerOutboundMessage } from '../workers/imagePrefetch.worker';

export type PrefetchPriority = 'high' | 'normal';

interface CacheEntry {
  originalUrl: string;
  resolvedUrl: string;
  isBlobUrl: boolean;
  byteLength: number;
  lastAccessedAt: number;
  status: 'ready' | 'warmed';
}

interface QueuedTask {
  url: string;
  priority: PrefetchPriority;
  enqueuedAt: number;
  resolve: (resolvedUrl: string) => void;
}

interface PoolWorkerSlot {
  worker: Worker;
  busy: boolean;
  currentTaskId: string | null;
}

export interface PrefetchStats {
  workerSupported: boolean;
  workerPoolSize: number;
  busyWorkers: number;
  queuedCount: number;
  inFlightCount: number;
  cachedCount: number;
  totalCachedBytes: number;
  completedCount: number;
  corsWarmedCount: number;
}

export type WorkerFactory = () => Worker | null;

export interface ImagePrefetchServiceOptions {
  maxConcurrency?: number;
  maxCacheEntries?: number;
  maxCacheBytes?: number;
  fetchTimeoutMs?: number;
  workerFactory?: WorkerFactory;
}

const DEFAULT_MAX_CONCURRENCY = 4;
const DEFAULT_MAX_CACHE_ENTRIES = 80;
const DEFAULT_MAX_CACHE_BYTES = 120 * 1024 * 1024; // 120 MB LRU cap
const DEFAULT_FETCH_TIMEOUT_MS = 15000;

function extractOrigin(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

function base64ToBlob(rawBase64OrDataUrl: string, fallbackMime = 'image/png'): Blob | null {
  try {
    let mime = fallbackMime;
    let base64 = rawBase64OrDataUrl;

    if (rawBase64OrDataUrl.startsWith('data:')) {
      const match = rawBase64OrDataUrl.match(/^data:([^;]+);base64,(.*)$/);
      if (!match) return null;
      mime = match[1] || fallbackMime;
      base64 = match[2] || '';
    }

    if (!base64) return null;
    const binary = atob(base64);
    const len = binary.length;
    const bytes = new Uint8Array(len);
    for (let i = 0; i < len; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

export class ImagePrefetchService {
  private readonly maxConcurrency: number;
  private readonly maxCacheEntries: number;
  private readonly maxCacheBytes: number;
  private readonly fetchTimeoutMs: number;
  private readonly workerFactory: WorkerFactory;

  private workerPool: PoolWorkerSlot[] = [];
  private workerInitAttempted = false;
  private workerAvailable = true;

  private queue: QueuedTask[] = [];
  private activeMainThreadCount = 0;
  private inFlight = new Map<string, Promise<string>>();
  private pendingTasksById = new Map<string, { url: string; slot?: PoolWorkerSlot; finish: (resolvedUrl: string) => void }>();

  private cache = new Map<string, CacheEntry>();
  private totalCachedBytes = 0;
  private pinnedCounts = new Map<string, number>();
  private corsRestrictedOrigins = new Set<string>();
  private subscribers = new Map<string, Set<(resolvedUrl: string) => void>>();

  private completedCount = 0;
  private corsWarmedCount = 0;
  private taskCounter = 0;

  constructor(options: ImagePrefetchServiceOptions = {}) {
    this.maxConcurrency = Math.max(1, options.maxConcurrency ?? DEFAULT_MAX_CONCURRENCY);
    this.maxCacheEntries = Math.max(1, options.maxCacheEntries ?? DEFAULT_MAX_CACHE_ENTRIES);
    this.maxCacheBytes = Math.max(1024 * 1024, options.maxCacheBytes ?? DEFAULT_MAX_CACHE_BYTES);
    this.fetchTimeoutMs = options.fetchTimeoutMs ?? DEFAULT_FETCH_TIMEOUT_MS;
    this.workerFactory = options.workerFactory ?? (() => this.createDefaultWorker());
  }

  private createDefaultWorker(): Worker | null {
    if (typeof window === 'undefined' || typeof Worker === 'undefined') {
      return null;
    }
    try {
      return new Worker(new URL('../workers/imagePrefetch.worker.ts', import.meta.url), {
        type: 'module',
      });
    } catch {
      return null;
    }
  }

  private ensureWorkerSlot(): PoolWorkerSlot | null {
    if (!this.workerAvailable) return null;

    // Return an idle worker if available
    const idleSlot = this.workerPool.find((slot) => !slot.busy);
    if (idleSlot) return idleSlot;

    // Spawn a new worker up to maxConcurrency
    if (this.workerPool.length < this.maxConcurrency) {
      const worker = this.workerFactory();
      this.workerInitAttempted = true;
      if (!worker) {
        if (this.workerPool.length === 0) {
          this.workerAvailable = false;
        }
        return null;
      }

      const slot: PoolWorkerSlot = {
        worker,
        busy: false,
        currentTaskId: null,
      };

      worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
        this.handleWorkerMessage(slot, event.data);
      };

      worker.onerror = () => {
        // Recover active task cleanly onto main-thread fallback if a worker crashes
        const failedTaskId = slot.currentTaskId;
        slot.busy = false;
        slot.currentTaskId = null;

        const idx = this.workerPool.indexOf(slot);
        if (idx >= 0) this.workerPool.splice(idx, 1);
        try {
          worker.terminate();
        } catch {}

        if (this.workerPool.length === 0 && this.workerInitAttempted) {
          this.workerAvailable = false;
        }

        if (failedTaskId) {
          const pending = this.pendingTasksById.get(failedTaskId);
          if (pending) {
            this.pendingTasksById.delete(failedTaskId);
            this.warmWithImageElement(pending.url).then(pending.finish);
          }
        }
        this.drainQueue();
      };

      this.workerPool.push(slot);
      return slot;
    }

    return null;
  }

  private handleWorkerMessage(slot: PoolWorkerSlot, data: WorkerOutboundMessage) {
    if (!data || data.type !== 'FETCH_RESULT') return;

    const { taskId } = data;
    const pending = this.pendingTasksById.get(taskId);
    slot.busy = false;
    slot.currentTaskId = null;

    if (!pending) {
      this.drainQueue();
      return;
    }

    this.pendingTasksById.delete(taskId);

    if (data.ok) {
      if (data.buffer && data.buffer.byteLength > 0 && typeof URL !== 'undefined' && typeof Blob !== 'undefined') {
        try {
          const blob = new Blob([data.buffer], { type: data.mimeType || 'image/png' });
          const blobUrl = URL.createObjectURL(blob);
          this.storeCacheEntry({
            originalUrl: data.url,
            resolvedUrl: blobUrl,
            isBlobUrl: true,
            byteLength: data.buffer.byteLength,
            lastAccessedAt: Date.now(),
            status: 'ready',
          });
          this.completedCount++;
          // Pre-decode asynchronously so first paint in chat UI has zero decode jank
          this.preDecodeUrl(blobUrl);
          pending.finish(blobUrl);
        } catch {
          this.warmWithImageElement(data.url).then(pending.finish);
        }
      } else {
        this.warmWithImageElement(data.url).then(pending.finish);
      }
    } else {
      if ('isCorsOrNetwork' in data && data.isCorsOrNetwork) {
        const origin = extractOrigin(data.url);
        if (origin) {
          this.corsRestrictedOrigins.add(origin);
        }
      }
      // Fall back to standard browser Image element preload (bypasses CORS fetch restrictions)
      this.warmWithImageElement(data.url).then(pending.finish);
    }

    this.drainQueue();
  }

  private preDecodeUrl(url: string) {
    if (typeof window === 'undefined' || typeof Image === 'undefined') return;
    try {
      const img = new Image();
      img.decoding = 'async';
      img.src = url;
      if (typeof img.decode === 'function') {
        img.decode().catch(() => {});
      }
    } catch {
      // ignore decode failures cleanly
    }
  }

  private warmWithImageElement(url: string): Promise<string> {
    if (typeof window === 'undefined' || typeof Image === 'undefined') {
      this.storeCacheEntry({
        originalUrl: url,
        resolvedUrl: url,
        isBlobUrl: false,
        byteLength: 0,
        lastAccessedAt: Date.now(),
        status: 'warmed',
      });
      this.corsWarmedCount++;
      return Promise.resolve(url);
    }

    return new Promise<string>((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        this.storeCacheEntry({
          originalUrl: url,
          resolvedUrl: url,
          isBlobUrl: false,
          byteLength: 0,
          lastAccessedAt: Date.now(),
          status: 'warmed',
        });
        this.corsWarmedCount++;
        resolve(url);
      };

      const img = new Image();
      img.decoding = 'async';
      if (url.startsWith('http')) {
        img.referrerPolicy = 'no-referrer';
      }

      const timeout = setTimeout(done, Math.min(this.fetchTimeoutMs, 10000));

      img.onload = () => {
        clearTimeout(timeout);
        if (typeof img.decode === 'function') {
          img.decode().then(done).catch(done);
        } else {
          done();
        }
      };

      img.onerror = () => {
        clearTimeout(timeout);
        // Resolve gracefully without throwing so UI <img> can still retry or handle error
        if (!settled) {
          settled = true;
          resolve(url);
        }
      };

      img.src = url;
    });
  }

  private storeCacheEntry(entry: CacheEntry) {
    const existing = this.cache.get(entry.originalUrl);
    if (existing) {
      this.totalCachedBytes = Math.max(0, this.totalCachedBytes - existing.byteLength);
      if (existing.isBlobUrl && existing.resolvedUrl !== entry.resolvedUrl) {
        this.safeRevokeBlobUrl(existing.resolvedUrl, existing.originalUrl);
      }
      this.cache.delete(entry.originalUrl);
    }

    this.cache.set(entry.originalUrl, entry);
    this.totalCachedBytes += entry.byteLength;
    this.evictIfNeeded();
  }

  private safeRevokeBlobUrl(blobUrl: string, originalUrl: string) {
    if ((this.pinnedCounts.get(originalUrl) || 0) > 0) return;
    if (typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function' && blobUrl.startsWith('blob:')) {
      try {
        URL.revokeObjectURL(blobUrl);
      } catch {}
    }
  }

  private evictIfNeeded() {
    if (this.cache.size <= this.maxCacheEntries && this.totalCachedBytes <= this.maxCacheBytes) {
      return;
    }

    // Map iterates in insertion order; update/touch re-inserts at end, so oldest untouched are first
    for (const [key, entry] of this.cache.entries()) {
      if (this.cache.size <= this.maxCacheEntries && this.totalCachedBytes <= this.maxCacheBytes) {
        break;
      }
      if ((this.pinnedCounts.get(key) || 0) > 0) {
        continue;
      }
      this.cache.delete(key);
      this.totalCachedBytes = Math.max(0, this.totalCachedBytes - entry.byteLength);
      if (entry.isBlobUrl) {
        this.safeRevokeBlobUrl(entry.resolvedUrl, key);
      }
    }
  }

  private notifySubscribers(originalUrl: string, resolvedUrl: string) {
    const subs = this.subscribers.get(originalUrl);
    if (!subs) return;
    subs.forEach((cb) => {
      try {
        cb(resolvedUrl);
      } catch {}
    });
  }

  /**
   * Synchronously resolves a URL to its prefetched Blob URL if available,
   * otherwise returns the original URL untouched.
   */
  public getResolvedUrl(url?: string | null): string {
    if (!url) return '';
    const entry = this.cache.get(url);
    if (!entry) return url;

    // Refresh LRU order
    entry.lastAccessedAt = Date.now();
    this.cache.delete(url);
    this.cache.set(url, entry);

    return entry.resolvedUrl || url;
  }

  public hasPrefetched(url?: string | null): boolean {
    if (!url) return false;
    return this.cache.has(url);
  }

  /**
   * Pins an image URL while a UI component has it mounted so LRU eviction won't revoke its active Blob URL.
   */
  public retain(url?: string | null) {
    if (!url) return;
    this.pinnedCounts.set(url, (this.pinnedCounts.get(url) || 0) + 1);
  }

  public release(url?: string | null) {
    if (!url) return;
    const count = this.pinnedCounts.get(url) || 0;
    if (count <= 1) {
      this.pinnedCounts.delete(url);
    } else {
      this.pinnedCounts.set(url, count - 1);
    }
  }

  public evict(url?: string | null) {
    if (!url) return;
    const entry = this.cache.get(url);
    if (!entry) return;
    this.cache.delete(url);
    this.totalCachedBytes = Math.max(0, this.totalCachedBytes - entry.byteLength);
    if (entry.isBlobUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try {
        URL.revokeObjectURL(entry.resolvedUrl);
      } catch {}
    }
  }

  public subscribe(url: string, callback: (resolvedUrl: string) => void): () => void {
    if (!url) return () => {};
    let set = this.subscribers.get(url);
    if (!set) {
      set = new Set();
      this.subscribers.set(url, set);
    }
    set.add(callback);

    const existing = this.cache.get(url);
    if (existing) {
      callback(existing.resolvedUrl);
    }

    return () => {
      const current = this.subscribers.get(url);
      if (!current) return;
      current.delete(callback);
      if (current.size === 0) {
        this.subscribers.delete(url);
      }
    };
  }

  /**
   * Immediately binds an already-available local base64/data URL to a remote storageUrl
   * in the Blob cache so subsequent renders avoid re-downloading bytes we just uploaded.
   */
  public seedFromBase64(targetUrl: string, rawBase64OrDataUrl: string, fallbackMime = 'image/png'): string {
    if (!targetUrl || !rawBase64OrDataUrl) return targetUrl;
    if (this.cache.has(targetUrl)) {
      return this.getResolvedUrl(targetUrl);
    }
    if (typeof Blob === 'undefined' || typeof URL === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return targetUrl;
    }

    const blob = base64ToBlob(rawBase64OrDataUrl, fallbackMime);
    if (!blob || blob.size === 0) return targetUrl;

    const blobUrl = URL.createObjectURL(blob);
    this.storeCacheEntry({
      originalUrl: targetUrl,
      resolvedUrl: blobUrl,
      isBlobUrl: true,
      byteLength: blob.size,
      lastAccessedAt: Date.now(),
      status: 'ready',
    });
    this.completedCount++;
    this.preDecodeUrl(blobUrl);
    this.notifySubscribers(targetUrl, blobUrl);
    return blobUrl;
  }

  /**
   * Queues an image URL (HTTP(S) or data URI) for concurrent background prefetching and pre-decoding.
   */
  public prefetch(url?: string | null, priority: PrefetchPriority = 'normal'): Promise<string> {
    if (!url || typeof url !== 'string') return Promise.resolve('');
    const trimmed = url.trim();
    if (!trimmed) return Promise.resolve('');

    // Already cached
    const cached = this.cache.get(trimmed);
    if (cached) {
      return Promise.resolve(this.getResolvedUrl(trimmed));
    }

    // Existing in-flight request: coalesce and promote priority if needed
    const existingPromise = this.inFlight.get(trimmed);
    if (existingPromise) {
      if (priority === 'high') {
        const queuedItem = this.queue.find((q) => q.url === trimmed);
        if (queuedItem && queuedItem.priority !== 'high') {
          queuedItem.priority = 'high';
        }
      }
      return existingPromise;
    }

    // Data URIs or blob URLs don't need network transfer; decode off-thread immediately
    if (trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
      const promise = this.warmWithImageElement(trimmed).finally(() => {
        this.inFlight.delete(trimmed);
      });
      this.inFlight.set(trimmed, promise);
      return promise;
    }

    if (!/^https?:\/\//i.test(trimmed)) {
      return Promise.resolve(trimmed);
    }

    const promise = new Promise<string>((resolve) => {
      this.queue.push({
        url: trimmed,
        priority,
        enqueuedAt: Date.now(),
        resolve: (resolvedUrl: string) => {
          this.inFlight.delete(trimmed);
          this.notifySubscribers(trimmed, resolvedUrl);
          resolve(resolvedUrl);
        },
      });
      this.drainQueue();
    });

    this.inFlight.set(trimmed, promise);
    return promise;
  }

  public prefetchBatch(urls: Array<string | undefined | null>, priority: PrefetchPriority = 'normal'): Promise<string[]> {
    const uniqueUrls: string[] = [];
    const seen = new Set<string>();
    for (const url of urls) {
      if (url && typeof url === 'string') {
        const trimmed = url.trim();
        if (trimmed && !seen.has(trimmed)) {
          seen.add(trimmed);
          uniqueUrls.push(trimmed);
        }
      }
    }
    if (uniqueUrls.length === 0) return Promise.resolve([]);
    return Promise.all(uniqueUrls.map((u) => this.prefetch(u, priority)));
  }

  /**
   * Scans chat messages and prioritizes newest images first for smooth chat browsing.
   */
  public prefetchMessagesImages(messages: Message[] | undefined | null): void {
    if (!messages || messages.length === 0) return;

    const highPriorityUrls: string[] = [];
    const normalPriorityUrls: string[] = [];

    // Iterate newest-to-oldest so visible bottom messages download first
    const total = messages.length;
    for (let i = total - 1; i >= 0; i--) {
      const msg = messages[i];
      const isRecent = i >= total - 4;
      const bucket = isRecent ? highPriorityUrls : normalPriorityUrls;

      if (msg.generatedImage) {
        bucket.push(msg.generatedImage);
      }
      if (msg.attachments && msg.attachments.length > 0) {
        for (const att of msg.attachments) {
          if (att.type === 'image' && att.previewUrl) {
            bucket.push(att.previewUrl);
          }
        }
      }
    }

    if (highPriorityUrls.length > 0) {
      void this.prefetchBatch(highPriorityUrls, 'high');
    }
    if (normalPriorityUrls.length > 0) {
      void this.prefetchBatch(normalPriorityUrls, 'normal');
    }
  }

  private getActiveTaskCount(): number {
    const busyWorkers = this.workerPool.filter((w) => w.busy).length;
    return busyWorkers + this.activeMainThreadCount;
  }

  private popNextTask(): QueuedTask | undefined {
    if (this.queue.length === 0) return undefined;
    const highIdx = this.queue.findIndex((item) => item.priority === 'high');
    if (highIdx >= 0) {
      return this.queue.splice(highIdx, 1)[0];
    }
    return this.queue.shift();
  }

  private drainQueue() {
    while (this.queue.length > 0 && this.getActiveTaskCount() < this.maxConcurrency) {
      const task = this.popNextTask();
      if (!task) break;

      // Double check cache in case task was seeded while queued
      if (this.cache.has(task.url)) {
        task.resolve(this.getResolvedUrl(task.url));
        continue;
      }

      const origin = extractOrigin(task.url);
      if (origin && this.corsRestrictedOrigins.has(origin)) {
        this.dispatchMainThreadTask(task);
        continue;
      }

      const slot = this.ensureWorkerSlot();
      if (slot) {
        this.dispatchWorkerTask(slot, task);
      } else {
        this.dispatchMainThreadTask(task);
      }
    }
  }

  private dispatchWorkerTask(slot: PoolWorkerSlot, task: QueuedTask) {
    const taskId = `prefetch-${++this.taskCounter}`;
    slot.busy = true;
    slot.currentTaskId = taskId;

    this.pendingTasksById.set(taskId, {
      url: task.url,
      slot,
      finish: task.resolve,
    });

    try {
      slot.worker.postMessage({
        type: 'FETCH',
        taskId,
        url: task.url,
        timeoutMs: this.fetchTimeoutMs,
      });
    } catch {
      this.pendingTasksById.delete(taskId);
      slot.busy = false;
      slot.currentTaskId = null;
      this.dispatchMainThreadTask(task);
    }
  }

  private dispatchMainThreadTask(task: QueuedTask) {
    this.activeMainThreadCount++;

    const runFallback = async (): Promise<string> => {
      const origin = extractOrigin(task.url);
      const skipFetch = Boolean(origin && this.corsRestrictedOrigins.has(origin));

      if (!skipFetch && typeof fetch === 'function' && typeof Blob !== 'undefined' && typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timer = controller ? setTimeout(() => controller.abort(), this.fetchTimeoutMs) : null;
        try {
          const res = await fetch(task.url, {
            method: 'GET',
            mode: 'cors',
            credentials: 'omit',
            cache: 'force-cache',
            signal: controller?.signal,
          });
          if (res.ok) {
            const blob = await res.blob();
            if (blob.size > 0) {
              const blobUrl = URL.createObjectURL(blob);
              this.storeCacheEntry({
                originalUrl: task.url,
                resolvedUrl: blobUrl,
                isBlobUrl: true,
                byteLength: blob.size,
                lastAccessedAt: Date.now(),
                status: 'ready',
              });
              this.completedCount++;
              this.preDecodeUrl(blobUrl);
              return blobUrl;
            }
          }
        } catch (err: any) {
          const msg = err?.message || '';
          if (origin && (err?.name === 'TypeError' || /failed to fetch|cors|network/i.test(msg))) {
            this.corsRestrictedOrigins.add(origin);
          }
        } finally {
          if (timer) clearTimeout(timer);
        }
      }

      return this.warmWithImageElement(task.url);
    };

    runFallback()
      .then(task.resolve)
      .finally(() => {
        this.activeMainThreadCount = Math.max(0, this.activeMainThreadCount - 1);
        this.drainQueue();
      });
  }

  public getStats(): PrefetchStats {
    return {
      workerSupported: this.workerAvailable,
      workerPoolSize: this.workerPool.length,
      busyWorkers: this.workerPool.filter((w) => w.busy).length,
      queuedCount: this.queue.length,
      inFlightCount: this.inFlight.size,
      cachedCount: this.cache.size,
      totalCachedBytes: this.totalCachedBytes,
      completedCount: this.completedCount,
      corsWarmedCount: this.corsWarmedCount,
    };
  }

  public clearCache() {
    for (const [key, entry] of this.cache.entries()) {
      if (entry.isBlobUrl) {
        this.safeRevokeBlobUrl(entry.resolvedUrl, key);
      }
    }
    this.cache.clear();
    this.totalCachedBytes = 0;
  }

  public dispose() {
    for (const task of this.queue) {
      task.resolve(task.url);
    }
    this.queue = [];
    this.pendingTasksById.clear();
    this.inFlight.clear();
    this.pinnedCounts.clear();
    this.clearCache();

    for (const slot of this.workerPool) {
      try {
        slot.worker.terminate();
      } catch {}
    }
    this.workerPool = [];
  }
}

export const imagePrefetchService = new ImagePrefetchService();
