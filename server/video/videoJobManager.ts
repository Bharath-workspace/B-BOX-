import crypto from 'crypto';
import { GoogleGenAI } from '@google/genai';
import {
  readStoredMediaBuffer,
  storeGeneratedVideoBuffer
} from './videoAssetStore.ts';
import {
  getVideoModelCatalog,
  resolveTemporaryGoogleExecutionEngine
} from './videoProviderRegistry.ts';
import {
  composeMultiClipVideo,
  probeVideoStream,
  scaleClipToTargetResolution
} from './videoCompositionService.ts';
import {
  assertFreeTierExecutionAllowed,
  recordDomainExecution,
  recordModelProbeOutcome
} from '../studio/freeTierGuard.ts';
import { readStoredMediaBuffer as readStoredFileInfo } from './videoAssetStore.ts';
import type {
  VideoAspectRatio,
  VideoClipJob,
  VideoGenerationMode,
  VideoJobRecord,
  VideoKeyframeConfig,
  VideoProjectAsset,
  VideoProviderId,
  VideoResolution,
  VideoSceneClipPlan
} from '../../types/video.ts';

interface JobRuntime {
  record: VideoJobRecord;
  assets: VideoProjectAsset[];
  motionCue?: string;
  keyframeConfig?: Partial<VideoKeyframeConfig>;
  audioMediaUrl?: string;
  abortController: AbortController;
  getAiClient: () => GoogleGenAI | null;
  getV1BetaAiClient?: () => GoogleGenAI | null;
  parseError: (err: any) => { httpStatus: number; rawMsg: string; errorCode: string };
}

const jobsRuntime = new Map<string, JobRuntime>();

function normalizeOmniAspectRatio(ar: VideoAspectRatio): '16:9' | '9:16' {
  return ar === '9:16' || ar === '3:4' ? '9:16' : '16:9';
}

function normalizeOmniNativeResolution(res: VideoResolution): '360p' | '720p' | '1080p' | '4k' {
  if (res === '120p' || res === '360p') return '360p';
  if (res === '420p' || res === '480p' || res === '720p') return '720p';
  if (res === '1080p') return '1080p';
  if (res === '4k') return '4k';
  // 6k / 8k generate at maximum native 1080p then scale via FFmpeg Lanczos
  return '1080p';
}

function clampDurationForModel(sec: number, minSec: number, maxSec: number): number {
  const num = Number.isFinite(sec) ? Math.round(sec) : minSec;
  return Math.max(minSec, Math.min(maxSec, num));
}

function buildEffectivePrompt(
  basePrompt: string,
  motionCue?: string,
  keyframeConfig?: Partial<VideoKeyframeConfig>
): string {
  const parts = [basePrompt.trim()];
  if (motionCue && motionCue.trim()) {
    parts.push(`Motion Choreography: ${motionCue.trim()}`);
  }
  if (keyframeConfig?.motionState && keyframeConfig.motionState.trim()) {
    parts.push(`Keyframe Motion State: ${keyframeConfig.motionState.trim()}`);
  }
  return parts.join(' | ');
}

function buildInteractionsInput(params: {
  prompt: string;
  assets: VideoProjectAsset[];
  referenceAssetIds?: string[];
  keyframeConfig?: Partial<VideoKeyframeConfig>;
  mode: VideoGenerationMode;
}): any {
  const parts: any[] = [];
  const selectedIds = params.referenceAssetIds && params.referenceAssetIds.length > 0
    ? new Set(params.referenceAssetIds)
    : null;

  const relevantAssets = params.assets.filter(a => !selectedIds || selectedIds.has(a.id));

  const startFrame =
    (params.keyframeConfig?.startAssetId
      ? params.assets.find(a => a.id === params.keyframeConfig?.startAssetId && a.kind === 'image')
      : undefined) ||
    relevantAssets.find(a => a.role === 'start_frame' && a.kind === 'image');

  const endFrame =
    (params.keyframeConfig?.endAssetId
      ? params.assets.find(a => a.id === params.keyframeConfig?.endAssetId && a.kind === 'image')
      : undefined) ||
    relevantAssets.find(a => a.role === 'end_frame' && a.kind === 'image');

  const otherImages = relevantAssets
    .filter(a => a.kind === 'image' && a.id !== startFrame?.id && a.id !== endFrame?.id)
    .slice(0, 4);
  const refVideos = relevantAssets.filter(a => a.kind === 'video').slice(0, 1);

  const pushAssetInline = (asset: VideoProjectAsset, label: string) => {
    const media = readStoredMediaBuffer(asset.mediaUrl);
    if (!media) return;
    parts.push({ type: 'text', text: label });
    parts.push({
      type: asset.kind === 'video' ? 'video' : 'image',
      mime_type: media.mimeType || asset.mimeType,
      data: media.buffer.toString('base64')
    });
  };

  if (startFrame) {
    pushAssetInline(startFrame, 'Starting keyframe image:');
  }
  if (endFrame && (params.mode === 'first_last_frame' || Boolean(params.keyframeConfig?.endAssetId))) {
    pushAssetInline(endFrame, 'Ending keyframe image for interpolation:');
  }
  otherImages.forEach((img, idx) => {
    pushAssetInline(img, `Reference visual (${img.role.replace(/_/g, ' ')}) #${idx + 1}:`);
  });
  refVideos.forEach((vid) => {
    pushAssetInline(vid, 'Reference video clip:');
  });

  if (parts.length === 0) {
    return params.prompt;
  }

  parts.push({ type: 'text', text: params.prompt });
  return parts;
}

async function downloadVideoUriWithKey(uri: string, apiKey?: string): Promise<Buffer> {
  const headers: Record<string, string> = {};
  if (apiKey && uri.includes('generativelanguage.googleapis.com')) {
    headers['x-goog-api-key'] = apiKey;
  }
  const resp = await fetch(uri, { headers });
  if (!resp.ok) {
    throw new Error(`Failed to fetch generated video asset (HTTP ${resp.status})`);
  }
  const arr = await resp.arrayBuffer();
  return Buffer.from(arr);
}

function serializeInteractionDiagnostics(interaction: any): string {
  const errorsArr = Array.isArray(interaction?.errors) ? interaction.errors : [];
  const errObj = interaction?.error || errorsArr[0];
  const baseErr =
    errObj?.message ||
    errObj?.status ||
    (errObj ? JSON.stringify(errObj) : '');
  const extraParts: string[] = [];
  if (errObj?.code) extraParts.push(`code=${errObj.code}`);
  if (interaction?.status) extraParts.push(`status=${interaction.status}`);
  if (Array.isArray(interaction?.outputs) && interaction.outputs.length > 0) {
    extraParts.push(`outputs=${interaction.outputs.length}`);
  }
  if (Array.isArray(interaction?.steps) && interaction.steps.length > 0) {
    extraParts.push(`steps=${interaction.steps.length}`);
  }
  const detail = extraParts.length > 0 ? ` (${extraParts.join(', ')})` : '';
  return baseErr
    ? `Gemini Omni interaction failed: ${baseErr}${detail}`
    : `Gemini Omni video generation requires a billing-enabled GEMINI_API_KEY (Free Tier quota is limit: 0)${detail}. Select a billing-enabled key in Settings > Secrets.`;
}

async function maybeScaleClipOutput(params: {
  mediaUrl: string;
  aspectRatio: VideoAspectRatio;
  nativeResolution: VideoResolution;
  targetResolution: VideoResolution;
}): Promise<{
  mediaUrl: string;
  nativeResolution: VideoResolution;
  targetResolution: VideoResolution;
  wasUpscaled: boolean;
  actualWidth?: number;
  actualHeight?: number;
}> {
  const { mediaUrl, aspectRatio, nativeResolution, targetResolution } = params;
  if (targetResolution === nativeResolution) {
    return {
      mediaUrl,
      nativeResolution,
      targetResolution,
      wasUpscaled: false
    };
  }
  try {
    const scaled = await scaleClipToTargetResolution({
      mediaUrl,
      aspectRatio,
      targetResolution,
      nativeResolution
    });
    return {
      mediaUrl: scaled.mediaUrl,
      nativeResolution,
      targetResolution,
      wasUpscaled: scaled.wasUpscaled,
      actualWidth: scaled.width,
      actualHeight: scaled.height
    };
  } catch (err: any) {
    console.warn('[VideoJobManager] Clip resolution scaling fallback to native output:', err?.message || err);
    return {
      mediaUrl,
      nativeResolution,
      targetResolution: nativeResolution,
      wasUpscaled: false
    };
  }
}

async function executeGeminiOmniClip(params: {
  ai: GoogleGenAI;
  apiKeyForUri?: string;
  executionModelId: string;
  clip: VideoClipJob;
  assets: VideoProjectAsset[];
  referenceAssetIds?: string[];
  motionCue?: string;
  keyframeConfig?: Partial<VideoKeyframeConfig>;
  mode: VideoGenerationMode;
  previousInteractionId?: string;
  signal: AbortSignal;
}): Promise<{
  mediaUrl: string;
  interactionId?: string;
  mimeType: string;
  nativeResolution: VideoResolution;
  targetResolution: VideoResolution;
  wasUpscaled: boolean;
  actualWidth?: number;
  actualHeight?: number;
}> {
  const { ai, clip, signal, executionModelId } = params;
  const durationClamped = clampDurationForModel(
    clip.durationSec,
    3,
    params.mode === 'first_last_frame' ? 10 : 15
  );

  const effectivePrompt = buildEffectivePrompt(clip.prompt, params.motionCue, params.keyframeConfig);
  const inputPayload = buildInteractionsInput({
    prompt: effectivePrompt,
    assets: params.assets,
    referenceAssetIds: params.referenceAssetIds,
    keyframeConfig: params.keyframeConfig,
    mode: params.mode
  });

  const targetResolution = clip.targetResolution || clip.resolution;
  const nativeOmniRes = normalizeOmniNativeResolution(targetResolution);

  const body: any = {
    model: executionModelId,
    input: inputPayload,
    background: false,
    store: true,
    stream: false,
    response_format: {
      type: 'video',
      aspect_ratio: normalizeOmniAspectRatio(clip.aspectRatio),
      duration: `${durationClamped}s`,
      resolution: nativeOmniRes
    }
  };

  if (params.previousInteractionId) {
    body.previous_interaction_id = params.previousInteractionId;
  }

  let interaction: any = await (ai as any).interactions.create(body, {
    timeout: 300000,
    signal
  });

  const interactionId = interaction?.id;
  const pollStart = Date.now();
  while (
    interaction &&
    ['in_progress', 'requires_action', 'queued', 'pending', 'running'].includes(String(interaction.status || '').toLowerCase())
  ) {
    if (signal.aborted) {
      throw new Error('Job cancelled by user.');
    }
    if (Date.now() - pollStart > 300_000) {
      throw new Error('Video generation timed out after 5 minutes waiting for upstream completion.');
    }
    await new Promise(resolve => setTimeout(resolve, 4000));
    interaction = await (ai as any).interactions.get(interactionId);
  }

  if (String(interaction?.status || '').toLowerCase() === 'failed') {
    const diagMsg = serializeInteractionDiagnostics(interaction);
    const err: any = new Error(diagMsg);
    const errorsArr = Array.isArray(interaction?.errors) ? interaction.errors : [];
    const firstErr = interaction?.error || errorsArr[0];
    err.errorCode = firstErr?.code
      ? String(firstErr.code)
      : 'QUOTA_ZERO_LIMIT';
    throw err;
  }

  let videoDataBase64: string | undefined = interaction?.output_video?.data;
  let videoMime: string = interaction?.output_video?.mime_type || 'video/mp4';
  let videoUri: string | undefined = interaction?.output_video?.uri;

  if (!videoDataBase64 && !videoUri && Array.isArray(interaction?.outputs)) {
    const found = interaction.outputs.find((o: any) => o.type === 'video' && (o.data || o.uri));
    if (found) {
      videoDataBase64 = found.data;
      videoUri = found.uri;
      if (found.mime_type) videoMime = found.mime_type;
    }
  }

  if (!videoDataBase64 && !videoUri && Array.isArray(interaction?.steps)) {
    for (const step of interaction.steps) {
      const vid = step?.content?.find((c: any) => c.type === 'video');
      if (vid && (vid.data || vid.uri)) {
        videoDataBase64 = vid.data;
        videoUri = vid.uri;
        if (vid.mime_type) videoMime = vid.mime_type;
        break;
      }
    }
  }

  let videoBuffer: Buffer | null = null;
  if (videoDataBase64) {
    videoBuffer = Buffer.from(videoDataBase64, 'base64');
  } else if (videoUri) {
    videoBuffer = await downloadVideoUriWithKey(videoUri, params.apiKeyForUri);
  }

  if (!videoBuffer || videoBuffer.length < 512) {
    throw new Error('Upstream interaction finished without returning playable video bytes.');
  }

  const saved = storeGeneratedVideoBuffer(videoBuffer, videoMime, 'vclip');
  const storedEntry = readStoredFileInfo(saved.mediaUrl);
  if (storedEntry?.filePath) {
    const streamInfo = await probeVideoStream(storedEntry.filePath);
    if (!streamInfo.width || !streamInfo.height) {
      throw new Error('Generated video artifact failed media stream verification (no playable video track).');
    }
  }
  const scaled = await maybeScaleClipOutput({
    mediaUrl: saved.mediaUrl,
    aspectRatio: clip.aspectRatio,
    nativeResolution: nativeOmniRes,
    targetResolution
  });

  return {
    mediaUrl: scaled.mediaUrl,
    interactionId,
    mimeType: videoMime,
    nativeResolution: scaled.nativeResolution,
    targetResolution: scaled.targetResolution,
    wasUpscaled: scaled.wasUpscaled,
    actualWidth: scaled.actualWidth,
    actualHeight: scaled.actualHeight
  };
}

async function executeVeoClip(params: {
  ai: GoogleGenAI;
  apiKeyForUri?: string;
  executionModelId: string;
  clip: VideoClipJob;
  assets: VideoProjectAsset[];
  motionCue?: string;
  keyframeConfig?: Partial<VideoKeyframeConfig>;
  signal: AbortSignal;
}): Promise<{
  mediaUrl: string;
  operationName?: string;
  mimeType: string;
  nativeResolution: VideoResolution;
  targetResolution: VideoResolution;
  wasUpscaled: boolean;
  actualWidth?: number;
  actualHeight?: number;
}> {
  const { ai, clip, signal, executionModelId } = params;
  if (typeof (ai.models as any).generateVideos !== 'function') {
    throw new Error('Veo generateVideos API is unavailable in the active SDK/runtime.');
  }

  const startImg =
    (params.keyframeConfig?.startAssetId
      ? params.assets.find(a => a.id === params.keyframeConfig?.startAssetId && a.kind === 'image')
      : undefined) ||
    params.assets.find(a => a.kind === 'image' && (a.role === 'start_frame' || a.role === 'reference_image'));

  let imagePayload: any;
  if (startImg) {
    const stored = readStoredMediaBuffer(startImg.mediaUrl);
    if (stored) {
      imagePayload = {
        imageBytes: stored.buffer.toString('base64'),
        mimeType: stored.mimeType
      };
    }
  }

  const effectivePrompt = buildEffectivePrompt(clip.prompt, params.motionCue, params.keyframeConfig);

  let operation: any = await (ai.models as any).generateVideos({
    model: executionModelId,
    prompt: effectivePrompt,
    ...(imagePayload ? { image: imagePayload } : {}),
    config: {
      aspectRatio: normalizeOmniAspectRatio(clip.aspectRatio),
      numberOfVideos: 1
    }
  });

  const opName = operation?.name;
  const startedAt = Date.now();
  while (operation && !operation.done) {
    if (signal.aborted) {
      throw new Error('Job cancelled by user.');
    }
    if (Date.now() - startedAt > 360_000) {
      throw new Error('Veo generation operation timed out.');
    }
    await new Promise(resolve => setTimeout(resolve, 6000));
    operation = await (ai.operations as any).getVideosOperation({ operation });
  }

  if (operation?.error) {
    throw new Error(operation.error?.message || JSON.stringify(operation.error) || 'Veo operation failed.');
  }

  const genVid = operation?.response?.generatedVideos?.[0]?.video;
  let videoBuffer: Buffer | null = null;
  if (genVid?.videoBytes) {
    videoBuffer = Buffer.from(genVid.videoBytes, 'base64');
  } else if (genVid?.uri) {
    videoBuffer = await downloadVideoUriWithKey(genVid.uri, params.apiKeyForUri);
  }

  if (!videoBuffer || videoBuffer.length < 512) {
    throw new Error('Veo operation completed without playable video bytes.');
  }

  const saved = storeGeneratedVideoBuffer(videoBuffer, genVid?.mimeType || 'video/mp4', 'veo');
  const targetResolution = clip.targetResolution || clip.resolution;
  const nativeResolution: VideoResolution = '1080p';
  const scaled = await maybeScaleClipOutput({
    mediaUrl: saved.mediaUrl,
    aspectRatio: clip.aspectRatio,
    nativeResolution,
    targetResolution
  });

  return {
    mediaUrl: scaled.mediaUrl,
    operationName: opName,
    mimeType: genVid?.mimeType || 'video/mp4',
    nativeResolution: scaled.nativeResolution,
    targetResolution: scaled.targetResolution,
    wasUpscaled: scaled.wasUpscaled,
    actualWidth: scaled.actualWidth,
    actualHeight: scaled.actualHeight
  };
}

async function executeExternalProviderClip(params: {
  providerId: VideoProviderId;
  clip: VideoClipJob;
  assets: VideoProjectAsset[];
  motionCue?: string;
  signal: AbortSignal;
}): Promise<{
  mediaUrl: string;
  mimeType: string;
  nativeResolution: VideoResolution;
  targetResolution: VideoResolution;
  wasUpscaled: boolean;
  actualWidth?: number;
  actualHeight?: number;
}> {
  const { providerId, clip, signal } = params;

  const envMap: Record<string, string | undefined> = {
    kling: process.env.KLING_API_KEY,
    seedance: process.env.SEEDANCE_API_KEY,
    wan: process.env.DASHSCOPE_API_KEY,
    hailuo: process.env.MINIMAX_API_KEY,
    pixverse: process.env.PIXVERSE_API_KEY,
    luma: process.env.LUMA_API_KEY,
    higgsfield: process.env.HIGGSFIELD_API_KEY
  };

  const apiKey = envMap[providerId]?.trim();
  if (!apiKey) {
    const err: any = new Error(
      `Provider "${providerId}" is not configured. Configure its API key in server environment secrets before running direct native jobs on ${clip.modelId}.`
    );
    err.errorCode = 'PROVIDER_UNCONFIGURED';
    err.status = 400;
    throw err;
  }

  if (providerId === 'luma') {
    const createResp = await fetch('https://api.lumalabs.ai/dream-machine/v1/generations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        prompt: buildEffectivePrompt(clip.prompt, params.motionCue),
        model: clip.modelId.includes('flash') ? 'ray-flash-2' : 'ray-2',
        aspect_ratio: clip.aspectRatio
      }),
      signal
    });
    if (!createResp.ok) {
      throw new Error(`Luma API rejected request (HTTP ${createResp.status}): ${(await createResp.text()).slice(0, 200)}`);
    }
    const task = await createResp.json();
    const taskId = task?.id;
    let state = task?.state;
    let videoUrl = task?.assets?.video;
    const pollStart = Date.now();
    while (taskId && !['completed', 'failed'].includes(String(state))) {
      if (signal.aborted) throw new Error('Job cancelled by user.');
      if (Date.now() - pollStart > 300_000) throw new Error('Luma generation timed out.');
      await new Promise(r => setTimeout(r, 4000));
      const pollResp = await fetch(`https://api.lumalabs.ai/dream-machine/v1/generations/${taskId}`, {
        headers: { Authorization: `Bearer ${apiKey}` },
        signal
      });
      const pollJson = await pollResp.json();
      state = pollJson?.state;
      videoUrl = pollJson?.assets?.video;
      if (state === 'failed') throw new Error(pollJson?.failure_reason || 'Luma generation failed.');
    }
    if (!videoUrl) throw new Error('Luma generation completed without video URL.');
    const buf = await downloadVideoUriWithKey(videoUrl);
    const saved = storeGeneratedVideoBuffer(buf, 'video/mp4', 'luma');
    const targetResolution = clip.targetResolution || clip.resolution;
    const scaled = await maybeScaleClipOutput({
      mediaUrl: saved.mediaUrl,
      aspectRatio: clip.aspectRatio,
      nativeResolution: '1080p',
      targetResolution
    });
    return {
      mediaUrl: scaled.mediaUrl,
      mimeType: 'video/mp4',
      nativeResolution: scaled.nativeResolution,
      targetResolution: scaled.targetResolution,
      wasUpscaled: scaled.wasUpscaled,
      actualWidth: scaled.actualWidth,
      actualHeight: scaled.actualHeight
    };
  }

  const err: any = new Error(
    `External provider adapter "${providerId}" received an API key, but full async polling requires verifying account permissions on ${clip.modelId}.`
  );
  err.errorCode = 'PROVIDER_EXECUTION_ERROR';
  err.status = 502;
  throw err;
}

async function runSingleClip(
  runtime: JobRuntime,
  clipIndex: number,
  previousInteractionId?: string
): Promise<boolean> {
  const { record, assets, motionCue, keyframeConfig, abortController, getAiClient, parseError } = runtime;
  const clip = record.clips[clipIndex];
  if (!clip) return false;

  if (abortController.signal.aborted || record.status === 'Cancelled') {
    clip.status = 'Cancelled';
    return false;
  }

  const activeProvider = clip.executionProviderId || clip.providerId;
  const activeModel = clip.executionModelId || clip.modelId;

  // Strict server-side Free-Only pre-dispatch guard before calling Google or unconfigured providers
  const guard = assertFreeTierExecutionAllowed('video', activeModel);
  if (!guard.allowed) {
    clip.status = 'Failed';
    clip.error = guard.userMessage;
    clip.errorCode = guard.errorCode;
    record.status = 'Failed';
    record.error = guard.userMessage;
    record.errorCode = guard.errorCode;
    record.statusNote = guard.userMessage;
    record.updatedAt = Date.now();
    recordDomainExecution({
      domain: 'video',
      requestedModel: record.selectedModelId || activeModel,
      success: false,
      userSummaryMessage: guard.userMessage,
      error: {
        httpStatus: guard.httpStatus,
        rawMsg: guard.technicalDetail,
        isZeroLimit: guard.isZeroLimit,
        rateLimitKind: guard.rateLimitKind,
        retryAfterSeconds: guard.retryAfterSeconds,
        errorCode: guard.errorCode
      }
    });
    return false;
  }

  clip.status = 'Generating';
  clip.startedAt = Date.now();
  clip.error = undefined;
  clip.errorCode = undefined;
  record.status = 'Generating';
  record.statusNote = record.isMultiClip
    ? `Generating scene ${clip.sceneNumber} of ${record.clips.length} (${activeModel}${clip.usingTemporaryGoogleRouting ? ` — temporary Google route for ${clip.selectedModelId || clip.modelId}` : ''})...`
    : `Generating clip via ${activeModel}${clip.usingTemporaryGoogleRouting ? ` (temporary Google route for ${clip.selectedModelId || clip.modelId})` : ''}...`;
  record.updatedAt = Date.now();

  try {
    const ai = getAiClient();
    const apiKeyForUri =
      process.env.GEMINI_API_KEY?.trim() ||
      process.env.API_KEY?.trim() ||
      '';

    if (activeProvider === 'google-gemini') {
      const omniClient =
        activeModel === 'gemini-omni-1.2-flash' && runtime.getV1BetaAiClient
          ? runtime.getV1BetaAiClient() || ai
          : ai;
      if (!omniClient) {
        const err: any = new Error('GEMINI_API_KEY is not configured on the server.');
        err.errorCode = 'AUTH_ERROR';
        err.status = 401;
        throw err;
      }
      const res = await executeGeminiOmniClip({
        ai: omniClient,
        apiKeyForUri,
        executionModelId: activeModel,
        clip,
        assets,
        motionCue,
        keyframeConfig,
        mode: record.mode,
        previousInteractionId,
        signal: abortController.signal
      });
      clip.status = 'Completed';
      clip.outputVideoUrl = res.mediaUrl;
      clip.interactionId = res.interactionId;
      clip.mimeType = res.mimeType;
      clip.nativeResolution = res.nativeResolution;
      clip.targetResolution = res.targetResolution;
      clip.wasUpscaled = res.wasUpscaled;
      clip.actualWidth = res.actualWidth;
      clip.actualHeight = res.actualHeight;
      clip.completedAt = Date.now();
      return true;
    }

    if (activeProvider === 'google-veo') {
      if (!ai) {
        const err: any = new Error('GEMINI_API_KEY is not configured on the server.');
        err.errorCode = 'AUTH_ERROR';
        err.status = 401;
        throw err;
      }
      const res = await executeVeoClip({
        ai,
        apiKeyForUri,
        executionModelId: activeModel,
        clip,
        assets,
        motionCue,
        keyframeConfig,
        signal: abortController.signal
      });
      clip.status = 'Completed';
      clip.outputVideoUrl = res.mediaUrl;
      clip.operationName = res.operationName;
      clip.mimeType = res.mimeType;
      clip.nativeResolution = res.nativeResolution;
      clip.targetResolution = res.targetResolution;
      clip.wasUpscaled = res.wasUpscaled;
      clip.actualWidth = res.actualWidth;
      clip.actualHeight = res.actualHeight;
      clip.completedAt = Date.now();
      return true;
    }

    const extRes = await executeExternalProviderClip({
      providerId: activeProvider,
      clip,
      assets,
      motionCue,
      signal: abortController.signal
    });
    clip.status = 'Completed';
    clip.outputVideoUrl = extRes.mediaUrl;
    clip.mimeType = extRes.mimeType;
    clip.nativeResolution = extRes.nativeResolution;
    clip.targetResolution = extRes.targetResolution;
    clip.wasUpscaled = extRes.wasUpscaled;
    clip.actualWidth = extRes.actualWidth;
    clip.actualHeight = extRes.actualHeight;
    clip.completedAt = Date.now();
    return true;
  } catch (err: any) {
    if (abortController.signal.aborted || err?.name === 'AbortError' || String(err?.message).includes('cancelled')) {
      clip.status = 'Cancelled';
      clip.error = 'Generation cancelled by user.';
      clip.errorCode = 'ABORTED';
      return false;
    }
    const info = parseError(err);
    clip.status = 'Failed';
    clip.error = info.rawMsg;
    clip.errorCode = err?.errorCode || info.errorCode;
    return false;
  } finally {
    record.updatedAt = Date.now();
  }
}

async function runJobPipeline(runtime: JobRuntime) {
  const { record, abortController } = runtime;
  record.status = 'Preparing';
  record.statusNote = 'Validating model capabilities, execution route, and media inputs...';
  record.updatedAt = Date.now();

  try {
    const aiClient = runtime.getAiClient();
    const catalog = await getVideoModelCatalog(aiClient, false);
    const descriptor = catalog.models.find(m => m.id === (record.selectedModelId || record.modelId));
    if (!descriptor) {
      throw new Error(`Unknown video model "${record.modelId}".`);
    }

    record.selectedModelId = record.selectedModelId || descriptor.id;
    record.selectedProviderId = record.selectedProviderId || descriptor.providerId;

    if (descriptor.providerId !== 'google-gemini' && descriptor.providerId !== 'google-veo' && !descriptor.isConfigured) {
      const tempEngine = await resolveTemporaryGoogleExecutionEngine(aiClient);
      record.executionModelId = tempEngine.executionModelId;
      record.executionProviderId = tempEngine.executionProviderId;
      record.usingTemporaryGoogleRouting = true;
      record.clips.forEach(c => {
        c.selectedModelId = descriptor.id;
        c.selectedProviderId = descriptor.providerId;
        c.executionModelId = tempEngine.executionModelId;
        c.executionProviderId = tempEngine.executionProviderId;
        c.usingTemporaryGoogleRouting = true;
      });
    } else {
      record.executionModelId = descriptor.id;
      record.executionProviderId = descriptor.providerId;
      record.usingTemporaryGoogleRouting = false;
      record.clips.forEach(c => {
        c.selectedModelId = descriptor.id;
        c.selectedProviderId = descriptor.providerId;
        c.executionModelId = descriptor.id;
        c.executionProviderId = descriptor.providerId;
        c.usingTemporaryGoogleRouting = false;
      });
    }

    const preGuard = assertFreeTierExecutionAllowed('video', record.executionModelId || record.modelId);
    if (!preGuard.allowed) {
      record.status = 'Failed';
      record.error = preGuard.userMessage;
      record.errorCode = preGuard.errorCode;
      record.statusNote = preGuard.userMessage;
      record.clips.forEach(c => {
        c.status = 'Failed';
        c.error = preGuard.userMessage;
        c.errorCode = preGuard.errorCode;
      });
      recordDomainExecution({
        domain: 'video',
        requestedModel: record.selectedModelId || record.modelId,
        success: false,
        userSummaryMessage: preGuard.userMessage,
        error: {
          httpStatus: preGuard.httpStatus,
          rawMsg: preGuard.technicalDetail,
          isZeroLimit: preGuard.isZeroLimit,
          rateLimitKind: preGuard.rateLimitKind,
          retryAfterSeconds: preGuard.retryAfterSeconds,
          errorCode: preGuard.errorCode
        }
      });
      record.updatedAt = Date.now();
      return;
    }

    record.status = 'Queued';
    record.statusNote = record.usingTemporaryGoogleRouting
      ? `${descriptor.name} preset routed temporarily via ${record.executionModelId} (Google engine)`
      : record.isMultiClip
        ? `Queued ${record.clips.length} storyboard clips on ${descriptor.name}`
        : `Queued job on ${descriptor.name}`;
    record.updatedAt = Date.now();

    let prevInteractionId: string | undefined;
    for (let i = 0; i < record.clips.length; i++) {
      if (abortController.signal.aborted) {
        record.status = 'Cancelled';
        record.statusNote = 'Job cancelled by user.';
        record.updatedAt = Date.now();
        return;
      }

      if (record.clips[i].status === 'Completed' && record.clips[i].outputVideoUrl) {
        prevInteractionId = record.clips[i].interactionId || prevInteractionId;
        continue;
      }

      const ok = await runSingleClip(runtime, i, record.mode === 'video_extend' ? prevInteractionId : undefined);
      if (ok) {
        prevInteractionId = record.clips[i].interactionId || prevInteractionId;
      }
    }

    if (abortController.signal.aborted) {
      record.status = 'Cancelled';
      record.statusNote = 'Cancelled by user.';
      record.updatedAt = Date.now();
      return;
    }

    const completedClips = record.clips.filter(c => c.status === 'Completed' && c.outputVideoUrl);
    const failedClips = record.clips.filter(c => c.status === 'Failed');

    if (completedClips.length === 0) {
      const firstErr = failedClips[0];
      record.status = 'Failed';
      record.error = firstErr?.error || 'All scene clip generations failed.';
      record.errorCode = firstErr?.errorCode || 'GENERATION_FAILED';
      record.statusNote = record.error;
      record.updatedAt = Date.now();
      return;
    }

    if (record.clips.length === 1 && completedClips.length === 1 && !runtime.audioMediaUrl) {
      const onlyClip = completedClips[0];
      record.finalVideoUrl = onlyClip.outputVideoUrl;
      record.nativeResolution = onlyClip.nativeResolution;
      record.targetResolution = onlyClip.targetResolution;
      record.wasUpscaled = onlyClip.wasUpscaled;
      record.actualWidth = onlyClip.actualWidth;
      record.actualHeight = onlyClip.actualHeight;
      record.compositionStatus = 'completed';
      record.status = 'Completed';
      record.statusNote = onlyClip.wasUpscaled
        ? `Clip generated cleanly (${onlyClip.nativeResolution} native, scaled to ${onlyClip.targetResolution}).`
        : 'Clip generated cleanly.';
      record.updatedAt = Date.now();
      return;
    }

    if (failedClips.length > 0) {
      record.status = 'Failed';
      record.compositionStatus = 'failed';
      record.compositionError = `${failedClips.length} of ${record.clips.length} clips failed. Retry individual failed clips before stitching final video.`;
      record.error = failedClips[0].error || record.compositionError;
      record.errorCode = failedClips[0].errorCode || 'PARTIAL_CLIP_FAILURE';
      record.statusNote = `${completedClips.length}/${record.clips.length} clips completed; retry failed scenes individually.`;
      record.updatedAt = Date.now();
      return;
    }

    record.status = 'Processing';
    record.compositionStatus = 'composing';
    record.statusNote = `Stitching ${completedClips.length} completed clips at ${record.targetResolution || record.resolution} via FFmpeg...`;
    record.updatedAt = Date.now();

    try {
      const stitched = await composeMultiClipVideo({
        clipMediaUrls: completedClips.map(c => c.outputVideoUrl!),
        aspectRatio: record.aspectRatio,
        targetResolution: record.targetResolution || record.resolution,
        audioMediaUrl: runtime.audioMediaUrl
      });
      record.finalVideoUrl = stitched.finalVideoUrl;
      record.actualWidth = stitched.width;
      record.actualHeight = stitched.height;
      record.nativeResolution = completedClips[0]?.nativeResolution;
      record.wasUpscaled = completedClips.some(c => Boolean(c.wasUpscaled));
      record.compositionStatus = 'completed';
      record.status = 'Completed';
      record.statusNote = `Stitched ${completedClips.length} clips (${Math.round(stitched.totalDurationSec)}s, ${stitched.width}x${stitched.height} MP4).`;
    } catch (compErr: any) {
      record.compositionStatus = 'failed';
      record.compositionError = compErr?.message || 'FFmpeg composition failed.';
      record.status = 'Failed';
      record.error = record.compositionError;
      record.errorCode = 'COMPOSITION_FAILED';
      record.statusNote = record.compositionError;
    }
  } catch (err: any) {
    const info = runtime.parseError(err);
    record.status = 'Failed';
    record.error = info.rawMsg;
    record.errorCode = err?.errorCode || info.errorCode;
    record.statusNote = info.rawMsg;
    record.clips.forEach(c => {
      if (c.status === 'Draft' || c.status === 'Preparing' || c.status === 'Queued') {
        c.status = 'Failed';
        c.error = info.rawMsg;
        c.errorCode = record.errorCode;
      }
    });
  } finally {
    record.updatedAt = Date.now();
  }
}

export function createVideoJob(params: {
  projectId: string;
  cardId: string;
  prompt: string;
  mode: VideoGenerationMode;
  modelId: string;
  providerId: VideoProviderId;
  selectedModelId?: string;
  selectedProviderId?: VideoProviderId;
  aspectRatio: VideoAspectRatio;
  resolution: VideoResolution;
  targetResolution?: VideoResolution;
  requestedDurationSec: number;
  assets: VideoProjectAsset[];
  scenePlans?: VideoSceneClipPlan[];
  motionCue?: string;
  keyframeConfig?: Partial<VideoKeyframeConfig>;
  audioMediaUrl?: string;
  getAiClient: () => GoogleGenAI | null;
  getV1BetaAiClient?: () => GoogleGenAI | null;
  parseError: (err: any) => { httpStatus: number; rawMsg: string; errorCode: string };
}): VideoJobRecord {
  const jobId = `vjob-${crypto.randomBytes(8).toString('hex')}`;
  const isMultiClip = Boolean(params.scenePlans && params.scenePlans.length > 1) || params.requestedDurationSec > 15;
  const targetRes = params.targetResolution || params.resolution;
  const selectedModel = params.selectedModelId || params.modelId;
  const selectedProvider = params.selectedProviderId || params.providerId;

  let clips: VideoClipJob[];
  if (params.scenePlans && params.scenePlans.length > 0) {
    clips = params.scenePlans.map((sc, idx) => ({
      id: `${jobId}-clip-${idx + 1}`,
      sceneNumber: sc.sceneNumber || idx + 1,
      title: sc.title || `Scene ${idx + 1}`,
      prompt: `${sc.visualPrompt}${sc.cameraMovement ? ` Camera: ${sc.cameraMovement}.` : ''}${sc.lightingAndMood ? ` Mood: ${sc.lightingAndMood}.` : ''}`,
      durationSec: Math.max(3, Math.min(15, sc.durationSec || 5)),
      aspectRatio: params.aspectRatio,
      resolution: targetRes,
      targetResolution: targetRes,
      modelId: selectedModel,
      providerId: selectedProvider,
      selectedModelId: selectedModel,
      selectedProviderId: selectedProvider,
      status: 'Queued'
    }));
  } else if (params.requestedDurationSec > 15) {
    const clipCount = Math.min(40, Math.ceil(params.requestedDurationSec / 10));
    const perClip = Math.max(4, Math.min(15, Math.round(params.requestedDurationSec / clipCount)));
    clips = Array.from({ length: clipCount }, (_, idx) => ({
      id: `${jobId}-clip-${idx + 1}`,
      sceneNumber: idx + 1,
      title: `Segment ${idx + 1} of ${clipCount}`,
      prompt: `${params.prompt} (Part ${idx + 1} of ${clipCount}, continuous visual style and motion)`,
      durationSec: perClip,
      aspectRatio: params.aspectRatio,
      resolution: targetRes,
      targetResolution: targetRes,
      modelId: selectedModel,
      providerId: selectedProvider,
      selectedModelId: selectedModel,
      selectedProviderId: selectedProvider,
      status: 'Queued'
    }));
  } else {
    clips = [{
      id: `${jobId}-clip-1`,
      sceneNumber: 1,
      title: 'Main Clip',
      prompt: params.prompt,
      durationSec: Math.max(3, Math.min(15, params.requestedDurationSec || 5)),
      aspectRatio: params.aspectRatio,
      resolution: targetRes,
      targetResolution: targetRes,
      modelId: selectedModel,
      providerId: selectedProvider,
      selectedModelId: selectedModel,
      selectedProviderId: selectedProvider,
      status: 'Queued'
    }];
  }

  const record: VideoJobRecord = {
    id: jobId,
    projectId: params.projectId,
    cardId: params.cardId,
    prompt: params.prompt,
    mode: params.mode,
    modelId: selectedModel,
    providerId: selectedProvider,
    selectedModelId: selectedModel,
    selectedProviderId: selectedProvider,
    aspectRatio: params.aspectRatio,
    resolution: targetRes,
    targetResolution: targetRes,
    requestedDurationSec: params.requestedDurationSec,
    status: 'Preparing',
    isMultiClip: clips.length > 1 || isMultiClip,
    clips,
    compositionStatus: 'idle',
    statusNote: 'Initializing job...',
    createdAt: Date.now(),
    updatedAt: Date.now()
  };

  const runtime: JobRuntime = {
    record,
    assets: params.assets || [],
    motionCue: params.motionCue,
    keyframeConfig: params.keyframeConfig,
    audioMediaUrl: params.audioMediaUrl,
    abortController: new AbortController(),
    getAiClient: params.getAiClient,
    getV1BetaAiClient: params.getV1BetaAiClient,
    parseError: params.parseError
  };

  jobsRuntime.set(jobId, runtime);
  void runJobPipeline(runtime);
  return record;
}

export function getVideoJob(jobId: string): VideoJobRecord | null {
  return jobsRuntime.get(jobId)?.record || null;
}

export function listProjectVideoJobs(projectId?: string): VideoJobRecord[] {
  const all = Array.from(jobsRuntime.values()).map(r => r.record);
  return projectId ? all.filter(j => j.projectId === projectId) : all;
}

export function cancelVideoJob(jobId: string): VideoJobRecord | null {
  const runtime = jobsRuntime.get(jobId);
  if (!runtime) return null;
  runtime.abortController.abort();
  runtime.record.status = 'Cancelled';
  runtime.record.statusNote = 'Cancelled by user.';
  runtime.record.clips.forEach(c => {
    if (c.status !== 'Completed') c.status = 'Cancelled';
  });
  runtime.record.updatedAt = Date.now();
  return runtime.record;
}

export function retryVideoClip(jobId: string, clipId: string): VideoJobRecord | null {
  const runtime = jobsRuntime.get(jobId);
  if (!runtime) return null;
  const clipIdx = runtime.record.clips.findIndex(c => c.id === clipId);
  if (clipIdx === -1) return null;

  const targetClip = runtime.record.clips[clipIdx];
  const retryGuard = assertFreeTierExecutionAllowed('video', targetClip.executionModelId || targetClip.modelId);
  if (!retryGuard.allowed) {
    targetClip.status = 'Failed';
    targetClip.error = retryGuard.userMessage;
    targetClip.errorCode = retryGuard.errorCode;
    runtime.record.status = 'Failed';
    runtime.record.error = retryGuard.userMessage;
    runtime.record.errorCode = retryGuard.errorCode;
    runtime.record.statusNote = retryGuard.userMessage;
    runtime.record.updatedAt = Date.now();
    return runtime.record;
  }

  runtime.abortController = new AbortController();
  targetClip.status = 'Queued';
  targetClip.error = undefined;
  targetClip.errorCode = undefined;
  runtime.record.status = 'Queued';
  runtime.record.error = undefined;
  runtime.record.errorCode = undefined;
  runtime.record.statusNote = `Retrying scene ${targetClip.sceneNumber}...`;
  runtime.record.updatedAt = Date.now();

  void (async () => {
    await runSingleClip(runtime, clipIdx);
    const allCompleted = runtime.record.clips.every(c => c.status === 'Completed' && c.outputVideoUrl);
    if (allCompleted) {
      if (runtime.record.clips.length === 1 && !runtime.audioMediaUrl) {
        runtime.record.finalVideoUrl = runtime.record.clips[0].outputVideoUrl;
        runtime.record.compositionStatus = 'completed';
        runtime.record.status = 'Completed';
        runtime.record.statusNote = 'Clip generated cleanly.';
      } else {
        runtime.record.status = 'Processing';
        runtime.record.compositionStatus = 'composing';
        runtime.record.statusNote = 'Stitching completed scene clips via FFmpeg...';
        try {
          const stitched = await composeMultiClipVideo({
            clipMediaUrls: runtime.record.clips.map(c => c.outputVideoUrl!),
            aspectRatio: runtime.record.aspectRatio,
            targetResolution: runtime.record.targetResolution || runtime.record.resolution,
            audioMediaUrl: runtime.audioMediaUrl
          });
          runtime.record.finalVideoUrl = stitched.finalVideoUrl;
          runtime.record.actualWidth = stitched.width;
          runtime.record.actualHeight = stitched.height;
          runtime.record.compositionStatus = 'completed';
          runtime.record.status = 'Completed';
          runtime.record.statusNote = `Stitched ${runtime.record.clips.length} clips (${stitched.width}x${stitched.height} MP4).`;
        } catch (compErr: any) {
          runtime.record.status = 'Failed';
          runtime.record.compositionStatus = 'failed';
          runtime.record.compositionError = compErr?.message || 'FFmpeg composition failed.';
          runtime.record.error = runtime.record.compositionError;
        }
      }
    } else {
      const stillFailed = runtime.record.clips.find(c => c.status === 'Failed');
      runtime.record.status = 'Failed';
      runtime.record.error = stillFailed?.error || 'One or more clips remain incomplete.';
      runtime.record.statusNote = runtime.record.error;
    }
    runtime.record.updatedAt = Date.now();
  })();

  return runtime.record;
}
