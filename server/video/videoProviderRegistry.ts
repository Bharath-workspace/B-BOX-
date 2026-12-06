import { GoogleGenAI } from '@google/genai';
import type { VideoAccessBadge, VideoModelDescriptor } from '../../types/video.ts';
import {
  getModelAuditRecord,
  getModelRemainingCooldownSec,
  isPaidOnlyModel,
  recordDomainExecution,
  recordModelProbeOutcome,
  updateListedModelsCache
} from '../studio/freeTierGuard.ts';

interface ProbeCacheEntry {
  probedAt: number;
  listedModels: string[];
  probeNotes: Record<string, { badge: VideoAccessBadge; runnable: boolean; reason: string; errorCode?: string }>;
}

let probeCache: ProbeCacheEntry | null = null;
const PROBE_TTL_MS = 10 * 60 * 1000;

function hasEnv(varName?: string): boolean {
  if (!varName) return false;
  const val = process.env[varName];
  return Boolean(val && val.trim().length > 0);
}

export async function probeGoogleVideoCapabilities(
  ai: GoogleGenAI | null,
  forceRefresh = false
): Promise<ProbeCacheEntry> {
  if (!forceRefresh && probeCache && Date.now() - probeCache.probedAt < PROBE_TTL_MS) {
    return probeCache;
  }

  const listedModels: string[] = [];
  const probeNotes: ProbeCacheEntry['probeNotes'] = {};

  if (!ai) {
    probeCache = {
      probedAt: Date.now(),
      listedModels,
      probeNotes: {
        'gemini-omni-flash-preview': {
          badge: 'UNAVAILABLE',
          runnable: false,
          reason: 'GEMINI_API_KEY is not configured on the server.'
        },
        'gemini-omni-1.2-flash': {
          badge: 'UNAVAILABLE',
          runnable: false,
          reason: 'GEMINI_API_KEY is not configured on the server.'
        }
      }
    };
    return probeCache;
  }

  try {
    const pager = await ai.models.list();
    for await (const m of pager as any) {
      listedModels.push(String(m.name || '').replace(/^models\//, ''));
    }
    if (listedModels.length > 0) {
      updateListedModelsCache(listedModels);
    }
  } catch (err: any) {
    console.warn('[VideoRegistry] models.list() failed:', err?.message || err);
  }

  const hasOmniPreview = listedModels.includes('gemini-omni-flash-preview');
  const omniAudit = getModelAuditRecord('gemini-omni-flash-preview');
  const omniVerifiedFree = omniAudit?.tierClassification === 'free_verified';

  probeNotes['gemini-omni-flash-preview'] = hasOmniPreview
    ? omniVerifiedFree
      ? {
          badge: 'FREE TIER',
          runnable: true,
          reason: omniAudit?.note || 'Verified runnable on active Free Tier key.'
        }
      : {
          badge: 'PAID',
          runnable: false,
          reason:
            omniAudit?.note ||
            'Listed on GEMINI_API_KEY, but Google enforces limit: 0 on Free Tier for Omni video synthesis.',
          errorCode: omniAudit?.lastErrorCode || 'QUOTA_ZERO_LIMIT'
        }
    : {
        badge: 'UNAVAILABLE',
        runnable: false,
        reason: 'Not present in active Google GenAI models.list().'
      };

  probeNotes['gemini-omni-1.2-flash'] = {
    badge: 'PAID',
    runnable: false,
    reason: 'Requires billing-enabled GEMINI_API_KEY (Free Tier has limit: 0); blocked in Free-Only mode.',
    errorCode: 'FREE_ONLY_PAID_MODEL_BLOCKED'
  };

  for (const veoId of [
    'veo-3.1-generate-preview',
    'veo-3.1-fast-generate-preview',
    'veo-3.0-generate-001',
    'veo-2.0-generate-001'
  ]) {
    const listed = listedModels.includes(veoId);
    probeNotes[veoId] = listed
      ? {
          badge: 'PAID',
          runnable: false,
          reason: 'Veo requires paid Gemini API billing; blocked in Free-Only mode.',
          errorCode: 'FREE_ONLY_PAID_MODEL_BLOCKED'
        }
      : {
          badge: 'UNAVAILABLE',
          runnable: false,
          reason: 'Not provisioned on Free-Tier key; Google restricts Veo to billed accounts.',
          errorCode: 'UNLISTED'
        };
  }

  probeCache = {
    probedAt: Date.now(),
    listedModels,
    probeNotes
  };
  return probeCache;
}

export async function runLiveVideoEndpointProbe(
  ai: GoogleGenAI,
  _v1betaAi?: GoogleGenAI | null
): Promise<Record<string, any>> {
  await probeGoogleVideoCapabilities(ai, false);
  const results: Record<string, any> = {};

  const probes: Array<{ key: string; model: string; client: GoogleGenAI }> = [
    { key: 'gemini-omni-flash-preview', model: 'gemini-omni-flash-preview', client: ai },
    { key: 'gemini-omni-1.2-flash', model: 'gemini-omni-1.2-flash', client: ai }
  ];

  for (const p of probes) {
    // 1. Strict Free-Only guard: never probe paid-only models
    if (isPaidOnlyModel(p.model)) {
      results[p.key] = {
        ok: false,
        status: 403,
        isZeroLimit: true,
        runnable: false,
        recommendedBadge: 'PAID',
        skipped: true,
        error: `${p.model} requires Paid Tier billing and is blocked in Free-Only mode.`
      };
      continue;
    }

    // 2. Respect active cooldown window to avoid hammering 429 endpoints
    const cooldownRem = getModelRemainingCooldownSec(p.model);
    if (cooldownRem > 0) {
      const existing = getModelAuditRecord(p.model);
      results[p.key] = {
        ok: false,
        status: existing?.lastHttpStatus || 429,
        isZeroLimit: existing?.tierClassification === 'zero_limit',
        runnable: false,
        recommendedBadge: 'PAID',
        skippedCooldown: true,
        cooldownRemainingSec: cooldownRem,
        error: `Skipped to respect provider rate-limit cooldown (${cooldownRem}s remaining).`
      };
      continue;
    }

    try {
      const interaction: any = await (p.client as any).interactions.create({
        model: p.model,
        input: 'Minimal dark blue geometric ripple animation',
        background: false,
        store: false,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: '16:9'
        }
      }, { timeout: 30000 });

      const status = String(interaction?.status || 'completed').toLowerCase();
      const errorsArr = Array.isArray(interaction?.errors) ? interaction.errors : [];
      const errObj = interaction?.error || errorsArr[0] || null;
      const errText = errObj ? (errObj.message || JSON.stringify(errObj)) : '';
      const hasOutput = Boolean(
        interaction?.output_video?.data ||
        interaction?.output_video?.uri ||
        interaction?.outputs?.some((o: any) => o.type === 'video' && (o.data || o.uri))
      );
      const failed = status === 'failed' || !hasOutput;

      recordModelProbeOutcome({
        modelId: p.model,
        domain: 'video',
        apiVersion: 'v1',
        success: !failed,
        verifiedBinaryBytes: hasOutput,
        ...(failed
          ? {
              error: {
                httpStatus: 429,
                rawMsg: errText || 'Interaction failed or returned no playable video (limit: 0 on Free Tier).',
                isZeroLimit: true,
                errorCode: 'QUOTA_ZERO_LIMIT'
              }
            }
          : { note: `Verified runnable on current Free Tier key (${status}).` })
      });

      results[p.key] = {
        ok: !failed,
        status: failed ? 429 : 200,
        interactionStatus: status,
        runnable: !failed,
        recommendedBadge: failed ? 'PAID' : 'FREE TIER',
        ...(errText ? { error: errText } : {})
      };
      if (probeCache) {
        probeCache.probeNotes[p.key] = failed
          ? {
              badge: 'PAID',
              runnable: false,
              reason: errText || 'Interaction failed or returned no video on active key.',
              errorCode: 'QUOTA_ZERO_LIMIT'
            }
          : {
              badge: 'FREE TIER',
              runnable: true,
              reason: `Verified runnable on current key (${status}).`
            };
      }
    } catch (err: any) {
      const raw = String(err?.message || err);
      const httpStatus = Number(err?.status || err?.code) || (raw.includes('429') ? 429 : raw.includes('404') ? 404 : raw.includes('403') ? 403 : 400);
      const isZeroLimit = /limit:\s*0/i.test(raw) || raw.includes('RESOURCE_EXHAUSTED');
      const recommendedBadge: VideoAccessBadge =
        httpStatus === 404 ? 'UNAVAILABLE' : isZeroLimit || httpStatus === 403 ? 'PAID' : 'UNAVAILABLE';
      const errCode = isZeroLimit ? 'QUOTA_ZERO_LIMIT' : `HTTP_${httpStatus}`;

      recordModelProbeOutcome({
        modelId: p.model,
        domain: 'video',
        apiVersion: 'v1',
        success: false,
        error: {
          httpStatus,
          rawMsg: raw.slice(0, 300),
          isZeroLimit,
          errorCode: errCode
        }
      });

      results[p.key] = {
        ok: false,
        status: httpStatus,
        isZeroLimit,
        runnable: false,
        recommendedBadge,
        error: raw.slice(0, 300)
      };
      if (probeCache) {
        probeCache.probeNotes[p.key] = {
          badge: recommendedBadge,
          runnable: false,
          reason: raw.slice(0, 220),
          errorCode: errCode
        };
      }
    }
  }

  const anyFreeVideo = Object.values(results).some((r: any) => r?.ok && r?.runnable);
  recordDomainExecution({
    domain: 'video',
    requestedModel: 'gemini-omni-flash-preview',
    executionModel: anyFreeVideo ? 'gemini-omni-flash-preview' : undefined,
    success: anyFreeVideo,
    userSummaryMessage: anyFreeVideo
      ? 'Free-Tier Gemini Omni video synthesis is active.'
      : 'Video generation is unavailable on the active Free-Tier key because Google assigns limit: 0 for Omni and restricts Veo to paid billing.',
    ...(!anyFreeVideo
      ? {
          error: {
            httpStatus: 429,
            rawMsg: 'limit: 0 requests per day on Free Tier',
            isZeroLimit: true,
            errorCode: 'QUOTA_ZERO_LIMIT'
          }
        }
      : {})
  });

  return results;
}

export async function resolveTemporaryGoogleExecutionEngine(ai: GoogleGenAI | null): Promise<{
  executionModelId: string;
  executionProviderId: 'google-gemini' | 'google-veo';
  isListed: boolean;
}> {
  const probe = await probeGoogleVideoCapabilities(ai, false);
  if (probe.listedModels.includes('gemini-omni-flash-preview')) {
    return {
      executionModelId: 'gemini-omni-flash-preview',
      executionProviderId: 'google-gemini',
      isListed: true
    };
  }
  return {
    executionModelId: 'gemini-omni-flash-preview',
    executionProviderId: 'google-gemini',
    isListed: false
  };
}

export async function getVideoModelCatalog(ai: GoogleGenAI | null, forceRefresh = false): Promise<{
  models: VideoModelDescriptor[];
  listedGoogleModels: string[];
  probedAt: number;
}> {
  const probe = await probeGoogleVideoCapabilities(ai, forceRefresh);
  const geminiKeyReady = Boolean(ai);

  const omniPreviewNote = probe.probeNotes['gemini-omni-flash-preview'];
  const omni12Note = probe.probeNotes['gemini-omni-1.2-flash'];
  const veo31Note = probe.probeNotes['veo-3.1-generate-preview'];
  const veo31FastNote = probe.probeNotes['veo-3.1-fast-generate-preview'];
  const veo30Note = probe.probeNotes['veo-3.0-generate-001'];
  const veo20Note = probe.probeNotes['veo-2.0-generate-001'];

  const ALL_ASPECTS = ['16:9', '9:16', '1:1', '4:3', '3:4'] as const;
  const WIDE_VERTICAL = ['16:9', '9:16'] as const;

  const unsortedModels: VideoModelDescriptor[] = [
    // ================= GOOGLE VEO =================
    {
      id: 'veo-3.1-generate-preview',
      name: 'Google Veo 3.1',
      version: 'v3.1',
      providerId: 'google-veo',
      providerName: 'Google Veo',
      rankingScore: 98,
      qualityTier: 'TOP',
      accessBadge: veo31Note?.badge || 'UNAVAILABLE',
      isConfigured: geminiKeyReady && probe.listedModels.includes('veo-3.1-generate-preview'),
      isVerifiedRunnable: Boolean(veo31Note?.runnable),
      availabilityReason: veo31Note?.reason,
      supportedModes: ['text_to_video', 'image_to_video', 'reference_to_video', 'first_last_frame', 'storyboard_multi_clip'],
      supportedAspectRatios: [...WIDE_VERTICAL],
      supportedResolutions: ['720p', '1080p', '4k'],
      maxNativeResolution: '1080p',
      minDurationSec: 4,
      maxDurationSec: 8,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 3,
      supportsFirstLastFrame: true,
      supportsExtension: true,
      supportsEditing: false,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Flagship Google Veo 3.1 with photorealistic lighting, liquid physics, and synchronized native stereo audio.',
      endpointSummary: 'ai.models.generateVideos({ model: "veo-3.1-generate-preview" })',
      authEnvVar: 'GEMINI_API_KEY (Paid Tier)',
      category: 'cinematic',
      lastProbedAt: probe.probedAt
    },
    {
      id: 'kling-v4-pro',
      name: 'Kling 4.0 Pro',
      version: 'v4.0 Pro',
      providerId: 'kling',
      providerName: 'Kling AI',
      rankingScore: 96,
      qualityTier: 'TOP',
      accessBadge: hasEnv('KLING_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('KLING_API_KEY'),
      isVerifiedRunnable: hasEnv('KLING_API_KEY'),
      availabilityReason: hasEnv('KLING_API_KEY')
        ? 'KLING_API_KEY detected on server.'
        : 'Requires KLING_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'reference_to_video', 'first_last_frame', 'storyboard_multi_clip'],
      supportedAspectRatios: ['16:9', '9:16', '1:1'],
      supportedResolutions: ['720p', '1080p', '4k'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 15,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 10,
      supportsFirstLastFrame: true,
      supportsExtension: true,
      supportsEditing: true,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Latest Kling 4.0 Pro flagship for complex human motion, multi-character narrative coherence, and 10-reference consistency.',
      endpointSummary: 'POST https://api.klingai.com/v1/videos/text2video (kling-v4-pro)',
      authEnvVar: 'KLING_API_KEY',
      category: 'cinematic'
    },
    {
      id: 'seedance-2-5-pro',
      name: 'Seedance 2.5 Pro',
      version: 'v2.5 Pro',
      providerId: 'seedance',
      providerName: 'ByteDance Seedance',
      rankingScore: 94,
      qualityTier: 'TOP',
      accessBadge: hasEnv('SEEDANCE_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('SEEDANCE_API_KEY'),
      isVerifiedRunnable: hasEnv('SEEDANCE_API_KEY'),
      availabilityReason: hasEnv('SEEDANCE_API_KEY')
        ? 'SEEDANCE_API_KEY detected on server.'
        : 'Requires SEEDANCE_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'first_last_frame', 'storyboard_multi_clip'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['720p', '1080p', '4k'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 15,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 4,
      supportsFirstLastFrame: true,
      supportsExtension: true,
      supportsEditing: false,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'ByteDance Seedance 2.5 Pro flagship delivering multi-shot storytelling continuity, sharp commercial clarity, and end-frame lock.',
      endpointSummary: 'POST https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks',
      authEnvVar: 'SEEDANCE_API_KEY',
      category: 'cinematic'
    },
    {
      id: 'kling-v3-motion-control',
      name: 'Kling 3.0 Motion Control',
      version: 'v3.0 Motion',
      providerId: 'kling',
      providerName: 'Kling AI',
      rankingScore: 93,
      qualityTier: 'TOP',
      accessBadge: hasEnv('KLING_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('KLING_API_KEY'),
      isVerifiedRunnable: hasEnv('KLING_API_KEY'),
      availabilityReason: hasEnv('KLING_API_KEY')
        ? 'KLING_API_KEY detected on server.'
        : 'Requires KLING_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'reference_to_video', 'first_last_frame'],
      supportedAspectRatios: ['16:9', '9:16', '1:1'],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 10,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 6,
      supportsFirstLastFrame: true,
      supportsExtension: false,
      supportsEditing: true,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Dedicated Kling 3.0 Motion Control variant engineered for trajectory brushes, camera dolly paths, and actor pose tracking.',
      endpointSummary: 'POST https://api.klingai.com/v1/videos/image2video (motion_brush)',
      authEnvVar: 'KLING_API_KEY',
      category: 'avatar_motion'
    },
    {
      id: 'luma-ray-3-2',
      name: 'Luma Ray 3.2',
      version: 'v3.2',
      providerId: 'luma',
      providerName: 'Luma Dream Machine',
      rankingScore: 91,
      qualityTier: 'TOP',
      accessBadge: hasEnv('LUMA_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('LUMA_API_KEY'),
      isVerifiedRunnable: hasEnv('LUMA_API_KEY'),
      availabilityReason: hasEnv('LUMA_API_KEY')
        ? 'LUMA_API_KEY detected on server.'
        : 'Requires LUMA_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'first_last_frame', 'video_extend'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['720p', '1080p', '4k'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 10,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 4,
      supportsFirstLastFrame: true,
      supportsExtension: true,
      supportsEditing: false,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Luma Ray 3.2 reasoning-driven Dream Machine engine with natural spatial physics and smooth 3D orbital camera motion.',
      endpointSummary: 'POST https://api.lumalabs.ai/dream-machine/v1/generations',
      authEnvVar: 'LUMA_API_KEY',
      category: 'cinematic'
    },
    {
      id: 'wan-3-0-prime',
      name: 'Alibaba WAN 3.0 Prime',
      version: 'v3.0 Prime',
      providerId: 'wan',
      providerName: 'Alibaba WAN',
      rankingScore: 90,
      qualityTier: 'TOP',
      accessBadge: hasEnv('DASHSCOPE_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('DASHSCOPE_API_KEY'),
      isVerifiedRunnable: hasEnv('DASHSCOPE_API_KEY'),
      availabilityReason: hasEnv('DASHSCOPE_API_KEY')
        ? 'DASHSCOPE_API_KEY detected on server.'
        : 'Requires DASHSCOPE_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'reference_to_video', 'storyboard_multi_clip'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['720p', '1080p', '4k'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 15,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 10,
      supportsFirstLastFrame: true,
      supportsExtension: true,
      supportsEditing: true,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Alibaba WAN 3.0 Prime omni-creation model supporting deep multi-asset identity locks and coherent scene pacing.',
      endpointSummary: 'POST https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis',
      authEnvVar: 'DASHSCOPE_API_KEY',
      category: 'cinematic'
    },
    {
      id: 'minimax-h3-max',
      name: 'MiniMax H3 Max',
      version: 'v3 Max',
      providerId: 'hailuo',
      providerName: 'MiniMax Hailuo',
      rankingScore: 89,
      qualityTier: 'TOP',
      accessBadge: hasEnv('MINIMAX_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('MINIMAX_API_KEY'),
      isVerifiedRunnable: hasEnv('MINIMAX_API_KEY'),
      availabilityReason: hasEnv('MINIMAX_API_KEY')
        ? 'MINIMAX_API_KEY detected on server.'
        : 'Requires MINIMAX_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'reference_to_video'],
      supportedAspectRatios: ['16:9', '9:16', '1:1'],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 6,
      maxDurationSec: 10,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 3,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'MiniMax H3 Max expressive cinematography engine with fluid subject articulation and dramatic atmospheric motion.',
      endpointSummary: 'POST https://api.minimax.chat/v1/video_generation',
      authEnvVar: 'MINIMAX_API_KEY',
      category: 'avatar_motion'
    },
    {
      id: 'kling-v3-pro',
      name: 'Kling 3.0 Pro',
      version: 'v3.0 Pro',
      providerId: 'kling',
      providerName: 'Kling AI',
      rankingScore: 88,
      qualityTier: 'TOP',
      accessBadge: hasEnv('KLING_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('KLING_API_KEY'),
      isVerifiedRunnable: hasEnv('KLING_API_KEY'),
      availabilityReason: hasEnv('KLING_API_KEY')
        ? 'KLING_API_KEY detected on server.'
        : 'Requires KLING_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'reference_to_video', 'first_last_frame'],
      supportedAspectRatios: ['16:9', '9:16', '1:1'],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 10,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 4,
      supportsFirstLastFrame: true,
      supportsExtension: true,
      supportsEditing: false,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Kling 3.0 Pro balanced high-realism generator with reliable character facial fidelity and dynamic lighting.',
      endpointSummary: 'POST https://api.klingai.com/v1/videos/text2video (kling-v3)',
      authEnvVar: 'KLING_API_KEY',
      category: 'cinematic'
    },
    {
      id: 'veo-3.1-fast-generate-preview',
      name: 'Google Veo 3.1 Fast',
      version: 'v3.1 Fast',
      providerId: 'google-veo',
      providerName: 'Google Veo',
      rankingScore: 87,
      qualityTier: 'TOP',
      accessBadge: veo31FastNote?.badge || 'UNAVAILABLE',
      isConfigured: geminiKeyReady && probe.listedModels.includes('veo-3.1-fast-generate-preview'),
      isVerifiedRunnable: Boolean(veo31FastNote?.runnable),
      availabilityReason: veo31FastNote?.reason,
      supportedModes: ['text_to_video', 'image_to_video', 'storyboard_multi_clip'],
      supportedAspectRatios: [...WIDE_VERTICAL],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 4,
      maxDurationSec: 8,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 2,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'Low-latency Google Veo 3.1 Fast model tuned for rapid iterations with native sound synthesis.',
      endpointSummary: 'ai.models.generateVideos({ model: "veo-3.1-fast-generate-preview" })',
      authEnvVar: 'GEMINI_API_KEY (Paid Tier)',
      category: 'fast',
      lastProbedAt: probe.probedAt
    },

    // ================= MIDDLE — GOOD MODELS =================
    {
      id: 'gemini-omni-flash-preview',
      name: 'Gemini Omni Flash Preview',
      version: 'Omni Preview',
      providerId: 'google-gemini',
      providerName: 'Google Gemini',
      rankingScore: 84,
      qualityTier: 'MIDDLE',
      accessBadge: omniPreviewNote?.badge || (geminiKeyReady ? 'PAID' : 'UNAVAILABLE'),
      isConfigured: geminiKeyReady && probe.listedModels.includes('gemini-omni-flash-preview'),
      isVerifiedRunnable: Boolean(omniPreviewNote?.runnable),
      availabilityReason: omniPreviewNote?.reason,
      supportedModes: [
        'text_to_video',
        'image_to_video',
        'reference_to_video',
        'first_last_frame',
        'video_edit',
        'video_extend',
        'storyboard_multi_clip'
      ],
      supportedAspectRatios: [...WIDE_VERTICAL],
      supportedResolutions: ['360p', '720p', '1080p', '4k'],
      maxNativeResolution: '1080p',
      minDurationSec: 3,
      maxDurationSec: 15,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 6,
      supportsFirstLastFrame: true,
      supportsExtension: true,
      supportsEditing: true,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Google Interactions API video engine (billing-enabled GEMINI_API_KEY required; Free Tier has 0 Omni video quota).',
      endpointSummary: 'ai.interactions.create({ model: "gemini-omni-flash-preview", response_format: { type: "video" } })',
      authEnvVar: 'GEMINI_API_KEY (Paid Tier)',
      requestSchemaSummary: 'aspect_ratio (16:9 | 9:16), duration (3s-15s), resolution (360p-4k)',
      category: 'omni',
      lastProbedAt: probe.probedAt,
      lastProbeError: omniPreviewNote?.errorCode
    },
    {
      id: 'gemini-omni-1.2-flash',
      name: 'Gemini Omni 1.2 Flash',
      version: 'v1.2 Flash',
      providerId: 'google-gemini',
      providerName: 'Google Gemini',
      rankingScore: 83,
      qualityTier: 'MIDDLE',
      accessBadge: omni12Note?.badge || (geminiKeyReady ? 'PAID' : 'UNAVAILABLE'),
      isConfigured: geminiKeyReady,
      isVerifiedRunnable: Boolean(omni12Note?.runnable),
      availabilityReason: omni12Note?.reason,
      supportedModes: [
        'text_to_video',
        'image_to_video',
        'reference_to_video',
        'first_last_frame',
        'video_edit',
        'video_extend',
        'storyboard_multi_clip'
      ],
      supportedAspectRatios: [...WIDE_VERTICAL],
      supportedResolutions: ['360p', '720p', '1080p', '4k'],
      maxNativeResolution: '1080p',
      minDurationSec: 3,
      maxDurationSec: 15,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 6,
      supportsFirstLastFrame: true,
      supportsExtension: true,
      supportsEditing: true,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Gemini Interactions API v1beta video synthesis and multi-turn editing/extension model (billing-enabled key required).',
      endpointSummary: 'ai.interactions.create({ model: "gemini-omni-1.2-flash", response_format: { type: "video" } }) [v1beta]',
      authEnvVar: 'GEMINI_API_KEY (Paid Tier)',
      category: 'omni',
      lastProbedAt: probe.probedAt,
      lastProbeError: omni12Note?.errorCode
    },
    {
      id: 'veo-3.0-generate-001',
      name: 'Google Veo 3.0',
      version: 'v3.0',
      providerId: 'google-veo',
      providerName: 'Google Veo',
      rankingScore: 82,
      qualityTier: 'MIDDLE',
      accessBadge: veo30Note?.badge || 'UNAVAILABLE',
      isConfigured: geminiKeyReady && probe.listedModels.includes('veo-3.0-generate-001'),
      isVerifiedRunnable: Boolean(veo30Note?.runnable),
      availabilityReason: veo30Note?.reason,
      supportedModes: ['text_to_video', 'image_to_video', 'storyboard_multi_clip'],
      supportedAspectRatios: [...WIDE_VERTICAL],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 8,
      supportsAudio: true,
      supportsReferenceImages: false,
      maxReferenceImages: 0,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'Production Veo 3.0 cinematic generator with strong prompt adherence and synchronized audio.',
      endpointSummary: 'ai.models.generateVideos({ model: "veo-3.0-generate-001" })',
      authEnvVar: 'GEMINI_API_KEY (Paid Tier)',
      category: 'cinematic',
      lastProbedAt: probe.probedAt
    },
    {
      id: 'seedance-2-5-flash',
      name: 'Seedance 2.5 Flash',
      version: 'v2.5 Flash',
      providerId: 'seedance',
      providerName: 'ByteDance Seedance',
      rankingScore: 81,
      qualityTier: 'MIDDLE',
      accessBadge: hasEnv('SEEDANCE_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('SEEDANCE_API_KEY'),
      isVerifiedRunnable: hasEnv('SEEDANCE_API_KEY'),
      availabilityReason: hasEnv('SEEDANCE_API_KEY')
        ? 'SEEDANCE_API_KEY detected on server.'
        : 'Requires SEEDANCE_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'first_last_frame'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['480p', '720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 12,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 2,
      supportsFirstLastFrame: true,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'High-speed ByteDance Seedance 2.5 Flash optimized for rapid ad hooks and dynamic vertical reels.',
      endpointSummary: 'POST https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks',
      authEnvVar: 'SEEDANCE_API_KEY',
      category: 'fast'
    },
    {
      id: 'luma-ray-3',
      name: 'Luma Ray 3',
      version: 'v3.0',
      providerId: 'luma',
      providerName: 'Luma Dream Machine',
      rankingScore: 80,
      qualityTier: 'MIDDLE',
      accessBadge: hasEnv('LUMA_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('LUMA_API_KEY'),
      isVerifiedRunnable: hasEnv('LUMA_API_KEY'),
      availabilityReason: hasEnv('LUMA_API_KEY')
        ? 'LUMA_API_KEY detected on server.'
        : 'Requires LUMA_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'first_last_frame', 'video_extend'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 9,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 2,
      supportsFirstLastFrame: true,
      supportsExtension: true,
      supportsEditing: false,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Luma Ray 3 cinematic scene reasoning engine with keyframe bridging and continuous extension.',
      endpointSummary: 'POST https://api.lumalabs.ai/dream-machine/v1/generations',
      authEnvVar: 'LUMA_API_KEY',
      category: 'cinematic'
    },
    {
      id: 'pixverse-v6-max',
      name: 'PixVerse V6 Max',
      version: 'v6 Max',
      providerId: 'pixverse',
      providerName: 'PixVerse',
      rankingScore: 79,
      qualityTier: 'MIDDLE',
      accessBadge: hasEnv('PIXVERSE_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('PIXVERSE_API_KEY'),
      isVerifiedRunnable: hasEnv('PIXVERSE_API_KEY'),
      availabilityReason: hasEnv('PIXVERSE_API_KEY')
        ? 'PIXVERSE_API_KEY detected on server.'
        : 'Requires PIXVERSE_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'first_last_frame'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 10,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 3,
      supportsFirstLastFrame: true,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'PixVerse V6 Max with multi-lens camera choreography and crisp stylized/photoreal transitions.',
      endpointSummary: 'POST https://app-api.pixverse.ai/openapi/v2/video/generate/text',
      authEnvVar: 'PIXVERSE_API_KEY',
      category: 'cinematic'
    },
    {
      id: 'kling-v2-6-motion',
      name: 'Kling 2.6 Motion Control',
      version: 'v2.6 Motion',
      providerId: 'kling',
      providerName: 'Kling AI',
      rankingScore: 78,
      qualityTier: 'MIDDLE',
      accessBadge: hasEnv('KLING_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('KLING_API_KEY'),
      isVerifiedRunnable: hasEnv('KLING_API_KEY'),
      availabilityReason: hasEnv('KLING_API_KEY')
        ? 'KLING_API_KEY detected on server.'
        : 'Requires KLING_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'first_last_frame'],
      supportedAspectRatios: ['16:9', '9:16', '1:1'],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 10,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 2,
      supportsFirstLastFrame: true,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Kling 2.6 Motion Control edition supporting directional motion paths on uploaded keyframe assets.',
      endpointSummary: 'POST https://api.klingai.com/v1/videos/image2video',
      authEnvVar: 'KLING_API_KEY',
      category: 'avatar_motion'
    },
    {
      id: 'minimax-hailuo-2-3',
      name: 'Hailuo 2.3',
      version: 'v2.3',
      providerId: 'hailuo',
      providerName: 'MiniMax Hailuo',
      rankingScore: 77,
      qualityTier: 'MIDDLE',
      accessBadge: hasEnv('MINIMAX_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('MINIMAX_API_KEY'),
      isVerifiedRunnable: hasEnv('MINIMAX_API_KEY'),
      availabilityReason: hasEnv('MINIMAX_API_KEY')
        ? 'MINIMAX_API_KEY detected on server.'
        : 'Requires MINIMAX_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'reference_to_video'],
      supportedAspectRatios: ['16:9', '9:16', '1:1'],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 6,
      maxDurationSec: 10,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 2,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'MiniMax Hailuo 2.3 vibrant character motion and abstract visual storytelling engine.',
      endpointSummary: 'POST https://api.minimax.chat/v1/video_generation',
      authEnvVar: 'MINIMAX_API_KEY',
      category: 'avatar_motion'
    },
    {
      id: 'wan-2-6-pro',
      name: 'Alibaba WAN 2.6 Pro',
      version: 'v2.6 Pro',
      providerId: 'wan',
      providerName: 'Alibaba WAN',
      rankingScore: 75,
      qualityTier: 'MIDDLE',
      accessBadge: hasEnv('DASHSCOPE_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('DASHSCOPE_API_KEY'),
      isVerifiedRunnable: hasEnv('DASHSCOPE_API_KEY'),
      availabilityReason: hasEnv('DASHSCOPE_API_KEY')
        ? 'DASHSCOPE_API_KEY detected on server.'
        : 'Requires DASHSCOPE_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'reference_to_video'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 10,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 4,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'Alibaba WAN 2.6 Pro offering strong subject-preserving reference shots and multi-aspect framing.',
      endpointSummary: 'POST https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis',
      authEnvVar: 'DASHSCOPE_API_KEY',
      category: 'cinematic'
    },
    {
      id: 'higgsfield-cinema-studio',
      name: 'Higgsfield Cinema Studio',
      version: 'v2.0',
      providerId: 'higgsfield',
      providerName: 'Higgsfield',
      rankingScore: 74,
      qualityTier: 'MIDDLE',
      accessBadge: hasEnv('HIGGSFIELD_API_KEY') ? 'PAID' : 'COMING SOON',
      isConfigured: hasEnv('HIGGSFIELD_API_KEY'),
      isVerifiedRunnable: hasEnv('HIGGSFIELD_API_KEY'),
      availabilityReason: hasEnv('HIGGSFIELD_API_KEY')
        ? 'HIGGSFIELD_API_KEY detected on server.'
        : 'Awaits HIGGSFIELD_API_KEY; temporarily routes via Google Video engine when selected.',
      supportedModes: ['image_to_video', 'text_to_video'],
      supportedAspectRatios: ['16:9', '9:16', '1:1'],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 8,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 2,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Higgsfield Cinema Studio director camera-rig motion presets and character choreography.',
      endpointSummary: 'External Higgsfield Cloud API adapter',
      authEnvVar: 'HIGGSFIELD_API_KEY',
      category: 'experimental'
    },
    {
      id: 'seedance-2-0-pro',
      name: 'Seedance 2.0 Pro',
      version: 'v2.0 Pro',
      providerId: 'seedance',
      providerName: 'ByteDance Seedance',
      rankingScore: 73,
      qualityTier: 'MIDDLE',
      accessBadge: hasEnv('SEEDANCE_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('SEEDANCE_API_KEY'),
      isVerifiedRunnable: hasEnv('SEEDANCE_API_KEY'),
      availabilityReason: hasEnv('SEEDANCE_API_KEY')
        ? 'SEEDANCE_API_KEY detected on server.'
        : 'Requires SEEDANCE_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'first_last_frame'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['480p', '720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 10,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 2,
      supportsFirstLastFrame: true,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'ByteDance Seedance 2.0 Pro dependable product showcase and lifestyle video model.',
      endpointSummary: 'POST https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks',
      authEnvVar: 'SEEDANCE_API_KEY',
      category: 'cinematic'
    },
    {
      id: 'kling-v2-master',
      name: 'Kling 2.0 Master',
      version: 'v2.0 Master',
      providerId: 'kling',
      providerName: 'Kling AI',
      rankingScore: 71,
      qualityTier: 'MIDDLE',
      accessBadge: hasEnv('KLING_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('KLING_API_KEY'),
      isVerifiedRunnable: hasEnv('KLING_API_KEY'),
      availabilityReason: hasEnv('KLING_API_KEY')
        ? 'KLING_API_KEY detected on server.'
        : 'Requires KLING_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'first_last_frame'],
      supportedAspectRatios: ['16:9', '9:16', '1:1'],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 10,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 2,
      supportsFirstLastFrame: true,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: true,
      description: 'Kling 2.0 Master photorealistic motion & camera dynamics engine (preserved legacy preset).',
      endpointSummary: 'POST https://api.klingai.com/v1/videos/text2video | image2video',
      authEnvVar: 'KLING_API_KEY',
      category: 'cinematic'
    },
    {
      id: 'pixverse-v6',
      name: 'PixVerse V6',
      version: 'v6.0',
      providerId: 'pixverse',
      providerName: 'PixVerse',
      rankingScore: 70,
      qualityTier: 'MIDDLE',
      accessBadge: hasEnv('PIXVERSE_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('PIXVERSE_API_KEY'),
      isVerifiedRunnable: hasEnv('PIXVERSE_API_KEY'),
      availabilityReason: hasEnv('PIXVERSE_API_KEY')
        ? 'PIXVERSE_API_KEY detected on server.'
        : 'Requires PIXVERSE_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'first_last_frame'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['480p', '720p', '1080p'],
      maxNativeResolution: '1080p',
      minDurationSec: 5,
      maxDurationSec: 8,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 2,
      supportsFirstLastFrame: true,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'PixVerse V6 responsive multi-style creator video model with smooth stylization.',
      endpointSummary: 'POST https://app-api.pixverse.ai/openapi/v2/video/generate/text',
      authEnvVar: 'PIXVERSE_API_KEY',
      category: 'fast'
    },

    // ================= BOTTOM — BASIC MODELS =================
    {
      id: 'wan-2-5',
      name: 'Alibaba WAN 2.5',
      version: 'v2.5',
      providerId: 'wan',
      providerName: 'Alibaba WAN',
      rankingScore: 64,
      qualityTier: 'BOTTOM',
      accessBadge: hasEnv('DASHSCOPE_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('DASHSCOPE_API_KEY'),
      isVerifiedRunnable: hasEnv('DASHSCOPE_API_KEY'),
      availabilityReason: hasEnv('DASHSCOPE_API_KEY')
        ? 'DASHSCOPE_API_KEY detected on server.'
        : 'Requires DASHSCOPE_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['480p', '720p', '1080p'],
      maxNativeResolution: '720p',
      minDurationSec: 5,
      maxDurationSec: 10,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 1,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'Alibaba WAN 2.5 standard synthesis preset for lightweight prototyping.',
      endpointSummary: 'POST https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis',
      authEnvVar: 'DASHSCOPE_API_KEY',
      category: 'fast'
    },
    {
      id: 'luma-ray-2',
      name: 'Luma Ray 2',
      version: 'v2.0',
      providerId: 'luma',
      providerName: 'Luma Dream Machine',
      rankingScore: 62,
      qualityTier: 'BOTTOM',
      accessBadge: hasEnv('LUMA_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('LUMA_API_KEY'),
      isVerifiedRunnable: hasEnv('LUMA_API_KEY'),
      availabilityReason: hasEnv('LUMA_API_KEY')
        ? 'LUMA_API_KEY detected on server.'
        : 'Requires LUMA_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'first_last_frame', 'video_extend'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '720p',
      minDurationSec: 5,
      maxDurationSec: 9,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 2,
      supportsFirstLastFrame: true,
      supportsExtension: true,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'Luma Ray 2 baseline physics & keyframe interpolation model (preserved legacy preset).',
      endpointSummary: 'POST https://api.lumalabs.ai/dream-machine/v1/generations',
      authEnvVar: 'LUMA_API_KEY',
      category: 'cinematic'
    },
    {
      id: 'pixverse-v5-6',
      name: 'PixVerse V5.6',
      version: 'v5.6',
      providerId: 'pixverse',
      providerName: 'PixVerse',
      rankingScore: 60,
      qualityTier: 'BOTTOM',
      accessBadge: hasEnv('PIXVERSE_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('PIXVERSE_API_KEY'),
      isVerifiedRunnable: hasEnv('PIXVERSE_API_KEY'),
      availabilityReason: hasEnv('PIXVERSE_API_KEY')
        ? 'PIXVERSE_API_KEY detected on server.'
        : 'Requires PIXVERSE_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['360p', '720p'],
      maxNativeResolution: '720p',
      minDurationSec: 5,
      maxDurationSec: 8,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 1,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'PixVerse V5.6 earlier stylized generation preset.',
      endpointSummary: 'POST https://app-api.pixverse.ai/openapi/v2/video/generate/text',
      authEnvVar: 'PIXVERSE_API_KEY',
      category: 'fast'
    },
    {
      id: 'minimax-hailuo-02',
      name: 'Hailuo 02',
      version: 'v02',
      providerId: 'hailuo',
      providerName: 'MiniMax Hailuo',
      rankingScore: 58,
      qualityTier: 'BOTTOM',
      accessBadge: hasEnv('MINIMAX_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('MINIMAX_API_KEY'),
      isVerifiedRunnable: hasEnv('MINIMAX_API_KEY'),
      availabilityReason: hasEnv('MINIMAX_API_KEY')
        ? 'MINIMAX_API_KEY detected on server.'
        : 'Requires MINIMAX_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'reference_to_video'],
      supportedAspectRatios: ['16:9', '9:16', '1:1'],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '720p',
      minDurationSec: 6,
      maxDurationSec: 10,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 1,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'MiniMax Hailuo-02 earlier character motion model (preserved legacy preset).',
      endpointSummary: 'POST https://api.minimax.chat/v1/video_generation',
      authEnvVar: 'MINIMAX_API_KEY',
      category: 'avatar_motion'
    },
    {
      id: 'seedance-1-0-pro',
      name: 'Seedance 1.0 Pro',
      version: 'v1.0 Pro',
      providerId: 'seedance',
      providerName: 'ByteDance Seedance',
      rankingScore: 55,
      qualityTier: 'BOTTOM',
      accessBadge: hasEnv('SEEDANCE_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('SEEDANCE_API_KEY'),
      isVerifiedRunnable: hasEnv('SEEDANCE_API_KEY'),
      availabilityReason: hasEnv('SEEDANCE_API_KEY')
        ? 'SEEDANCE_API_KEY detected on server.'
        : 'Requires SEEDANCE_API_KEY; temporarily executes via configured Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'first_last_frame'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['480p', '720p', '1080p'],
      maxNativeResolution: '720p',
      minDurationSec: 5,
      maxDurationSec: 10,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 2,
      supportsFirstLastFrame: true,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'ByteDance Seedance 1.0 Pro legacy narrative model (preserved baseline preset).',
      endpointSummary: 'POST https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks',
      authEnvVar: 'SEEDANCE_API_KEY',
      category: 'cinematic'
    },
    {
      id: 'veo-2.0-generate-001',
      name: 'Google Veo 2.0',
      version: 'v2.0',
      providerId: 'google-veo',
      providerName: 'Google Veo',
      rankingScore: 52,
      qualityTier: 'BOTTOM',
      accessBadge: veo20Note?.badge || 'UNAVAILABLE',
      isConfigured: geminiKeyReady && probe.listedModels.includes('veo-2.0-generate-001'),
      isVerifiedRunnable: Boolean(veo20Note?.runnable),
      availabilityReason: veo20Note?.reason,
      supportedModes: ['text_to_video', 'image_to_video'],
      supportedAspectRatios: [...WIDE_VERTICAL],
      supportedResolutions: ['720p'],
      maxNativeResolution: '720p',
      minDurationSec: 5,
      maxDurationSec: 8,
      supportsAudio: false,
      supportsReferenceImages: false,
      maxReferenceImages: 0,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: false,
      description: 'Earlier generation Veo 2.0 silent video baseline.',
      endpointSummary: 'ai.models.generateVideos({ model: "veo-2.0-generate-001" })',
      authEnvVar: 'GEMINI_API_KEY (Paid Tier)',
      category: 'cinematic',
      lastProbedAt: probe.probedAt
    },
    {
      id: 'higgsfield-dop-turbo',
      name: 'Higgsfield DoP Turbo',
      version: 'v1 Turbo',
      providerId: 'higgsfield',
      providerName: 'Higgsfield',
      rankingScore: 48,
      qualityTier: 'BOTTOM',
      accessBadge: hasEnv('HIGGSFIELD_API_KEY') ? 'PAID' : 'COMING SOON',
      isConfigured: hasEnv('HIGGSFIELD_API_KEY'),
      isVerifiedRunnable: hasEnv('HIGGSFIELD_API_KEY'),
      availabilityReason: hasEnv('HIGGSFIELD_API_KEY')
        ? 'HIGGSFIELD_API_KEY detected on server.'
        : 'Awaits HIGGSFIELD_API_KEY configuration.',
      supportedModes: ['image_to_video', 'text_to_video'],
      supportedAspectRatios: ['16:9', '9:16', '1:1'],
      supportedResolutions: ['720p', '1080p'],
      maxNativeResolution: '720p',
      minDurationSec: 5,
      maxDurationSec: 5,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 1,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: true,
      supportsMultiClipOrchestration: false,
      description: 'Higgsfield DoP Turbo director-camera choreography adapter (preserved baseline preset).',
      endpointSummary: 'External Higgsfield Cloud API adapter',
      authEnvVar: 'HIGGSFIELD_API_KEY',
      category: 'experimental'
    },
    {
      id: 'kling-v1-6',
      name: 'Kling 1.6 Standard',
      version: 'v1.6',
      providerId: 'kling',
      providerName: 'Kling AI',
      rankingScore: 46,
      qualityTier: 'BOTTOM',
      accessBadge: hasEnv('KLING_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('KLING_API_KEY'),
      isVerifiedRunnable: hasEnv('KLING_API_KEY'),
      availabilityReason: hasEnv('KLING_API_KEY')
        ? 'KLING_API_KEY detected on server.'
        : 'Requires KLING_API_KEY; temporarily routes via Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video'],
      supportedAspectRatios: ['16:9', '9:16', '1:1'],
      supportedResolutions: ['720p'],
      maxNativeResolution: '720p',
      minDurationSec: 5,
      maxDurationSec: 5,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 1,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: false,
      description: 'Kling 1.6 basic generation preset retained for legacy compatibility.',
      endpointSummary: 'POST https://api.klingai.com/v1/videos/text2video',
      authEnvVar: 'KLING_API_KEY',
      category: 'fast'
    },
    {
      id: 'wan-2-1-plus',
      name: 'Alibaba WAN 2.1 Plus',
      version: 'v2.1 Plus',
      providerId: 'wan',
      providerName: 'Alibaba WAN',
      rankingScore: 44,
      qualityTier: 'BOTTOM',
      accessBadge: hasEnv('DASHSCOPE_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('DASHSCOPE_API_KEY'),
      isVerifiedRunnable: hasEnv('DASHSCOPE_API_KEY'),
      availabilityReason: hasEnv('DASHSCOPE_API_KEY')
        ? 'DASHSCOPE_API_KEY detected on server.'
        : 'Requires DASHSCOPE_API_KEY; temporarily routes via Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['480p', '720p'],
      maxNativeResolution: '720p',
      minDurationSec: 5,
      maxDurationSec: 5,
      supportsAudio: false,
      supportsReferenceImages: true,
      maxReferenceImages: 1,
      supportsFirstLastFrame: false,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'Alibaba Tongyi Wanxiang 2.1 Plus legacy baseline model (preserved).',
      endpointSummary: 'POST https://dashscope-intl.aliyuncs.com/api/v1/services/aigc/video-generation/video-synthesis',
      authEnvVar: 'DASHSCOPE_API_KEY',
      category: 'fast'
    },
    {
      id: 'pixverse-v4',
      name: 'PixVerse v4',
      version: 'v4.0',
      providerId: 'pixverse',
      providerName: 'PixVerse',
      rankingScore: 40,
      qualityTier: 'BOTTOM',
      accessBadge: hasEnv('PIXVERSE_API_KEY') ? 'PAID' : 'UNAVAILABLE',
      isConfigured: hasEnv('PIXVERSE_API_KEY'),
      isVerifiedRunnable: hasEnv('PIXVERSE_API_KEY'),
      availabilityReason: hasEnv('PIXVERSE_API_KEY')
        ? 'PIXVERSE_API_KEY detected on server.'
        : 'Requires PIXVERSE_API_KEY; temporarily routes via Google Video engine when selected.',
      supportedModes: ['text_to_video', 'image_to_video', 'first_last_frame'],
      supportedAspectRatios: [...ALL_ASPECTS],
      supportedResolutions: ['360p', '720p'],
      maxNativeResolution: '720p',
      minDurationSec: 5,
      maxDurationSec: 8,
      supportsAudio: true,
      supportsReferenceImages: true,
      maxReferenceImages: 2,
      supportsFirstLastFrame: true,
      supportsExtension: false,
      supportsEditing: false,
      supportsMotionControl: false,
      supportsMultiClipOrchestration: true,
      description: 'PixVerse v4 baseline creative animation adapter (preserved).',
      endpointSummary: 'POST https://app-api.pixverse.ai/openapi/v2/video/generate/text',
      authEnvVar: 'PIXVERSE_API_KEY',
      category: 'fast'
    }
  ];

  // Strictly ranked BEST -> WORST by configurable rankingScore
  const models = [...unsortedModels].sort((a, b) => b.rankingScore - a.rankingScore);

  return {
    models,
    listedGoogleModels: probe.listedModels,
    probedAt: probe.probedAt
  };
}
