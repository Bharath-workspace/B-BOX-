
export interface User {
  id: string;
  name: string;
  email: string;
  avatar?: string;
}

export enum MessageRole {
  USER = 'user',
  MODEL = 'model',
  SYSTEM = 'system'
}

export interface Attachment {
  id: string;
  file?: File;
  previewUrl: string;
  type: 'image' | 'video' | 'audio' | 'pdf' | 'text';
  base64?: string;
  mimeType?: string;
  storagePath?: string;
  name?: string;
  rawText?: string;
}

export interface ProjectFile {
  path: string;
  name: string;
  language: string;
  content: string;
  isUploaded?: boolean;
}

export interface GroundingLink {
  title: string;
  uri: string;
}

export interface GeneratedDocumentData {
  id: string;
  title: string;
  filename: string;
  format: 'pdf' | 'docx';
  docType?: string;
  themeName?: string;
  pageCount?: number;
  wordCount?: number;
  fileSizeBytes?: number;
  blobUrl?: string;
  dataBase64?: string;
  docDef?: any;
  createdAt: number;
  qualityScore?: number;
  validationNotes?: string[];
  summary?: string;
}

export type InteractiveUIType = 
  | '3d_simulation'
  | 'simulation' 
  | 'calculator' 
  | 'graph' 
  | 'diagram' 
  | 'algorithm' 
  | 'quiz' 
  | 'timeline' 
  | 'component_preview';

export type Interactive3DDomain =
  | 'force_motion'
  | 'solar_system'
  | 'human_heart'
  | 'molecule'
  | 'pulley_machine'
  | 'electric_motor'
  | 'circuit_3d'
  | 'geometry_3d'
  | 'cell_3d'
  | 'custom_primitives';

export interface Interactive3DControl {
  id: string;
  label: string;
  kind: 'slider' | 'toggle' | 'button_group' | 'action';
  min?: number;
  max?: number;
  step?: number;
  defaultValue?: number | boolean | string;
  unit?: string;
  options?: Array<{ label: string; value: string | number }>;
  action?:
    | 'push_left'
    | 'push_right'
    | 'stop_push'
    | 'increase_force'
    | 'decrease_force'
    | 'reset_sim'
    | 'toggle_play'
    | 'reverse_polarity';
  accent?: 'blue' | 'cyan' | 'emerald' | 'amber' | 'rose';
}

export interface Interactive3DReadout {
  id: string;
  label: string;
  value: string;
  unit?: string;
  accent?: 'blue' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'neutral';
}

export interface Interactive3DCameraPreset {
  id: string;
  label: string;
  position: [number, number, number];
  target: [number, number, number];
}

export interface Interactive3DPartInfo {
  id: string;
  name: string;
  category?: string;
  summary: string;
  details?: string;
  color?: string;
}

export interface Interactive3DMoleculeAtom {
  element: string;
  color: string;
  radius: number;
  x: number;
  y: number;
  z: number;
  label?: string;
}

export interface Interactive3DMoleculeBond {
  from: number;
  to: number;
  order?: 1 | 2 | 3;
}

export interface Interactive3DMoleculeData {
  id?: string;
  formula: string;
  name: string;
  geometry: string;
  bondAngle?: string;
  molarMass?: string;
  atoms: Interactive3DMoleculeAtom[];
  bonds: Interactive3DMoleculeBond[];
}

export interface Interactive3DCustomPrimitive {
  id: string;
  shape: 'box' | 'sphere' | 'cylinder' | 'cone' | 'torus' | 'plane';
  position: [number, number, number];
  rotation?: [number, number, number];
  scale?: [number, number, number];
  color: string;
  metalness?: number;
  roughness?: number;
  opacity?: number;
  label?: string;
  orbitRadius?: number;
  orbitSpeed?: number;
  spinSpeed?: number;
  bobAmplitude?: number;
  bobSpeed?: number;
  scaleParamId?: string;
  spinParamId?: string;
  moveXParamId?: string;
}

export interface Interactive3DSpec {
  domain: Interactive3DDomain;
  learningGoal?: string;
  instructionHint: string;
  scientificNotice?: string;
  depthMode?: 'general' | 'research';
  controls: Interactive3DControl[];
  initialParams: Record<string, number | boolean | string>;
  camera?: {
    position: [number, number, number];
    target: [number, number, number];
    minDistance?: number;
    maxDistance?: number;
    presets?: Interactive3DCameraPreset[];
  };
  parts?: Interactive3DPartInfo[];
  molecule?: Interactive3DMoleculeData;
  customPrimitives?: Interactive3DCustomPrimitive[];
}

export interface InteractiveUISliderControl {
  id: string;
  label: string;
  min: number;
  max: number;
  step?: number;
  defaultValue: number;
  unit?: string;
}

export interface InteractiveUIHotspot {
  id: string;
  title: string;
  description: string;
  x: number; // 0 - 100 percentage
  y: number; // 0 - 100 percentage
  details?: string;
  category?: string;
}

export interface InteractiveUIAlgorithmStep {
  array: number[];
  comparingIndices?: number[];
  swappedIndices?: number[];
  sortedIndices?: number[];
  description: string;
  highlightLine?: number;
}

export interface InteractiveUIQuizQuestion {
  id: string;
  question: string;
  options: string[];
  correctAnswerIndex: number;
  explanation: string;
}

export interface InteractiveUISpec {
  id: string;
  type: InteractiveUIType;
  title: string;
  subtitle?: string;
  description: string;
  scene3D?: Interactive3DSpec;
  initialData?: any;
  controls?: InteractiveUISliderControl[];
  hotspots?: InteractiveUIHotspot[];
  algorithmSteps?: InteractiveUIAlgorithmStep[];
  algorithmPseudocode?: string[];
  quizQuestions?: InteractiveUIQuizQuestion[];
  timelineEvents?: Array<{
    id: string;
    yearOrStage: string;
    title: string;
    description: string;
    tag?: string;
  }>;
  formulas?: Array<{
    label: string;
    formula: string;
    explanation?: string;
  }>;
  educationalTakeaways?: string[];
  summaryExplanation?: string;
}

export interface Message {
  id: string;
  role: MessageRole;
  content: string;
  attachments?: Attachment[];
  groundingLinks?: GroundingLink[];
  generatedImage?: string;
  generatedDocument?: GeneratedDocumentData;
  timestamp: number;
  isStreaming?: boolean;
  isThinking?: boolean;
  isPremiumOffer?: boolean;
  userId?: string;
  isLocked?: boolean;
  lockedType?: 'image' | 'coding' | 'creative' | 'research';
  isGeneratingImage?: boolean;
  imageAspectRatio?: '16:9' | '9:16' | '1:1' | '4:3' | '3:4';
  imagePrompt?: string;
  interactiveUIState?: 'suggestion' | 'generating' | 'ready' | 'declined' | 'failed';
  interactiveUI?: InteractiveUISpec;
  pendingNormalAnswer?: string;
  interactiveOpportunityTopic?: string;
  servedModel?: string;
  fallbackUsed?: boolean;
  isError?: boolean;
  errorClassification?: ApiErrorClassification;
}

export interface ChatSession {
  id: string;
  title: string;
  updatedAt: number;
  preview: string;
  skillMode?: SkillMode;
  userId?: string;
}

export enum AppMode {
  CHAT = 'chat',
  LIVE = 'live'
}

export enum SkillMode {
  GENERAL = 'General Assistant',
  CODING = 'Coding Assistant',
  CREATIVE = 'Creative Writing',
  RESEARCH = 'Research & Analysis'
}

export enum ThinkingCapacity {
  LOW = 'low',
  MEDIUM = 'medium',
  HIGH = 'high'
}

export enum ComplexityLevel {
  SIMPLE = 'simple',
  NORMAL = 'normal',
  COMPLEX = 'complex',
  EXTREME = 'extreme'
}

export interface ResourceBudget {
  thinkingCapacity: ThinkingCapacity;
  complexity: ComplexityLevel;
  thinkingLevel?: 'LOW' | 'MEDIUM' | 'HIGH' | 'XHIGH';
  maxThinkingTokens?: number;
  temperature: number;
  model: string;
  enableGrounding: boolean;
  allowMultimodalPipeline: boolean;
  cacheEligible: boolean;
  historyPruneLimit: number;
  escalated?: boolean;
  escalationReason?: string;
}

export enum ApiErrorClassification {
  QUOTA_EXHAUSTED = 'QUOTA_EXHAUSTED',
  NETWORK_FAILURE = 'NETWORK_FAILURE',
  AUTH_FAILURE = 'AUTH_FAILURE',
  CONNECTOR_AUTH_FAILURE = 'CONNECTOR_AUTH_FAILURE',
  MODEL_UNAVAILABLE = 'MODEL_UNAVAILABLE',
  TIMEOUT = 'TIMEOUT',
  RESPONSE_PARSE_ERROR = 'RESPONSE_PARSE_ERROR',
  SERVER_ERROR = 'SERVER_ERROR',
  INVALID_REQUEST = 'INVALID_REQUEST',
  UNKNOWN = 'UNKNOWN'
}

export interface QuotaNotificationData {
  type: ApiErrorClassification;
  message: string;
  retryAfterSeconds?: number;
  timestamp: number;
}

export enum Language {
  ENGLISH = 'en',
  KANNADA = 'kn',
  HINDI = 'hi',
  TAMIL = 'ta',
  TELUGU = 'te',
  MALAYALAM = 'ml',
  BENGALI = 'bn',
  GUJARATI = 'gu',
  PUNJABI = 'pa',
  MARATHI = 'mr',
  URDU = 'ur',
  ARABIC = 'ar'
}

export interface LanguageConfig {
  name: string;
  nativeName: string;
  locale: string;
  fontFamily: string;
  rtl?: boolean;
}

const BASE_SANS_FALLBACK = "'Google Sans', 'Google Sans Flex', 'Product Sans', system-ui, -apple-system, sans-serif, 'Apple Color Emoji', 'Segoe UI Emoji', 'Segoe UI Symbol', 'Noto Color Emoji'";

export const LANGUAGES: Record<Language, LanguageConfig> = {
  [Language.ENGLISH]: { name: 'English', nativeName: 'English', locale: 'en-US', fontFamily: BASE_SANS_FALLBACK },
  [Language.KANNADA]: { name: 'Kannada', nativeName: 'ಕನ್ನಡ', locale: 'kn-IN', fontFamily: `'Noto Sans Kannada', 'Google Sans', ${BASE_SANS_FALLBACK}` },
  [Language.HINDI]: { name: 'Hindi', nativeName: 'हिन्दी', locale: 'hi-IN', fontFamily: `'Noto Sans Devanagari', 'Google Sans', ${BASE_SANS_FALLBACK}` },
  [Language.TAMIL]: { name: 'Tamil', nativeName: 'தமிழ்', locale: 'ta-IN', fontFamily: `'Noto Sans Tamil', 'Google Sans', ${BASE_SANS_FALLBACK}` },
  [Language.TELUGU]: { name: 'Telugu', nativeName: 'తెలుగు', locale: 'te-IN', fontFamily: `'Noto Sans Telugu', 'Google Sans', ${BASE_SANS_FALLBACK}` },
  [Language.MALAYALAM]: { name: 'Malayalam', nativeName: 'മലയാളം', locale: 'ml-IN', fontFamily: `'Noto Sans Malayalam', 'Google Sans', ${BASE_SANS_FALLBACK}` },
  [Language.BENGALI]: { name: 'Bengali', nativeName: 'বাংলা', locale: 'bn-IN', fontFamily: `'Noto Sans Bengali', 'Google Sans', ${BASE_SANS_FALLBACK}` },
  [Language.GUJARATI]: { name: 'Gujarati', nativeName: 'ગુજરાતી', locale: 'gu-IN', fontFamily: `'Noto Sans Gujarati', 'Google Sans', ${BASE_SANS_FALLBACK}` },
  [Language.PUNJABI]: { name: 'Punjabi', nativeName: 'ਪੰਜਾਬੀ', locale: 'pa-IN', fontFamily: `'Noto Sans Gurmukhi', 'Google Sans', ${BASE_SANS_FALLBACK}` },
  [Language.MARATHI]: { name: 'Marathi', nativeName: 'मराठी', locale: 'mr-IN', fontFamily: `'Noto Sans Devanagari', 'Google Sans', ${BASE_SANS_FALLBACK}` },
  [Language.URDU]: { name: 'Urdu', nativeName: 'اردو', locale: 'ur-PK', fontFamily: `'Noto Nastaliq Urdu', 'Noto Sans Arabic', 'Google Sans', ${BASE_SANS_FALLBACK}`, rtl: true },
  [Language.ARABIC]: { name: 'Arabic', nativeName: 'العربية', locale: 'ar-SA', fontFamily: `'Noto Sans Arabic', 'Google Sans', ${BASE_SANS_FALLBACK}`, rtl: true }
};

declare global {
  interface Window {
    aistudio: {
      hasSelectedApiKey: () => Promise<boolean>;
      openSelectKey: () => Promise<void>;
    };
  }
}
