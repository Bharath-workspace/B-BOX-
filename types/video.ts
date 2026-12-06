export type VideoProviderId =
  | 'google-gemini'
  | 'google-veo'
  | 'kling'
  | 'seedance'
  | 'wan'
  | 'hailuo'
  | 'pixverse'
  | 'luma'
  | 'higgsfield';

export type VideoAccessBadge =
  | 'FREE'
  | 'FREE TIER'
  | 'PAID'
  | 'UNAVAILABLE'
  | 'COMING SOON';

export type VideoModelQualityTier = 'TOP' | 'MIDDLE' | 'BOTTOM';

export type VideoGenerationMode =
  | 'text_to_video'
  | 'image_to_video'
  | 'reference_to_video'
  | 'first_last_frame'
  | 'video_edit'
  | 'video_extend'
  | 'storyboard_multi_clip';

export type VideoAspectRatio = '16:9' | '9:16' | '1:1' | '4:3' | '3:4';

export type VideoResolution =
  | '120p'
  | '360p'
  | '420p'
  | '480p'
  | '720p'
  | '1080p'
  | '4k'
  | '6k'
  | '8k';

export type VideoJobStatus =
  | 'Draft'
  | 'Preparing'
  | 'Queued'
  | 'Generating'
  | 'Processing'
  | 'Completed'
  | 'Failed'
  | 'Cancelled';

export type VideoAssetRole =
  | 'start_frame'
  | 'end_frame'
  | 'reference_image'
  | 'character_reference'
  | 'style_reference'
  | 'reference_video'
  | 'audio_track'
  | 'script_document';

export interface VideoModelDescriptor {
  id: string;
  name: string;
  version: string;
  providerId: VideoProviderId;
  providerName: string;
  rankingScore: number;
  qualityTier: VideoModelQualityTier;
  accessBadge: VideoAccessBadge;
  isConfigured: boolean;
  isVerifiedRunnable: boolean;
  availabilityReason?: string;
  supportedModes: VideoGenerationMode[];
  supportedAspectRatios: VideoAspectRatio[];
  supportedResolutions: VideoResolution[];
  maxNativeResolution?: VideoResolution;
  minDurationSec: number;
  maxDurationSec: number;
  supportsAudio: boolean;
  supportsReferenceImages: boolean;
  maxReferenceImages: number;
  supportsFirstLastFrame: boolean;
  supportsExtension: boolean;
  supportsEditing: boolean;
  supportsMotionControl?: boolean;
  supportsMultiClipOrchestration: boolean;
  description: string;
  endpointSummary: string;
  authEnvVar?: string;
  requestSchemaSummary?: string;
  category: 'omni' | 'cinematic' | 'fast' | 'avatar_motion' | 'experimental';
  lastProbedAt?: number;
  lastProbeError?: string;
}

export interface VideoProjectAsset {
  id: string;
  name: string;
  mimeType: string;
  extension: string;
  sizeBytes: number;
  kind: 'image' | 'video' | 'audio' | 'pdf' | 'text' | 'html';
  role: VideoAssetRole;
  mediaUrl: string;
  previewUrl?: string;
  storagePath?: string;
  storageProvider?: 'firebase' | 'server_local';
  uploadError?: string;
  extractedText?: string;
  uploadedAt: number;
}

export interface VideoSceneClipPlan {
  sceneNumber: number;
  title: string;
  durationSec: number;
  visualPrompt: string;
  cameraMovement: string;
  lightingAndMood: string;
  continuityNotes: string;
  referenceAssetIds?: string[];
}

export interface VideoClipJob {
  id: string;
  sceneNumber: number;
  title: string;
  prompt: string;
  durationSec: number;
  aspectRatio: VideoAspectRatio;
  resolution: VideoResolution;
  nativeResolution?: VideoResolution;
  targetResolution?: VideoResolution;
  wasUpscaled?: boolean;
  actualWidth?: number;
  actualHeight?: number;
  modelId: string;
  providerId: VideoProviderId;
  selectedModelId?: string;
  selectedProviderId?: VideoProviderId;
  executionModelId?: string;
  executionProviderId?: VideoProviderId;
  usingTemporaryGoogleRouting?: boolean;
  status: VideoJobStatus;
  interactionId?: string;
  operationName?: string;
  outputVideoUrl?: string;
  mimeType?: string;
  error?: string;
  errorCode?: string;
  startedAt?: number;
  completedAt?: number;
}

export interface VideoJobRecord {
  id: string;
  projectId: string;
  cardId: string;
  prompt: string;
  mode: VideoGenerationMode;
  modelId: string;
  providerId: VideoProviderId;
  selectedModelId?: string;
  selectedProviderId?: VideoProviderId;
  executionModelId?: string;
  executionProviderId?: VideoProviderId;
  usingTemporaryGoogleRouting?: boolean;
  aspectRatio: VideoAspectRatio;
  resolution: VideoResolution;
  nativeResolution?: VideoResolution;
  targetResolution?: VideoResolution;
  wasUpscaled?: boolean;
  actualWidth?: number;
  actualHeight?: number;
  requestedDurationSec: number;
  status: VideoJobStatus;
  isMultiClip: boolean;
  clips: VideoClipJob[];
  finalVideoUrl?: string;
  compositionStatus?: 'idle' | 'composing' | 'completed' | 'failed';
  compositionError?: string;
  error?: string;
  errorCode?: string;
  statusNote?: string;
  createdAt: number;
  updatedAt: number;
}

export interface VideoMotionConfig {
  cameraMovement: string;
  subjectMovement: string;
  direction: string;
  speed: 'slow' | 'medium' | 'fast';
  description: string;
}

export interface VideoKeyframeConfig {
  timestampSec: number;
  framePosition: 'start' | 'middle' | 'end';
  startAssetId?: string;
  endAssetId?: string;
  motionState?: string;
  linkedCardId?: string;
}

export interface VideoAudioCardMeta {
  assetId?: string;
  name?: string;
  sizeBytes?: number;
  selectedForExport?: boolean;
}

export interface VideoGridCard {
  id: string;
  title: string;
  prompt: string;
  modelId: string;
  providerId: VideoProviderId;
  selectedModelId?: string;
  executionModelId?: string;
  executionProviderId?: VideoProviderId;
  usingTemporaryGoogleRouting?: boolean;
  mode: VideoGenerationMode;
  aspectRatio: VideoAspectRatio;
  resolution: VideoResolution;
  nativeResolution?: VideoResolution;
  targetResolution?: VideoResolution;
  wasUpscaled?: boolean;
  durationSec: number;
  x: number;
  y: number;
  width?: number;
  height?: number;
  zIndex: number;
  kind: 'video' | 'image' | 'frame' | 'keyframe' | 'motion' | 'script' | 'text' | 'note' | 'audio' | 'sketch';
  status: VideoJobStatus;
  jobId?: string;
  videoUrl?: string;
  imageUrl?: string;
  audioUrl?: string;
  noteText?: string;
  motionConfig?: VideoMotionConfig;
  keyframeConfig?: VideoKeyframeConfig;
  audioMeta?: VideoAudioCardMeta;
  clips?: VideoClipJob[];
  finalVideoUrl?: string;
  error?: string;
  errorCode?: string;
  statusNote?: string;
  createdAt: number;
  updatedAt: number;
}

export type VideoWorkspaceActionType =
  | 'resize_panel'
  | 'move_panel'
  | 'move_card'
  | 'resize_card'
  | 'zoom_canvas'
  | 'pan_canvas'
  | 'set_aspect_ratio'
  | 'set_quality'
  | 'set_duration'
  | 'select_model'
  | 'create_scene'
  | 'add_keyframe'
  | 'add_motion'
  | 'add_script'
  | 'add_production_note'
  | 'delete_card'
  | 'regenerate_clip'
  | 'open_fullscreen';

export interface VideoWorkspaceAction {
  type: VideoWorkspaceActionType;
  params: Record<string, any>;
  requiresConfirmation?: boolean;
  confirmationLabel?: string;
}

export interface VideoAssistantMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: number;
  scenePlan?: {
    summary: string;
    improvedPrompt: string;
    totalTargetDurationSec: number;
    recommendedClipDurationSec: number;
    constraintNotice?: string;
    scenes: VideoSceneClipPlan[];
  };
  workspaceActions?: VideoWorkspaceAction[];
  appliedActionSummary?: string[];
  pendingConfirmationAction?: VideoWorkspaceAction;
  jobId?: string;
  activeSkillsUsed?: string[];
}

export interface VideoChatTab {
  id: string;
  title: string;
  isAutoTitled?: boolean;
  messages: VideoAssistantMessage[];
  createdAt: number;
  updatedAt: number;
}

export interface FloatingPanelPosition {
  x: number;
  y: number;
  width?: number;
  height?: number;
}

export interface VideoWorkspaceLayout {
  sidebarPos?: FloatingPanelPosition;
  dockPos?: FloatingPanelPosition;
  zoomControlPos?: FloatingPanelPosition;
  minimapOpen?: boolean;
  runsDrawerOpen?: boolean;
}

export interface VideoProject {
  id: string;
  userId: string;
  title: string;
  pageTitle: string;
  prompt: string;
  modelId: string;
  providerId: VideoProviderId;
  mode: VideoGenerationMode;
  aspectRatio: VideoAspectRatio;
  resolution: VideoResolution;
  durationSec: number;
  status: VideoJobStatus;
  cards: VideoGridCard[];
  assets: VideoProjectAsset[];
  assistantMessages: VideoAssistantMessage[];
  chatTabs?: VideoChatTab[];
  activeChatTabId?: string;
  activeSkillIds?: string[];
  activeJobIds: string[];
  finalVideoUrl?: string;
  thumbnailUrl?: string;
  canvasViewport?: {
    panX: number;
    panY: number;
    zoom: number;
  };
  workspaceLayout?: VideoWorkspaceLayout;
  createdAt: number;
  updatedAt: number;
}

export interface ImageModelDescriptor {
  id: string;
  name: string;
  accessBadge: 'FREE TIER' | 'PAID' | 'UNAVAILABLE';
  supportedAspectRatios: VideoAspectRatio[];
  description: string;
  isDefault?: boolean;
}

export interface VideoCompositionClipInput {
  url: string;
  trimStartSec?: number;
  trimEndSec?: number;
}
