import { collection, deleteDoc, doc, getDocs, orderBy, query, setDoc } from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { auth, db, storage } from '../lib/firebase';
import type {
  VideoAspectRatio,
  VideoAssetRole,
  VideoChatTab,
  VideoGenerationMode,
  VideoJobRecord,
  VideoKeyframeConfig,
  VideoModelDescriptor,
  VideoProject,
  VideoProjectAsset,
  VideoProviderId,
  VideoResolution,
  VideoSceneClipPlan,
  VideoWorkspaceAction,
  VideoCompositionClipInput
} from '../types/video';

const GUEST_VIDEO_PROJECTS_KEY = 'bbox_guest_video_projects_v1';
const WORKSPACE_LAYOUT_PREF_KEY = 'bbox_video_workspace_layout_v1';

export function createDefaultChatTab(index = 1): VideoChatTab {
  const now = Date.now();
  return {
    id: `vtab-${now}-${Math.random().toString(36).slice(2, 7)}`,
    title: `Chat ${index}`,
    isAutoTitled: false,
    messages: [],
    createdAt: now,
    updatedAt: now
  };
}

function sanitizeProjectForPersistence(project: VideoProject): VideoProject {
  const normalizedTabs = Array.isArray(project.chatTabs) && project.chatTabs.length > 0
    ? project.chatTabs.slice(0, 25).map(tab => ({
        ...tab,
        title: (tab.title || 'Chat').slice(0, 60),
        messages: (tab.messages || []).slice(-60)
      }))
    : undefined;

  return {
    id: project.id,
    userId: project.userId,
    title: (project.title || 'UNTITLED').slice(0, 180),
    pageTitle: (project.pageTitle || 'PAGE 1').slice(0, 80),
    prompt: (project.prompt || '').slice(0, 18000),
    modelId: project.modelId || 'gemini-omni-flash-preview',
    providerId: project.providerId || 'google-gemini',
    mode: project.mode || 'text_to_video',
    aspectRatio: project.aspectRatio || '16:9',
    resolution: project.resolution || '1080p',
    durationSec: Number(project.durationSec || 60),
    status: project.status || 'Draft',
    cards: (project.cards || []).slice(0, 40).map(card => ({
      ...card,
      clips: card.clips ? card.clips.slice(0, 30) : undefined
    })),
    assets: (project.assets || []).slice(0, 30).map(asset => ({
      ...asset,
      extractedText: asset.extractedText ? asset.extractedText.slice(0, 2000) : undefined
    })),
    assistantMessages: (project.assistantMessages || []).slice(-60),
    ...(normalizedTabs ? { chatTabs: normalizedTabs } : {}),
    ...(project.activeChatTabId ? { activeChatTabId: project.activeChatTabId } : {}),
    ...(Array.isArray(project.activeSkillIds) ? { activeSkillIds: project.activeSkillIds.slice(0, 20) } : {}),
    activeJobIds: (project.activeJobIds || []).slice(-30),
    finalVideoUrl: project.finalVideoUrl || '',
    thumbnailUrl: project.thumbnailUrl || '',
    canvasViewport: project.canvasViewport || { panX: 0, panY: 0, zoom: 100 },
    workspaceLayout: project.workspaceLayout || {},
    createdAt: Number(project.createdAt || Date.now()),
    updatedAt: Number(project.updatedAt || Date.now())
  };
}

function readGuestProjects(): VideoProject[] {
  try {
    const raw = localStorage.getItem(GUEST_VIDEO_PROJECTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
      : [];
  } catch {
    return [];
  }
}

function writeGuestProjects(projects: VideoProject[]) {
  try {
    localStorage.setItem(GUEST_VIDEO_PROJECTS_KEY, JSON.stringify(projects.slice(0, 30)));
  } catch (err) {
    console.warn('Could not persist guest video projects:', err);
  }
}

export function getSavedWorkspaceLayout(): VideoProject['workspaceLayout'] {
  try {
    const raw = localStorage.getItem(WORKSPACE_LAYOUT_PREF_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export function saveWorkspaceLayout(layout: VideoProject['workspaceLayout']) {
  try {
    localStorage.setItem(WORKSPACE_LAYOUT_PREF_KEY, JSON.stringify(layout || {}));
  } catch {}
}

export function createEmptyVideoProject(params: {
  userId?: string | null;
  title?: string;
  prompt?: string;
  modelId?: string;
  providerId?: VideoProviderId;
  aspectRatio?: VideoAspectRatio;
  resolution?: VideoResolution;
  durationSec?: number;
  initialAssets?: VideoProjectAsset[];
}): VideoProject {
  const now = Date.now();
  const id = `vp-${now}-${Math.random().toString(36).slice(2, 8)}`;
  const effectiveUserId = params.userId && params.userId !== 'guest' ? params.userId : 'guest';
  const prompt = (params.prompt || '').trim();
  const derivedTitle =
    params.title ||
    (prompt ? prompt.split(/\s+/).slice(0, 4).join(' ').toUpperCase() : 'UNTITLED');
  const firstTab = createDefaultChatTab(1);

  return {
    id,
    userId: effectiveUserId,
    title: derivedTitle,
    pageTitle: 'PAGE 1',
    prompt,
    modelId: params.modelId || 'gemini-omni-flash-preview',
    providerId: params.providerId || 'google-gemini',
    mode: params.initialAssets && params.initialAssets.some(a => a.kind === 'image') ? 'image_to_video' : 'text_to_video',
    aspectRatio: params.aspectRatio || '16:9',
    resolution: params.resolution || '1080p',
    durationSec: Number(params.durationSec || 60),
    status: 'Draft',
    cards: [],
    assets: params.initialAssets || [],
    assistantMessages: [],
    chatTabs: [firstTab],
    activeChatTabId: firstTab.id,
    activeSkillIds: [],
    activeJobIds: [],
    canvasViewport: { panX: 0, panY: 0, zoom: 100 },
    workspaceLayout: getSavedWorkspaceLayout(),
    createdAt: now,
    updatedAt: now
  };
}

export async function listVideoProjects(userId?: string | null): Promise<VideoProject[]> {
  if (!userId || userId === 'guest') {
    return readGuestProjects();
  }
  try {
    const colRef = collection(db, 'users', userId, 'video_projects');
    const q = query(colRef, orderBy('updatedAt', 'desc'));
    const snap = await getDocs(q);
    const items: VideoProject[] = [];
    snap.forEach(d => items.push(d.data() as VideoProject));
    return items;
  } catch {
    try {
      const colRef = collection(db, 'users', userId, 'video_projects');
      const snap = await getDocs(colRef);
      const items: VideoProject[] = [];
      snap.forEach(d => items.push(d.data() as VideoProject));
      return items.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    } catch {
      return readGuestProjects().filter(p => p.userId === userId);
    }
  }
}

export async function saveVideoProject(project: VideoProject): Promise<VideoProject> {
  const clean = sanitizeProjectForPersistence({
    ...project,
    updatedAt: Date.now()
  });

  if (!clean.userId || clean.userId === 'guest') {
    const existing = readGuestProjects().filter(p => p.id !== clean.id);
    writeGuestProjects([clean, ...existing]);
    return clean;
  }

  try {
    const refDoc = doc(db, 'users', clean.userId, 'video_projects', clean.id);
    await setDoc(refDoc, clean, { merge: true });
  } catch (err) {
    console.warn('Firestore video_project save fallback to cache:', err);
    const existing = readGuestProjects().filter(p => p.id !== clean.id);
    writeGuestProjects([clean, ...existing]);
  }
  return clean;
}

export async function deleteVideoProject(userId: string | null | undefined, projectId: string): Promise<void> {
  if (!projectId) return;
  if (!userId || userId === 'guest') {
    writeGuestProjects(readGuestProjects().filter(p => p.id !== projectId));
    return;
  }
  try {
    await deleteDoc(doc(db, 'users', userId, 'video_projects', projectId));
  } catch {}
  writeGuestProjects(readGuestProjects().filter(p => p.id !== projectId));
}

export async function fetchVideoModels(refresh = false): Promise<{ models: VideoModelDescriptor[]; listedGoogleModels: string[] }> {
  const res = await fetch(`/api/video/models${refresh ? '?refresh=1' : ''}`);
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || 'Failed to load video models.');
  return {
    models: Array.isArray(data.models) ? data.models : [],
    listedGoogleModels: Array.isArray(data.listedGoogleModels) ? data.listedGoogleModels : []
  };
}

function buildStructuredVideoApiError(data: any, fallbackMessage: string): Error & {
  errorCode?: string;
  isZeroLimit?: boolean;
  userMessage?: string;
  retryAfterSeconds?: number;
} {
  const msg = data?.userMessage || data?.error || fallbackMessage;
  const err = new Error(msg) as Error & {
    errorCode?: string;
    isZeroLimit?: boolean;
    userMessage?: string;
    retryAfterSeconds?: number;
  };
  if (data?.errorCode) err.errorCode = data.errorCode;
  if (typeof data?.isZeroLimit === 'boolean') err.isZeroLimit = data.isZeroLimit;
  if (data?.userMessage) err.userMessage = data.userMessage;
  if (typeof data?.retryAfterSeconds === 'number') err.retryAfterSeconds = data.retryAfterSeconds;
  return err;
}

export async function probeVideoModels(): Promise<{
  probeResults: Record<string, any>;
  models: VideoModelDescriptor[];
}> {
  const res = await fetch('/api/video/probe', { method: 'POST' });
  const data = await res.json();
  if (!res.ok) throw buildStructuredVideoApiError(data, 'Live model probe failed.');
  return {
    probeResults: data.probeResults || {},
    models: data?.catalog?.models || []
  };
}

export async function uploadVideoStudioFile(
  file: File,
  role?: VideoAssetRole,
  projectId?: string
): Promise<VideoProjectAsset> {
  const base64Data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));
    reader.readAsDataURL(file);
  });

  const res = await fetch('/api/video/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: file.name,
      mimeType: file.type || 'application/octet-stream',
      base64Data,
      role
    })
  });
  const data = await res.json();
  if (!res.ok || !data?.asset) {
    throw new Error(data?.error || `Upload failed for "${file.name}".`);
  }

  const asset: VideoProjectAsset = {
    ...data.asset,
    storageProvider: 'server_local'
  };

  // Persist to Firebase Storage when user is signed in
  const uid = auth.currentUser?.uid;
  if (uid && uid !== 'guest') {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const storagePath = `users/${uid}/video_assets/${projectId || 'shared'}/${asset.id}_${safeName}`;
    try {
      const storageRef = ref(storage, storagePath);
      await uploadBytes(storageRef, file, {
        contentType: file.type || 'application/octet-stream'
      });
      const downloadUrl = await getDownloadURL(storageRef);
      asset.storagePath = storagePath;
      asset.storageProvider = 'firebase';
      asset.previewUrl = asset.previewUrl || downloadUrl;
    } catch (storageErr: any) {
      asset.uploadError = storageErr?.message || 'Firebase Storage sync failed; staged locally for session.';
    }
  }

  return asset;
}

export async function uploadDataUrlAsVideoAsset(dataUrl: string, name = 'reference.png', role: VideoAssetRole = 'start_frame'): Promise<VideoProjectAsset> {
  let finalDataUrl = dataUrl;
  let mimeType = 'image/png';
  if (!dataUrl.startsWith('data:')) {
    const fetched = await fetch(dataUrl);
    const blob = await fetched.blob();
    mimeType = blob.type || 'image/png';
    finalDataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Could not load reference image.'));
      reader.readAsDataURL(blob);
    });
  } else {
    const m = dataUrl.match(/^data:([^;]+);base64,/);
    if (m) mimeType = m[1];
  }

  const res = await fetch('/api/video/upload', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileName: name,
      mimeType,
      base64Data: finalDataUrl,
      role
    })
  });
  const data = await res.json();
  if (!res.ok || !data?.asset) {
    throw new Error(data?.error || 'Could not attach reference image.');
  }
  return data.asset;
}

export async function createVideoJobRequest(params: {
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
}): Promise<VideoJobRecord> {
  const res = await fetch('/api/video/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  const data = await res.json();
  if (!res.ok || !data?.job) {
    throw buildStructuredVideoApiError(data, 'Could not start video job.');
  }
  return data.job;
}

export async function fetchVideoJobStatus(jobId: string): Promise<VideoJobRecord> {
  const res = await fetch(`/api/video/jobs/${encodeURIComponent(jobId)}`);
  const data = await res.json();
  if (!res.ok || !data?.job) {
    throw buildStructuredVideoApiError(data, 'Job status unavailable.');
  }
  return data.job;
}

export async function cancelVideoJobRequest(jobId: string): Promise<VideoJobRecord> {
  const res = await fetch(`/api/video/jobs/${encodeURIComponent(jobId)}/cancel`, { method: 'POST' });
  const data = await res.json();
  if (!res.ok || !data?.job) throw buildStructuredVideoApiError(data, 'Cancel failed.');
  return data.job;
}

export async function retryVideoClipRequest(jobId: string, clipId: string): Promise<VideoJobRecord> {
  const res = await fetch(`/api/video/jobs/${encodeURIComponent(jobId)}/clips/${encodeURIComponent(clipId)}/retry`, {
    method: 'POST'
  });
  const data = await res.json();
  if (!res.ok || !data?.job) throw buildStructuredVideoApiError(data, 'Retry failed.');
  return data.job;
}

export async function composeVideoClipsRequest(params: {
  clipMediaUrls?: string[];
  clips?: VideoCompositionClipInput[];
  aspectRatio: VideoAspectRatio;
  targetResolution?: VideoResolution;
  transition?: 'none' | 'fade';
  audioMediaUrl?: string;
}): Promise<{
  finalVideoUrl: string;
  totalDurationSec: number;
  width?: number;
  height?: number;
}> {
  const res = await fetch('/api/video/compose', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  const data = await res.json();
  if (!res.ok || !data?.finalVideoUrl) {
    throw new Error(data?.error || 'Video composition failed.');
  }
  return data;
}

export async function askVideoAssistant(params: {
  message: string;
  projectPrompt: string;
  modelId: string;
  aspectRatio: VideoAspectRatio;
  targetDurationSec: number;
  resolution: VideoResolution;
  maxClipDurationSec: number;
  assets: VideoProjectAsset[];
  activeSkillIds?: string[];
  tabTitle?: string;
  canvasCardsSummary?: Array<{ id: string; kind: string; title: string; status: string; x: number; y: number }>;
  conversationHistory: Array<{ role: string; content: string }>;
}): Promise<{
  reply: string;
  improvedPrompt?: string;
  workspaceActions?: VideoWorkspaceAction[];
  scenePlan?: {
    summary: string;
    improvedPrompt: string;
    totalTargetDurationSec: number;
    recommendedClipDurationSec: number;
    constraintNotice?: string;
    scenes: VideoSceneClipPlan[];
  };
}> {
  const res = await fetch('/api/video/assistant', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
  const data = await res.json();
  if (!res.ok) {
    throw buildStructuredVideoApiError(data, 'Video Assistant unavailable.');
  }
  return data;
}

export type StudioDomainStatus = 'available' | 'daily_exhausted' | 'blocked_zero_limit' | 'unavailable';
export type StudioModelTier =
  | 'free_verified'
  | 'free_exhausted'
  | 'zero_limit'
  | 'paid_only'
  | 'unlisted'
  | 'unknown';

export interface StudioDomainRecord {
  domain: 'text' | 'image' | 'video';
  label: string;
  status: StudioDomainStatus;
  configuredModel: string;
  lastRequestedModel?: string;
  lastExecutionModel?: string;
  userSummaryMessage: string;
  technicalErrorCode?: string;
  lastHttpStatus?: number;
  cooldownUntil: number;
  retryAfterSeconds?: number;
  remainingCooldownSec: number;
  checkedAt: number;
}

export interface StudioModelAuditEntry {
  modelId: string;
  domain: 'text' | 'image' | 'video';
  apiVersion: 'v1' | 'v1beta';
  tierClassification: StudioModelTier;
  lastHttpStatus?: number;
  lastErrorCode?: string;
  quotaMetric?: string;
  quotaId?: string;
  cooldownUntil: number;
  retryAfterSeconds?: number;
  remainingCooldownSec: number;
  lastProbedAt?: number;
  verifiedBinaryBytes?: boolean;
  note: string;
}

export interface StudioStatusSnapshot {
  strictFreeOnlyEnforced: boolean;
  checkedAt: number;
  listedModelsCount: number;
  domains: {
    text: StudioDomainRecord;
    image: StudioDomainRecord;
    video: StudioDomainRecord;
  };
  models: StudioModelAuditEntry[];
  recheckGuard: {
    inFlight: boolean;
    lastManualRecheckAt: number | null;
    minIntervalSec: number;
    nextAllowedInSec: number;
    quotaConsumptionWarning: string;
  };
}

export interface StudioRecheckOutcome {
  modelId: string;
  domain: 'text' | 'image' | 'video';
  action: 'probed' | 'skipped_cooldown' | 'skipped_paid' | 'skipped_unlisted';
  tierClassification: StudioModelTier;
  httpStatus?: number;
  errorCode?: string;
  verifiedBinaryBytes?: boolean;
  remainingCooldownSec: number;
  note: string;
}

export interface StudioManualRecheckResponse {
  success: boolean;
  alreadyInFlight?: boolean;
  checkedAt: number;
  warningAcknowledged: boolean;
  listedModelsCount: number;
  outcomes: StudioRecheckOutcome[];
  snapshot: StudioStatusSnapshot;
}

export async function fetchStudioStatus(): Promise<StudioStatusSnapshot> {
  const res = await fetch('/api/studio/status');
  const data = await res.json();
  if (!res.ok || !data?.domains) {
    throw buildStructuredVideoApiError(data, 'Could not load Studio Status.');
  }
  return data;
}

export async function runManualQuotaRecheck(): Promise<StudioManualRecheckResponse> {
  const res = await fetch('/api/studio/recheck', { method: 'POST' });
  const data = await res.json();
  if (!res.ok || !data?.snapshot) {
    throw buildStructuredVideoApiError(data, 'Manual quota re-check failed.');
  }
  return data;
}
