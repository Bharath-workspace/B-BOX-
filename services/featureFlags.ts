/**
 * B-Box Feature Control & Diagnostic Isolation Flags
 * 
 * Provides reversible controls over interceptors and secondary middleware 
 * to ensure the core Gemini API chat pipeline is reliable, fast, and unblocked.
 * 
 * All original logic is preserved and toggleable via these flags.
 */
export const BBOX_FEATURE_FLAGS = {
  /**
   * NON_BLOCKING_FIRESTORE:
   * When true (Recommended): Firestore session and message persistence runs asynchronously
   * in the background. If Firestore is unreachable, offline, or returns 5 NOT_FOUND,
   * it logs a warning without blocking or aborting the user's Gemini AI chat request.
   * Original behavior: Awaited Firestore setDoc before dispatching to Gemini.
   */
  NON_BLOCKING_FIRESTORE: true,

  /**
   * ALLOW_GUEST_AI_CHAT:
   * When true (Recommended): Guest users can converse freely with B-Box for all general,
   * explanatory, and problem-solving queries without being preemptively locked out by intent filters.
   * Original behavior: Preemptively blocked queries containing words like 'code', 'write', or 'debug'.
   */
  ALLOW_GUEST_AI_CHAT: true,

  /**
   * ALLOW_GUEST_IMAGE_GENERATION:
   * When true (Recommended): Allows guest users in AI Studio preview to test and experience
   * image generation and the animated placeholder without mandatory Google sign-in.
   */
  ALLOW_GUEST_IMAGE_GENERATION: true,

  /**
   * MULTIMODAL_EXTRA_CLASSIFIER:
   * When false (Recommended): Prevents making a redundant secondary Gemini API call just to classify
   * intent as JSON on normal text conversations, even if previous turns had images.
   * Original behavior: Made an extra classifier call on every turn if any image existed in chat history.
   */
  MULTIMODAL_EXTRA_CLASSIFIER: false,

  /**
   * STRICT_DOCUMENT_INTENT:
   * When true (Recommended): Only triggers full Document Engine synthesis when the user explicitly
   * asks to create, convert, or export a document (e.g. "create a pdf", "export to docx"),
   * preventing words like "doc" or "pdf" in general chat from hijacking normal responses.
   */
  STRICT_DOCUMENT_INTENT: true
};
