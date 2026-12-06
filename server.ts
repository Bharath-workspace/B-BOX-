import express from 'express';
import { createServer } from 'http';
import { WebSocketServer, WebSocket } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { GoogleGenAI, LiveServerMessage, Modality, ThinkingLevel } from '@google/genai';
import {
  getVideoModelCatalog,
  runLiveVideoEndpointProbe
} from './server/video/videoProviderRegistry.ts';
import {
  getStoredMediaEntry,
  storeUploadedAsset,
  validateUploadMetadata
} from './server/video/videoAssetStore.ts';
import {
  cancelVideoJob,
  createVideoJob,
  getVideoJob,
  listProjectVideoJobs,
  retryVideoClip
} from './server/video/videoJobManager.ts';
import { composeMultiClipVideo } from './server/video/videoCompositionService.ts';
import {
  assertFreeTierExecutionAllowed,
  getModelAuditRecord,
  getStudioStatusSnapshot,
  isPaidOnlyModel,
  recordDomainExecution,
  recordModelProbeOutcome,
  runProtectedManualRecheck,
  updateListedModelsCache
} from './server/studio/freeTierGuard.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Central Gemini Models (Verified Free Tier Configuration — No Paid Models)
const BBOX_MODELS = {
  CHAT_LITE: 'gemini-3.1-flash-lite',
  CHAT: 'gemini-3.6-flash',
  IMAGE: 'gemini-3.1-flash-lite-image',
  LIVE: 'gemini-3.8-live',
  TTS: 'gemini-3.8-flash-lite-tts'
} as const;

const FREE_IMAGE_FALLBACK_ORDER: readonly string[] = [
  'gemini-nano-banana-2.1',
  'gemini-3.1-flash-lite-image',
  'gemini-2.5-flash-image',
  'gemini-3.1-flash-image'
];

// Strictly Free Tier non-paid fallback text models verified present in models.list(),
// ordered empirically by availability and TTFT reliability.
const FREE_TEXT_FALLBACK_ORDER: readonly string[] = [
  'gemini-3.6-flash',
  'gemini-3.5-flash',
  'gemini-3.1-flash-lite',
  'gemini-3.5-flash-lite',
  'gemini-3.7-flash',
  'gemini-3.8-flash',
  'gemini-4-hydrogen'
];

const PAID_ONLY_MODELS = new Set([
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-3-pro-image',
  'gemini-omni-1.2-flash',
  'genie-4',
  'lyria-3-clip-preview',
  'lyria-3-pro-preview'
]);

const SANITIZE_KEY_RE = /AIza[0-9A-Za-z-_]{35}/g;

function sanitizeUpstreamMessage(msg: any): string {
  return String(msg || 'Gemini request failed').replace(SANITIZE_KEY_RE, '[API_KEY_PROTECTED]');
}

function unwrapNestedErrorText(raw: string): string {
  let current = raw.trim();
  for (let i = 0; i < 3; i++) {
    if (current.startsWith('{') && current.endsWith('}')) {
      try {
        const parsed = JSON.parse(current);
        const nestedMsg = parsed?.error?.message || parsed?.message;
        if (typeof nestedMsg === 'string' && nestedMsg.trim()) {
          current = nestedMsg.trim();
          continue;
        }
      } catch {
        break;
      }
    }
    break;
  }
  return current;
}

export type RateLimitKind = 'zero_limit' | 'daily_rpd' | 'rpm' | 'tpm' | 'rate_limit' | undefined;

export interface ParsedUpstreamError {
  httpStatus: number;
  rawMsg: string;
  isZeroLimit: boolean;
  rateLimitKind?: RateLimitKind;
  quotaMetric?: string;
  quotaId?: string;
  retryAfterSeconds?: number;
  errorCode: string;
}

function parseUpstreamErrorInfo(error: any): ParsedUpstreamError {
  const initialMsg = sanitizeUpstreamMessage(error?.message || error?.error?.message || error);
  const rawMsg = sanitizeUpstreamMessage(unwrapNestedErrorText(initialMsg));
  const combinedText = `${initialMsg} ${rawMsg}`;
  const lower = combinedText.toLowerCase();

  // Preserve explicit internal error tags first (TIMEOUT, RESPONSE_PARSE_ERROR)
  if (
    error?.errorCode === 'TIMEOUT' ||
    error?.code === 'TIMEOUT' ||
    error?.name === 'TimeoutError' ||
    lower.includes('request_timeout') ||
    lower.includes('stream stalled waiting for response') ||
    lower.includes('upstream request timed out') ||
    lower.includes('etimedout') ||
    lower.includes('esockettimedout')
  ) {
    return {
      httpStatus: 504,
      rawMsg,
      isZeroLimit: false,
      errorCode: 'TIMEOUT'
    };
  }

  if (
    error?.errorCode === 'RESPONSE_PARSE_ERROR' ||
    lower.includes('response_parse_error') ||
    lower.includes('model completed stream with empty output')
  ) {
    return {
      httpStatus: 502,
      rawMsg,
      isZeroLimit: false,
      errorCode: 'RESPONSE_PARSE_ERROR'
    };
  }

  // Extract structured JSON status/details if embedded
  let parsedCode: number | undefined;
  let parsedStatusStr: string | undefined;
  let extractedQuotaMetric: string | undefined;
  let extractedQuotaId: string | undefined;
  try {
    if (initialMsg.trim().startsWith('{')) {
      const obj = JSON.parse(initialMsg);
      parsedCode = Number(obj?.error?.code || obj?.code) || undefined;
      parsedStatusStr = obj?.error?.status || obj?.status;
      const details = Array.isArray(obj?.error?.details) ? obj.error.details : [];
      for (const d of details) {
        if (Array.isArray(d?.violations)) {
          for (const v of d.violations) {
            if (v?.quotaMetric && !extractedQuotaMetric) extractedQuotaMetric = String(v.quotaMetric);
            if (v?.quotaId && !extractedQuotaId) extractedQuotaId = String(v.quotaId);
          }
        }
      }
    }
  } catch {}

  const rawStatus = Number(error?.status || error?.code || error?.error?.code || parsedCode);
  const statusStr = String(error?.error?.status || parsedStatusStr || '').toUpperCase();

  const httpStatus = (rawStatus >= 400 && rawStatus < 600)
    ? rawStatus
    : (statusStr === 'RESOURCE_EXHAUSTED' || /\b429\b/.test(combinedText) || combinedText.includes('RESOURCE_EXHAUSTED'))
      ? 429
      : (statusStr === 'UNAVAILABLE' || /\b503\b/.test(combinedText) || combinedText.includes('UNAVAILABLE'))
        ? 503
        : (statusStr === 'NOT_FOUND' || /\b404\b/.test(combinedText) || combinedText.includes('NOT_FOUND'))
          ? 404
          : (statusStr === 'INVALID_ARGUMENT' || lower.includes('invalid argument') || /\b400\b/.test(combinedText))
            ? 400
            : (statusStr === 'UNAUTHENTICATED' || statusStr === 'PERMISSION_DENIED' || /\b401\b/.test(combinedText) || /\b403\b/.test(combinedText) || lower.includes('api key not valid') || lower.includes('access_denied'))
              ? (/\b403\b/.test(combinedText) || statusStr === 'PERMISSION_DENIED' ? 403 : 401)
              : 500;

  const isZeroLimit =
    httpStatus === 429 &&
    (/limit:\s*0\b/i.test(combinedText) ||
      /quota_value["']?:\s*0\b/i.test(combinedText) ||
      /quotavalue["']?:\s*["']?0\b/i.test(combinedText) ||
      /generate_content_free_tier_requests.*limit:\s*0/i.test(combinedText) ||
      (lower.includes('free_tier_requests') && lower.includes('limit: 0')));

  const retryMatch =
    combinedText.match(/retry\s*(?:after|in)\s*(\d+(?:\.\d+)?)\s*s/i) ||
    combinedText.match(/retryDelay["']?\s*[:=]\s*["']?(\d+)/i);
  const retryAfterSeconds = retryMatch ? Math.ceil(Number(retryMatch[1])) : undefined;

  let rateLimitKind: RateLimitKind;
  if (httpStatus === 429) {
    if (isZeroLimit) {
      rateLimitKind = 'zero_limit';
    } else if (/perday|per_day|rpd|requests_per_day/i.test(combinedText) || /perday/i.test(extractedQuotaId || '') || (retryAfterSeconds && retryAfterSeconds > 300)) {
      rateLimitKind = 'daily_rpd';
    } else if (/tokensperminute|tokens_per_minute|tpm/i.test(combinedText) || /tokensperminute/i.test(extractedQuotaId || '')) {
      rateLimitKind = 'tpm';
    } else if (/perminute|per_minute|rpm|requests_per_minute/i.test(combinedText) || /perminute/i.test(extractedQuotaId || '')) {
      rateLimitKind = 'rpm';
    } else {
      rateLimitKind = 'rate_limit';
    }
  }

  const errorCode =
    httpStatus === 429
      ? (isZeroLimit
          ? 'QUOTA_ZERO_LIMIT'
          : rateLimitKind === 'daily_rpd'
            ? 'QUOTA_DAILY_EXHAUSTED'
            : rateLimitKind === 'tpm'
              ? 'RATE_LIMITED_TPM'
              : 'RATE_LIMITED')
      : httpStatus === 503
        ? 'SERVICE_UNAVAILABLE'
        : httpStatus === 400
          ? 'INVALID_REQUEST'
          : httpStatus === 401 || httpStatus === 403
            ? 'AUTH_ERROR'
            : httpStatus === 404
              ? 'MODEL_NOT_FOUND'
              : 'UPSTREAM_ERROR';

  return {
    httpStatus,
    rawMsg,
    isZeroLimit,
    rateLimitKind,
    quotaMetric: extractedQuotaMetric,
    quotaId: extractedQuotaId,
    retryAfterSeconds,
    errorCode
  };
}

function mapThinkingLevel(level: any): ThinkingLevel | undefined {
  if (!level) return undefined;
  const upper = String(level).trim().toUpperCase();
  switch (upper) {
    case 'LOW':
    case 'MINIMAL': // Gemini 4 Hydrogen forbids MINIMAL; map cleanly to LOW
      return ThinkingLevel.LOW;
    case 'MEDIUM':
      return ThinkingLevel.MEDIUM;
    case 'HIGH':
      return ThinkingLevel.HIGH;
    case 'XHIGH':
      return (ThinkingLevel as any).XHIGH ?? ThinkingLevel.HIGH;
    default:
      return undefined;
  }
}

/**
 * Normalizes and validates Gemini request config per model family:
 * - Removes unsupported thinkingBudget and deprecated sampling params (temperature, topP, topK, candidateCount)
 *   for Gemini 4 and Gemini 3 models.
 * - Uses official ThinkingLevel enum for Gemini 4 and Gemini 3 models.
 * - Omits thinkingConfig on -lite models for fast TTFT and bounds heavy Flash models to avoid 77s+ stalls.
 */
function sanitizeModelConfig(model: string, rawConfig: any): Record<string, any> | undefined {
  const isGemini4 = /^gemini-4/i.test(model);
  const isGemini3Flash = /^gemini-3(?:\.\d+)?-flash(?:-preview)?$/i.test(model);
  const isGemini3 = /^gemini-3/i.test(model) || /^gemini-flash/i.test(model);
  const isLiteModel = /lite/i.test(model);

  if (!rawConfig || typeof rawConfig !== 'object') {
    if ((isGemini4 || isGemini3Flash) && !isLiteModel) {
      return { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } };
    }
    return undefined;
  }

  const cfg: Record<string, any> = { ...rawConfig };

  if (isGemini4 || isGemini3) {
    // Strip deprecated sampling params per Gemini 3/4 official guidelines
    delete cfg.temperature;
    delete cfg.topP;
    delete cfg.topK;
    delete cfg.candidateCount;
  }

  if (cfg.thinkingConfig && typeof cfg.thinkingConfig === 'object') {
    const tc = { ...cfg.thinkingConfig };
    delete tc.thinkingBudget;

    if (isLiteModel) {
      delete cfg.thinkingConfig;
    } else {
      const mapped = mapThinkingLevel(tc.thinkingLevel);
      if (mapped) {
        cfg.thinkingConfig = { thinkingLevel: mapped };
      } else if (isGemini4 || isGemini3Flash) {
        cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
      } else {
        delete cfg.thinkingConfig;
      }
    }
  } else if ((isGemini4 || isGemini3Flash) && !isLiteModel) {
    // Gemini 4 Hydrogen defaults to HIGH thinking if omitted; bound default to LOW for responsive TTFT unless explicitly requested
    cfg.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  }

  return Object.keys(cfg).length > 0 ? cfg : undefined;
}

function computeModelTimeoutMs(
  model: string,
  config: any,
  baseTimeoutMs: number,
  isPrimary: boolean
): number {
  const isReasoningModel = /^gemini-4/i.test(model);
  const hasTools = Boolean(config?.tools && Array.isArray(config.tools) && config.tools.length > 0);
  const level = String(config?.thinkingConfig?.thinkingLevel || '').toUpperCase();

  let timeoutMs = baseTimeoutMs;
  if (isPrimary && isReasoningModel) {
    timeoutMs = Math.max(timeoutMs, 35_000);
    if (level === 'MEDIUM') timeoutMs = Math.max(timeoutMs, 42_000);
    if (level === 'HIGH' || level === 'XHIGH') timeoutMs = Math.max(timeoutMs, 50_000);
  } else if (!isPrimary && isReasoningModel) {
    timeoutMs = Math.max(timeoutMs, 28_000);
  }
  if (hasTools) {
    timeoutMs += 8_000;
  }
  return timeoutMs;
}

async function runWithAbortableTimeout<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  timeoutMs: number,
  label: string,
  externalSignal?: AbortSignal
): Promise<T> {
  const controller = new AbortController();
  let timedOut = false;

  const makeTimeoutErr = () => {
    const err: any = new Error(`REQUEST_TIMEOUT: ${label} exceeded ${timeoutMs}ms timeout`);
    err.name = 'TimeoutError';
    err.code = 'TIMEOUT';
    err.errorCode = 'TIMEOUT';
    err.status = 504;
    return err;
  };

  const onExternalAbort = () => {
    try { controller.abort(externalSignal?.reason); } catch {}
  };

  if (externalSignal) {
    if (externalSignal.aborted) {
      const abortErr: any = new Error('Client disconnected');
      abortErr.name = 'AbortError';
      abortErr.errorCode = 'ABORTED';
      throw abortErr;
    }
    externalSignal.addEventListener('abort', onExternalAbort, { once: true });
  }

  let timer: NodeJS.Timeout | undefined;
  try {
    return await Promise.race([
      fn(controller.signal),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          timedOut = true;
          const timeoutErr = makeTimeoutErr();
          try { controller.abort(timeoutErr); } catch {}
          reject(timeoutErr);
        }, timeoutMs);
      })
    ]);
  } catch (err: any) {
    if (timedOut) {
      throw makeTimeoutErr();
    }
    throw err;
  } finally {
    if (timer) clearTimeout(timer);
    externalSignal?.removeEventListener('abort', onExternalAbort);
  }
}

interface ModelHealthEntry {
  consecutive503s: number;
  consecutiveTimeouts: number;
  cooldownUntil: number;
  lastErrorCode?: string;
  lastUpdatedAt: number;
}

const modelHealthMap = new Map<string, ModelHealthEntry>();

function isModelInCooldown(model: string): boolean {
  const entry = modelHealthMap.get(model);
  if (!entry) return false;
  if (Date.now() >= entry.cooldownUntil) {
    entry.cooldownUntil = 0;
    return false;
  }
  return true;
}

function markModelHealthy(model: string): void {
  modelHealthMap.set(model, {
    consecutive503s: 0,
    consecutiveTimeouts: 0,
    cooldownUntil: 0,
    lastUpdatedAt: Date.now()
  });
}

function markModelFailure(model: string, info: ParsedUpstreamError): void {
  const prev = modelHealthMap.get(model) || {
    consecutive503s: 0,
    consecutiveTimeouts: 0,
    cooldownUntil: 0,
    lastUpdatedAt: Date.now()
  };
  let cooldownMs = 0;
  let consecutive503s = prev.consecutive503s;
  let consecutiveTimeouts = prev.consecutiveTimeouts;

  if (info.errorCode === 'MODEL_NOT_FOUND') {
    consecutive503s = 0;
    consecutiveTimeouts = 0;
    cooldownMs = 10 * 60 * 1000;
  } else if (info.httpStatus === 429) {
    consecutive503s = 0;
    consecutiveTimeouts = 0;
    if (info.isZeroLimit) {
      cooldownMs = 10 * 60 * 1000;
    } else if (info.rateLimitKind === 'daily_rpd') {
      cooldownMs = Math.min(Math.max((info.retryAfterSeconds || 300) * 1000, 60_000), 10 * 60 * 1000);
    } else {
      cooldownMs = Math.min(Math.max((info.retryAfterSeconds || 25) * 1000, 15_000), 90_000);
    }
  } else if (info.httpStatus === 503) {
    consecutive503s += 1;
    consecutiveTimeouts = 0;
    const isPrimary = model === BBOX_MODELS.CHAT;
    if (isPrimary) {
      if (consecutive503s >= 2) cooldownMs = 45_000;
    } else {
      if (consecutive503s === 1) cooldownMs = 60_000;
      else if (consecutive503s === 2) cooldownMs = 120_000;
      else cooldownMs = 240_000;
    }
  } else if (info.errorCode === 'TIMEOUT') {
    consecutive503s = 0;
    consecutiveTimeouts += 1;
    // Immediately cool down stalled upstream models so subsequent calls route cleanly to healthy candidates
    cooldownMs = model === BBOX_MODELS.CHAT ? 60_000 : 5 * 60 * 1000;
  }

  modelHealthMap.set(model, {
    consecutive503s,
    consecutiveTimeouts,
    cooldownUntil: cooldownMs > 0 ? Date.now() + cooldownMs : prev.cooldownUntil,
    lastErrorCode: info.errorCode,
    lastUpdatedAt: Date.now()
  });
}

function buildTextCandidatePlan(requestedModel: string): {
  orderedModels: string[];
  primaryBypassedDueToCooldown: boolean;
} {
  const safeRequested = (requestedModel && !PAID_ONLY_MODELS.has(requestedModel))
    ? requestedModel
    : BBOX_MODELS.CHAT;

  const uniqueAll: string[] = [];
  const pushUnique = (m: string) => {
    if (m && !PAID_ONLY_MODELS.has(m) && !uniqueAll.includes(m)) {
      uniqueAll.push(m);
    }
  };

  pushUnique(safeRequested);
  pushUnique(BBOX_MODELS.CHAT);
  for (const fb of FREE_TEXT_FALLBACK_ORDER) {
    pushUnique(fb);
  }

  const healthy = uniqueAll.filter(m => !isModelInCooldown(m));
  const cooling = uniqueAll.filter(m => isModelInCooldown(m));
  const primaryBypassedDueToCooldown = isModelInCooldown(safeRequested) && healthy.length > 0;

  return {
    orderedModels: [...healthy, ...cooling],
    primaryBypassedDueToCooldown
  };
}

function shouldFallbackFromError(info: ParsedUpstreamError): boolean {
  // Never blindly retry client validation errors or authentication failures across fallbacks
  if (info.httpStatus === 400 || info.httpStatus === 401 || info.httpStatus === 403) {
    return false;
  }
  return (
    info.httpStatus === 503 ||
    info.httpStatus === 429 ||
    info.httpStatus === 404 ||
    info.errorCode === 'TIMEOUT' ||
    info.errorCode === 'RESPONSE_PARSE_ERROR' ||
    info.httpStatus >= 500
  );
}

async function executeTextGenerateWithFallback(params: {
  ai: GoogleGenAI;
  requestedModel: string;
  contents: any;
  config?: any;
  timeoutMs?: number;
  maxPrimary503Retries?: number;
}): Promise<{
  response: any;
  servedModel: string;
  fallbackUsed: boolean;
  fallbackReason?: string;
}> {
  const { orderedModels, primaryBypassedDueToCooldown } = buildTextCandidatePlan(params.requestedModel);
  const baseTimeoutMs = params.timeoutMs ?? 30_000;
  let lastError: any = null;
  let primaryError: any = null;
  let lastErrorReason: string | undefined = primaryBypassedDueToCooldown ? 'primary_cooldown' : undefined;

  for (let i = 0; i < orderedModels.length; i++) {
    const candidate = orderedModels[i];
    const isPrimaryCandidate = candidate === params.requestedModel;
    const max503Retries = isPrimaryCandidate && !isModelInCooldown(candidate)
      ? (params.maxPrimary503Retries ?? 1)
      : 0;

    let attempt = 0;
    while (true) {
      let effectiveConfig = sanitizeModelConfig(candidate, params.config);
      const candidateTimeoutMs = computeModelTimeoutMs(
        candidate,
        effectiveConfig,
        isPrimaryCandidate ? baseTimeoutMs : Math.min(baseTimeoutMs, 22_000),
        isPrimaryCandidate
      );
      try {
        const response = await runWithAbortableTimeout(
          (signal) =>
            params.ai.models.generateContent({
              model: candidate,
              contents: params.contents,
              config: { ...(effectiveConfig || {}), abortSignal: signal }
            }),
          candidateTimeoutMs,
          `generateContent(${candidate})`
        );
        markModelHealthy(candidate);
        const fallbackUsed = candidate !== params.requestedModel;
        return {
          response,
          servedModel: candidate,
          fallbackUsed,
          fallbackReason: fallbackUsed ? (lastErrorReason || 'fallback_selected') : undefined
        };
      } catch (err: any) {
        let info = parseUpstreamErrorInfo(err);

        // Research Search Grounding 429 graceful recovery on the same model first
        if (info.httpStatus === 429 && effectiveConfig?.tools) {
          const strippedConfig = { ...effectiveConfig };
          delete strippedConfig.tools;
          try {
            const response = await runWithAbortableTimeout(
              (signal) =>
                params.ai.models.generateContent({
                  model: candidate,
                  contents: params.contents,
                  config: { ...strippedConfig, abortSignal: signal }
                }),
              candidateTimeoutMs,
              `generateContent(${candidate}, no-tools)`
            );
            markModelHealthy(candidate);
            const fallbackUsed = candidate !== params.requestedModel;
            return {
              response,
              servedModel: candidate,
              fallbackUsed,
              fallbackReason: fallbackUsed ? (lastErrorReason || 'search_grounding_bypassed') : undefined
            };
          } catch (innerErr: any) {
            err = innerErr;
            info = parseUpstreamErrorInfo(innerErr);
          }
        }

        if (isPrimaryCandidate && !primaryError) {
          primaryError = err;
        }
        lastError = err;
        lastErrorReason = info.errorCode;

        if (info.httpStatus === 503 && attempt < max503Retries) {
          attempt++;
          markModelFailure(candidate, info);
          const backoffMs = 450 + Math.floor(Math.random() * 250);
          console.warn(`[B BOX Server] ${candidate} returned 503; quick backoff retry (${attempt}/${max503Retries}) in ${backoffMs}ms...`);
          await new Promise(resolve => setTimeout(resolve, backoffMs));
          continue;
        }

        markModelFailure(candidate, info);
        if (!shouldFallbackFromError(info)) {
          throw err;
        }
        console.info(`[B BOX Server] Candidate ${candidate} unavailable (${info.httpStatus} ${info.errorCode}); trying next Free Tier fallback...`);
        break;
      }
    }
  }

  throw primaryError || lastError || new Error('All Free Tier Gemini models failed');
}

async function withTransient503Retry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let attempt = 0;
  while (true) {
    try {
      return await fn();
    } catch (err: any) {
      const info = parseUpstreamErrorInfo(err);
      if (info.httpStatus !== 503 || attempt >= maxRetries) {
        throw err;
      }
      const backoffMs = 500 * Math.pow(2, attempt) + Math.floor(Math.random() * 200);
      attempt++;
      console.warn(`[B BOX Server] Upstream 503 transient unavailability; retrying (${attempt}/${maxRetries}) in ${backoffMs}ms...`);
      await new Promise(resolve => setTimeout(resolve, backoffMs));
    }
  }
}

let cachedCapabilities: { ts: number; data: any } | null = null;

// Helper to resolve Gemini API Key on the server
function getResolvedApiKey(): string {
  // Check process.env first
  if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim()) {
    return process.env.GEMINI_API_KEY.trim();
  }
  if (process.env.API_KEY && process.env.API_KEY.trim()) {
    return process.env.API_KEY.trim();
  }
  // Check development env file if present
  try {
    if (fs.existsSync('/app/.dev.env.json')) {
      const devEnv = JSON.parse(fs.readFileSync('/app/.dev.env.json', 'utf8'));
      const key = devEnv.GEMINI_API_KEY || devEnv.API_KEY;
      if (key && typeof key === 'string' && key.trim()) {
        return key.trim();
      }
    }
  } catch (e) {}

  return '';
}

// Create GoogleGenAI client with standard aistudio-build telemetry header
function getGenAIClient(): GoogleGenAI {
  const apiKey = getResolvedApiKey();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server. Please check the Settings > Secrets panel.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build'
      }
    }
  });
}

const app = express();
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

const httpServer = createServer(app);

// WebSocket server on /ws/live
const wss = new WebSocketServer({ noServer: true });

httpServer.on('upgrade', (request, socket, head) => {
  const { pathname } = new URL(request.url || '', `http://${request.headers.host || 'localhost'}`);
  if (pathname === '/ws/live' || pathname === '/live') {
    wss.handleUpgrade(request, socket, head, (ws) => {
      wss.emit('connection', ws, request);
    });
  } else {
    socket.destroy();
  }
});

// Gemini Live API WebSocket Bridge
wss.on('connection', async (clientWs: WebSocket) => {
  console.log('[B BOX Server] Client connected to Live WebSocket bridge');

  let session: any = null;
  let isClosed = false;

  try {
    const ai = getGenAIClient();

    session = await ai.live.connect({
      model: BBOX_MODELS.LIVE,
      callbacks: {
        onopen: () => {
          if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'open' }));
          }
        },
        onmessage: (message: LiveServerMessage) => {
          if (isClosed || clientWs.readyState !== WebSocket.OPEN) return;

          // Check interruption
          if (message.serverContent?.interrupted) {
            clientWs.send(JSON.stringify({ type: 'interrupted' }));
            return;
          }

          // Handle model turn parts (audio and optional text transcript)
          const parts = message.serverContent?.modelTurn?.parts;
          if (parts) {
            for (const part of parts) {
              if (part.inlineData?.data) {
                clientWs.send(JSON.stringify({
                  type: 'audio',
                  audio: part.inlineData.data
                }));
              }
              if (part.text) {
                clientWs.send(JSON.stringify({
                  type: 'transcription',
                  text: part.text,
                  isUser: false
                }));
              }
            }
          }

          // Handle user speech transcription if provided by the model
          const userTranscription = (message as any).serverContent?.inputAudioTranscription?.text;
          if (userTranscription) {
            clientWs.send(JSON.stringify({
              type: 'transcription',
              text: userTranscription,
              isUser: true
            }));
          }
        },
        onclose: () => {
          if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'close' }));
            clientWs.close();
          }
        },
        onerror: (err: any) => {
          console.error('[B BOX Server] Live session error:', err);
          if (!isClosed && clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({
              type: 'error',
              error: err?.message || 'Live session error'
            }));
          }
        }
      },
      config: {
        responseModalities: [Modality.AUDIO],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Puck' } }
        },
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        systemInstruction: {
          parts: [{
            text: `You are B BOX in real-time voice mode.
- Speak in a natural, friendly, conversational, and direct tone.
- Keep responses short, concise, and punchy.
- Do not use markdown lists or complex formatting.
- Identify yourself as B BOX when asked.`
          }]
        }
      }
    });

    clientWs.on('message', (data: Buffer | string) => {
      try {
        const payload = JSON.parse(data.toString());
        if (payload.type === 'audio' && payload.audio) {
          session.sendRealtimeInput({
            audio: {
              data: payload.audio,
              mimeType: 'audio/pcm;rate=16000'
            }
          });
        }
      } catch (err) {
        console.error('[B BOX Server] Error forwarding audio to Live API:', err);
      }
    });

    clientWs.on('close', () => {
      isClosed = true;
      if (session && typeof session.close === 'function') {
        try {
          session.close();
        } catch (e) {}
      }
    });

    clientWs.on('error', (err) => {
      console.warn('[B BOX Server] Client WebSocket error:', err);
      isClosed = true;
      if (session && typeof session.close === 'function') {
        try {
          session.close();
        } catch (e) {}
      }
    });

  } catch (err: any) {
    console.error('[B BOX Server] Failed to initialize Live session:', err);
    if (clientWs.readyState === WebSocket.OPEN) {
      clientWs.send(JSON.stringify({
        type: 'error',
        error: err?.message || 'Failed to initialize Live API session'
      }));
      clientWs.close();
    }
  }
});

// REST API Routes for Server-side Gemini calls

// 0. Verified Free-Tier Model & Capability Inspection Endpoint
app.get('/api/gemini/capabilities', async (req, res) => {
  const forceRefresh = req.query.refresh === '1';
  if (!forceRefresh && cachedCapabilities && Date.now() - cachedCapabilities.ts < 10 * 60 * 1000) {
    return res.json({
      ...cachedCapabilities.data,
      modelHealth: Object.fromEntries(
        Array.from(modelHealthMap.entries()).map(([m, h]) => [m, {
          consecutive503s: h.consecutive503s,
          inCooldown: Date.now() < h.cooldownUntil,
          cooldownRemainingSec: h.cooldownUntil > Date.now() ? Math.ceil((h.cooldownUntil - Date.now()) / 1000) : 0,
          lastErrorCode: h.lastErrorCode
        }])
      )
    });
  }

  try {
    const ai = getGenAIClient();
    const listedModels: Array<{ name: string; displayName?: string; supportedActions?: string[] }> = [];
    const pager = await runWithAbortableTimeout(
      (signal) => ai.models.list({ config: { abortSignal: signal } } as any),
      15000,
      'models.list'
    );
    for await (const m of pager as any) {
      const shortName = String(m.name || '').replace(/^models\//, '');
      listedModels.push({
        name: shortName,
        displayName: m.displayName,
        supportedActions: m.supportedActions || m.supportedGenerationMethods || []
      });
    }

    const freeTextModels = listedModels
      .map(m => m.name)
      .filter(name => !PAID_ONLY_MODELS.has(name) && /gemini/i.test(name) && !/image|nano-banana|tts|live|transcribe|embedding|decision/i.test(name));

    const imageModelCandidates = listedModels
      .map(m => m.name)
      .filter(name => /(image|imagen|nano-banana)/i.test(name));

    const nonPaidImageCandidates = imageModelCandidates.filter(name => !PAID_ONLY_MODELS.has(name));

    const data = {
      success: true,
      hasApiKey: true,
      configuredChatLiteModel: BBOX_MODELS.CHAT_LITE,
      configuredChatModel: BBOX_MODELS.CHAT,
      fallbackOrder: FREE_TEXT_FALLBACK_ORDER,
      configuredImageModel: BBOX_MODELS.IMAGE,
      totalListedModels: listedModels.length,
      listedModelNames: listedModels.map(m => m.name),
      freeTextModels,
      imageModelCandidates,
      nonPaidImageCandidates,
      checkedAt: Date.now()
    };

    cachedCapabilities = { ts: Date.now(), data };
    updateListedModelsCache(listedModels.map(m => m.name));
    return res.json(data);
  } catch (error: any) {
    const info = parseUpstreamErrorInfo(error);
    return res.status(info.httpStatus).json({
      success: false,
      error: info.rawMsg,
      errorCode: info.errorCode
    });
  }
});

// 1. Generate Content (Streaming & Non-Streaming)
app.post('/api/gemini/generate', async (req, res) => {
  const { model, contents, config, stream, isImageRequest } = req.body;
  const startedAt = Date.now();
  const hasImageModality =
    Array.isArray(config?.responseModalities) &&
    config.responseModalities.some((m: any) => String(m).toUpperCase() === 'IMAGE');
  const effectiveIsImageRequest = Boolean(isImageRequest) || hasImageModality;

  try {
    const ai = getGenAIClient();
    const requestedModel = typeof model === 'string' ? model.trim() : '';
    const defaultModel = effectiveIsImageRequest ? 'gemini-3.1-flash-lite-image' : BBOX_MODELS.CHAT;
    const targetModel = requestedModel || defaultModel;

    // Strict server-side Free-Only pre-dispatch check BEFORE calling Google API
    const domain = effectiveIsImageRequest ? 'image' : 'text';
    if (isPaidOnlyModel(targetModel) || PAID_ONLY_MODELS.has(targetModel)) {
      const paidGuard = assertFreeTierExecutionAllowed(domain, targetModel);
      const status = paidGuard.allowed ? 403 : paidGuard.httpStatus;
      const errMsg = paidGuard.allowed
        ? `Model "${targetModel}" is Paid-only and blocked in Free-Only mode.`
        : paidGuard.userMessage;
      const errCode = paidGuard.allowed ? 'FREE_ONLY_PAID_MODEL_BLOCKED' : paidGuard.errorCode;
      recordDomainExecution({
        domain,
        requestedModel: targetModel,
        success: false,
        userSummaryMessage: errMsg,
        error: {
          httpStatus: status,
          rawMsg: errMsg,
          isZeroLimit: false,
          errorCode: errCode
        }
      });
      return res.status(status).json({
        success: false,
        status,
        errorCode: errCode,
        requestedModel: targetModel,
        userMessage: errMsg,
        error: errMsg,
        diagnosticsHint: 'Settings → Studio Status'
      });
    }

    // Strictly isolated image generation pipeline (never borrows text fallback models)
    if (effectiveIsImageRequest) {
      const sanitizedConfig = config ? { ...config } : {};
      delete sanitizedConfig.responseMimeType;
      delete sanitizedConfig.responseSchema;
      const normalizedContents = Array.isArray(contents)
        ? (contents.length > 0 && contents[0] && ('parts' in contents[0] || 'role' in contents[0])
            ? contents
            : { parts: contents })
        : contents;

      const candidateImageModels = [
        targetModel,
        ...FREE_IMAGE_FALLBACK_ORDER.filter(m => m !== targetModel)
      ].filter(m => !isPaidOnlyModel(m) && !PAID_ONLY_MODELS.has(m));

      const allowedCandidates: string[] = [];
      let firstGuardRejection: ReturnType<typeof assertFreeTierExecutionAllowed> | null = null;
      for (const cand of candidateImageModels) {
        const guard = assertFreeTierExecutionAllowed('image', cand);
        if (guard.allowed) {
          allowedCandidates.push(cand);
        } else if (!firstGuardRejection) {
          firstGuardRejection = guard;
        }
      }

      if (allowedCandidates.length === 0) {
        const rej = firstGuardRejection && !firstGuardRejection.allowed
          ? firstGuardRejection
          : {
              allowed: false as const,
              httpStatus: 429,
              errorCode: 'QUOTA_ZERO_LIMIT',
              isZeroLimit: true,
              rateLimitKind: 'zero_limit',
              userMessage:
                'Image generation is currently unavailable on your Free-Tier Gemini API key because Google assigns limit: 0 to Gemini image models. Normal text chat still works.',
              technicalDetail: 'All listed non-paid image models are blocked by Free-Tier quota limits.',
              blockedModelId: targetModel
            };

        recordDomainExecution({
          domain: 'image',
          requestedModel: targetModel,
          success: false,
          userSummaryMessage: rej.userMessage,
          error: {
            httpStatus: rej.httpStatus,
            rawMsg: rej.technicalDetail,
            isZeroLimit: rej.isZeroLimit,
            rateLimitKind: rej.rateLimitKind,
            quotaMetric: rej.quotaMetric,
            quotaId: rej.quotaId,
            retryAfterSeconds: rej.retryAfterSeconds,
            errorCode: rej.errorCode
          }
        });

        return res.status(rej.httpStatus).json({
          success: false,
          status: rej.httpStatus,
          errorCode: rej.errorCode,
          rateLimitKind: rej.rateLimitKind,
          quotaMetric: rej.quotaMetric,
          quotaId: rej.quotaId,
          isZeroLimit: rej.isZeroLimit,
          retryAfterSeconds: rej.retryAfterSeconds,
          requestedModel: targetModel,
          userMessage: rej.userMessage,
          error: rej.userMessage,
          diagnosticsHint: 'Settings → Studio Status'
        });
      }

      let primaryImageErr: any = null;
      let lastImageErr: any = null;
      for (let idx = 0; idx < allowedCandidates.length; idx++) {
        const candidateImgModel = allowedCandidates[idx];
        try {
          let response: any;
          try {
            response = await withTransient503Retry(() =>
              runWithAbortableTimeout(
                (signal) =>
                  ai.models.generateContent({
                    model: candidateImgModel,
                    contents: normalizedContents,
                    config: { ...(Object.keys(sanitizedConfig).length > 0 ? sanitizedConfig : {}), abortSignal: signal }
                  }),
                38000,
                `imageGenerate(${candidateImgModel})`
              )
            , 1);
          } catch (primaryImgErr: any) {
            const pInfo = parseUpstreamErrorInfo(primaryImgErr);
            if (pInfo.httpStatus === 400 && sanitizedConfig.imageConfig) {
              const strippedImgCfg = { ...sanitizedConfig };
              delete strippedImgCfg.imageConfig;
              response = await runWithAbortableTimeout(
                (signal) =>
                  ai.models.generateContent({
                    model: candidateImgModel,
                    contents: normalizedContents,
                    config: { ...(Object.keys(strippedImgCfg).length > 0 ? strippedImgCfg : {}), abortSignal: signal }
                  }),
                38000,
                `imageGenerateNoCfg(${candidateImgModel})`
              );
            } else {
              throw primaryImgErr;
            }
          }

          let generatedImage = '';
          let mimeType = 'image/png';
          let text = '';

          const parts = response.candidates?.[0]?.content?.parts || [];
          for (const part of parts) {
            if (part.inlineData?.data) {
              generatedImage = part.inlineData.data;
              if (part.inlineData.mimeType) {
                mimeType = part.inlineData.mimeType;
              }
            } else if (part.text) {
              text += part.text;
            }
          }

          const decodedLen = generatedImage ? Buffer.from(generatedImage, 'base64').length : 0;
          if (!generatedImage || decodedLen < 64) {
            const emptyErr: any = new Error(
              text.trim()
                ? `Image model returned text without an image: ${text.trim().slice(0, 220)}`
                : `Model "${candidateImgModel}" completed without returning valid image bytes.`
            );
            emptyErr.errorCode = 'RESPONSE_PARSE_ERROR';
            emptyErr.status = 502;
            throw emptyErr;
          }

          recordModelProbeOutcome({
            modelId: candidateImgModel,
            domain: 'image',
            apiVersion: 'v1',
            success: true,
            verifiedBinaryBytes: true,
            note: 'Verified genuine image output bytes generated.'
          });
          recordDomainExecution({
            domain: 'image',
            requestedModel: targetModel,
            executionModel: candidateImgModel,
            success: true,
            userSummaryMessage: `Generated verified image via ${candidateImgModel}.`
          });

          return res.json({
            success: true,
            model: candidateImgModel,
            servedModel: candidateImgModel,
            fallbackUsed: candidateImgModel !== targetModel,
            text,
            generatedImage,
            mimeType,
            candidates: response.candidates
          });
        } catch (imgCandErr: any) {
          if (idx === 0) primaryImageErr = imgCandErr;
          lastImageErr = imgCandErr;
          const info = parseUpstreamErrorInfo(imgCandErr);
          recordModelProbeOutcome({
            modelId: candidateImgModel,
            domain: 'image',
            apiVersion: 'v1',
            success: false,
            error: info
          });
          if (info.httpStatus === 401 || info.httpStatus === 403) {
            throw imgCandErr;
          }
          if ((info.httpStatus === 400 || info.httpStatus === 404) && typeof (ai as any).interactions?.create === 'function') {
            try {
              const promptParts: string[] = [];
              const cParts = Array.isArray(normalizedContents?.parts)
                ? normalizedContents.parts
                : Array.isArray(normalizedContents)
                  ? normalizedContents
                  : [];
              for (const p of cParts) {
                if (typeof p?.text === 'string') promptParts.push(p.text);
              }
              const interactionPrompt = promptParts.join('\n') || (typeof contents === 'string' ? contents : 'Generate requested image');
              const interaction: any = await (ai as any).interactions.create({
                model: candidateImgModel,
                input: interactionPrompt,
                stream: false,
                response_format: { type: 'image' }
              });
              const outImg = interaction?.output_image || interaction?.outputs?.find((o: any) => o.type === 'image' && o.data);
              const outDecodedLen = outImg?.data ? Buffer.from(outImg.data, 'base64').length : 0;
              if (outImg?.data && outDecodedLen >= 64) {
                recordModelProbeOutcome({
                  modelId: candidateImgModel,
                  domain: 'image',
                  apiVersion: 'v1',
                  success: true,
                  verifiedBinaryBytes: true
                });
                recordDomainExecution({
                  domain: 'image',
                  requestedModel: targetModel,
                  executionModel: candidateImgModel,
                  success: true
                });
                return res.json({
                  success: true,
                  model: candidateImgModel,
                  servedModel: candidateImgModel,
                  fallbackUsed: candidateImgModel !== targetModel,
                  text: '',
                  generatedImage: outImg.data,
                  mimeType: outImg.mime_type || 'image/png'
                });
              }
            } catch (interErr: any) {
              const interInfo = parseUpstreamErrorInfo(interErr);
              recordModelProbeOutcome({
                modelId: candidateImgModel,
                domain: 'image',
                apiVersion: 'v1',
                success: false,
                error: interInfo
              });
            }
          }
        }
      }

      const finalImgErr = primaryImageErr || lastImageErr || new Error('All configured Free Tier image models failed.');
      const finalImgInfo = parseUpstreamErrorInfo(finalImgErr);
      recordDomainExecution({
        domain: 'image',
        requestedModel: targetModel,
        success: false,
        userSummaryMessage: finalImgInfo.isZeroLimit
          ? 'Image generation is currently unavailable on your Free-Tier Gemini API key because Google assigns limit: 0 to Gemini image models. Normal text chat still works.'
          : 'Image generation failed due to Free-Tier quota limits on this API key. Normal text chat still works.',
        error: finalImgInfo
      });
      throw finalImgErr;
    }

    // If client requested SSE streaming
    if (stream) {
      req.socket?.setNoDelay?.(true);
      req.socket?.setTimeout?.(0);
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.flushHeaders?.();
      res.write(': connected\n\n');
      (res as any).flush?.();

      let clientClosed = false;
      const clientDisconnectController = new AbortController();
      res.on('close', () => {
        if (!res.writableEnded) {
          clientClosed = true;
          try { clientDisconnectController.abort(new Error('Client disconnected')); } catch {}
        }
      });

      const keepAliveTimer = setInterval(() => {
        if (!clientClosed && !res.writableEnded) {
          try {
            res.write(': keepalive\n\n');
            (res as any).flush?.();
          } catch {}
        }
      }, 6000);

      try {
        const { orderedModels, primaryBypassedDueToCooldown } = buildTextCandidatePlan(targetModel);
        let activeIterator: AsyncIterator<any> | null = null;
        let firstOutputChunks: any[] = [];
        let servedModel = targetModel;
        let fallbackReason: string | undefined = primaryBypassedDueToCooldown ? 'primary_cooldown' : undefined;
        let lastStreamErr: any = null;

        const hasMeaningfulContent = (chunk: any): boolean => {
          if (typeof chunk?.text === 'string' && chunk.text.length > 0) return true;
          const links = chunk?.candidates?.[0]?.groundingMetadata?.groundingChunks?.filter((c: any) => c.web);
          return Boolean(links && links.length > 0);
        };

        // Try candidates until first actual output chunk arrives (skips silent thinking-only frames before committing SSE meta)
        for (let i = 0; i < orderedModels.length; i++) {
          if (clientClosed || res.writableEnded) break;
          const candidate = orderedModels[i];
          const isPrimaryCandidate = candidate === targetModel;
          const max503Retries = isPrimaryCandidate && !isModelInCooldown(candidate) ? 1 : 0;

          let attempt = 0;
          let candidateSuccess = false;
          while (!candidateSuccess && !clientClosed && !res.writableEnded) {
            let effectiveConfig = sanitizeModelConfig(candidate, config);
            const firstChunkTimeoutMs = computeModelTimeoutMs(
              candidate,
              effectiveConfig,
              isPrimaryCandidate ? 32_000 : 18_000,
              isPrimaryCandidate
            );
            let searchBypassed = false;
            try {
              while (true) {
                try {
                  const { iterator, bufferedChunks } = await runWithAbortableTimeout(
                    async (abortSignal) => {
                      const streamObj = await ai.models.generateContentStream({
                        model: candidate,
                        contents: contents,
                        config: { ...(effectiveConfig || {}), abortSignal }
                      });
                      const it = streamObj[Symbol.asyncIterator]();
                      const collected: any[] = [];

                      while (true) {
                        const step = await it.next();
                        if (step.done) break;
                        collected.push(step.value);
                        if (hasMeaningfulContent(step.value)) {
                          return { iterator: it, bufferedChunks: collected };
                        }
                      }

                      if (collected.length === 0) {
                        const emptyErr: any = new Error('RESPONSE_PARSE_ERROR: Upstream model completed stream with empty output');
                        emptyErr.errorCode = 'RESPONSE_PARSE_ERROR';
                        emptyErr.status = 502;
                        throw emptyErr;
                      }
                      return { iterator: it, bufferedChunks: collected };
                    },
                    firstChunkTimeoutMs,
                    `streamFirstToken(${candidate})`,
                    clientDisconnectController.signal
                  );

                  activeIterator = iterator;
                  firstOutputChunks = bufferedChunks;
                  servedModel = candidate;
                  markModelHealthy(candidate);
                  candidateSuccess = true;
                  break;
                } catch (innerErr: any) {
                  if (clientClosed) throw innerErr;
                  const innerInfo = parseUpstreamErrorInfo(innerErr);
                  if (!searchBypassed && innerInfo.httpStatus === 429 && effectiveConfig?.tools) {
                    searchBypassed = true;
                    const stripped = { ...effectiveConfig };
                    delete stripped.tools;
                    effectiveConfig = stripped;
                    console.warn(`[B BOX Server] ${candidate} hit search-grounding 429; retrying stream without web tools...`);
                    continue;
                  }
                  throw innerErr;
                }
              }
            } catch (err: any) {
              if (clientClosed) break;
              const info = parseUpstreamErrorInfo(err);
              lastStreamErr = err;
              fallbackReason = info.errorCode;

              if (info.httpStatus === 503 && attempt < max503Retries) {
                attempt++;
                markModelFailure(candidate, info);
                const backoffMs = 450 + Math.floor(Math.random() * 250);
                console.warn(`[B BOX Server] Stream ${candidate} returned 503; quick backoff retry (${attempt}/${max503Retries}) in ${backoffMs}ms...`);
                await new Promise(resolve => setTimeout(resolve, backoffMs));
                continue;
              }

              markModelFailure(candidate, info);
              if (!shouldFallbackFromError(info)) {
                throw err;
              }
              console.info(`[B BOX Server] Stream candidate ${candidate} unavailable (${info.httpStatus} ${info.errorCode}); trying next Free Tier fallback...`);
              break;
            }
          }

          if (candidateSuccess) break;
        }

        if (clientClosed || res.writableEnded) {
          return;
        }
        if (!activeIterator || firstOutputChunks.length === 0) {
          throw lastStreamErr || new Error('No Free Tier Gemini model produced a stream response');
        }

        const fallbackUsed = servedModel !== targetModel;
        const ttftMs = Date.now() - startedAt;
        res.write(`data: ${JSON.stringify({
          meta: {
            requestedModel: targetModel,
            servedModel,
            fallbackUsed,
            fallbackReason: fallbackUsed ? fallbackReason : undefined,
            ttftMs
          }
        })}\n\n`);
        (res as any).flush?.();

        const emitChunk = (chunk: any) => {
          const text = chunk?.text || '';
          const metadata = chunk?.candidates?.[0]?.groundingMetadata;
          const links = metadata?.groundingChunks
            ?.filter((c: any) => c.web)
            ?.map((c: any) => ({
              title: c.web.title || 'Source',
              uri: c.web.uri
            }));

          if (text || (links && links.length > 0)) {
            res.write(`data: ${JSON.stringify({ text, links })}\n\n`);
            (res as any).flush?.();
          }
        };

        for (const chunk of firstOutputChunks) {
          emitChunk(chunk);
        }

        while (!clientClosed && !res.writableEnded) {
          const nextStep = await runWithAbortableTimeout(
            () => activeIterator!.next(),
            32_000,
            `streamChunk(${servedModel})`,
            clientDisconnectController.signal
          );
          if (nextStep.done) break;
          emitChunk(nextStep.value);
        }

        if (!clientClosed && !res.writableEnded) {
          res.write('data: [DONE]\n\n');
          (res as any).flush?.();
        }
        if (!res.writableEnded) {
          res.end();
        }
      } finally {
        clearInterval(keepAliveTimer);
      }
      return;
    }

    // Direct non-streaming generation with controlled retry & Free Tier fallback
    const result = await executeTextGenerateWithFallback({
      ai,
      requestedModel: targetModel,
      contents,
      config,
      timeoutMs: 36_000,
      maxPrimary503Retries: 1
    });

    recordDomainExecution({
      domain: 'text',
      requestedModel: targetModel,
      executionModel: result.servedModel,
      success: true
    });

    const text = result.response.text || '';
    const metadata = result.response.candidates?.[0]?.groundingMetadata;
    const links = metadata?.groundingChunks
      ?.filter((c: any) => c.web)
      ?.map((c: any) => ({
        title: c.web.title || 'Source',
        uri: c.web.uri
      }));

    return res.json({
      success: true,
      model: result.servedModel,
      requestedModel: targetModel,
      servedModel: result.servedModel,
      fallbackUsed: result.fallbackUsed,
      fallbackReason: result.fallbackReason,
      latencyMs: Date.now() - startedAt,
      text,
      links,
      candidates: result.response.candidates
    });

  } catch (error: any) {
    const info = parseUpstreamErrorInfo(error);

    if (info.httpStatus === 429 || info.httpStatus === 503 || info.errorCode === 'TIMEOUT') {
      console.warn(`[B BOX Server] Upstream ${info.httpStatus} (${info.errorCode}, ${effectiveIsImageRequest ? 'image' : 'text'}):`, info.rawMsg.slice(0, 260));
    } else {
      console.error('[B BOX Server] Generate error:', sanitizeUpstreamMessage(error?.message || error));
    }

    const userMessage = effectiveIsImageRequest
      ? info.isZeroLimit
        ? 'Image generation is currently unavailable on your Free-Tier Gemini API key because Google assigns limit: 0 to Gemini image models. Normal text chat still works.'
        : info.errorCode === 'QUOTA_DAILY_EXHAUSTED'
          ? 'Daily Free-Tier image quota is exhausted for now. Normal text chat still works.'
          : info.rawMsg
      : info.rawMsg;

    if (!res.headersSent) {
      return res.status(info.httpStatus).json({
        success: false,
        status: info.httpStatus,
        errorCode: info.errorCode,
        rateLimitKind: info.rateLimitKind,
        quotaMetric: info.quotaMetric,
        quotaId: info.quotaId,
        isZeroLimit: info.isZeroLimit,
        retryAfterSeconds: info.retryAfterSeconds,
        userMessage,
        error: info.rawMsg,
        diagnosticsHint: 'Settings → Studio Status'
      });
    } else if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({
        error: info.rawMsg,
        userMessage,
        status: info.httpStatus,
        errorCode: info.errorCode,
        rateLimitKind: info.rateLimitKind,
        quotaMetric: info.quotaMetric,
        quotaId: info.quotaId,
        isZeroLimit: info.isZeroLimit,
        retryAfterSeconds: info.retryAfterSeconds
      })}\n\n`);
      res.write('data: [DONE]\n\n');
      return res.end();
    }
  }
});

// 2. Chat Title Generation (uses ultra-fast verified Free Tier Lite model with fallback)
app.post('/api/gemini/title', async (req, res) => {
  const { prompt } = req.body;
  try {
    const ai = getGenAIClient();
    const { response } = await executeTextGenerateWithFallback({
      ai,
      requestedModel: BBOX_MODELS.CHAT_LITE,
      contents: prompt,
      config: { maxOutputTokens: 30 },
      timeoutMs: 12_000,
      maxPrimary503Retries: 0
    });
    return res.json({
      success: true,
      title: response.text?.trim() || 'New Chat'
    });
  } catch (err: any) {
    const info = parseUpstreamErrorInfo(err);
    console.warn('[B BOX Server] Title generation error:', info.rawMsg);
    return res.status(info.httpStatus).json({
      success: false,
      errorCode: info.errorCode,
      error: info.rawMsg
    });
  }
});

// 3. Text-to-Speech
app.post('/api/gemini/tts', async (req, res) => {
  const { text } = req.body;
  if (!text) {
    return res.status(400).json({ success: false, errorCode: 'INVALID_REQUEST', error: 'Text is required for TTS' });
  }

  try {
    const ai = getGenAIClient();
    const response = await runWithAbortableTimeout(
      (signal) =>
        ai.models.generateContent({
          model: BBOX_MODELS.TTS,
          contents: [{ parts: [{ text }] }],
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Puck' }
              }
            },
            abortSignal: signal
          }
        }),
      20_000,
      'tts'
    );

    const base64Audio = response.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;
    if (!base64Audio) {
      throw new Error('Failed to generate speech audio');
    }

    return res.json({
      success: true,
      audio: base64Audio
    });
  } catch (err: any) {
    const info = parseUpstreamErrorInfo(err);
    console.error('[B BOX Server] TTS error:', info.rawMsg);
    return res.status(info.httpStatus).json({
      success: false,
      errorCode: info.errorCode,
      error: info.rawMsg
    });
  }
});

// 4. Background Suggestions
app.post('/api/gemini/suggestions', async (req, res) => {
  const { timeOfDay, season, currentFestivals } = req.body;

  const prompt = `Generate exactly 4 highly creative, unique, diverse, and ready-to-use task recommendations (suggestions) for B BOX AI's home screen.
Current Context:
- Time of Day: ${timeOfDay}
- Season: ${season}
- Active Festivals/Events: ${currentFestivals || 'None'}

Requirements:
- Ensure balanced diversity across ALL 4 slots:
  1. One mapped to SkillMode "GENERAL" (General Assistant task, isImage: false, isVideo: false)
  2. One mapped to SkillMode "CREATIVE" OR SkillMode "RESEARCH" (isImage: false, isVideo: false)
  3. One mapped to SkillMode "CODING" (Code Assistant, isImage: false, isVideo: false) OR SkillMode "GENERAL" with isImage: true (Image Creation task, isVideo: false)
  4. One mapped to SkillMode "GENERAL" with isVideo: true, isImage: false (Video Studio creation task — short cinematic video concept prompt)
- CRITICAL LENGTH REQUIREMENT: Every suggestion MUST have an extremely short 1 to 2 word label (MAXIMUM 2 words, NEVER 3 or more words!).
- Every suggestion must have a single appropriate emoji character as its "icon".
- Every suggestion must have a detailed, professionally-written "prompt" (2-3 sentences) that launches right away.
- Return JSON ONLY in this format:
[
  {
    "icon": "🎬",
    "label": "Create Video",
    "prompt": "Generate a dramatic golden-hour drone shot...",
    "mode": "GENERAL",
    "isImage": false,
    "isVideo": true
  }
]
Do not include any Markdown or formatting tags around the JSON. Return raw JSON array.`;

  try {
    const ai = getGenAIClient();
    const { response } = await executeTextGenerateWithFallback({
      ai,
      requestedModel: BBOX_MODELS.CHAT_LITE,
      contents: prompt,
      config: { responseMimeType: 'application/json' },
      timeoutMs: 16_000,
      maxPrimary503Retries: 1
    });

    let suggestions: any[] = [];
    try {
      suggestions = JSON.parse(response.text?.trim() || '[]');
    } catch {
      const parseErr: any = new Error('RESPONSE_PARSE_ERROR: Suggestions returned invalid JSON');
      parseErr.errorCode = 'RESPONSE_PARSE_ERROR';
      throw parseErr;
    }

    return res.json({
      success: true,
      suggestions: Array.isArray(suggestions) ? suggestions : []
    });
  } catch (err: any) {
    const info = parseUpstreamErrorInfo(err);
    console.warn('[B BOX Server] Suggestions error:', info.rawMsg);
    return res.status(info.httpStatus).json({
      success: false,
      errorCode: info.errorCode,
      error: info.rawMsg
    });
  }
});

// 5. Code Debugging & Repair
app.post('/api/gemini/fix-code', async (req, res) => {
  const { brokenCode, errorMessage, language = 'code' } = req.body;

  const systemInstruction = `You are an expert AI code debugger.
Your mission is to resolve bugs, syntax errors, and runtime exceptions with 100% precision.

RESPONSE FORMAT:
1. Explain what caused the error and what you fixed in 1-2 friendly, professional sentences (e.g. "I found an issue with [X] and fixed it. Here's what I changed...").
2. Provide the entire corrected, complete, and functional source code in a single standard Markdown code block with language identifier (\`\`\`<lang> ... \`\`\`).
Do NOT truncate or omit any code.`;

  const prompt = `LANGUAGE: ${language}
ERROR DETAILS:
${errorMessage}

BROKEN CODE TO FIX:
\`\`\`${language}
${brokenCode}
\`\`\`

Please diagnose the issue, explain the fix concisely, and return the complete corrected source code.`;

  try {
    const ai = getGenAIClient();
    const { response, servedModel, fallbackUsed } = await executeTextGenerateWithFallback({
      ai,
      requestedModel: BBOX_MODELS.CHAT,
      contents: prompt,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
      },
      timeoutMs: 36_000,
      maxPrimary503Retries: 1
    });

    const fullText = response.text || '';
    const codeMatch = fullText.match(/```(?:\w+)?\n([\s\S]*?)```/);
    const fixedCode = codeMatch ? codeMatch[1].trim() : brokenCode;
    const explanation = fullText.replace(/```(?:\w+)?\n[\s\S]*?```/g, '').trim() ||
      "I found an issue in the generated code and fixed it. The corrected code is ready.";

    return res.json({
      success: true,
      servedModel,
      fallbackUsed,
      fixedCode,
      explanation
    });
  } catch (err: any) {
    const info = parseUpstreamErrorInfo(err);
    console.error('[B BOX Server] Code fix error:', info.rawMsg);
    return res.status(info.httpStatus).json({
      success: false,
      status: info.httpStatus,
      errorCode: info.errorCode,
      error: info.rawMsg
    });
  }
});

// 6. Interactive Experience & 3D Simulation Specification Generation (Free Tier Only)
app.post('/api/gemini/interactive-spec', async (req, res) => {
  const { prompt, skillMode } = req.body || {};
  const isResearch = String(skillMode || '').toLowerCase().includes('research');

  const promptSystemInstruction = `You are the B BOX Interactive 3D Learning Architect.
Create a structured JSON specification for a real-time Three.js 3D interactive learning simulation.
PREFER type "3d_simulation" whenever the topic can be represented spatially in 3D (physics, mechanics, astronomy, biology, chemistry, circuits, motors, 3D geometry, engineering).

OUTPUT SCHEMA (VALID JSON ONLY):
{
  "type": "3d_simulation",
  "title": "Descriptive title",
  "subtitle": "Concise domain subtitle",
  "description": "1-2 sentences explaining what users can manipulate in 3D.",
  "scene3D": {
    "domain": "force_motion | solar_system | human_heart | molecule | pulley_machine | electric_motor | circuit_3d | geometry_3d | cell_3d | custom_primitives",
    "instructionHint": "1 short line telling the user how to drag/zoom/interact",
    "scientificNotice": "Optional short note if proportions/time-scales are simplified for learning",
    "depthMode": "${isResearch ? 'research' : 'general'}",
    "controls": [
      { "id": "speed", "label": "Speed / Scale", "kind": "slider", "min": 0.2, "max": 3, "step": 0.1, "defaultValue": 1, "unit": "x" }
    ],
    "initialParams": { "speed": 1 },
    "parts": [
      { "id": "part_id", "name": "Part Name", "category": "Role", "summary": "Clear explanation" }
    ],
    "customPrimitives": [
      { "id": "main", "shape": "sphere | box | cylinder | cone | torus | plane", "position": [0, 1.5, 0], "scale": [1, 1, 1], "color": "#3b82f6", "spinSpeed": 0.5 }
    ]
  },
  "formulas": [
    { "label": "Key Principle", "formula": "Equation", "explanation": "Short meaning" }
  ],
  "educationalTakeaways": ["Takeaway 1", "Takeaway 2", "Takeaway 3"],
  "summaryExplanation": "Structured Markdown summary of the concept."
}

SAFETY & PERFORMANCE RULES:
- Never include JavaScript code, HTML strings, or script tags.
- Use valid 6-digit hex colors (#rrggbb).
- Keep customPrimitives <= 24 objects with positions inside [-15, 15].`;

  try {
    const ai = getGenAIClient();
    const { response } = await executeTextGenerateWithFallback({
      ai,
      requestedModel: BBOX_MODELS.CHAT_LITE,
      contents: `Create an interactive 3D learning specification (${isResearch ? 'Research & Analysis depth' : 'General Assistant depth'}) for: "${String(prompt || '').slice(0, 600)}"`,
      config: {
        systemInstruction: promptSystemInstruction,
        responseMimeType: 'application/json'
      },
      timeoutMs: 20_000,
      maxPrimary503Retries: 0
    });

    const text = response.text?.trim() || '{}';
    let parsed: any;
    try {
      parsed = JSON.parse(text);
    } catch {
      const parseErr: any = new Error('RESPONSE_PARSE_ERROR: Interactive spec returned invalid JSON');
      parseErr.errorCode = 'RESPONSE_PARSE_ERROR';
      throw parseErr;
    }

    // Server-side structural guard for customPrimitives & molecule arrays
    if (parsed?.scene3D?.customPrimitives && Array.isArray(parsed.scene3D.customPrimitives)) {
      parsed.scene3D.customPrimitives = parsed.scene3D.customPrimitives.slice(0, 48);
    }
    if (parsed?.scene3D?.molecule?.atoms && Array.isArray(parsed.scene3D.molecule.atoms)) {
      parsed.scene3D.molecule.atoms = parsed.scene3D.molecule.atoms.slice(0, 64);
    }

    return res.json({
      success: true,
      spec: parsed
    });
  } catch (err: any) {
    const info = parseUpstreamErrorInfo(err);
    console.warn('[B BOX Server] Interactive spec error:', info.rawMsg);
    return res.status(info.httpStatus).json({
      success: false,
      errorCode: info.errorCode,
      error: info.rawMsg
    });
  }
});

// 7. Memory Extraction (lightweight verified Free Tier Lite model)
app.post('/api/gemini/memory', async (req, res) => {
  const { userInput } = req.body;

  try {
    const ai = getGenAIClient();
    const { response } = await executeTextGenerateWithFallback({
      ai,
      requestedModel: BBOX_MODELS.CHAT_LITE,
      contents: `Analyze this user message and extract important facts or preferences. 
Only extract things worth remembering for future chats (name, location, habits, likes, dislikes).
Ignore temporary questions or one-off tasks.
Return JSON ONLY in this format: {"facts": ["fact1", "fact2"], "preferences": ["pref1"]}.
If nothing important found, return empty arrays.
User message: "${userInput}"`,
      config: {
        responseMimeType: 'application/json'
      },
      timeoutMs: 12_000,
      maxPrimary503Retries: 0
    });

    const data = JSON.parse(response.text || '{}');
    return res.json({
      success: true,
      facts: data.facts || [],
      preferences: data.preferences || []
    });
  } catch {
    return res.json({
      success: true,
      facts: [],
      preferences: []
    });
  }
});

// 8. Image Models Metadata Endpoint (reflects live Free-Tier guard & verified audit status)
app.get('/api/gemini/image-models', (_req, res) => {
  const resolveImageBadge = (id: string) => {
    if (isPaidOnlyModel(id)) return 'PAID';
    const rec = getModelAuditRecord(id);
    if (!rec) return 'UNVERIFIED';
    if (rec.tierClassification === 'free_verified') return 'FREE TIER';
    if (rec.tierClassification === 'zero_limit') return 'LIMIT: 0 (FREE)';
    if (rec.tierClassification === 'free_exhausted') return 'EXHAUSTED';
    return 'UNAVAILABLE';
  };

  const rawList = [
    {
      id: 'gemini-3.1-flash-lite-image',
      name: 'Gemini 3.1 Flash Lite Image',
      supportedAspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4'],
      isDefault: true
    },
    {
      id: 'gemini-nano-banana-2.1',
      name: 'Nano Banana 2.1',
      supportedAspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4']
    },
    {
      id: 'gemini-2.5-flash-image',
      name: 'Gemini 2.5 Flash Image',
      supportedAspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4']
    },
    {
      id: 'gemini-3.1-flash-image',
      name: 'Gemini 3.1 Flash Image',
      supportedAspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4']
    },
    {
      id: 'gemini-3-pro-image',
      name: 'Gemini 3 Pro Image',
      supportedAspectRatios: ['16:9', '9:16', '1:1', '4:3', '3:4']
    }
  ];

  const models = rawList.map(m => {
    const rec = getModelAuditRecord(m.id);
    const badge = resolveImageBadge(m.id);
    return {
      ...m,
      accessBadge: badge,
      isVerifiedRunnable: rec?.tierClassification === 'free_verified',
      description: rec?.note || 'Listed in active key catalog.'
    };
  });

  const firstWorking = models.find(m => m.isVerifiedRunnable);
  res.json({
    success: true,
    defaultModel: firstWorking?.id || 'gemini-3.1-flash-lite-image',
    models
  });
});

// 8b. Studio Status & Protected Manual Quota Re-Check Endpoints (Zero automatic background probes)
app.get('/api/studio/status', (_req, res) => {
  return res.json({
    success: true,
    ...getStudioStatusSnapshot()
  });
});

app.post('/api/studio/recheck', async (_req, res) => {
  try {
    const ai = getGenAIClient();
    const result = await runProtectedManualRecheck({
      ai,
      v1betaAi: null,
      parseError: parseUpstreamErrorInfo
    });
    return res.json(result);
  } catch (err: any) {
    const info = parseUpstreamErrorInfo(err);
    return res.status(info.httpStatus).json({
      success: false,
      errorCode: info.errorCode,
      userMessage: info.rawMsg,
      error: info.rawMsg
    });
  }
});

// 9. Video Studio API Routes (Models, Probe, Media Upload/Serve, Jobs, Composition, AI Video Assistant)
app.get('/api/video/models', async (req, res) => {
  try {
    let ai: GoogleGenAI | null = null;
    try { ai = getGenAIClient(); } catch {}
    const forceRefresh = req.query.refresh === '1';
    const catalog = await getVideoModelCatalog(ai, forceRefresh);
    return res.json({ success: true, ...catalog });
  } catch (err: any) {
    const info = parseUpstreamErrorInfo(err);
    return res.status(info.httpStatus).json({ success: false, error: info.rawMsg, errorCode: info.errorCode });
  }
});

app.post('/api/video/probe', async (_req, res) => {
  try {
    const ai = getGenAIClient();
    const apiKey = getResolvedApiKey();
    const v1betaAi = apiKey
      ? new GoogleGenAI({
          apiKey,
          apiVersion: 'v1beta',
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
        })
      : null;
    const results = await runLiveVideoEndpointProbe(ai, v1betaAi);
    const catalog = await getVideoModelCatalog(ai, false);
    return res.json({ success: true, probeResults: results, catalog });
  } catch (err: any) {
    const info = parseUpstreamErrorInfo(err);
    return res.status(info.httpStatus).json({ success: false, error: info.rawMsg, errorCode: info.errorCode });
  }
});

app.post('/api/video/assets/validate', (req, res) => {
  const { fileName, mimeType, sizeBytes } = req.body || {};
  const check = validateUploadMetadata({
    fileName: String(fileName || ''),
    mimeType: String(mimeType || ''),
    sizeBytes: Number(sizeBytes || 0)
  });
  return res.status(check.valid ? 200 : 400).json({ success: check.valid, ...check });
});

app.post('/api/video/upload', (req, res) => {
  try {
    const { fileName, mimeType, base64Data, role } = req.body || {};
    if (!fileName || !base64Data) {
      return res.status(400).json({ success: false, error: 'fileName and base64Data are required.' });
    }
    const stored = storeUploadedAsset({
      fileName: String(fileName),
      mimeType: String(mimeType || 'application/octet-stream'),
      base64Data: String(base64Data),
      role
    });
    return res.json({ success: true, asset: stored.asset });
  } catch (err: any) {
    return res.status(err?.status || 400).json({ success: false, error: err?.message || 'Upload validation failed.' });
  }
});

app.get('/api/video/media/:mediaId', (req, res) => {
  const entry = getStoredMediaEntry(String(req.params.mediaId || ''));
  if (!entry) {
    return res.status(404).json({ success: false, error: 'Media asset not found.' });
  }

  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, max-age=3600');
  if (entry.isSandboxedDocument || entry.kind === 'html' || entry.kind === 'pdf') {
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  }

  const stat = fs.statSync(entry.filePath);
  const range = req.headers.range;
  if (range && (entry.kind === 'video' || entry.kind === 'audio')) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': entry.mimeType
    });
    fs.createReadStream(entry.filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Length': stat.size,
    'Content-Type': entry.mimeType
  });
  fs.createReadStream(entry.filePath).pipe(res);
});

app.post('/api/video/jobs', (req, res) => {
  try {
    const {
      projectId,
      cardId,
      prompt,
      mode = 'text_to_video',
      modelId = 'gemini-omni-flash-preview',
      providerId = 'google-gemini',
      selectedModelId,
      selectedProviderId,
      aspectRatio = '16:9',
      resolution = '1080p',
      targetResolution,
      requestedDurationSec = 60,
      assets = [],
      scenePlans,
      motionCue,
      keyframeConfig,
      audioMediaUrl
    } = req.body || {};

    if (!prompt || !String(prompt).trim()) {
      return res.status(400).json({
        success: false,
        errorCode: 'INVALID_REQUEST',
        userMessage: 'A descriptive video prompt is required.',
        error: 'A descriptive video prompt is required.'
      });
    }

    const requestedVideoModel = String(selectedModelId || modelId || 'gemini-omni-flash-preview').trim();
    const videoGuard = assertFreeTierExecutionAllowed('video', requestedVideoModel);
    if (!videoGuard.allowed) {
      recordDomainExecution({
        domain: 'video',
        requestedModel: requestedVideoModel,
        success: false,
        userSummaryMessage: videoGuard.userMessage,
        error: {
          httpStatus: videoGuard.httpStatus,
          rawMsg: videoGuard.technicalDetail,
          isZeroLimit: videoGuard.isZeroLimit,
          rateLimitKind: videoGuard.rateLimitKind,
          retryAfterSeconds: videoGuard.retryAfterSeconds,
          errorCode: videoGuard.errorCode
        }
      });
      return res.status(videoGuard.httpStatus).json({
        success: false,
        status: videoGuard.httpStatus,
        errorCode: videoGuard.errorCode,
        isZeroLimit: videoGuard.isZeroLimit,
        retryAfterSeconds: videoGuard.retryAfterSeconds,
        requestedModel: requestedVideoModel,
        userMessage: videoGuard.userMessage,
        error: videoGuard.userMessage,
        diagnosticsHint: 'Settings → Studio Status'
      });
    }

    const job = createVideoJob({
      projectId: String(projectId || 'default'),
      cardId: String(cardId || `card-${Date.now()}`),
      prompt: String(prompt).trim(),
      mode,
      modelId: String(modelId),
      providerId,
      selectedModelId: selectedModelId ? String(selectedModelId) : undefined,
      selectedProviderId,
      aspectRatio,
      resolution,
      targetResolution: targetResolution || resolution,
      requestedDurationSec: Number(requestedDurationSec || 5),
      assets: Array.isArray(assets) ? assets : [],
      scenePlans: Array.isArray(scenePlans) ? scenePlans : undefined,
      motionCue: motionCue ? String(motionCue) : undefined,
      keyframeConfig: keyframeConfig && typeof keyframeConfig === 'object' ? keyframeConfig : undefined,
      audioMediaUrl: audioMediaUrl ? String(audioMediaUrl) : undefined,
      getAiClient: () => {
        try { return getGenAIClient(); } catch { return null; }
      },
      getV1BetaAiClient: () => {
        try {
          const apiKey = getResolvedApiKey();
          if (!apiKey) return null;
          return new GoogleGenAI({
            apiKey,
            apiVersion: 'v1beta',
            httpOptions: { headers: { 'User-Agent': 'aistudio-build' } }
          });
        } catch {
          return null;
        }
      },
      parseError: (e) => parseUpstreamErrorInfo(e)
    });

    return res.status(201).json({ success: true, job });
  } catch (err: any) {
    const info = parseUpstreamErrorInfo(err);
    return res.status(info.httpStatus).json({ success: false, error: info.rawMsg, errorCode: info.errorCode });
  }
});

app.get('/api/video/jobs', (req, res) => {
  const projectId = req.query.projectId ? String(req.query.projectId) : undefined;
  return res.json({ success: true, jobs: listProjectVideoJobs(projectId) });
});

app.get('/api/video/jobs/:jobId', (req, res) => {
  const job = getVideoJob(String(req.params.jobId || ''));
  if (!job) {
    return res.status(404).json({ success: false, error: 'Video job not found.' });
  }
  return res.json({ success: true, job });
});

app.post('/api/video/jobs/:jobId/cancel', (req, res) => {
  const job = cancelVideoJob(String(req.params.jobId || ''));
  if (!job) {
    return res.status(404).json({ success: false, error: 'Video job not found.' });
  }
  return res.json({ success: true, job });
});

app.post('/api/video/jobs/:jobId/clips/:clipId/retry', (req, res) => {
  const job = retryVideoClip(String(req.params.jobId || ''), String(req.params.clipId || ''));
  if (!job) {
    return res.status(404).json({ success: false, error: 'Video job or clip not found.' });
  }
  return res.json({ success: true, job });
});

app.post('/api/video/compose', async (req, res) => {
  try {
    const {
      clipMediaUrls,
      clips,
      aspectRatio = '16:9',
      targetResolution = '1080p',
      transition = 'none',
      audioMediaUrl
    } = req.body || {};

    const hasClips = (Array.isArray(clips) && clips.length > 0) || (Array.isArray(clipMediaUrls) && clipMediaUrls.length > 0);
    if (!hasClips) {
      return res.status(400).json({ success: false, error: 'At least one completed clip URL is required to compose video.' });
    }
    const result = await composeMultiClipVideo({
      clipMediaUrls,
      clips,
      aspectRatio,
      targetResolution,
      transition,
      audioMediaUrl
    });
    return res.json({ success: true, ...result });
  } catch (err: any) {
    return res.status(400).json({ success: false, error: err?.message || 'Video composition failed.' });
  }
});

app.post('/api/video/assistant', async (req, res) => {
  const {
    message,
    projectPrompt = '',
    modelId = 'gemini-omni-flash-preview',
    aspectRatio = '16:9',
    targetDurationSec = 60,
    resolution = '1080p',
    maxClipDurationSec = 15,
    assets = [],
    activeSkillIds = [],
    tabTitle = 'Chat 1',
    canvasCardsSummary = [],
    conversationHistory = []
  } = req.body || {};

  if (!message || !String(message).trim()) {
    return res.status(400).json({ success: false, error: 'Message is required.' });
  }

  try {
    const ai = getGenAIClient();
    const assetSummary = Array.isArray(assets) && assets.length > 0
      ? assets.map((a: any, i: number) => `${i + 1}. [${a.id}] ${a.name} (${a.kind}, role=${a.role})${a.extractedText ? ` excerpt: ${String(a.extractedText).slice(0, 300)}` : ''}`).join('\n')
      : 'None attached.';

    const cardsSummary = Array.isArray(canvasCardsSummary) && canvasCardsSummary.length > 0
      ? canvasCardsSummary.map((c: any) => `- id=${c.id}, kind=${c.kind}, title="${c.title}", status=${c.status}, pos=(${c.x},${c.y})`).join('\n')
      : 'No cards on canvas yet.';

    const skillsText = Array.isArray(activeSkillIds) && activeSkillIds.length > 0
      ? activeSkillIds.join(', ')
      : 'None active';

    const historyText = Array.isArray(conversationHistory) && conversationHistory.length > 0
      ? conversationHistory.slice(-6).map((m: any) => `${m.role === 'user' ? 'User' : 'Director AI'}: ${String(m.content || '').slice(0, 400)}`).join('\n')
      : '';

    const systemInstruction = `You are the B-Box AI Video Studio Director, Producer & Workspace Controller.
You assist the user with creative direction, camera choreography, scene storyboards, AND safe workspace actions.

CONTEXT:
- Active Chat Tab: ${tabTitle}
- Active Video Skills: ${skillsText}
- Selected Model: ${modelId} (single-clip ceiling: ${maxClipDurationSec}s, aspect: ${aspectRatio}, quality: ${resolution}, targetDuration: ${targetDurationSec}s)

CRITICAL HONESTY & WORKSPACE CONTROL RULES:
1. Format "reply" in clean, expressive, engaging Markdown (headings, bold blue highlights, bullet lists, emoji cues where helpful). NEVER leave broken/unclosed ** or raw underscores.
2. When targetDurationSec (${targetDurationSec}s) exceeds ${maxClipDurationSec}s (up to 600s / 10m), explain transparently that longer videos are synthesized as sequential ${Math.min(maxClipDurationSec, 10)}s clips and stitched via FFmpeg, and NEVER pretend a single model call produces 10 minutes natively.
3. WORKSPACE ACTIONS: When the user explicitly asks to change workspace settings or canvas cards (e.g., aspect ratio, quality/resolution, duration, select model, resize/move chat panel, zoom canvas, add keyframe/motion/script/note/scene card, regenerate clip, open fullscreen, or delete a card), populate "workspaceActions" with valid action objects:
   Allowed types:
   - "set_aspect_ratio": { "aspectRatio": "16:9" | "9:16" | "1:1" | "4:3" | "3:4" }
   - "set_quality": { "resolution": "120p" | "360p" | "420p" | "480p" | "720p" | "1080p" | "4k" | "6k" | "8k" }
   - "set_duration": { "durationSec": 5 | 8 | 10 | 15 | 30 | 60 | 180 | 300 | 600 }
   - "select_model": { "modelId": string }
   - "resize_panel": { "width": number, "height": number }
   - "move_panel": { "x": number, "y": number }
   - "zoom_canvas": { "zoom": number } (between 0.4 and 2.0)
   - "create_scene": { "title": string, "prompt": string, "durationSec": number }
   - "add_keyframe": { "title": string, "framePosition": "start" | "middle" | "end", "motionState": string }
   - "add_motion": { "cameraMovement": string, "subjectMovement": string, "direction": string, "speed": "slow" | "medium" | "fast", "description": string }
   - "add_script": { "title": string, "scriptText": string }
   - "add_production_note": { "title": string, "noteText": string }
   - "regenerate_clip": { "cardId": string }
   - "open_fullscreen": { "cardId": string }
   - "delete_card": { "cardId": string } -> ALWAYS set "requiresConfirmation": true and provide "confirmationLabel": "Confirm Delete <title>".
   Never emit empty or guessed IDs; match cardId from Canvas Cards above when referencing an existing card. If no workspace action was requested, return "workspaceActions": [].
4. When the user asks to plan, storyboard, improve prompts, or create multi-scene / long videos, populate "scenePlan". Otherwise set "scenePlan" to null.

Return VALID JSON matching this schema ONLY:
{
  "reply": "Markdown formatted director response...",
  "improvedPrompt": "Polished ready-to-generate prompt or null",
  "workspaceActions": [
    {
      "type": "set_quality",
      "params": { "resolution": "1080p" },
      "requiresConfirmation": false
    }
  ],
  "scenePlan": null
}`;

    const fullUserPrompt = `Project Concept: "${projectPrompt}"
Target Duration: ${targetDurationSec}s | Aspect: ${aspectRatio} | Resolution: ${resolution}
Canvas Cards:\n${cardsSummary}
Uploaded Assets:\n${assetSummary}
${historyText ? `\nRecent Conversation:\n${historyText}\n` : ''}
User Request: ${String(message).slice(0, 2200)}`;

    const { response, servedModel } = await executeTextGenerateWithFallback({
      ai,
      requestedModel: BBOX_MODELS.CHAT,
      contents: fullUserPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }
      },
      timeoutMs: 28_000,
      maxPrimary503Retries: 1
    });

    const raw = response.text?.trim() || '{}';
    let parsed: any = {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = { reply: raw, scenePlan: null, workspaceActions: [] };
    }

    const ALLOWED_ACTION_TYPES = new Set([
      'resize_panel', 'move_panel', 'move_card', 'resize_card', 'zoom_canvas', 'pan_canvas',
      'set_aspect_ratio', 'set_quality', 'set_duration', 'select_model', 'create_scene',
      'add_keyframe', 'add_motion', 'add_script', 'add_production_note', 'delete_card',
      'regenerate_clip', 'open_fullscreen'
    ]);

    const normalizedActions = Array.isArray(parsed.workspaceActions)
      ? parsed.workspaceActions
          .filter((a: any) => a && ALLOWED_ACTION_TYPES.has(String(a.type)))
          .map((a: any) => {
            const { type, requiresConfirmation, confirmationLabel, params, ...rest } = a;
            const mergedParams = {
              ...rest,
              ...(params && typeof params === 'object' ? params : {})
            };
            return {
              type: String(type),
              params: mergedParams,
              requiresConfirmation: type === 'delete_card' ? true : Boolean(requiresConfirmation),
              confirmationLabel: confirmationLabel ? String(confirmationLabel) : undefined
            };
          })
      : [];

    const normalizedScenePlan = parsed.scenePlan && Array.isArray(parsed.scenePlan.scenes)
      ? {
          ...parsed.scenePlan,
          scenes: parsed.scenePlan.scenes.map((sc: any, idx: number) => ({
            sceneNumber: Number(sc?.sceneNumber || idx + 1),
            title: String(sc?.title || `Scene ${idx + 1}`),
            durationSec: Number(sc?.durationSec || 5),
            visualPrompt: String(sc?.visualPrompt || sc?.prompt || sc?.description || sc?.title || parsed.improvedPrompt || projectPrompt || 'Cinematic animated scene'),
            cameraMovement: String(sc?.cameraMovement || 'Smooth cinematic camera motion'),
            lightingAndMood: String(sc?.lightingAndMood || 'Natural atmospheric lighting'),
            continuityNotes: String(sc?.continuityNotes || ''),
            referenceAssetIds: Array.isArray(sc?.referenceAssetIds) ? sc.referenceAssetIds : undefined
          })),
          improvedPrompt: String(
            parsed.scenePlan.improvedPrompt ||
            parsed.improvedPrompt ||
            parsed.scenePlan.scenes?.[0]?.visualPrompt ||
            parsed.scenePlan.scenes?.[0]?.prompt ||
            projectPrompt ||
            'Cinematic animated scene'
          )
        }
      : parsed.scenePlan || undefined;

    return res.json({
      success: true,
      servedModel,
      reply: parsed.reply || 'Updated your production plan.',
      improvedPrompt: parsed.improvedPrompt || normalizedScenePlan?.improvedPrompt || undefined,
      scenePlan: normalizedScenePlan,
      workspaceActions: normalizedActions
    });
  } catch (err: any) {
    const info = parseUpstreamErrorInfo(err);
    return res.status(info.httpStatus).json({ success: false, error: info.rawMsg, errorCode: info.errorCode });
  }
});

// Fast startup healthcheck
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok' });
});

// Mount Vite in development or serve static build in production
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;

  if (!isProduction) {
    let viteMiddleware: any = null;
    const viteReadyPromise = import('vite').then(({ createServer: createViteServer }) =>
      createViteServer({
        server: { middlewareMode: true, hmr: false, ws: false },
        appType: 'spa'
      })
    ).then((vite) => {
      viteMiddleware = vite.middlewares;
      return vite.middlewares;
    });

    app.use((req, res, next) => {
      if (viteMiddleware) {
        return viteMiddleware(req, res, next);
      }
      viteReadyPromise
        .then((mw) => mw(req, res, next))
        .catch(next);
    });

    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`[B BOX Server] Running on http://0.0.0.0:${PORT} (development)`);
    });

    await viteReadyPromise;
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });

    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`[B BOX Server] Running on http://0.0.0.0:${PORT} (production)`);
    });
  }
}

startServer().catch(err => {
  console.error('[B BOX Server] Startup failure:', err);
  process.exit(1);
});
