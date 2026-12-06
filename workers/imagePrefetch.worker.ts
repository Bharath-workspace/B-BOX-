/**
 * Dedicated Web Worker for concurrent off-main-thread image pre-fetching.
 * Fetches remote image URLs into raw binary ArrayBuffers and transfers them
 * zero-copy back to the main thread for instant Blob URL creation.
 */

export interface WorkerFetchRequest {
  type: 'FETCH';
  taskId: string;
  url: string;
  timeoutMs?: number;
}

export interface WorkerAbortRequest {
  type: 'ABORT';
  taskId: string;
}

export interface WorkerPingRequest {
  type: 'PING';
}

export type WorkerInboundMessage = WorkerFetchRequest | WorkerAbortRequest | WorkerPingRequest;

export interface WorkerFetchSuccess {
  type: 'FETCH_RESULT';
  taskId: string;
  url: string;
  ok: true;
  buffer: ArrayBuffer;
  mimeType: string;
}

export interface WorkerFetchFailure {
  type: 'FETCH_RESULT';
  taskId: string;
  url: string;
  ok: false;
  error: string;
  isCorsOrNetwork: boolean;
}

export interface WorkerPong {
  type: 'PONG';
}

export type WorkerOutboundMessage = WorkerFetchSuccess | WorkerFetchFailure | WorkerPong;

interface WorkerScopeMinimal {
  postMessage: (message: WorkerOutboundMessage, transfer?: Transferable[]) => void;
  addEventListener: (type: 'message', listener: (event: MessageEvent<WorkerInboundMessage>) => void) => void;
}

const workerScope = globalThis as unknown as WorkerScopeMinimal;
const activeControllers = new Map<string, AbortController>();

workerScope.addEventListener('message', async (event: MessageEvent<WorkerInboundMessage>) => {
  const payload = event.data;
  if (!payload) return;

  if (payload.type === 'PING') {
    workerScope.postMessage({ type: 'PONG' });
    return;
  }

  if (payload.type === 'ABORT') {
    const controller = activeControllers.get(payload.taskId);
    if (controller) {
      controller.abort();
      activeControllers.delete(payload.taskId);
    }
    return;
  }

  if (payload.type === 'FETCH') {
    const { taskId, url, timeoutMs = 15000 } = payload;
    const controller = new AbortController();
    activeControllers.set(taskId, controller);

    const timer = setTimeout(() => {
      controller.abort();
    }, timeoutMs);

    try {
      const response = await fetch(url, {
        method: 'GET',
        mode: 'cors',
        credentials: 'omit',
        cache: 'force-cache',
        signal: controller.signal,
      });

      if (!response.ok) {
        workerScope.postMessage({
          type: 'FETCH_RESULT',
          taskId,
          url,
          ok: false,
          error: `HTTP ${response.status}`,
          isCorsOrNetwork: false,
        });
        return;
      }

      const contentType = response.headers.get('content-type') || '';
      if (contentType && !contentType.startsWith('image/') && !contentType.includes('octet-stream')) {
        workerScope.postMessage({
          type: 'FETCH_RESULT',
          taskId,
          url,
          ok: false,
          error: `Unexpected content-type: ${contentType}`,
          isCorsOrNetwork: false,
        });
        return;
      }

      const blob = await response.blob();
      if (blob.size === 0) {
        workerScope.postMessage({
          type: 'FETCH_RESULT',
          taskId,
          url,
          ok: false,
          error: 'Empty image payload',
          isCorsOrNetwork: false,
        });
        return;
      }

      const mimeType = blob.type || contentType || 'image/png';
      const buffer = await blob.arrayBuffer();

      workerScope.postMessage(
        {
          type: 'FETCH_RESULT',
          taskId,
          url,
          ok: true,
          buffer,
          mimeType,
        },
        [buffer]
      );
    } catch (err: any) {
      const message = err?.message || String(err);
      const isAbort = err?.name === 'AbortError';
      const isCorsOrNetwork =
        !isAbort &&
        (err?.name === 'TypeError' ||
          /failed to fetch|networkerror|cors|load failed/i.test(message));

      workerScope.postMessage({
        type: 'FETCH_RESULT',
        taskId,
        url,
        ok: false,
        error: isAbort ? 'Prefetch timed out or aborted' : message,
        isCorsOrNetwork,
      });
    } finally {
      clearTimeout(timer);
      activeControllers.delete(taskId);
    }
  }
});
