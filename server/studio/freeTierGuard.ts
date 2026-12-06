import type { GoogleGenAI } from '@google/genai';

export type StudioDomain = 'text' | 'image' | 'video';

export type ModelTierClassification =
  | 'free_verified'
  | 'free_exhausted'
  | 'zero_limit'
  | 'paid_only'
  | 'unlisted'
  | 'unknown';

export interface ParsedErrorSummary {
  httpStatus: number;
  rawMsg: string;
  isZeroLimit: boolean;
  rateLimitKind?: string;
  quotaMetric?: string;
  quotaId?: string;
  retryAfterSeconds?: number;
  errorCode: string;
}

export interface ModelAuditRecord {
  modelId: string;
  domain: StudioDomain;
  apiVersion: 'v1' | 'v1beta';
  tierClassification: ModelTierClassification;
  lastHttpStatus?: number;
  lastErrorCode?: string;
  quotaMetric?: string;
  quotaId?: string;
  cooldownUntil: number;
  retryAfterSeconds?: number;
  lastProbedAt?: number;
  verifiedBinaryBytes?: boolean;
  note: string;
}

export interface DomainStatusRecord {
  domain: StudioDomain;
  label: string;
  status: 'available' | 'daily_exhausted' | 'blocked_zero_limit' | 'unavailable';
  configuredModel: string;
  lastRequestedModel?: string;
  lastExecutionModel?: string;
  userSummaryMessage: string;
  technicalErrorCode?: string;
  lastHttpStatus?: number;
  cooldownUntil: number;
  retryAfterSeconds?: number;
  checkedAt: number;
}

export interface FreeTierGuardRejection {
  allowed: false;
  httpStatus: number;
  errorCode: string;
  isZeroLimit: boolean;
  rateLimitKind?: string;
  quotaMetric?: string;
  quotaId?: string;
  retryAfterSeconds?: number;
  userMessage: string;
  technicalDetail: string;
  blockedModelId: string;
}

export interface FreeTierGuardAllowance {
  allowed: true;
  httpStatus?: number;
  errorCode?: string;
  isZeroLimit?: boolean;
  rateLimitKind?: string;
  quotaMetric?: string;
  quotaId?: string;
  retryAfterSeconds?: number;
  userMessage?: string;
  technicalDetail?: string;
  blockedModelId?: string;
}

export type FreeTierGuardResult = FreeTierGuardAllowance | FreeTierGuardRejection;

export interface ManualRecheckModelOutcome {
  modelId: string;
  domain: StudioDomain;
  action: 'probed' | 'skipped_cooldown' | 'skipped_paid' | 'skipped_unlisted';
  tierClassification: ModelTierClassification;
  httpStatus?: number;
  errorCode?: string;
  verifiedBinaryBytes?: boolean;
  remainingCooldownSec: number;
  note: string;
}

export interface ManualRecheckResponse {
  success: boolean;
  alreadyInFlight?: boolean;
  checkedAt: number;
  warningAcknowledged: true;
  listedModelsCount: number;
  outcomes: ManualRecheckModelOutcome[];
  snapshot: ReturnType<typeof getStudioStatusSnapshot>;
}

const PAID_ONLY_MODEL_IDS = new Set<string>([
  'gemini-4-carbon',
  'gemini-4-neon',
  'gemini-4-argon',
  'gemini-3-pro-image',
  'gemini-omni-1.2-flash',
  'genie-4',
  'lyria-3-clip-preview',
  'lyria-3-pro-preview',
  'veo-3.1-generate-preview',
  'veo-3.1-fast-generate-preview',
  'veo-3.0-generate-001',
  'veo-2.0-generate-001'
]);

const KNOWN_THIRD_PARTY_VIDEO_PREFIXES = [
  'kling-',
  'seedance-',
  'luma-',
  'wan-',
  'minimax-',
  'pixverse-',
  'higgsfield-'
];

const ZERO_LIMIT_COOLDOWN_MS = 10 * 60 * 1000;
const DAILY_RPD_MIN_COOLDOWN_MS = 2 * 60 * 1000;
const DAILY_RPD_MAX_COOLDOWN_MS = 15 * 60 * 1000;
const MANUAL_RECHECK_MIN_GAP_MS = 10 * 1000;

const modelLedger = new Map<string, ModelAuditRecord>();
const domainLedger = new Map<StudioDomain, DomainStatusRecord>();

let recheckInFlight = false;
let lastManualRecheckAt = 0;
let lastListedModels: string[] = [];

function seedInitialAuditState() {
  const now = Date.now();

  const initialModels: ModelAuditRecord[] = [
    // Text chat (verified working Free Tier)
    {
      modelId: 'gemini-3.6-flash',
      domain: 'text',
      apiVersion: 'v1',
      tierClassification: 'free_verified',
      lastHttpStatus: 200,
      cooldownUntil: 0,
      lastProbedAt: now,
      note: 'Primary Free-Tier chat model.'
    },
    {
      modelId: 'gemini-3.1-flash-lite',
      domain: 'text',
      apiVersion: 'v1',
      tierClassification: 'free_verified',
      lastHttpStatus: 200,
      cooldownUntil: 0,
      lastProbedAt: now,
      note: 'Fast Free-Tier lightweight fallback chat model.'
    },
    {
      modelId: 'gemini-3.5-flash',
      domain: 'text',
      apiVersion: 'v1',
      tierClassification: 'free_verified',
      cooldownUntil: 0,
      lastProbedAt: now,
      note: 'Verified Free-Tier text fallback model.'
    },
    // Image models (individually verified Free Tier audit results)
    {
      modelId: 'gemini-2.5-flash-image',
      domain: 'image',
      apiVersion: 'v1',
      tierClassification: 'zero_limit',
      lastHttpStatus: 429,
      lastErrorCode: 'QUOTA_ZERO_LIMIT',
      quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests',
      cooldownUntil: 0,
      lastProbedAt: now,
      verifiedBinaryBytes: false,
      note: 'Google enforces limit: 0 on Free Tier for this project.'
    },
    {
      modelId: 'gemini-3.1-flash-image',
      domain: 'image',
      apiVersion: 'v1',
      tierClassification: 'zero_limit',
      lastHttpStatus: 429,
      lastErrorCode: 'QUOTA_ZERO_LIMIT',
      quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests',
      cooldownUntil: 0,
      lastProbedAt: now,
      verifiedBinaryBytes: false,
      note: 'Google enforces limit: 0 on Free Tier (RPM, RPD, and TPM).'
    },
    {
      modelId: 'gemini-3.1-flash-lite-image',
      domain: 'image',
      apiVersion: 'v1',
      tierClassification: 'zero_limit',
      lastHttpStatus: 429,
      lastErrorCode: 'QUOTA_ZERO_LIMIT',
      quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests',
      cooldownUntil: 0,
      lastProbedAt: now,
      verifiedBinaryBytes: false,
      note: 'Individual single-model audit returned 429 QUOTA_ZERO_LIMIT (limit: 0 on Free Tier).'
    },
    {
      modelId: 'gemini-nano-banana-2.1',
      domain: 'image',
      apiVersion: 'v1',
      tierClassification: 'zero_limit',
      lastHttpStatus: 429,
      lastErrorCode: 'QUOTA_ZERO_LIMIT',
      quotaMetric: 'generativelanguage.googleapis.com/generate_content_free_tier_requests',
      cooldownUntil: 0,
      lastProbedAt: now,
      verifiedBinaryBytes: false,
      note: 'Individual single-model audit returned 429 QUOTA_ZERO_LIMIT (limit: 0 on Free Tier).'
    },
    {
      modelId: 'gemini-3-pro-image',
      domain: 'image',
      apiVersion: 'v1',
      tierClassification: 'paid_only',
      lastErrorCode: 'FREE_ONLY_PAID_MODEL_BLOCKED',
      cooldownUntil: 0,
      lastProbedAt: now,
      verifiedBinaryBytes: false,
      note: 'Requires billing-enabled Gemini API key; blocked by Free-Only Guard.'
    },
    // Video models (verified Free Tier audit results)
    {
      modelId: 'gemini-omni-flash-preview',
      domain: 'video',
      apiVersion: 'v1',
      tierClassification: 'zero_limit',
      lastHttpStatus: 429,
      lastErrorCode: 'QUOTA_ZERO_LIMIT',
      cooldownUntil: 0,
      lastProbedAt: now,
      verifiedBinaryBytes: false,
      note: 'Upstream returned 429: limit: 0 requests per day on Free Tier (gemini-omni-1.1-flash).'
    },
    {
      modelId: 'gemini-omni-1.2-flash',
      domain: 'video',
      apiVersion: 'v1beta',
      tierClassification: 'paid_only',
      lastHttpStatus: 429,
      lastErrorCode: 'QUOTA_ZERO_LIMIT',
      cooldownUntil: 0,
      lastProbedAt: now,
      verifiedBinaryBytes: false,
      note: 'v1beta Interactions video requires billing (limit: 0 on Free Tier); blocked by Free-Only Guard.'
    },
    {
      modelId: 'veo-3.1-generate-preview',
      domain: 'video',
      apiVersion: 'v1',
      tierClassification: 'unlisted',
      lastErrorCode: 'UNLISTED',
      cooldownUntil: 0,
      lastProbedAt: now,
      verifiedBinaryBytes: false,
      note: 'Not provisioned in Free-Tier models.list(); requires Paid Tier billing.'
    },
    {
      modelId: 'veo-3.1-fast-generate-preview',
      domain: 'video',
      apiVersion: 'v1',
      tierClassification: 'unlisted',
      lastErrorCode: 'UNLISTED',
      cooldownUntil: 0,
      lastProbedAt: now,
      verifiedBinaryBytes: false,
      note: 'Not provisioned in Free-Tier models.list(); requires Paid Tier billing.'
    }
  ];

  for (const m of initialModels) {
    modelLedger.set(m.modelId, m);
  }

  domainLedger.set('text', {
    domain: 'text',
    label: 'Text Chat & Reasoning',
    status: 'available',
    configuredModel: 'gemini-3.6-flash',
    lastExecutionModel: 'gemini-3.6-flash',
    userSummaryMessage: 'Free-Tier Gemini text chat is active and operating normally.',
    cooldownUntil: 0,
    checkedAt: now
  });

  domainLedger.set('image', {
    domain: 'image',
    label: 'Image Generation & Editing',
    status: 'blocked_zero_limit',
    configuredModel: 'gemini-3.1-flash-lite-image',
    userSummaryMessage:
      'Image generation is currently blocked on your Free-Tier Gemini API key (Google allocates limit: 0 across listed Gemini image models).',
    technicalErrorCode: 'QUOTA_ZERO_LIMIT',
    lastHttpStatus: 429,
    cooldownUntil: 0,
    checkedAt: now
  });

  domainLedger.set('video', {
    domain: 'video',
    label: 'Video Studio Synthesis',
    status: 'blocked_zero_limit',
    configuredModel: 'gemini-omni-flash-preview',
    userSummaryMessage:
      'Video generation is currently blocked on your Free-Tier Gemini API key (Google allocates limit: 0 for Omni and requires billing for Veo).',
    technicalErrorCode: 'QUOTA_ZERO_LIMIT',
    lastHttpStatus: 429,
    cooldownUntil: 0,
    checkedAt: now
  });
}

seedInitialAuditState();

export function isPaidOnlyModel(modelId: string): boolean {
  const id = String(modelId || '').trim();
  if (!id) return false;
  if (PAID_ONLY_MODEL_IDS.has(id)) return true;
  if (/^veo-/i.test(id)) return true;
  if (/^lyria-/i.test(id)) return true;
  if (/^genie-/i.test(id)) return true;
  if (/^gemini-3-pro-image/i.test(id)) return true;
  if (/^gemini-4-(carbon|neon|argon)/i.test(id)) return true;
  return false;
}

function isUnconfiguredThirdPartyVideoModel(modelId: string): boolean {
  const lower = String(modelId || '').trim().toLowerCase();
  if (!lower) return false;
  if (!KNOWN_THIRD_PARTY_VIDEO_PREFIXES.some(p => lower.startsWith(p))) {
    return false;
  }
  const envKeyMap: Array<[string, string | undefined]> = [
    ['kling-', process.env.KLING_API_KEY],
    ['seedance-', process.env.SEEDANCE_API_KEY],
    ['luma-', process.env.LUMA_API_KEY],
    ['wan-', process.env.DASHSCOPE_API_KEY],
    ['minimax-', process.env.MINIMAX_API_KEY],
    ['pixverse-', process.env.PIXVERSE_API_KEY],
    ['higgsfield-', process.env.HIGGSFIELD_API_KEY]
  ];
  const match = envKeyMap.find(([prefix]) => lower.startsWith(prefix));
  return !match?.[1]?.trim();
}

export function getModelRemainingCooldownSec(modelId: string): number {
  const entry = modelLedger.get(modelId);
  if (!entry || !entry.cooldownUntil) return 0;
  const diff = entry.cooldownUntil - Date.now();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

export function isModelVerifiedFreeRunnable(modelId: string): boolean {
  const entry = modelLedger.get(modelId);
  return entry?.tierClassification === 'free_verified';
}

export function getModelAuditRecord(modelId: string): ModelAuditRecord | undefined {
  return modelLedger.get(modelId);
}

/**
 * Strict server-side Free-Only pre-dispatch guard.
 * Must run BEFORE dispatching any Text, Image, or Video request toward Google's API.
 */
export function assertFreeTierExecutionAllowed(
  domain: StudioDomain,
  modelId: string
): FreeTierGuardResult {
  const cleanId = String(modelId || '').trim();

  if (!cleanId) {
    return {
      allowed: false,
      httpStatus: 400,
      errorCode: 'INVALID_REQUEST',
      isZeroLimit: false,
      userMessage: 'No model ID was specified for this request.',
      technicalDetail: 'Empty modelId rejected by server Free-Only Guard.',
      blockedModelId: ''
    };
  }

  // 1. Strict block for explicitly Paid-only models (no paid execution or fallback)
  if (isPaidOnlyModel(cleanId)) {
    return {
      allowed: false,
      httpStatus: 403,
      errorCode: 'FREE_ONLY_PAID_MODEL_BLOCKED',
      isZeroLimit: false,
      userMessage:
        domain === 'video'
          ? `Video generation with ${cleanId} is blocked because your app enforces Free-Only execution and this model requires billing.`
          : domain === 'image'
            ? `Image generation with ${cleanId} is blocked because this model requires a billed API tier (Free-Only mode is active).`
            : `Model ${cleanId} requires a billed tier and is blocked in Free-Only mode.`,
      technicalDetail: `Server Free-Only Guard rejected Paid-tier model "${cleanId}" before API dispatch.`,
      blockedModelId: cleanId
    };
  }

  const record = modelLedger.get(cleanId);
  const remainingSec = getModelRemainingCooldownSec(cleanId);

  // 2. For Video domain: never dispatch Omni/Veo/3P jobs unless verified free runnable
  if (domain === 'video') {
    if (isUnconfiguredThirdPartyVideoModel(cleanId)) {
      return {
        allowed: false,
        httpStatus: 429,
        errorCode: 'QUOTA_ZERO_LIMIT',
        isZeroLimit: true,
        rateLimitKind: 'zero_limit',
        userMessage:
          'Video generation cannot run because third-party provider keys are not configured and Google Free Tier assigns zero quota (limit: 0) to Gemini Omni video synthesis.',
        technicalDetail: `Video preset "${cleanId}" has no configured provider key and fallback Google video models are blocked at limit: 0 on Free Tier.`,
        blockedModelId: cleanId
      };
    }

    if (!record || record.tierClassification !== 'free_verified') {
      const cls = record?.tierClassification || 'unlisted';
      const isZero = cls === 'zero_limit';
      return {
        allowed: false,
        httpStatus: isZero ? 429 : 403,
        errorCode: isZero ? 'QUOTA_ZERO_LIMIT' : record?.lastErrorCode || 'FREE_ONLY_VIDEO_UNAVAILABLE',
        isZeroLimit: isZero,
        rateLimitKind: isZero ? 'zero_limit' : undefined,
        quotaMetric: record?.quotaMetric,
        quotaId: record?.quotaId,
        retryAfterSeconds: remainingSec > 0 ? remainingSec : record?.retryAfterSeconds,
        userMessage:
          'Video generation is currently unavailable on your Free-Tier Gemini API key because Google assigns limit: 0 to Gemini Omni and restricts Veo to paid billing.',
        technicalDetail: `Pre-dispatch Video Guard blocked "${cleanId}" (state=${cls}${remainingSec > 0 ? `, cooldown=${remainingSec}s` : ''}). Open Settings → Studio Status to view live model availability.`,
        blockedModelId: cleanId
      };
    }
  }

  // 3. For Image domain: block verified zero-limit or active-cooldown models cleanly before wasting requests
  if (domain === 'image') {
    if (record?.tierClassification === 'zero_limit') {
      return {
        allowed: false,
        httpStatus: 429,
        errorCode: 'QUOTA_ZERO_LIMIT',
        isZeroLimit: true,
        rateLimitKind: 'zero_limit',
        quotaMetric: record.quotaMetric,
        quotaId: record.quotaId,
        retryAfterSeconds: remainingSec > 0 ? remainingSec : undefined,
        userMessage:
          'Image generation is currently unavailable on your Free-Tier Gemini API key because Google assigns limit: 0 to Gemini image models. Normal text chat still works.',
        technicalDetail: `Pre-dispatch Image Guard blocked "${cleanId}" (QUOTA_ZERO_LIMIT${remainingSec > 0 ? `; cooldown remaining ${remainingSec}s` : ''}). Use Settings → Studio Status to re-check if quota changes.`,
        blockedModelId: cleanId
      };
    }
    if (record?.tierClassification === 'free_exhausted' && remainingSec > 0) {
      return {
        allowed: false,
        httpStatus: 429,
        errorCode: record.lastErrorCode || 'QUOTA_DAILY_EXHAUSTED',
        isZeroLimit: false,
        rateLimitKind: 'daily_rpd',
        quotaMetric: record.quotaMetric,
        quotaId: record.quotaId,
        retryAfterSeconds: remainingSec,
        userMessage: `Daily Free-Tier image quota is currently in cooldown (${Math.ceil(remainingSec / 60)}m remaining). Normal text chat still works.`,
        technicalDetail: `Pre-dispatch Image Guard blocked "${cleanId}" during active cooldown (${remainingSec}s remaining).`,
        blockedModelId: cleanId
      };
    }
  }

  return { allowed: true };
}

export function recordModelProbeOutcome(params: {
  modelId: string;
  domain: StudioDomain;
  apiVersion?: 'v1' | 'v1beta';
  success: boolean;
  verifiedBinaryBytes?: boolean;
  error?: ParsedErrorSummary;
  note?: string;
}): ModelAuditRecord {
  const now = Date.now();
  const prev = modelLedger.get(params.modelId);
  const apiVersion = params.apiVersion || prev?.apiVersion || 'v1';

  let next: ModelAuditRecord;
  if (params.success) {
    next = {
      modelId: params.modelId,
      domain: params.domain,
      apiVersion,
      tierClassification: 'free_verified',
      lastHttpStatus: 200,
      lastErrorCode: undefined,
      quotaMetric: undefined,
      quotaId: undefined,
      cooldownUntil: 0,
      retryAfterSeconds: undefined,
      lastProbedAt: now,
      verifiedBinaryBytes: params.verifiedBinaryBytes,
      note: params.note || 'Verified working on active Free-Tier key.'
    };
  } else {
    const err = params.error;
    const isZero = Boolean(err?.isZeroLimit || err?.errorCode === 'QUOTA_ZERO_LIMIT');
    const isPaid = isPaidOnlyModel(params.modelId) || err?.httpStatus === 403;
    const isDaily = err?.errorCode === 'QUOTA_DAILY_EXHAUSTED' || err?.rateLimitKind === 'daily_rpd';
    const is404 = err?.httpStatus === 404 || err?.errorCode === 'MODEL_NOT_FOUND';

    let cooldownMs = 0;
    if (isZero) {
      cooldownMs = ZERO_LIMIT_COOLDOWN_MS;
    } else if (isDaily) {
      cooldownMs = Math.min(
        Math.max((err?.retryAfterSeconds || 300) * 1000, DAILY_RPD_MIN_COOLDOWN_MS),
        DAILY_RPD_MAX_COOLDOWN_MS
      );
    } else if (err?.httpStatus === 429) {
      cooldownMs = Math.min(Math.max((err?.retryAfterSeconds || 45) * 1000, 30_000), 120_000);
    }

    const tierClassification: ModelTierClassification = isPaid
      ? 'paid_only'
      : isZero
        ? 'zero_limit'
        : isDaily || err?.httpStatus === 429
          ? 'free_exhausted'
          : is404
            ? 'unlisted'
            : prev?.tierClassification || 'unknown';

    next = {
      modelId: params.modelId,
      domain: params.domain,
      apiVersion,
      tierClassification,
      lastHttpStatus: err?.httpStatus,
      lastErrorCode: err?.errorCode || 'UPSTREAM_ERROR',
      quotaMetric: err?.quotaMetric,
      quotaId: err?.quotaId,
      cooldownUntil: cooldownMs > 0 ? now + cooldownMs : prev?.cooldownUntil || 0,
      retryAfterSeconds: err?.retryAfterSeconds,
      lastProbedAt: now,
      verifiedBinaryBytes: false,
      note: params.note || (err?.rawMsg ? err.rawMsg.slice(0, 220) : 'Probe did not produce valid output.')
    };
  }

  modelLedger.set(params.modelId, next);
  return next;
}

export function recordDomainExecution(params: {
  domain: StudioDomain;
  requestedModel?: string;
  executionModel?: string;
  success: boolean;
  userSummaryMessage?: string;
  error?: ParsedErrorSummary;
}): void {
  const now = Date.now();
  const prev = domainLedger.get(params.domain);
  const label =
    prev?.label ||
    (params.domain === 'text'
      ? 'Text Chat & Reasoning'
      : params.domain === 'image'
        ? 'Image Generation & Editing'
        : 'Video Studio Synthesis');

  if (params.success) {
    domainLedger.set(params.domain, {
      domain: params.domain,
      label,
      status: 'available',
      configuredModel: params.executionModel || params.requestedModel || prev?.configuredModel || '',
      lastRequestedModel: params.requestedModel || prev?.lastRequestedModel,
      lastExecutionModel: params.executionModel || params.requestedModel || prev?.lastExecutionModel,
      userSummaryMessage:
        params.userSummaryMessage ||
        `Free-Tier ${params.domain} execution succeeded on ${params.executionModel || params.requestedModel}.`,
      technicalErrorCode: undefined,
      lastHttpStatus: 200,
      cooldownUntil: 0,
      retryAfterSeconds: undefined,
      checkedAt: now
    });
    return;
  }

  const err = params.error;
  const isZero = Boolean(err?.isZeroLimit || err?.errorCode === 'QUOTA_ZERO_LIMIT');
  const isDaily = err?.errorCode === 'QUOTA_DAILY_EXHAUSTED' || err?.rateLimitKind === 'daily_rpd';

  const status: DomainStatusRecord['status'] = isZero
    ? 'blocked_zero_limit'
    : isDaily || err?.httpStatus === 429
      ? 'daily_exhausted'
      : 'unavailable';

  const cooldownRemaining = params.requestedModel ? getModelRemainingCooldownSec(params.requestedModel) : 0;

  domainLedger.set(params.domain, {
    domain: params.domain,
    label,
    status,
    configuredModel: prev?.configuredModel || params.requestedModel || '',
    lastRequestedModel: params.requestedModel || prev?.lastRequestedModel,
    lastExecutionModel: undefined,
    userSummaryMessage:
      params.userSummaryMessage ||
      (params.domain === 'image'
        ? 'Image generation is currently blocked by Free-Tier quota limits on this API project.'
        : params.domain === 'video'
          ? 'Video generation is currently blocked by Free-Tier quota limits (limit: 0) on this API project.'
          : 'Request temporarily failed.'),
    technicalErrorCode: err?.errorCode || 'PROVIDER_BLOCKED',
    lastHttpStatus: err?.httpStatus || 429,
    cooldownUntil: cooldownRemaining > 0 ? now + cooldownRemaining * 1000 : prev?.cooldownUntil || 0,
    retryAfterSeconds: err?.retryAfterSeconds,
    checkedAt: now
  });
}

export function updateListedModelsCache(names: string[]) {
  lastListedModels = [...names];
  const now = Date.now();
  for (const veoId of [
    'veo-3.1-generate-preview',
    'veo-3.1-fast-generate-preview',
    'veo-3.0-generate-001',
    'veo-2.0-generate-001'
  ]) {
    const existing = modelLedger.get(veoId);
    if (!names.includes(veoId) && existing) {
      modelLedger.set(veoId, {
        ...existing,
        tierClassification: 'unlisted',
        lastProbedAt: now
      });
    }
  }
}

export function getStudioStatusSnapshot() {
  const now = Date.now();
  const domains = {
    text: domainLedger.get('text')!,
    image: domainLedger.get('image')!,
    video: domainLedger.get('video')!
  };

  const models = Array.from(modelLedger.values()).map(m => ({
    ...m,
    remainingCooldownSec: m.cooldownUntil > now ? Math.ceil((m.cooldownUntil - now) / 1000) : 0
  }));

  const manualGapRemainingSec =
    lastManualRecheckAt > 0 && now - lastManualRecheckAt < MANUAL_RECHECK_MIN_GAP_MS
      ? Math.ceil((MANUAL_RECHECK_MIN_GAP_MS - (now - lastManualRecheckAt)) / 1000)
      : 0;

  return {
    strictFreeOnlyEnforced: true,
    checkedAt: now,
    listedModelsCount: lastListedModels.length,
    domains: {
      text: {
        ...domains.text,
        remainingCooldownSec: domains.text.cooldownUntil > now ? Math.ceil((domains.text.cooldownUntil - now) / 1000) : 0
      },
      image: {
        ...domains.image,
        remainingCooldownSec: domains.image.cooldownUntil > now ? Math.ceil((domains.image.cooldownUntil - now) / 1000) : 0
      },
      video: {
        ...domains.video,
        remainingCooldownSec: domains.video.cooldownUntil > now ? Math.ceil((domains.video.cooldownUntil - now) / 1000) : 0
      }
    },
    models,
    recheckGuard: {
      inFlight: recheckInFlight,
      lastManualRecheckAt: lastManualRecheckAt || null,
      minIntervalSec: Math.ceil(MANUAL_RECHECK_MIN_GAP_MS / 1000),
      nextAllowedInSec: manualGapRemainingSec,
      quotaConsumptionWarning:
        'Manual live checks send controlled single-model test requests to unblocked non-paid models and may consume Free-Tier quota if a model becomes active. Models currently in cooldown or marked Paid-Only are skipped automatically.'
    }
  };
}

/**
 * Controlled, strictly manual single-model quota re-check.
 * - Never triggered automatically on startup or UI open.
 * - Enforces single-flight mutex and minimum interval guard.
 * - Respects provider cooldowns and skips PAID_ONLY models cleanly.
 * - Tests genuine binary outputs (never counts metadata-only or empty 200 as working).
 */
export async function runProtectedManualRecheck(params: {
  ai: GoogleGenAI;
  v1betaAi: GoogleGenAI | null;
  parseError: (err: any) => ParsedErrorSummary;
}): Promise<ManualRecheckResponse> {
  const now = Date.now();
  if (recheckInFlight) {
    return {
      success: true,
      alreadyInFlight: true,
      checkedAt: now,
      warningAcknowledged: true,
      listedModelsCount: lastListedModels.length,
      outcomes: [],
      snapshot: getStudioStatusSnapshot()
    };
  }

  if (lastManualRecheckAt > 0 && now - lastManualRecheckAt < MANUAL_RECHECK_MIN_GAP_MS) {
    const waitSec = Math.ceil((MANUAL_RECHECK_MIN_GAP_MS - (now - lastManualRecheckAt)) / 1000);
    return {
      success: true,
      checkedAt: now,
      warningAcknowledged: true,
      listedModelsCount: lastListedModels.length,
      outcomes: Array.from(modelLedger.values()).map(m => ({
        modelId: m.modelId,
        domain: m.domain,
        action: isPaidOnlyModel(m.modelId) ? 'skipped_paid' : 'skipped_cooldown',
        tierClassification: m.tierClassification,
        httpStatus: m.lastHttpStatus,
        errorCode: m.lastErrorCode,
        verifiedBinaryBytes: m.verifiedBinaryBytes,
        remainingCooldownSec: Math.max(waitSec, getModelRemainingCooldownSec(m.modelId)),
        note: `Rate-limit guard: wait ${waitSec}s between manual re-checks.`
      })),
      snapshot: getStudioStatusSnapshot()
    };
  }

  recheckInFlight = true;
  lastManualRecheckAt = now;
  const outcomes: ManualRecheckModelOutcome[] = [];

  try {
    // Step 1: Zero-quota metadata list check
    const listed: string[] = [];
    try {
      const pager = await params.ai.models.list();
      for await (const m of pager as any) {
        listed.push(String(m.name || '').replace(/^models\//, ''));
      }
      if (listed.length > 0) {
        updateListedModelsCache(listed);
      }
    } catch (listErr: any) {
      console.warn('[FreeTierGuard] models.list warning during manual recheck:', listErr?.message || listErr);
    }

    // Step 2: Controlled single-model checks (no looping fallbacks, skip cooldown/paid)
    const imageCandidates = [
      'gemini-3.1-flash-lite-image',
      'gemini-nano-banana-2.1',
      'gemini-2.5-flash-image',
      'gemini-3.1-flash-image'
    ];

    for (const imgModel of imageCandidates) {
      if (isPaidOnlyModel(imgModel)) {
        outcomes.push({
          modelId: imgModel,
          domain: 'image',
          action: 'skipped_paid',
          tierClassification: 'paid_only',
          remainingCooldownSec: 0,
          note: 'Skipped: Paid-only model blocked by Free-Only policy.'
        });
        continue;
      }

      if (listed.length > 0 && !listed.includes(imgModel)) {
        outcomes.push({
          modelId: imgModel,
          domain: 'image',
          action: 'skipped_unlisted',
          tierClassification: 'unlisted',
          remainingCooldownSec: 0,
          note: 'Not present in active API key models.list().'
        });
        continue;
      }

      const cooldownRem = getModelRemainingCooldownSec(imgModel);
      if (cooldownRem > 0) {
        const rec = modelLedger.get(imgModel);
        outcomes.push({
          modelId: imgModel,
          domain: 'image',
          action: 'skipped_cooldown',
          tierClassification: rec?.tierClassification || 'zero_limit',
          httpStatus: rec?.lastHttpStatus,
          errorCode: rec?.lastErrorCode,
          verifiedBinaryBytes: false,
          remainingCooldownSec: cooldownRem,
          note: `Skipped to respect provider rate-limit cooldown (${cooldownRem}s remaining).`
        });
        continue;
      }

      try {
        const resp: any = await params.ai.models.generateContent({
          model: imgModel,
          contents: 'A tiny minimal 1-pixel solid blue square icon'
        });
        const parts = resp?.candidates?.[0]?.content?.parts || [];
        const imgPart = parts.find((p: any) => p?.inlineData?.data && String(p.inlineData.data).length > 64);
        if (imgPart) {
          const rec = recordModelProbeOutcome({
            modelId: imgModel,
            domain: 'image',
            apiVersion: 'v1',
            success: true,
            verifiedBinaryBytes: true,
            note: 'Verified genuine image bytes generated on Free Tier.'
          });
          outcomes.push({
            modelId: imgModel,
            domain: 'image',
            action: 'probed',
            tierClassification: rec.tierClassification,
            httpStatus: 200,
            verifiedBinaryBytes: true,
            remainingCooldownSec: 0,
            note: rec.note
          });
        } else {
          const parsedErr: ParsedErrorSummary = {
            httpStatus: 502,
            rawMsg: 'Model returned 200 without decoded image bytes.',
            isZeroLimit: false,
            errorCode: 'RESPONSE_PARSE_ERROR'
          };
          const rec = recordModelProbeOutcome({
            modelId: imgModel,
            domain: 'image',
            apiVersion: 'v1',
            success: false,
            error: parsedErr,
            note: 'Completed without returning genuine image bytes.'
          });
          outcomes.push({
            modelId: imgModel,
            domain: 'image',
            action: 'probed',
            tierClassification: rec.tierClassification,
            httpStatus: 502,
            errorCode: 'RESPONSE_PARSE_ERROR',
            verifiedBinaryBytes: false,
            remainingCooldownSec: getModelRemainingCooldownSec(imgModel),
            note: rec.note
          });
        }
      } catch (err: any) {
        const info = params.parseError(err);
        const rec = recordModelProbeOutcome({
          modelId: imgModel,
          domain: 'image',
          apiVersion: 'v1',
          success: false,
          error: info
        });
        outcomes.push({
          modelId: imgModel,
          domain: 'image',
          action: 'probed',
          tierClassification: rec.tierClassification,
          httpStatus: info.httpStatus,
          errorCode: info.errorCode,
          verifiedBinaryBytes: false,
          remainingCooldownSec: getModelRemainingCooldownSec(imgModel),
          note: rec.note
        });
      }
    }

    // Update image domain summary strictly from verified image records
    const anyImageWorking = imageCandidates.find(m => modelLedger.get(m)?.tierClassification === 'free_verified');
    if (anyImageWorking) {
      recordDomainExecution({
        domain: 'image',
        requestedModel: anyImageWorking,
        executionModel: anyImageWorking,
        success: true,
        userSummaryMessage: `Free-Tier image generation verified active using ${anyImageWorking}.`
      });
    } else {
      const primaryImgRec = modelLedger.get('gemini-3.1-flash-lite-image') || modelLedger.get('gemini-2.5-flash-image');
      recordDomainExecution({
        domain: 'image',
        requestedModel: primaryImgRec?.modelId,
        success: false,
        userSummaryMessage:
          'Image generation remains unavailable on this Free-Tier Gemini API key (Google assigns limit: 0 across listed image models).',
        error: {
          httpStatus: primaryImgRec?.lastHttpStatus || 429,
          rawMsg: primaryImgRec?.note || 'limit: 0 on Free Tier',
          isZeroLimit: primaryImgRec?.tierClassification === 'zero_limit',
          errorCode: primaryImgRec?.lastErrorCode || 'QUOTA_ZERO_LIMIT',
          retryAfterSeconds: primaryImgRec?.retryAfterSeconds
        }
      });
    }

    // Step 3: Controlled single-model check for Video (Omni Preview only — Omni 1.2 & Veo are Paid-Only)
    const videoCandidates = ['gemini-omni-flash-preview', 'gemini-omni-1.2-flash'];
    for (const vidModel of videoCandidates) {
      if (isPaidOnlyModel(vidModel)) {
        outcomes.push({
          modelId: vidModel,
          domain: 'video',
          action: 'skipped_paid',
          tierClassification: 'paid_only',
          remainingCooldownSec: 0,
          note: 'Skipped: Billing-required video model blocked by Free-Only Guard.'
        });
        continue;
      }

      const cooldownRem = getModelRemainingCooldownSec(vidModel);
      if (cooldownRem > 0) {
        const rec = modelLedger.get(vidModel);
        outcomes.push({
          modelId: vidModel,
          domain: 'video',
          action: 'skipped_cooldown',
          tierClassification: rec?.tierClassification || 'zero_limit',
          httpStatus: rec?.lastHttpStatus,
          errorCode: rec?.lastErrorCode,
          verifiedBinaryBytes: false,
          remainingCooldownSec: cooldownRem,
          note: `Skipped to respect provider cooldown (${cooldownRem}s remaining).`
        });
        continue;
      }

      try {
        const client = params.ai;
        const inter: any = await (client as any).interactions.create(
          {
            model: vidModel,
            input: 'Minimal dark blue geometric ripple animation',
            background: false,
            store: false,
            stream: false,
            response_format: { type: 'video', aspect_ratio: '16:9' }
          },
          { timeout: 25_000 }
        );
        const status = String(inter?.status || '').toLowerCase();
        if (status === 'failed') {
          const errText =
            inter?.error?.message ||
            inter?.errors?.[0]?.message ||
            'Gemini Omni returned failed status (limit: 0 on Free Tier).';
          const info = params.parseError(new Error(errText));
          if (!info.isZeroLimit && /limit:\s*0|free tier/i.test(errText)) {
            info.isZeroLimit = true;
            info.errorCode = 'QUOTA_ZERO_LIMIT';
            info.httpStatus = 429;
          }
          const rec = recordModelProbeOutcome({
            modelId: vidModel,
            domain: 'video',
            apiVersion: 'v1',
            success: false,
            error: info
          });
          outcomes.push({
            modelId: vidModel,
            domain: 'video',
            action: 'probed',
            tierClassification: rec.tierClassification,
            httpStatus: info.httpStatus,
            errorCode: info.errorCode,
            verifiedBinaryBytes: false,
            remainingCooldownSec: getModelRemainingCooldownSec(vidModel),
            note: rec.note
          });
        } else {
          const hasBytes = Boolean(
            inter?.output_video?.data ||
            inter?.output_video?.uri ||
            inter?.outputs?.some((o: any) => o.type === 'video' && (o.data || o.uri))
          );
          const rec = recordModelProbeOutcome({
            modelId: vidModel,
            domain: 'video',
            apiVersion: 'v1',
            success: hasBytes,
            verifiedBinaryBytes: hasBytes,
            ...(hasBytes
              ? { note: 'Verified Free-Tier Omni video output.' }
              : {
                  error: {
                    httpStatus: 502,
                    rawMsg: 'Interaction completed without playable video payload.',
                    isZeroLimit: false,
                    errorCode: 'RESPONSE_PARSE_ERROR'
                  }
                })
          });
          outcomes.push({
            modelId: vidModel,
            domain: 'video',
            action: 'probed',
            tierClassification: rec.tierClassification,
            httpStatus: hasBytes ? 200 : 502,
            errorCode: rec.lastErrorCode,
            verifiedBinaryBytes: hasBytes,
            remainingCooldownSec: getModelRemainingCooldownSec(vidModel),
            note: rec.note
          });
        }
      } catch (err: any) {
        const info = params.parseError(err);
        const rec = recordModelProbeOutcome({
          modelId: vidModel,
          domain: 'video',
          apiVersion: 'v1',
          success: false,
          error: info
        });
        outcomes.push({
          modelId: vidModel,
          domain: 'video',
          action: 'probed',
          tierClassification: rec.tierClassification,
          httpStatus: info.httpStatus,
          errorCode: info.errorCode,
          verifiedBinaryBytes: false,
          remainingCooldownSec: getModelRemainingCooldownSec(vidModel),
          note: rec.note
        });
      }
    }

    const anyVideoWorking = videoCandidates.find(m => modelLedger.get(m)?.tierClassification === 'free_verified');
    if (anyVideoWorking) {
      recordDomainExecution({
        domain: 'video',
        requestedModel: anyVideoWorking,
        executionModel: anyVideoWorking,
        success: true,
        userSummaryMessage: `Free-Tier video generation verified active using ${anyVideoWorking}.`
      });
    } else {
      const omniRec = modelLedger.get('gemini-omni-flash-preview');
      recordDomainExecution({
        domain: 'video',
        requestedModel: 'gemini-omni-flash-preview',
        success: false,
        userSummaryMessage:
          'Video generation remains unavailable on your Free-Tier Gemini API key (Google assigns limit: 0 for Omni and requires billing for Veo).',
        error: {
          httpStatus: omniRec?.lastHttpStatus || 429,
          rawMsg: omniRec?.note || 'limit: 0 on Free Tier',
          isZeroLimit: true,
          errorCode: omniRec?.lastErrorCode || 'QUOTA_ZERO_LIMIT'
        }
      });
    }

    return {
      success: true,
      checkedAt: Date.now(),
      warningAcknowledged: true,
      listedModelsCount: listed.length || lastListedModels.length,
      outcomes,
      snapshot: getStudioStatusSnapshot()
    };
  } finally {
    recheckInFlight = false;
  }
}
