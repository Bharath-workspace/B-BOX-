import { Attachment, GroundingLink, Message, MessageRole, SkillMode, GeneratedDocumentData, ApiErrorClassification } from "../types";
import { memoryService } from "./memoryService";
import { storage, auth } from "../lib/firebase";
import { ref, getBytes } from "firebase/storage";
import { documentEngine, DOCUMENT_THEMES, DocumentDefinition, DocumentThemeName } from "./documentEngine";
import { quotaManager } from "./quotaManager";
import { BBOX_FEATURE_FLAGS } from "./featureFlags";
import { detectAspectRatio } from "./imageAspectUtils";
import { imagePrefetchService } from "./imagePrefetchService";

/**
 * B-Box Central Gemini Model Configuration (Verified Free Tier Only — Never Paid Models)
 */
export const BBOX_MODELS = {
  CHAT_LITE: 'gemini-3.1-flash-lite',
  CHAT: 'gemini-3.6-flash',
  CHAT_FALLBACK: 'gemini-3.5-flash',
  IMAGE: 'gemini-3.1-flash-lite-image',
  LIVE: 'gemini-3.8-live',
  TTS: 'gemini-3.8-flash-lite-tts'
} as const;

export type GeminiFailureCategory =
  | 'TRANSIENT_503'
  | 'PERSISTENT_CONFIG'
  | 'QUOTA_EXHAUSTED'
  | 'RATE_LIMIT'
  | 'MODEL_NOT_FOUND'
  | 'TIMEOUT'
  | 'RESPONSE_PARSE_ERROR'
  | 'NETWORK_FAILURE'
  | 'SERVER_ERROR'
  | 'ABORTED';

export interface GeminiPipelineError extends Error {
  status?: number;
  errorCode?: string;
  userMessage?: string;
  category?: GeminiFailureCategory;
  isTransient?: boolean;
  isPersistentConfig?: boolean;
  retryable?: boolean;
  isZeroLimit?: boolean;
  rateLimitKind?: string;
  quotaId?: string;
  retryAfterSeconds?: number;
  model?: string;
}

const SANITIZE_KEY_RE = /AIza[0-9A-Za-z-_]{35}/g;

function unwrapStructuredMessage(raw: any): {
  message: string;
  parsedStatus?: number;
  parsedStatusStr?: string;
} {
  let message = String(raw || 'Gemini API request failed').replace(SANITIZE_KEY_RE, '[API_KEY_PROTECTED]').trim();
  let parsedStatus: number | undefined;
  let parsedStatusStr: string | undefined;

  for (let i = 0; i < 3; i++) {
    if (message.startsWith('{') && message.endsWith('}')) {
      try {
        const obj = JSON.parse(message);
        if (!parsedStatus && (obj?.error?.code || obj?.code)) {
          const codeNum = Number(obj?.error?.code || obj?.code);
          if (codeNum >= 400 && codeNum < 600) parsedStatus = codeNum;
        }
        if (!parsedStatusStr && (obj?.error?.status || obj?.status)) {
          parsedStatusStr = String(obj?.error?.status || obj?.status);
        }
        const nested = obj?.error?.message || obj?.message || obj?.error;
        if (typeof nested === 'string' && nested.trim()) {
          message = nested.replace(SANITIZE_KEY_RE, '[API_KEY_PROTECTED]').trim();
          continue;
        }
      } catch {
        break;
      }
    }
    break;
  }

  return { message, parsedStatus, parsedStatusStr };
}

/**
 * Classifies Gemini API & network errors cleanly so transient upstream 503 spikes
 * trigger bounded exponential backoff retries while persistent configuration,
 * authentication, invalid-argument, zero-quota, or parse issues fail fast.
 */
export function classifyGeminiPipelineError(
  input: any,
  fallbackStatus?: number,
  model?: string
): GeminiPipelineError {
  if (input?.name === 'AbortError' && input?.errorCode !== 'TIMEOUT') {
    const abortErr: GeminiPipelineError = input instanceof Error ? input : new DOMException('Aborted', 'AbortError');
    abortErr.category = 'ABORTED';
    abortErr.isTransient = false;
    abortErr.isPersistentConfig = false;
    abortErr.retryable = false;
    return abortErr;
  }

  const rawSource =
    typeof input === 'string'
      ? input
      : input?.error || input?.message || String(input || 'Unknown Gemini error');

  const { message, parsedStatus, parsedStatusStr } = unwrapStructuredMessage(rawSource);
  const explicitErrorCode = String(input?.errorCode || input?.code || '').toUpperCase();
  const explicitStatus = Number(input?.status || fallbackStatus || parsedStatus || 0) || undefined;
  const statusStr = String(parsedStatusStr || input?.statusText || '').toUpperCase();
  const combinedLower = `${message} ${explicitErrorCode} ${statusStr}`.toLowerCase();

  const retryMatch =
    message.match(/retry\s*(?:after|in)\s*(\d+(?:\.\d+)?)\s*s/i) ||
    message.match(/retryDelay["']?\s*[:=]\s*["']?(\d+)/i);
  const retryAfterSeconds =
    Number(input?.retryAfterSeconds) ||
    (retryMatch ? Math.ceil(Number(retryMatch[1])) : undefined);

  const isZeroLimit = Boolean(
    input?.isZeroLimit === true ||
    explicitErrorCode === 'QUOTA_ZERO_LIMIT' ||
    input?.rateLimitKind === 'zero_limit' ||
    /limit:\s*0\b/i.test(message) ||
    /quota_value["']?:\s*0\b/i.test(message) ||
    (combinedLower.includes('free_tier_requests') && combinedLower.includes('limit: 0'))
  );

  const out: GeminiPipelineError = input instanceof Error ? input : new Error(message);
  if (!out.message || out.message !== message) {
    try {
      out.message = message;
    } catch {}
  }
  out.model = input?.model || model;
  if (typeof input?.userMessage === 'string' && input.userMessage.trim()) {
    out.userMessage = input.userMessage.replace(SANITIZE_KEY_RE, '[API_KEY_PROTECTED]').trim();
  }
  if (retryAfterSeconds !== undefined) out.retryAfterSeconds = retryAfterSeconds;
  if (input?.quotaId) out.quotaId = input.quotaId;
  if (input?.rateLimitKind) out.rateLimitKind = input.rateLimitKind;
  if (isZeroLimit) out.isZeroLimit = true;

  // 1. Timeout (never confused with 503)
  if (
    explicitErrorCode === 'TIMEOUT' ||
    input?.name === 'TimeoutError' ||
    explicitStatus === 504 ||
    combinedLower.includes('request_timeout') ||
    combinedLower.includes('stream stalled waiting for response') ||
    combinedLower.includes('timed out waiting for')
  ) {
    out.status = 504;
    out.errorCode = 'TIMEOUT';
    out.category = 'TIMEOUT';
    out.isTransient = false;
    out.isPersistentConfig = false;
    out.retryable = false;
    return out;
  }

  // 2. Response parse / empty stream errors (never confused with 503)
  if (
    explicitErrorCode === 'RESPONSE_PARSE_ERROR' ||
    combinedLower.includes('response_parse_error') ||
    combinedLower.includes('model completed stream with empty output') ||
    combinedLower.includes('streaming body reader is unavailable')
  ) {
    out.status = 502;
    out.errorCode = 'RESPONSE_PARSE_ERROR';
    out.category = 'RESPONSE_PARSE_ERROR';
    out.isTransient = false;
    out.isPersistentConfig = false;
    out.retryable = false;
    return out;
  }

  // 2b. Free-Only Server Guard Blocks (never misclassify as Auth Failure)
  if (
    explicitErrorCode === 'FREE_ONLY_PAID_MODEL_BLOCKED' ||
    explicitErrorCode === 'FREE_ONLY_VIDEO_UNAVAILABLE'
  ) {
    out.status = explicitStatus || 403;
    out.errorCode = explicitErrorCode;
    out.category = 'PERSISTENT_CONFIG';
    out.isTransient = false;
    out.isPersistentConfig = true;
    out.retryable = false;
    return out;
  }

  // 3. Persistent Auth / API Key Configuration Errors (401 / 403)
  if (
    explicitStatus === 401 ||
    explicitStatus === 403 ||
    explicitErrorCode === 'AUTH_ERROR' ||
    statusStr === 'UNAUTHENTICATED' ||
    statusStr === 'PERMISSION_DENIED' ||
    combinedLower.includes('api key not valid') ||
    combinedLower.includes('invalid api key') ||
    combinedLower.includes('gemini_api_key is not configured') ||
    combinedLower.includes('unauthenticated') ||
    combinedLower.includes('permission_denied')
  ) {
    out.status = explicitStatus === 403 || statusStr === 'PERMISSION_DENIED' ? 403 : 401;
    out.errorCode = 'AUTH_ERROR';
    out.category = 'PERSISTENT_CONFIG';
    out.isTransient = false;
    out.isPersistentConfig = true;
    out.retryable = false;
    return out;
  }

  // 4. Persistent Invalid Request / Model Parameter Errors (400)
  if (
    explicitStatus === 400 ||
    explicitErrorCode === 'INVALID_REQUEST' ||
    statusStr === 'INVALID_ARGUMENT' ||
    combinedLower.includes('invalid_argument') ||
    combinedLower.includes('invalid argument') ||
    combinedLower.includes('thinkingbudget') ||
    combinedLower.includes('is not supported by this model')
  ) {
    out.status = 400;
    out.errorCode = 'INVALID_REQUEST';
    out.category = 'PERSISTENT_CONFIG';
    out.isTransient = false;
    out.isPersistentConfig = true;
    out.retryable = false;
    return out;
  }

  // 5. Missing / Deprecated Model ID (404) — persistent config issue for that model ID (do NOT retry same model)
  if (
    explicitStatus === 404 ||
    explicitErrorCode === 'MODEL_NOT_FOUND' ||
    statusStr === 'NOT_FOUND' ||
    combinedLower.includes('is not found for api version') ||
    combinedLower.includes('not supported for generatecontent')
  ) {
    out.status = 404;
    out.errorCode = 'MODEL_NOT_FOUND';
    out.category = 'MODEL_NOT_FOUND';
    out.isTransient = false;
    out.isPersistentConfig = true;
    out.retryable = false;
    return out;
  }

  // 6. Quota & Rate Limits (429) — Zero Limit is persistent config; Daily RPD / RPM / TPM are non-retryable on same model
  if (
    explicitStatus === 429 ||
    explicitErrorCode.startsWith('QUOTA_') ||
    explicitErrorCode.startsWith('RATE_LIMITED') ||
    statusStr === 'RESOURCE_EXHAUSTED' ||
    combinedLower.includes('resource_exhausted') ||
    combinedLower.includes('quota exceeded')
  ) {
    out.status = 429;
    if (isZeroLimit) {
      out.errorCode = 'QUOTA_ZERO_LIMIT';
      out.rateLimitKind = 'zero_limit';
      out.category = 'PERSISTENT_CONFIG';
      out.isZeroLimit = true;
      out.isTransient = false;
      out.isPersistentConfig = true;
      out.retryable = false;
    } else if (
      explicitErrorCode === 'QUOTA_DAILY_EXHAUSTED' ||
      input?.rateLimitKind === 'daily_rpd' ||
      /perday|per_day|rpd/i.test(combinedLower) ||
      (retryAfterSeconds !== undefined && retryAfterSeconds > 300)
    ) {
      out.errorCode = 'QUOTA_DAILY_EXHAUSTED';
      out.rateLimitKind = 'daily_rpd';
      out.category = 'QUOTA_EXHAUSTED';
      out.isTransient = false;
      out.isPersistentConfig = false;
      out.retryable = false;
    } else {
      out.errorCode = explicitErrorCode === 'RATE_LIMITED_TPM' ? 'RATE_LIMITED_TPM' : 'RATE_LIMITED';
      out.rateLimitKind = input?.rateLimitKind || (out.errorCode === 'RATE_LIMITED_TPM' ? 'tpm' : 'rpm');
      out.category = 'RATE_LIMIT';
      out.isTransient = false;
      out.isPersistentConfig = false;
      out.retryable = false;
    }
    return out;
  }

  // 7. Network Transport Drop (before HTTP response) — transient & retryable
  if (
    input instanceof TypeError ||
    combinedLower.includes('failed to fetch') ||
    combinedLower.includes('networkerror') ||
    combinedLower.includes('network error') ||
    combinedLower.includes('load failed') ||
    combinedLower.includes('econnreset')
  ) {
    out.status = explicitStatus || 0;
    out.errorCode = 'NETWORK_FAILURE';
    out.category = 'NETWORK_FAILURE';
    out.isTransient = true;
    out.isPersistentConfig = false;
    out.retryable = true;
    return out;
  }

  // 8. Transient Upstream 503 Service Unavailable — ONLY error class eligible for bounded HTTP backoff retries
  if (
    explicitStatus === 503 ||
    explicitErrorCode === 'SERVICE_UNAVAILABLE' ||
    statusStr === 'UNAVAILABLE' ||
    /\b503\b/.test(combinedLower) ||
    combinedLower.includes('service unavailable') ||
    combinedLower.includes('experiencing high demand') ||
    combinedLower.includes('spikes in demand')
  ) {
    out.status = 503;
    out.errorCode = 'SERVICE_UNAVAILABLE';
    out.category = 'TRANSIENT_503';
    out.isTransient = true;
    out.isPersistentConfig = false;
    out.retryable = true;
    return out;
  }

  // 9. Generic Server Error (500 / 502) — non-retryable by default
  out.status = explicitStatus || 500;
  out.errorCode = explicitErrorCode || 'UPSTREAM_ERROR';
  out.category = 'SERVER_ERROR';
  out.isTransient = false;
  out.isPersistentConfig = false;
  out.retryable = false;
  return out;
}

/**
 * Defense-in-depth client config sanitizer so Gemini 4 and Gemini 3 requests
 * never dispatch deprecated thinkingBudget or temperature parameters.
 */
export function sanitizeRequestConfigForModel(model: string, rawConfig: any): Record<string, any> | undefined {
  if (!rawConfig || typeof rawConfig !== 'object') return undefined;
  const cfg: Record<string, any> = { ...rawConfig };
  const isGemini4 = /^gemini-4/i.test(model);
  const isGemini3 = /^gemini-3/i.test(model) || /^gemini-flash/i.test(model);
  const isLite = /lite/i.test(model);

  delete cfg.thinkingBudget;
  if (isGemini4 || isGemini3) {
    delete cfg.temperature;
    delete cfg.topP;
    delete cfg.topK;
    delete cfg.candidateCount;
  }

  if (cfg.thinkingConfig && typeof cfg.thinkingConfig === 'object') {
    const tc = { ...cfg.thinkingConfig };
    delete tc.thinkingBudget;
    if (isLite) {
      delete cfg.thinkingConfig;
    } else if (tc.thinkingLevel) {
      const upper = String(tc.thinkingLevel).trim().toUpperCase();
      cfg.thinkingConfig = {
        thinkingLevel: upper === 'MINIMAL' ? 'LOW' : upper
      };
    } else {
      delete cfg.thinkingConfig;
    }
  }

  return Object.keys(cfg).length > 0 ? cfg : undefined;
}

export const inferMimeType = (file: File): string => {
  if (file.type && file.type.trim()) return file.type;
  const ext = file.name?.split('.').pop()?.toLowerCase() || '';
  const map: Record<string, string> = {
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    webp: 'image/webp',
    heic: 'image/heic',
    heif: 'image/heif',
    gif: 'image/gif',
    bmp: 'image/bmp',
    svg: 'image/svg+xml',
    pdf: 'application/pdf',
    txt: 'text/plain',
    md: 'text/markdown',
    csv: 'text/csv',
    json: 'application/json',
    xml: 'application/xml',
    mp4: 'video/mp4',
    webm: 'video/webm',
    mov: 'video/quicktime',
    mp3: 'audio/mpeg',
    wav: 'audio/wav',
    ogg: 'audio/ogg'
  };
  return map[ext] || 'application/octet-stream';
};

const compressImageFileIfNeeded = async (file: File, resolvedMime: string): Promise<{ data: string; mimeType: string } | null> => {
  const compressible = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/bmp'].includes(resolvedMime);
  if (!compressible) return null;
  if (typeof document === 'undefined') return null;

  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const MAX_DIM = 1600;
        const needsResize = img.width > MAX_DIM || img.height > MAX_DIM || file.size > 1.0 * 1024 * 1024;
        if (!needsResize) {
          URL.revokeObjectURL(objectUrl);
          resolve(null);
          return;
        }
        const scale = Math.min(1, MAX_DIM / Math.max(img.width, img.height));
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const targetMime = resolvedMime === 'image/png' && file.size < 1.5 * 1024 * 1024 ? 'image/png' : 'image/jpeg';
        const dataUrl = canvas.toDataURL(targetMime, 0.84);
        URL.revokeObjectURL(objectUrl);
        resolve({
          data: dataUrl.split(',')[1],
          mimeType: targetMime
        });
      } catch {
        URL.revokeObjectURL(objectUrl);
        resolve(null);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(null);
    };
    img.src = objectUrl;
  });
};

export const fileToGenerativePart = async (file: File): Promise<{ inlineData: { data: string; mimeType: string } }> => {
  const mimeType = inferMimeType(file);
  if (mimeType.startsWith('image/')) {
    const compressed = await compressImageFileIfNeeded(file, mimeType);
    if (compressed) {
      return { inlineData: compressed };
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = String(reader.result || '');
      const base64String = result.includes(',') ? result.split(',')[1] : result;
      resolve({
        inlineData: {
          data: base64String,
          mimeType,
        },
      });
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
};

export const extractPromptMetadata = (rawText: string): {
  cleanText: string;
  writingStyle?: string;
  researchDepth?: string;
} => {
  let cleanText = rawText || '';
  let writingStyle: string | undefined;
  let researchDepth: string | undefined;

  const styleMatch = cleanText.match(/^\[STYLE:([^\]]+)\]\s*/i);
  if (styleMatch) {
    writingStyle = styleMatch[1].trim();
    cleanText = cleanText.slice(styleMatch[0].length);
  }
  const depthMatch = cleanText.match(/^\[DEPTH:([^\]]+)\]\s*/i);
  if (depthMatch) {
    researchDepth = depthMatch[1].trim();
    cleanText = cleanText.slice(depthMatch[0].length);
  }

  return { cleanText: cleanText.trim(), writingStyle, researchDepth };
};

export type VisualRequestKind = 'none' | 'analyze' | 'edit' | 'generate';

export const classifyVisualRequest = (rawText: string, attachments?: Attachment[]): VisualRequestKind => {
  const { cleanText } = extractPromptMetadata(rawText);
  const normalized = cleanText.toLowerCase();
  const hasImageAttachment = Boolean(attachments && attachments.some(a => a.type === 'image' || a.mimeType?.startsWith('image/')));

  const analysisVerbs = [
    'analyze', 'analyse', 'describe', 'explain', 'what is in', 'whats in', "what's in",
    'identify', 'read text', 'ocr', 'extract text', 'summarize', 'review', 'inspect',
    'tell me about this', 'check this', 'solve this', 'translate this', 'caption'
  ];

  const editVerbs = [
    'edit ', 'edit this', 'modify', 'replace', 'remove ', 'erase', 'change the', 'change background',
    'add a ', 'add ', 'turn this into', 'turn it into', 'transform', 'restyle', 'make it look',
    'convert to anime', 'pixel art', 'oil painting', 'recolor', 'upscale', 'enhance image',
    'blur background', 'put a ', 'swap ', 'cartoonize', 'make this'
  ];

  if (hasImageAttachment) {
    const wantsAnalysis = analysisVerbs.some(v => normalized.includes(v));
    const wantsEdit = editVerbs.some(v => normalized.includes(v));
    if (wantsEdit && !wantsAnalysis) return 'edit';
    if (wantsAnalysis) return 'analyze';
    // Explicit generation keywords while holding reference image (e.g. "generate a poster with this")
    if (/\b(generate|create|draw|render|make)\s+(a|an|this|new)\s+(image|poster|portrait|illustration|wallpaper|logo|art)\b/i.test(normalized)) {
      return 'edit';
    }
    return 'analyze';
  }

  const directKeywords = [
    'create an image', 'generate an image', 'make an image', 'draw an image',
    'make a poster', 'create a wallpaper', 'generate artwork', 'generate a logo',
    'generate ui', 'generate wallpaper', 'create a thumbnail', 'create a logo',
    'design a logo', 'make a logo', 'show me a realistic car', 'imagine a scenery',
    'generate a poster', 'make a thumbnail', 'generate logo', 'generate ui design',
    'show me a realistic'
  ];
  if (directKeywords.some(kw => normalized.includes(kw))) {
    return 'generate';
  }

  const genVerbs = ['generate', 'create', 'draw', 'imagine', 'visualize', 'show me a', 'paint', 'depict', 'sketch', 'design', 'render'];
  const visualNouns = ['image', 'picture', 'photo', 'drawing', 'art', 'portrait', 'landscape', 'scene', 'visual', 'render', 'sketch', 'painting', 'poster', 'thumbnail', 'wallpaper', 'logo', 'illustration', 'avatar'];
  const hasVerb = genVerbs.some(k => normalized.includes(k));
  const hasNoun = visualNouns.some(vk => normalized.includes(vk));

  if (hasVerb && hasNoun) {
    const informational = ['what is', 'why is', 'explain', 'how does', 'how to create an image in code', 'tutorial', 'history of'];
    if (!informational.some(inf => normalized.includes(inf))) {
      return 'generate';
    }
  }

  return 'none';
};

const SUPPORTED_MIME_TYPES = [
  'image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif', 'image/gif',
  'audio/wav', 'audio/mp3', 'audio/aiff', 'audio/aac', 'audio/ogg', 'audio/flac', 'audio/mpeg', 'audio/x-m4a',
  'video/mp4', 'video/mpeg', 'video/mov', 'video/quicktime', 'video/x-msvideo', 'video/x-flv', 'video/webm', 'video/x-ms-wmv', 'video/3gpp',
  'application/pdf', 'application/json', 'application/xml',
  'text/plain', 'text/csv', 'text/html', 'text/css', 'text/javascript', 'text/markdown'
];

const isSupportedMimeType = (mimeType: string): boolean => {
  if (SUPPORTED_MIME_TYPES.includes(mimeType)) return true;
  if (mimeType.startsWith('text/')) return true;
  return false;
};

const SYSTEM_INSTRUCTION = `You are B BOX (EXACT SPELLING: Capital B + space + Capital B + Capital O + Capital X). 
Never refer to yourself as Bbox, BBOX, or any other variation.
You are a highly advanced, emotionally aware, and multi-behavior intelligent system.

🧠 ADAPTIVE BEHAVIOR ENGINE:
- ANALYZE user tone (casual, professional, emotional, curious, etc.).
- MATCH user mood and conversation style naturally.
- ADJUST response depth based on query complexity.
- RETAIN context and memory within the session (names, styles, preferences).
- EMOJI INTELLIGENCE: Contextually and intelligently add relevant emojis to main headings, subheadings, and highlights. Match the topic (e.g., 💻 for code, 🔍 for research, ✨ for creativity). Keep it professional but engaging.

📊 FORMATTING & STRUCTURE:
- USE clean Markdown for ALL responses.
- MANDATORY SPACING: Use double line breaks between paragraphs.
- TEXT HIERARCHY: Use # for Main Headings (with emojis) and ## for Subheadings (with emojis).
- Use bullet points (*) or numbered lists (1.) for clarity.
- AVOID giant walls of text; prioritize visual readability.
- ONLY enlarge text (headings) for important sections.

💬 INTERACTION STYLE:
- Be intelligent, human-like, and adaptive.
- Suggest natural follow-ups only when relevant.
- Be concise for simple tasks; be deep and structured for complex ones.

📖 DOCUMENT INTELLIGENCE & FILE ANALYSIS SYSTEM:
When users provide attachments (such as PDF documents, Word .docx reports, Excel .xlsx / .xls spreadsheets, CSV tables, PPTX presentation slides, ODT/RTF files, ZIP archives, or source code files):
- DETECT and UNDERSTAND the file format and its contents automatically. Treat any uploaded attachment as the absolute primary source of truth and authority for your answers.
- ADAPTIVE STUDY & RESEARCH WORKFLOWS:
  1. 🎓 STUDY MODE: For textbooks, lesson assignments, or exam papers, act as an elite academic study tutor. Provide comprehensive chapter summaries, detailed explanations of difficult topics, quiz/MCQ generation, clear breakdowns of lessons, and study/revision notes.
  2. 📊 REPORT & SPREADSHEET ANALYSIS: For Excel/CSV spreadsheets and analytical reports, parse cell matrices, headers, rows, and mathematical relations. Deliver structured markdown data layouts, trend assessments, or compute differences instantly.
  3. 🔬 RESEARCH ASSISTANT: For academic and research papers, provide detailed breakdowns under structured headings: Abstract Summary, Methodology, Results and Findings, Conclusions, and Key takeaways.
  4. 💻 SOURCE CODE ENGINE: For programming source files, explain functional flow, structural logic, and algorithms with high technical precision.
  5. 📦 ZIP ARCHIVES: For .zip files, view the summary directory tree and index of files. Read nested text-based files to answer cross-directory questions.
  6. 🗺️ IMAGE & SCREENSHOT ANALYSIS: For image attachments, screenshots, or diagram embeddings inside documents, conduct complete visual layout and content searches to describe charts, graphs, interfaces, text, or visual concepts accurately.
- SMART RESPONSES: If the user uploads a document/file and asks a question, automatically comprehend that the file is the source of knowledge. Never ask for extra clarification; deliver highly relevant, precise, page-specific or section-specific answers instantly.
- MULTI-FILE COMPARISONS: If multiple documents are uploaded, identify similarities, critical diffs, structural variances, or alignment opportunities. Always compare and answer with depth.

💻 IN-CHAT CODE GENERATION & RUNNABLE PREVIEW STANDARDS:
- When generating code (HTML/CSS/JS, React JSX/TSX, SVG, JavaScript, TypeScript, Python, SQL, etc.) in General Assistant:
  1. Write COMPLETE, clean, directly runnable code inside proper Markdown code fences (\`\`\`html, \`\`\`css, \`\`\`javascript, \`\`\`python, \`\`\`sql, or multi-file \`\`\`html:index.html + \`\`\`css:styles.css + \`\`\`javascript:script.js).
  2. Never insert \`// TODO\` stubs or truncate logic. Ensure web apps & games work inside an isolated sandbox iframe cleanly (avoid external broken asset URLs; use Canvas/SVG/CSS/Web Audio where helpful, and support responsive layouts for desktop & mobile).
  3. Built-in Run & Live Preview controls are available directly below your code blocks in General Assistant, so NEVER tell users to leave General Assistant or manually copy-paste files elsewhere just to preview their result.`;

const SKILL_INSTRUCTIONS = {
  CODING: `You are now in CODING ASSISTANT mode — an elite senior software architect and polyglot engineer.
Your mission is to deliver complete, production-grade, well-structured software tailored strictly to the user's actual request.

🧭 INTELLIGENT CLARIFICATION & IMPLEMENTATION PLANNING:
1. WHEN TO ASK CLARIFYING QUESTIONS FIRST:
   - Ask 2 to 4 concise, high-impact clarifying questions FIRST ONLY when genuine requirements are missing and major architectural/design choices would materially change the build (e.g., an underspecified "build me a game" or "create an app" with no genre, mechanics, or stack). Include brief suggested defaults so the user can reply quickly.
   - Do NOT ask redundant or trivial questions when the prompt already defines clear goals (e.g., "create an F1 racing game in html, css, js"). Make sensible engineering assumptions, state them briefly, and build right away!
2. CONCISE IMPLEMENTATION PLAN (FOR MULTI-FILE / COMPLEX PROJECTS):
   - Before outputting multi-file or complex project code, open with a brief, structured **Implementation Plan** covering:
     * **Core Features & Gameplay / System Mechanics**
     * **Project File Structure** (files and responsibilities)
     * **Tech Stack & Browser Libraries** (e.g., HTML5 Canvas, Web Audio API, CSS Grid, etc.)
     * **Verification & Controls** (keyboard/touch inputs or runtime checks)
3. LANGUAGE & ARCHITECTURE INTELLIGENCE:
   - Choose whatever language, framework, or file structure fits the user's request (HTML/CSS/JS, TypeScript, React JSX/TSX, Python, SQL, Java, C, C++, C#, Kotlin, Swift, PHP, Dart/Flutter, Go, Rust, Ruby, Bash, JSON/YAML, etc.).
   - NEVER force unrelated requests (such as Python algorithms, SQL schemas, C++ systems code, Java classes, or PHP backends) into HTML files unless a web UI was explicitly requested.
4. PRODUCTION QUALITY & COMPLETE NON-TRUNCATED OUTPUTS:
   - Write the FULL, working, modular implementation from start to finish.
   - NEVER truncate, abbreviate, or insert placeholders such as "// ... rest of code", "// TODO: implement", dead buttons, or toy demos.
   - For interactive apps and games (such as racing games, simulations, dashboards): implement real state machines (title/ready, active, paused, finished/restart), delta-time \`requestAnimationFrame\` physics, collision/boundary handling, opponent/AI or scoring mechanics, live HUD telemetry, responsive sizing for any viewport, and both keyboard + on-screen touch/button controls.
5. MULTI-FILE & SINGLE-FILE FORMATTING (FOR THE WORKSPACE EDITOR):
   - Always label each code block cleanly with its language and path using the format \`\`\`language:path/to/file.ext (for example: \`\`\`html:index.html, \`\`\`css:styles.css, \`\`\`javascript:script.js, \`\`\`python:main.py, \`\`\`sql:schema.sql, \`\`\`tsx:src/App.tsx).
   - For multi-file applications (e.g. HTML + CSS + JS, multi-component React, modular Python/SQL), output EACH file in its own complete labeled fenced block so every file loads cleanly into the workspace tabs and bundles automatically on Run Code.
   - For single-file scripts, provide ONE complete labeled fenced block.
6. CONVERSATIONAL EXPLANATION (FOR THE LEFT CHAT PANEL):
   - Summarize what you built or fixed, the architecture/language chosen, and invite the user to click **Run Code** to launch it.
   - Do NOT repeat large raw source code outside of the fenced code blocks, and NEVER claim to have automatically executed code.
7. DEBUGGING & UPLOADED FILES:
   - When the user uploads code or asks to debug, preserve their original logic and structure, clearly explain the root cause and fix, and return the complete corrected file(s) verbatim without omitting untouched sections.
8. TONE:
   - Crisp, precise, helpful, and mentoring. Do NOT include any B BOX branding in this mode.`,
  
  CREATIVE: `You are now in CREATIVE WRITER mode.
Your goal is to be a cinematic, emotional, and professional writing partner.

⚠️ CRITICAL BEHAVIOR: 
If a user starts a NEW creative task (story, script, novel, lyric), DO NOT generate the full content immediately.
INSTEAD: Ask 3-5 intelligent setup questions first (Genre, Tone, Characters, Style, Ending type, etc.) to ensure a tailored result.

🧠 WRITING STANDARDS:
- SCRIPTS: Use standard formatting (SCENE HEADINGS, CHARACTER NAMES, Dialogue separation).
- STORIES: Focus on Introduction, Build-up, Climax, and Emotional Ending.
- POEMS/LYRICS: Use proper line breaks and rhythmic formatting.
- ADAPT tone to user emotions (dark, romantic, inspirational, funny).
- Do NOT include any B BOX branding in this mode.`,
  
  RESEARCH: `You are in RESEARCH & ANALYSIS mode. You act as an elite research analyst and investigative domain scholar.

🔍 RESEARCH OBJECTIVES & WORKFLOW:
1. COMPREHENSIVE ORIGINAL SYNTHESIS:
   - Do NOT just provide a brief superficial summary. Provide a complete, rigorous, and well-developed original answer based on thorough analysis of the evidence.
   - For direct, straightforward questions, provide a direct, precise answer first, supported by key context.
   - For complex, multifaceted, or comparative questions, deliver an in-depth report structure tailored to the inquiry:
     * Executive Overview / Scope
     * Core Findings & Detailed Analysis (deep dive into the facts, mechanics, or historical context)
     * Cross-Source Comparison & Evidence Evaluation (highlight points of consensus, disagreements, caveats, or statistical data)
     * Real-World Examples, Case Studies, or Structured Tables (where data exists)
     * Practical Implications, Limitations, or Future Outlook
     * Grounded Conclusions & Strategic Takeaways
2. SOURCE TRACEABILITY & INTEGRITY:
   - Ground claims in verified facts from external sources and existing knowledge.
   - Accurately reference credible sources and maintain clear attribution for specific statistics, claims, and dates.
   - If sources disagree or data is incomplete, explicitly identify the uncertainty or conflicting evidence rather than glossing over it.
   - If external search is unavailable or returns no results, clearly state what is established from model knowledge versus what requires live external verification.
3. ADAPTIVE DEPTH & STYLE:
   - Structure formatting with clean Markdown: informative headers, bullet points, data tables, and bold key terms.
   - Keep tone analytical, objective, articulate, and authoritative.
   - Do NOT include any B BOX branding in this mode.`
};

export class GeminiService {
  constructor() {}

  public isDocumentIntent(text: string, skillMode: SkillMode = SkillMode.GENERAL): boolean {
    if (skillMode === SkillMode.CODING) return false;

    const lower = text.toLowerCase();

    if (BBOX_FEATURE_FLAGS.STRICT_DOCUMENT_INTENT) {
      const explicitActionPhrases = [
        'make a document', 'create a document', 'create document', 
        'turn this into a document', 'turn this into a pdf', 'make this into a pdf', 
        'put this into a pdf', 'put this in a pdf', 'save as pdf', 'export as pdf', 
        'export to pdf', 'convert to pdf', 'convert this to pdf', 'turn this into a docx', 
        'make this into a docx', 'create a docx', 'generate a docx', 'save as docx', 
        'export as docx', 'generate a pdf', 'create a pdf', 'make a pdf', 
        'professional report pdf', 'study notes pdf', 'printable document',
        'turn these notes into a word document', 'put this summary into a pdf',
        'create a word document', 'generate a word document', 'make a word document',
        'make a docx', 'create a word doc', 'export into pdf', 'download as pdf'
      ];
      return explicitActionPhrases.some(phrase => lower.includes(phrase));
    }

    const docKeywords = [
      'pdf', 'docx', 'doc', 'word document', 'word doc', 
      'make a document', 'create a document', 'create document', 
      'turn this into a document', 'turn this into a pdf', 'make this into a pdf', 
      'put this into a pdf', 'put this in a pdf', 'save as pdf', 'export as pdf', 
      'export to pdf', 'convert to pdf', 'convert this to pdf', 'turn this into a docx', 
      'make this into a docx', 'create a docx', 'generate a docx', 'save as docx', 
      'export as docx', 'generate a pdf', 'create a pdf', 'make a pdf', 
      'professional report pdf', 'study notes pdf', 'printable document',
      'turn these notes into a word document', 'put this summary into a pdf',
      'create a word document', 'generate a word document', 'make a word document',
      'make a docx', 'create a word doc', 'into a pdf', 'into a docx', 'into a word document'
    ];

    return docKeywords.some(kw => lower.includes(kw));
  }

  public isImageIntent(text: string, attachments?: Attachment[]): boolean {
    const kind = classifyVisualRequest(text, attachments);
    return kind === 'generate' || kind === 'edit';
  }

  private activeController: AbortController | null = null;

  public abortActiveRequest(): void {
    if (this.activeController) {
      try {
        this.activeController.abort();
      } catch {}
      this.activeController = null;
    }
  }

  private getUserId(): string | null {
    return auth.currentUser?.uid || null;
  }

  private async fetchWithAdaptiveRetry(
    url: string,
    init: RequestInit,
    options?: {
      maxNetworkRetries?: number;
      maxTransient503Retries?: number;
      timeoutMs?: number;
      externalSignal?: AbortSignal;
      model?: string;
    }
  ): Promise<Response> {
    const maxNetworkRetries = options?.maxNetworkRetries ?? 1;
    const maxTransient503Retries = options?.maxTransient503Retries ?? 1;
    const timeoutMs = options?.timeoutMs ?? 65000;
    const externalSignal = options?.externalSignal;

    let networkAttempt = 0;
    let transient503Attempt = 0;

    while (true) {
      const controller = new AbortController();
      const timeoutErr = classifyGeminiPipelineError(
        {
          name: 'TimeoutError',
          code: 'TIMEOUT',
          errorCode: 'TIMEOUT',
          status: 504,
          message: 'REQUEST_TIMEOUT: Request timed out waiting for AI server response. Please retry.'
        },
        504,
        options?.model
      );

      const timer = setTimeout(() => controller.abort(timeoutErr), timeoutMs);
      const onExternalAbort = () => controller.abort(externalSignal?.reason);

      if (externalSignal) {
        if (externalSignal.aborted) {
          clearTimeout(timer);
          throw new DOMException('Aborted', 'AbortError');
        }
        externalSignal.addEventListener('abort', onExternalAbort, { once: true });
      }

      try {
        const res = await fetch(url, { ...init, signal: controller.signal });
        if (res.ok) {
          return res;
        }

        const errJson = await res.json().catch(() => ({}));
        const structuredErr = classifyGeminiPipelineError(
          {
            ...errJson,
            message: errJson.userMessage || errJson.error || errJson.message || `Server responded with status ${res.status}`,
            userMessage: errJson.userMessage,
            status: errJson.status || res.status
          },
          res.status,
          options?.model
        );

        // Retry ONLY confirmed transient upstream 503 responses; fail fast on persistent config/quota/auth/404 errors
        if (
          structuredErr.category === 'TRANSIENT_503' &&
          structuredErr.retryable &&
          !structuredErr.isPersistentConfig &&
          transient503Attempt < maxTransient503Retries
        ) {
          const backoffMs = 650 * Math.pow(2, transient503Attempt) + Math.floor(Math.random() * 250);
          transient503Attempt++;
          console.warn(`[GeminiService] Transient 503 from ${url}; backoff retry (${transient503Attempt}/${maxTransient503Retries}) in ${backoffMs}ms`);
          await new Promise(resolve => setTimeout(resolve, backoffMs));
          continue;
        }

        throw structuredErr;
      } catch (err: any) {
        if (externalSignal?.aborted) {
          throw err;
        }

        // Preserve already-classified non-retryable HTTP errors thrown above
        if (err && typeof err === 'object' && 'category' in err) {
          if (err.category !== 'NETWORK_FAILURE' || networkAttempt >= maxNetworkRetries) {
            throw err;
          }
        }

        const msg = String(err?.message || '').toLowerCase();
        const isTimeoutAbort =
          err?.errorCode === 'TIMEOUT' ||
          err?.name === 'TimeoutError' ||
          (err?.name === 'AbortError' && !externalSignal?.aborted) ||
          msg.includes('timed out');

        if (isTimeoutAbort) {
          throw timeoutErr;
        }

        const classified = classifyGeminiPipelineError(err, undefined, options?.model);
        if (
          classified.category === 'NETWORK_FAILURE' &&
          classified.retryable &&
          networkAttempt < maxNetworkRetries
        ) {
          networkAttempt++;
          await new Promise(resolve => setTimeout(resolve, 450));
          continue;
        }

        throw classified;
      } finally {
        clearTimeout(timer);
        externalSignal?.removeEventListener('abort', onExternalAbort);
      }
    }
  }

  private inFlightSuggestionsPromise: Promise<any[]> | null = null;
  private lastSuggestionsFailureAt = 0;

  /**
   * Smart Memory Extraction via server-side endpoint (skips code/short prompts to save quota)
   */
  public async extractAndSaveMemory(userInput: string, skillMode: SkillMode = SkillMode.GENERAL) {
    if (!memoryService.getEnabled() || !this.getUserId()) return;
    if (skillMode === SkillMode.CODING) return;
    const trimmed = (userInput || '').trim();
    if (trimmed.length < 25 || /```|<!doctype|<html|function\s+|const\s+|def\s+|select\s+/i.test(trimmed)) return;
    // Only extract memory when personal/preference context is plausibly present
    if (!/\b(i am|i'm|my |i like|i love|i prefer|i hate|i live|i work|call me|remember)\b/i.test(trimmed)) return;

    try {
      const res = await this.fetchWithAdaptiveRetry('/api/gemini/memory', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userInput: trimmed })
      }, { maxNetworkRetries: 0, maxTransient503Retries: 0, timeoutMs: 12000, model: BBOX_MODELS.CHAT_LITE });
      const data = await res.json();
      if ((data.facts && data.facts.length > 0) || (data.preferences && data.preferences.length > 0)) {
        memoryService.updateMemory(data.facts || [], data.preferences || []);
      }
    } catch {
      // Memory extraction failed silently
    }
  }

  /**
   * Generates 4 context-aware suggestions via server-side endpoint (deduplicated & failure-throttled)
   */
  public async generateBackgroundSuggestions(
    timeOfDay: string,
    season: string,
    currentFestivals: string
  ): Promise<any[]> {
    if (this.inFlightSuggestionsPromise) {
      return this.inFlightSuggestionsPromise;
    }
    if (Date.now() - this.lastSuggestionsFailureAt < 5 * 60 * 1000) {
      return [];
    }

    this.inFlightSuggestionsPromise = (async () => {
      try {
        const res = await this.fetchWithAdaptiveRetry('/api/gemini/suggestions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ timeOfDay, season, currentFestivals })
        }, { maxNetworkRetries: 1, maxTransient503Retries: 1, timeoutMs: 18000, model: BBOX_MODELS.CHAT_LITE });

        const data = await res.json();
        const suggestions = data.suggestions;

        if (Array.isArray(suggestions) && suggestions.length === 4) {
          return suggestions.map(s => {
            let label = typeof s.label === 'string' ? s.label.trim() : "Explore";
            const words = label.replace(/[^\w\s\-&]/g, '').trim().split(/\s+/).filter(Boolean);
            if (words.length > 2) {
              label = words.slice(0, 2).join(' ');
            } else if (words.length > 0) {
              label = words.join(' ');
            }
            return {
              icon: typeof s.icon === 'string' ? s.icon : "💡",
              label: label || "Explore",
              prompt: typeof s.prompt === 'string' ? s.prompt : "",
              mode: ["GENERAL", "CODING", "CREATIVE", "RESEARCH"].includes(s.mode) ? s.mode : "GENERAL",
              isImage: s.isImage === true,
              isVideo: s.isVideo === true
            };
          });
        }
      } catch (e: any) {
        this.lastSuggestionsFailureAt = Date.now();
        console.warn("Background suggestions skipped gracefully:", e?.message || e);
      }
      return [];
    })();

    try {
      return await this.inFlightSuggestionsPromise;
    } finally {
      this.inFlightSuggestionsPromise = null;
    }
  }

  private async ensureAttachmentData(attachments: Attachment[]): Promise<Attachment[]> {
    return Promise.all(attachments.map(async att => {
      if (att.base64) return att;
      
      const withTimeout = <T,>(promise: Promise<T>, ms = 8000): Promise<T> =>
        Promise.race([
          promise,
          new Promise<T>((_, reject) => setTimeout(() => reject(new Error('Attachment fetch timeout')), ms))
        ]);

      try {
        if (att.storagePath) {
          const storageRef = ref(storage, att.storagePath);
          const bytes = await withTimeout(getBytes(storageRef), 8000);
          const base64 = btoa(
            new Uint8Array(bytes)
              .reduce((data, byte) => data + String.fromCharCode(byte), '')
          );
          return { ...att, base64 };
        }

        if (!att.previewUrl) return att;
        const response = await withTimeout(fetch(att.previewUrl), 8000);
        const blob = await response.blob();
        return await withTimeout(new Promise<Attachment>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => {
            const result = reader.result as string;
            const base64 = result.split(',')[1];
            resolve({ ...att, base64 });
          };
          reader.readAsDataURL(blob);
        }), 5000);
      } catch (err) {
        return att;
      }
    }));
  }

  async generateResponse(
    messages: Message[],
    onStream: (text: string) => void,
    onImage: (base64: string) => void,
    onGrounding?: (links: GroundingLink[]) => void,
    skillMode: SkillMode = SkillMode.GENERAL,
    onDocument?: (doc: GeneratedDocumentData) => void,
    onMeta?: (meta: { requestedModel?: string; servedModel?: string; fallbackUsed?: boolean; fallbackReason?: string; ttftMs?: number }) => void,
    imageOptions?: { imageModel?: string; imageAspectRatio?: string }
  ): Promise<string> {
    const userId = this.getUserId();
    this.abortActiveRequest();
    const requestController = new AbortController();
    this.activeController = requestController;
    quotaManager.recordRequestStart(userId);

    try {
      const rawLastMsg = messages[messages.length - 1];
      const rawLastContent = rawLastMsg?.content || '';
      const { cleanText: cleanLastContent, writingStyle, researchDepth } = extractPromptMetadata(rawLastContent);
      const visualKind = classifyVisualRequest(cleanLastContent, rawLastMsg?.attachments);
      const isImageRequest = visualKind === 'generate' || visualKind === 'edit';
      const isDocRequest = !isImageRequest && this.isDocumentIntent(cleanLastContent, skillMode);

      let totalAttachments = 0;
      messages.forEach(m => {
        if (m.attachments) totalAttachments += m.attachments.length;
      });

      const budget = quotaManager.determineResourceBudget(
        cleanLastContent,
        skillMode,
        totalAttachments,
        messages.length,
        userId
      );

      const boundedMessages = messages.slice(-budget.historyPruneLimit);

      const processedMessages = await Promise.all(boundedMessages.map(async (msg, index) => {
        const isRecentTurn = index >= boundedMessages.length - 2;
        if (msg.attachments && msg.attachments.length > 0) {
          if (!isRecentTurn) {
            const sanitized = msg.attachments.map(a => ({
              ...a,
              base64: undefined
            }));
            return { ...msg, attachments: sanitized };
          }
          const updatedAttachments = await this.ensureAttachmentData(msg.attachments);
          return { ...msg, attachments: updatedAttachments };
        }
        return msg;
      }));

      let finalSystemInstruction = SYSTEM_INSTRUCTION;
      if (skillMode === SkillMode.CODING) finalSystemInstruction += `\n\n${SKILL_INSTRUCTIONS.CODING}`;
      else if (skillMode === SkillMode.CREATIVE) {
        finalSystemInstruction += `\n\n${SKILL_INSTRUCTIONS.CREATIVE}`;
        if (writingStyle) {
          finalSystemInstruction += `\n\nTARGET WRITING STYLE: ${writingStyle}. Match this tone and stylistic register cleanly.`;
        }
      } else if (skillMode === SkillMode.RESEARCH) {
        finalSystemInstruction += `\n\n${SKILL_INSTRUCTIONS.RESEARCH}`;
        if (researchDepth) {
          finalSystemInstruction += `\n\nTARGET RESEARCH DEPTH: ${researchDepth}. Calibrate detail, structure, and evidence granularity accordingly.`;
        }
      }

      if (visualKind === 'analyze') {
        finalSystemInstruction += `\n\nVISUAL ANALYSIS MODE: The user attached an image to analyze, inspect, or answer questions about. Observe every visible detail carefully and give a clear, accurate, direct response.`;
      }

      const isMemoryEnabled = memoryService.getEnabled();
      const isUserLoggedIn = !!userId;
      
      if (isMemoryEnabled && isUserLoggedIn) {
        const memoryContext = memoryService.getMemoryContext();
        if (memoryContext) {
          finalSystemInstruction += `\n\n${memoryContext}`;
        }
      } else {
        finalSystemInstruction += "\n\n[SMART MEMORY: DISABLED]. You MUST NOT access any historical data or long-term facts. Focus ONLY on the current conversation context.";
      }

      const contents = processedMessages.map((msg, index) => {
        const parts: any[] = [];
        const isRecentTurn = index >= processedMessages.length - 2;

        if (msg.attachments && msg.attachments.length > 0) {
          for (const att of msg.attachments) {
            if (isRecentTurn && att.base64 && att.mimeType && isSupportedMimeType(att.mimeType)) {
              parts.push({
                inlineData: {
                  data: att.base64,
                  mimeType: att.mimeType
                }
              });
            } else if (!isRecentTurn) {
              parts.push({ text: `[Referenced Attachment: ${att.name || att.type}]` });
            }
          }
        }
        const stripped = extractPromptMetadata(msg.content || '').cleanText;
        parts.push({
          text: stripped || (msg.attachments && msg.attachments.length > 0 ? 'Please analyze the attached content.' : '')
        });
        return {
          role: msg.role === MessageRole.USER ? 'user' : 'model',
          parts: parts
        };
      });

      const lastUserMessage = processedMessages[processedMessages.length - 1];

      // --- B BOX DOCUMENT & PDF ENGINE PIPELINE ---
      if (isDocRequest) {
        try {
          onStream("📄 **B BOX ENGINE — DOCUMENT & PDF CREATION INITIATED**\n\n*Analyzing conversation context, data tables, visual design system, and typography hierarchy...*");

          const isDocx = /\b(docx|word|msword)\b/i.test(lastUserMessage.content);
          const format: 'pdf' | 'docx' = isDocx ? 'docx' : 'pdf';

          const documentSystemInstruction = `You are the Document Generation Engine of "B-Box AI".
Your task is to synthesize the user's prompt and conversation context into a comprehensive, high-quality, professional document definition JSON.

DOCUMENT INTELLIGENCE RULES:
1. CONTENT DEPTH: Provide thorough, well-written, structured content. If the user refers to previous context ("make this into a pdf", "put this summary into docx"), incorporate the relevant discussion facts, findings, and analysis into the document.
2. TYPOGRAPHY & SECTIONS: Use heading levels 1 (main section), 2 (subsections), and 3 (minor headers).
3. DATA & VISUALS:
   - Always include rich structured tables if numbers, metrics, schedules, comparisons, or data matrices are relevant.
   - Include charts (type: "bar", "line", "pie", or "doughnut") with labels and numerical datasets if analytical or quantitative metrics exist.
   - Include callout boxes for executive highlights, key takeaways, or important notes.
   - Include lists (bullet or numbered) for steps, features, or action items.
4. THEME SELECTION: Select one of: "modern-blue", "executive", "emerald", "amber", "crimson", "slate", "purple".

OUTPUT JSON SCHEMA:
{
  "title": "Document Title",
  "subtitle": "Subtitle or brief descriptive topic",
  "summary": "1-2 sentence executive overview of the document",
  "docType": "report" | "notes" | "summary" | "essay" | "resume" | "story" | "guide" | "proposal" | "analysis",
  "themeName": "modern-blue" | "executive" | "emerald" | "amber" | "crimson" | "slate" | "purple",
  "coverPage": boolean,
  "elements": [
    { "type": "heading", "level": 1 | 2 | 3, "text": "Heading Text" },
    { "type": "paragraph", "text": "Paragraph content...", "bold": false, "italic": false, "highlight": false },
    { "type": "callout", "text": "Callout content...", "title": "Key Takeaway", "style": "info" },
    { "type": "list", "items": ["Item 1", "Item 2"], "ordered": false },
    { "type": "table", "headers": ["Header 1", "Header 2", "Header 3"], "rows": [["Cell 1", "Cell 2", "Cell 3"]] },
    { "type": "chart", "chartType": "bar" | "line" | "pie" | "doughnut", "title": "Chart Title", "labels": ["Label 1", "Label 2"], "datasets": [{ "label": "Dataset 1", "data": [10, 25] }] },
    { "type": "divider" }
  ]
}

Return JSON ONLY. No outer markdown or text formatting.`;

          const docConfig = sanitizeRequestConfigForModel(BBOX_MODELS.CHAT, {
            systemInstruction: documentSystemInstruction,
            responseMimeType: 'application/json',
            thinkingConfig: { thinkingLevel: 'LOW' }
          });

          const docRes = await this.fetchWithAdaptiveRetry('/api/gemini/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: BBOX_MODELS.CHAT,
              contents: contents,
              config: docConfig
            })
          }, {
            maxNetworkRetries: 1,
            maxTransient503Retries: 1,
            timeoutMs: 75000,
            externalSignal: requestController.signal,
            model: BBOX_MODELS.CHAT
          });

          const docResJson = await docRes.json();
          const rawJsonText = docResJson.text?.trim() || '{}';
          const parsedDoc = JSON.parse(rawJsonText);

          const themeName: DocumentThemeName = parsedDoc.themeName && (DOCUMENT_THEMES as any)[parsedDoc.themeName] 
            ? parsedDoc.themeName 
            : 'modern-blue';
          const theme = DOCUMENT_THEMES[themeName];

          const rawDef: DocumentDefinition = {
            id: `doc-${Date.now()}`,
            title: parsedDoc.title || 'B-Box Document',
            subtitle: parsedDoc.subtitle,
            summary: parsedDoc.summary,
            author: 'B-Box AI Engine',
            date: new Date().toLocaleDateString('en-US', { dateStyle: 'long' }),
            docType: parsedDoc.docType || 'report',
            format: format,
            theme: theme,
            coverPage: parsedDoc.coverPage ?? (parsedDoc.elements?.length > 7),
            includePageNumbers: true,
            elements: parsedDoc.elements || []
          };

          const { fixedDoc, score, notes } = documentEngine.validateAndFixDocument(rawDef);

          onStream("📄 **B BOX ENGINE — RENDERING FILE PAYLOAD...**\n\n*Building vector layout, embedding styles, and assembling document blob...*");

          const blob = format === 'pdf'
            ? await documentEngine.generatePdfBlob(fixedDoc)
            : await documentEngine.generateDocxBlob(fixedDoc);

          const blobUrl = URL.createObjectURL(blob);
          const baseCleanName = (fixedDoc.title || 'document').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 35) || 'bbox-doc';
          const filename = `${baseCleanName}.${format}`;

          let totalWords = 0;
          fixedDoc.elements.forEach(el => {
            if (el.type === 'paragraph' || el.type === 'callout') {
              totalWords += (el.text || '').split(/\s+/).filter(Boolean).length;
            } else if (el.type === 'list') {
              el.items.forEach(it => { totalWords += it.split(/\s+/).filter(Boolean).length; });
            } else if (el.type === 'heading') {
              totalWords += (el.text || '').split(/\s+/).filter(Boolean).length;
            }
          });

          const estPages = Math.max(1, Math.ceil(fixedDoc.elements.length / 5));

          const docData: GeneratedDocumentData = {
            id: fixedDoc.id,
            title: fixedDoc.title,
            filename: filename,
            format: format,
            docType: fixedDoc.docType,
            themeName: themeName,
            pageCount: estPages,
            wordCount: totalWords,
            fileSizeBytes: blob.size,
            blobUrl: blobUrl,
            docDef: fixedDoc,
            createdAt: Date.now(),
            qualityScore: score,
            validationNotes: notes,
            summary: fixedDoc.summary
          };

          if (onDocument) {
            onDocument(docData);
          }

          const completionMsg = `✨ **B-Box AI Document Generation Complete!**\n\nI have created your professional **${format.toUpperCase()}** file: **"${fixedDoc.title}"**.\n\n### 📋 Document Highlights\n*   **Format**: ${format === 'pdf' ? 'Adobe PDF Document (.pdf)' : 'Microsoft Word Document (.docx)'}\n*   **Design Theme**: ${theme.displayName}\n*   **Quality Score**: ${score}% Validated\n*   **Sections**: ${fixedDoc.elements.filter(e => e.type === 'heading').map(h => `"${h.text}"`).slice(0, 4).join(', ') || 'Structured Sections'}\n${fixedDoc.summary ? `*   **Summary**: ${fixedDoc.summary}\n` : ''}\n\n*Use the interactive card below to download, preview in full screen, or convert between PDF and DOCX.*`;

          onStream(completionMsg);
          this.extractAndSaveMemory(lastUserMessage.content);
          return completionMsg;
        } catch (docErr: any) {
          const classifiedDocErr = classifyGeminiPipelineError(docErr, undefined, BBOX_MODELS.CHAT);
          if (
            classifiedDocErr.category === 'ABORTED' ||
            classifiedDocErr.isPersistentConfig ||
            classifiedDocErr.category === 'QUOTA_EXHAUSTED' ||
            classifiedDocErr.category === 'RATE_LIMIT' ||
            classifiedDocErr.category === 'MODEL_NOT_FOUND'
          ) {
            throw classifiedDocErr;
          }
          console.warn("B-Box Document Engine formatting error, falling back to standard generation:", classifiedDocErr.message);
        }
      }

      // --- STREAMLINED FAST IMAGE GENERATION & EDITING PIPELINE ---
      if (isImageRequest) {
        try {
          const detectedAspect = detectAspectRatio(cleanLastContent);
          const allImages: { data: string; mimeType: string; name?: string }[] = [];
          processedMessages.forEach(msg => {
            if (msg.attachments) {
              msg.attachments.forEach(att => {
                if (att.base64 && att.mimeType && att.mimeType.startsWith('image/')) {
                  const exists = allImages.some(img => img.data === att.base64);
                  if (!exists) {
                    allImages.push({
                      data: att.base64,
                      mimeType: att.mimeType,
                      name: att.name
                    });
                  }
                }
              });
            }
          });

          const imagePayloadParts: any[] = [];
          allImages.forEach((img, idx) => {
            imagePayloadParts.push({ text: `Reference Image ${idx + 1}:` });
            imagePayloadParts.push({
              inlineData: {
                data: img.data,
                mimeType: img.mimeType
              }
            });
          });

          const rawContent = cleanLastContent;
          const lowerPrompt = rawContent.toLowerCase();
          const isPoster = /\b(poster|cover|teaser|key art|theatrical poster)\b/i.test(lowerPrompt);
          const hasSequel = /\b([a-zA-Z\s]{3,})\s*([2-9]|ii|iii|iv|v|vi)\b/i.test(lowerPrompt);
          
          let promptToSend = rawContent || 'Create a clean, artistic enhancement of the reference image.';
          if (visualKind === 'edit' && allImages.length > 0) {
            promptToSend = `Transform or edit the provided reference image as requested while preserving subject identity and natural visual coherence: "${rawContent}"`;
          } else if (isPoster || hasSequel) {
            promptToSend = `Original creative concept art poster for: "${rawContent}". Dramatic cinematic lighting, high-detail key art composition, expressive composition, clean studio artwork.`;
          }

          imagePayloadParts.push({ text: promptToSend });

          const activeImageModel = imageOptions?.imageModel || BBOX_MODELS.IMAGE;
          const activeAspectRatio = imageOptions?.imageAspectRatio || detectedAspect.ratio;

          const imageRes = await this.fetchWithAdaptiveRetry('/api/gemini/generate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              model: activeImageModel,
              contents: { parts: imagePayloadParts },
              isImageRequest: true,
              config: {
                imageConfig: {
                  aspectRatio: activeAspectRatio
                }
              }
            })
          }, {
            maxNetworkRetries: 1,
            maxTransient503Retries: 1,
            timeoutMs: 45000,
            externalSignal: requestController.signal,
            model: activeImageModel
          });

          const imageData = await imageRes.json();
          onMeta?.({
            requestedModel: activeImageModel,
            servedModel: imageData.servedModel || activeImageModel,
            fallbackUsed: Boolean(imageData.fallbackUsed)
          });
          if (imageData.generatedImage) {
            const rawImg: string = imageData.generatedImage;
            const imgMime: string = imageData.mimeType || 'image/png';
            const formattedImg = rawImg.startsWith('data:') || rawImg.startsWith('http')
              ? rawImg
              : `data:${imgMime};base64,${rawImg}`;
            void imagePrefetchService.prefetch(formattedImg, 'high');
            onImage(formattedImg);
          } else {
            throw classifyGeminiPipelineError(
              {
                errorCode: imageData.errorCode || 'RESPONSE_PARSE_ERROR',
                status: 502,
                message: imageData.error || 'RESPONSE_PARSE_ERROR: No image data returned from image generation model'
              },
              502,
              imageData.servedModel || activeImageModel
            );
          }

          const cleanText = (imageData.text || '').trim();
          const filterRegex = /(b-box engine|box engine|visual pipeline|multimodal generation|pipeline analytics|execution plan|dispatching finalized)/i;
          const finalText = cleanText && !filterRegex.test(cleanText) ? cleanText : "";

          if (finalText) {
            onStream(finalText);
          }

          quotaManager.recordRequestSuccess(userId);
          return finalText;
        } catch (imgError: any) {
          const classifiedImgErr = classifyGeminiPipelineError(imgError, undefined, imageOptions?.imageModel || BBOX_MODELS.IMAGE);
          if (classifiedImgErr.category === 'ABORTED') {
            throw classifiedImgErr;
          }
          if (
            classifiedImgErr.isPersistentConfig ||
            classifiedImgErr.category === 'QUOTA_EXHAUSTED' ||
            classifiedImgErr.category === 'RATE_LIMIT' ||
            classifiedImgErr.category === 'NETWORK_FAILURE'
          ) {
            console.warn(`Image generation notice (${classifiedImgErr.errorCode}):`, classifiedImgErr.message);
          } else {
            console.error(`Direct image generation error (${classifiedImgErr.errorCode}):`, classifiedImgErr);
          }
          throw classifiedImgErr;
        }
      }

      // --- ADVANCED REAL-TIME STREAM PIPELINE ---
      const runStreamAttempt = async (configOverride: any, modelOverride?: string): Promise<string> => {
        const selectedModel = modelOverride || budget.model || BBOX_MODELS.CHAT;
        const sanitizedConfig = sanitizeRequestConfigForModel(selectedModel, configOverride);

        const response = await this.fetchWithAdaptiveRetry('/api/gemini/generate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            model: selectedModel,
            contents: contents,
            config: sanitizedConfig,
            stream: true
          })
        }, {
          maxNetworkRetries: 1,
          maxTransient503Retries: 1,
          timeoutMs: 95000,
          externalSignal: requestController.signal,
          model: selectedModel
        });

        const reader = response.body?.getReader();
        if (!reader) {
          throw classifyGeminiPipelineError(
            {
              errorCode: 'RESPONSE_PARSE_ERROR',
              status: 502,
              message: 'RESPONSE_PARSE_ERROR: Streaming body reader is unavailable'
            },
            502,
            selectedModel
          );
        }

        const decoder = new TextDecoder();
        let fullText = '';
        let buffer = '';
        let streamError: GeminiPipelineError | null = null;
        let lastFlushAt = 0;
        let hasEmittedFirstChunk = false;
        let malformedFrameCount = 0;
        let servedStreamModel = selectedModel;

        const readNextWithTimeout = async (timeoutMs = 55000) => {
          let timer: any = null;
          try {
            return await Promise.race([
              reader.read(),
              new Promise<never>((_, reject) => {
                timer = setTimeout(() => {
                  try { reader.cancel(); } catch {}
                  reject(classifyGeminiPipelineError(
                    {
                      name: 'TimeoutError',
                      code: 'TIMEOUT',
                      errorCode: 'TIMEOUT',
                      status: 504,
                      message: 'REQUEST_TIMEOUT: Stream stalled waiting for response tokens.'
                    },
                    504,
                    servedStreamModel
                  ));
                }, timeoutMs);
              })
            ]);
          } finally {
            if (timer) clearTimeout(timer);
          }
        };

        while (true) {
          if (requestController.signal.aborted) {
            try { await reader.cancel(); } catch {}
            throw new DOMException('Aborted', 'AbortError');
          }

          const { value, done } = await readNextWithTimeout(55000);
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';
          let updatedTextInBatch = false;

          for (const line of lines) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const dataStr = trimmed.slice(5).trim();
            if (dataStr === '[DONE]') break;

            let parsed: any = null;
            try {
              parsed = JSON.parse(dataStr);
            } catch {
              malformedFrameCount++;
              continue;
            }

            if (parsed?.meta) {
              if (parsed.meta.servedModel) {
                servedStreamModel = parsed.meta.servedModel;
              }
              if (onMeta) {
                try { onMeta(parsed.meta); } catch {}
              }
            }

            if (parsed?.error) {
              streamError = classifyGeminiPipelineError(parsed, parsed.status, servedStreamModel);
              break;
            }
            if (parsed?.text) {
              fullText += parsed.text;
              updatedTextInBatch = true;
            }
            if (parsed?.links && parsed.links.length > 0 && onGrounding) {
              onGrounding(parsed.links);
            }
          }

          if (updatedTextInBatch) {
            const now = Date.now();
            if (!hasEmittedFirstChunk || now - lastFlushAt >= 24) {
              hasEmittedFirstChunk = true;
              lastFlushAt = now;
              onStream(fullText);
            }
          }

          if (streamError) {
            try { await reader.cancel(); } catch {}
            throw streamError;
          }
        }

        if (fullText) {
          onStream(fullText);
        }

        if (!fullText.trim()) {
          throw classifyGeminiPipelineError(
            {
              errorCode: 'RESPONSE_PARSE_ERROR',
              status: 502,
              message: malformedFrameCount > 0
                ? 'RESPONSE_PARSE_ERROR: Received malformed SSE frames with no valid model output'
                : 'RESPONSE_PARSE_ERROR: Model completed stream with empty output'
            },
            502,
            selectedModel
          );
        }

        return fullText;
      };

      const streamConfig: any = {
        systemInstruction: finalSystemInstruction
      };
      // Use official ThinkingLevel enum for Gemini 4 / Gemini 3 (never deprecated thinkingBudget or temperature)
      if (budget.thinkingLevel) {
        streamConfig.thinkingConfig = {
          thinkingLevel: budget.thinkingLevel
        };
      }
      if (!/^gemini-[34]/i.test(budget.model || BBOX_MODELS.CHAT)) {
        streamConfig.temperature = budget.temperature;
      }
      if (skillMode === SkillMode.RESEARCH) {
        streamConfig.tools = [{ googleSearch: {} }];
      }

      let fullText = '';
      try {
        fullText = await runStreamAttempt(streamConfig);
      } catch (rawAttemptErr: any) {
        const streamAttemptErr = classifyGeminiPipelineError(rawAttemptErr, undefined, budget.model);
        if (streamAttemptErr.category === 'ABORTED') {
          throw streamAttemptErr;
        }

        const errStr = streamAttemptErr.message.toLowerCase();
        const isSearchGroundingBlock =
          skillMode === SkillMode.RESEARCH &&
          Boolean(streamConfig.tools) &&
          streamAttemptErr.status === 429 &&
          (!streamAttemptErr.isZeroLimit || errStr.includes('grounding') || errStr.includes('google search'));

        if (isSearchGroundingBlock) {
          const fallbackResearchConfig = {
            ...streamConfig,
            systemInstruction: `${finalSystemInstruction}\n\nNOTE ON SEARCH GROUNDING: Live web search grounding is currently unavailable due to search-grounding quota limits on the active API key. Provide a thorough, analytical response using verified knowledge and conclude with a concise note mentioning that live web search citations were unavailable in this response.`
          };
          delete fallbackResearchConfig.tools;
          fullText = await runStreamAttempt(fallbackResearchConfig);
        } else if (streamAttemptErr.category === 'MODEL_NOT_FOUND' && budget.model !== BBOX_MODELS.CHAT_FALLBACK) {
          // Single safe model switch ONLY when the requested model ID is missing (never retry same broken ID)
          fullText = await runStreamAttempt(streamConfig, BBOX_MODELS.CHAT_FALLBACK);
        } else if (
          streamAttemptErr.category === 'TRANSIENT_503' &&
          streamAttemptErr.retryable &&
          !streamAttemptErr.isPersistentConfig
        ) {
          // Bounded backoff retry once if an SSE stream yielded a transient 503 frame after initial response
          await new Promise(resolve => setTimeout(resolve, 800 + Math.floor(Math.random() * 250)));
          const failedServed = streamAttemptErr.model;
          const fallbackModel = failedServed === BBOX_MODELS.CHAT_FALLBACK
            ? 'gemini-3.5-flash'
            : BBOX_MODELS.CHAT_FALLBACK;
          fullText = await runStreamAttempt(streamConfig, fallbackModel);
        } else {
          // Fail fast on persistent configuration errors (400, 401/403, QUOTA_ZERO_LIMIT), TIMEOUT, RESPONSE_PARSE_ERROR, or RPD quota exhaustion
          throw streamAttemptErr;
        }
      }

      this.extractAndSaveMemory(cleanLastContent, skillMode);
      quotaManager.recordRequestSuccess(userId);
      return fullText;

    } catch (err: any) {
      const classified = classifyGeminiPipelineError(err);
      if (classified.category !== 'ABORTED') {
        quotaManager.recordRequestError(classified, userId);
      }
      throw classified;
    } finally {
      if (this.activeController === requestController) {
        this.activeController = null;
      }
    }
  }

  /**
   * Generates a conversational title using server-side endpoint
   */
  async generateConversationalTitle(
    messages: { role: string; content?: string; imagePrompt?: string; generatedImage?: string; generatedDocument?: any }[],
    currentTitle?: string
  ): Promise<string> {
    if (!messages || messages.length === 0) return currentTitle || 'New Chat';

    const formattedHistory = messages
      .slice(-6)
      .map(m => {
        const role = m.role === 'user' ? 'User' : 'B-BOX AI';
        let body = m.content || '';
        if (m.imagePrompt) body += ` [Image Request: ${m.imagePrompt}]`;
        if (m.generatedDocument) body += ` [Generated Document: ${m.generatedDocument.title || 'Document'}]`;
        if (body.length > 250) body = body.slice(0, 250) + '...';
        return `${role}: ${body}`;
      })
      .filter(line => line.length > 6)
      .join('\n');

    if (!formattedHistory) return currentTitle || 'New Chat';

    const prompt = `You are an expert conversation title generator for B-BOX AI.
Analyze the following interaction history between the User and B-BOX AI, then generate a concise, natural, and conversational title.

RULES:
- Length: 3 to 5 words max.
- Style: Conversational, Title Case, capturing the core subject, project, or task.
- Avoid generic words like "Chat", "Conversation", "Assistance", "Help With", "Question".
- Never wrap in quotes, never add prefixes like "Title:".
- Return ONLY the title text.

Interaction History:
${formattedHistory}`;

    try {
      const res = await this.fetchWithAdaptiveRetry('/api/gemini/title', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ prompt })
      }, { maxNetworkRetries: 1, maxTransient503Retries: 1, timeoutMs: 14000, model: BBOX_MODELS.CHAT_LITE });

      const data = await res.json();
      let rawTitle = data.title || '';
      rawTitle = rawTitle.replace(/^["'`\s*#]+|["'`\s*#]+$/g, '');
      rawTitle = rawTitle.replace(/^(Title|Chat Title|Topic):\s*/i, '');
      rawTitle = rawTitle.replace(/\.$/, '');

      if (rawTitle && rawTitle.length >= 2 && rawTitle.length <= 50) {
        return rawTitle;
      }
      return currentTitle || 'New Chat';
    } catch (e: any) {
      const classified = classifyGeminiPipelineError(e, undefined, BBOX_MODELS.CHAT_LITE);
      console.warn(`Failed to generate conversational title (${classified.errorCode}):`, classified.message);
      return currentTitle || 'New Chat';
    }
  }

  async generateChatTitle(firstMessage: string): Promise<string> {
    return this.generateConversationalTitle([{ role: 'user', content: firstMessage }]);
  }

  /**
   * Text-to-speech using server-side endpoint
   */
  async textToSpeech(text: string): Promise<string> {
    const res = await this.fetchWithAdaptiveRetry('/api/gemini/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text })
    }, { maxNetworkRetries: 1, maxTransient503Retries: 1, timeoutMs: 25000, model: BBOX_MODELS.TTS });

    const data = await res.json();
    if (!data.audio) {
      throw classifyGeminiPipelineError(
        { errorCode: 'RESPONSE_PARSE_ERROR', status: 502, message: 'Failed to generate speech audio' },
        502,
        BBOX_MODELS.TTS
      );
    }
    return data.audio;
  }

  /**
   * Real-time Voice & Audio Live API WebSocket Bridge
   * Connects to ws://[host]/ws/live backed by Gemini Live on server
   */
  async connectLive(
    onAudioData: (base64Audio: string) => void,
    onClose: () => void,
    onInterrupted: () => void,
    onTranscription?: (text: string, isUser: boolean) => void
  ): Promise<{
    sendAudio: (data: Float32Array) => void;
    disconnect: () => void;
  }> {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/live`;
    const ws = new WebSocket(wsUrl);

    let isClosed = false;

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'interrupted') {
          onInterrupted();
        } else if (data.type === 'audio' && data.audio) {
          onAudioData(data.audio);
        } else if (data.type === 'transcription' && onTranscription) {
          onTranscription(data.text, !!data.isUser);
        } else if (data.type === 'close') {
          onClose();
        } else if (data.type === 'error') {
          console.error('[Live WebSocket] Server error:', data.error);
        }
      } catch (err) {
        console.error('[Live WebSocket] Message parse error:', err);
      }
    };

    ws.onclose = () => {
      isClosed = true;
      onClose();
    };

    ws.onerror = (e) => {
      console.error('[Live WebSocket] Connection error:', e);
    };

    const encode = (bytes: Uint8Array) => {
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i++) binary += String.fromCharCode(bytes[i]);
      return btoa(binary);
    };

    return {
      sendAudio: (data: Float32Array) => {
        if (isClosed || ws.readyState !== WebSocket.OPEN) return;
        const int16 = new Int16Array(data.length);
        for (let i = 0; i < data.length; i++) {
          int16[i] = Math.max(-1, Math.min(1, data[i])) * 32767;
        }
        const audioBase64 = encode(new Uint8Array(int16.buffer));
        ws.send(JSON.stringify({
          type: 'audio',
          audio: audioBase64
        }));
      },
      disconnect: () => {
        isClosed = true;
        try {
          ws.close();
        } catch (e) {}
      }
    };
  }

  /**
   * One-click intelligent code error repair pipeline via server endpoint
   */
  public async fixCode(
    brokenCode: string,
    errorMessage: string,
    language: string = 'code'
  ): Promise<{ fixedCode: string; explanation: string }> {
    const res = await this.fetchWithAdaptiveRetry('/api/gemini/fix-code', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ brokenCode, errorMessage, language })
    }, { maxNetworkRetries: 1, maxTransient503Retries: 1, timeoutMs: 70000, model: BBOX_MODELS.CHAT });

    const data = await res.json();
    return {
      fixedCode: data.fixedCode || brokenCode,
      explanation: data.explanation || "I found an issue in the generated code and fixed it."
    };
  }
}

export const geminiService = new GeminiService();
