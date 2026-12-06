/**
 * B-BOX AI — Intelligent Quota Management & Thinking Capacity Engine
 * 
 * Objectives:
 * 1. Minimize reasoning and API resources necessary to complete requests accurately.
 * 2. Prevent redundant model calls, repeated processing, duplicate connector requests, and unneeded tool calls.
 * 3. Provide user-controllable Thinking Capacity (LOW, MEDIUM, HIGH) with smart escalation for correctness.
 * 4. Account-specific resource tracking and real provider error classification (No fake numbers).
 */

import { 
  ThinkingCapacity, 
  ComplexityLevel, 
  ResourceBudget, 
  ApiErrorClassification, 
  QuotaNotificationData,
  SkillMode 
} from '../types';

export interface AccountResourceState {
  userId: string;
  totalRequests: number;
  sessionRequests: number;
  lastRequestTime: number;
  consecutiveErrors: number;
  lastErrorType?: ApiErrorClassification;
  lastQuotaResetEstimated?: number;
  thinkingCapacity: ThinkingCapacity;
}

class QuotaManager {
  private static instance: QuotaManager;
  private accountStates: Map<string, AccountResourceState> = new Map();
  private notificationListeners: ((notification: QuotaNotificationData | null) => void)[] = [];
  private capacityChangeListeners: ((capacity: ThinkingCapacity) => void)[] = [];
  private activeNotification: QuotaNotificationData | null = null;
  private notificationTimeout: any = null;

  // In-memory cache for prompt analysis & classifications to prevent duplicate calls
  private analysisCache: Map<string, { result: any; timestamp: number }> = new Map();
  private readonly CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

  private constructor() {
    // Load initial default capacity from storage if available
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        const saved = window.localStorage.getItem('bbox_thinking_capacity');
        if (saved && Object.values(ThinkingCapacity).includes(saved as ThinkingCapacity)) {
          this.defaultCapacity = saved as ThinkingCapacity;
        }
      }
    } catch (e) {
      // Storage unavailable
    }
  }

  private defaultCapacity: ThinkingCapacity = ThinkingCapacity.MEDIUM;

  public static getInstance(): QuotaManager {
    if (!QuotaManager.instance) {
      QuotaManager.instance = new QuotaManager();
    }
    return QuotaManager.instance;
  }

  // ==========================================
  // 1. THINKING CAPACITY PREFERENCE
  // ==========================================

  public getThinkingCapacity(userId?: string | null): ThinkingCapacity {
    const key = userId || 'guest';
    const state = this.accountStates.get(key);
    if (state) {
      return state.thinkingCapacity;
    }
    return this.defaultCapacity;
  }

  public setThinkingCapacity(capacity: ThinkingCapacity, userId?: string | null): void {
    const key = userId || 'guest';
    let state = this.accountStates.get(key);
    if (!state) {
      state = {
        userId: key,
        totalRequests: 0,
        sessionRequests: 0,
        lastRequestTime: 0,
        consecutiveErrors: 0,
        thinkingCapacity: capacity
      };
      this.accountStates.set(key, state);
    } else {
      state.thinkingCapacity = capacity;
    }

    this.defaultCapacity = capacity;

    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem('bbox_thinking_capacity', capacity);
        if (userId) {
          window.localStorage.setItem(`bbox_thinking_capacity_${userId}`, capacity);
        }
      }
    } catch (e) {}

    this.capacityChangeListeners.forEach(listener => {
      try { listener(capacity); } catch (e) {}
    });
  }

  public subscribeCapacity(listener: (capacity: ThinkingCapacity) => void): () => void {
    this.capacityChangeListeners.push(listener);
    return () => {
      this.capacityChangeListeners = this.capacityChangeListeners.filter(l => l !== listener);
    };
  }

  // ==========================================
  // 2. SMART REQUEST CLASSIFICATION
  // ==========================================

  /**
   * Intelligently classifies the incoming user request into a complexity level.
   * Determines the minimum reasoning and API resources necessary for 100% correctness.
   */
  public classifyRequest(
    userPrompt: string, 
    attachmentsCount = 0, 
    historyTurnsCount = 0,
    skillMode: SkillMode = SkillMode.GENERAL
  ): ComplexityLevel {
    const text = (userPrompt || '').trim().toLowerCase();
    const length = text.length;

    // 1. Extreme complexity triggers
    const extremeIndicators = [
      'deep comprehensive analysis',
      'full architecture review',
      'multi-step simulation',
      'full codebase refactor',
      '20-page document',
      'detailed 30-page',
      'comprehensive financial model',
      'cross-reference all sources'
    ];
    if (extremeIndicators.some(ind => text.includes(ind))) {
      return ComplexityLevel.EXTREME;
    }

    // 2. Complex indicators
    const complexIndicators = [
      'compare and contrast',
      'synthesize',
      'research report',
      'analyze the differences',
      'write a comprehensive',
      'detailed breakdown',
      'step-by-step implementation',
      'debug this issue and find edge cases',
      'generate document',
      'create a pdf',
      'create a docx',
      'export as pdf',
      'write a story with multiple chapters'
    ];
    const isComplexByKeywords = complexIndicators.some(ind => text.includes(ind));
    const isComplexByAttachment = attachmentsCount >= 3;
    const isComplexByHistory = historyTurnsCount > 15 && length > 300;

    if (isComplexByKeywords || isComplexByAttachment || isComplexByHistory || skillMode === SkillMode.RESEARCH) {
      return ComplexityLevel.COMPLEX;
    }

    // 3. Simple indicators (Basic math, greetings, definitions, short queries)
    const simpleMathRegex = /^(\d+(\.\d+)?\s*[\+\-\*\/x×÷\^%]\s*\d+(\.\d+)?(\s*[\+\-\*\/x×÷\^%]\s*\d+(\.\d+)?)*|\s*what is\s+\d+\s*[\+\-\*\/x×÷\^%]\s*\d+\??)$/i;
    const isBasicMath = simpleMathRegex.test(text);

    const simpleGreetings = ['hi', 'hello', 'hey', 'good morning', 'good evening', 'how are you', 'what is your name', 'who are you'];
    const isSimpleGreeting = simpleGreetings.includes(text) || (length < 20 && simpleGreetings.some(g => text.startsWith(g)));

    const isSimpleDefinition = (text.startsWith('what is ') || text.startsWith('define ') || text.startsWith('meaning of ')) && length < 40 && !text.includes('compare');

    if ((isBasicMath || isSimpleGreeting || isSimpleDefinition) && attachmentsCount === 0 && length < 80) {
      return ComplexityLevel.SIMPLE;
    }

    // Default to NORMAL
    return ComplexityLevel.NORMAL;
  }

  // ==========================================
  // 3. ADAPTIVE RESOURCE BUDGET DETERMINATION
  // ==========================================

  /**
   * Generates a tailored ResourceBudget balancing user's Thinking Capacity, 
   * request complexity, and correctness guarantees on the Free Tier primary model (`gemini-4-hydrogen`).
   */
  public determineResourceBudget(
    userPrompt: string,
    skillMode: SkillMode = SkillMode.GENERAL,
    attachmentsCount = 0,
    historyTurnsCount = 0,
    userId?: string | null
  ): ResourceBudget {
    const capacity = this.getThinkingCapacity(userId);
    const complexity = this.classifyRequest(userPrompt, attachmentsCount, historyTurnsCount, skillMode);

    let escalated = false;
    let escalationReason: string | undefined;

    // SMART ESCALATION:
    // If user chose LOW, but the task is genuinely COMPLEX or EXTREME,
    // escalate internal reasoning capacity to preserve analytical accuracy.
    let effectiveCapacity = capacity;
    if (capacity === ThinkingCapacity.LOW && (complexity === ComplexityLevel.COMPLEX || complexity === ComplexityLevel.EXTREME)) {
      effectiveCapacity = ThinkingCapacity.MEDIUM;
      escalated = true;
      escalationReason = 'Auto-escalated reasoning to preserve analytical accuracy for complex prompt.';
    }

    const isSimpleGeneral =
      complexity === ComplexityLevel.SIMPLE &&
      skillMode === SkillMode.GENERAL &&
      attachmentsCount === 0;

    // Use verified fast Free Tier primary model `gemini-3.6-flash`
    // (`server.ts` handles verified Free Tier fallback automatically on transient 503 / quota exhaustion).
    const model = 'gemini-3.6-flash';
    let thinkingLevel: 'LOW' | 'MEDIUM' | 'HIGH' = 'LOW';
    const temperature = skillMode === SkillMode.CREATIVE ? 0.7 : 0.2;
    let historyPruneLimit = 8;
    let enableGrounding = true;
    const allowMultimodalPipeline = attachmentsCount > 0;

    switch (effectiveCapacity) {
      case ThinkingCapacity.LOW:
        thinkingLevel = (skillMode === SkillMode.CODING || skillMode === SkillMode.RESEARCH) ? 'MEDIUM' : 'LOW';
        historyPruneLimit = 6;
        break;

      case ThinkingCapacity.MEDIUM:
        thinkingLevel = isSimpleGeneral
          ? 'LOW'
          : (complexity === ComplexityLevel.COMPLEX || complexity === ComplexityLevel.EXTREME || skillMode === SkillMode.CODING || skillMode === SkillMode.RESEARCH)
            ? 'MEDIUM'
            : 'LOW';
        historyPruneLimit = skillMode === SkillMode.CODING ? 12 : 8;
        break;

      case ThinkingCapacity.HIGH:
        thinkingLevel = isSimpleGeneral
          ? 'LOW'
          : (complexity === ComplexityLevel.COMPLEX || complexity === ComplexityLevel.EXTREME || skillMode === SkillMode.CODING || skillMode === SkillMode.RESEARCH)
            ? 'HIGH'
            : 'MEDIUM';
        historyPruneLimit = skillMode === SkillMode.CODING ? 18 : 14;
        break;
    }

    const text = userPrompt.toLowerCase();
    const needsSearch = text.includes('weather') || 
                        text.includes('today') || 
                        text.includes('latest') || 
                        text.includes('current') || 
                        text.includes('news') || 
                        text.includes('price') || 
                        text.includes('who won') ||
                        skillMode === SkillMode.RESEARCH;

    if (complexity === ComplexityLevel.SIMPLE && !needsSearch) {
      enableGrounding = false;
    }

    return {
      thinkingCapacity: capacity,
      complexity,
      thinkingLevel,
      temperature,
      model,
      enableGrounding,
      allowMultimodalPipeline,
      cacheEligible: complexity === ComplexityLevel.SIMPLE || (userPrompt || '').length < 100,
      historyPruneLimit,
      escalated,
      escalationReason
    };
  }

  // ==========================================
  // 4. SMART CACHING & DEDUPLICATION
  // ==========================================

  public getCachedAnalysis<T>(key: string): T | null {
    const item = this.analysisCache.get(key);
    if (!item) return null;
    if (Date.now() - item.timestamp > this.CACHE_TTL_MS) {
      this.analysisCache.delete(key);
      return null;
    }
    return item.result as T;
  }

  public setCachedAnalysis<T>(key: string, result: T): void {
    if (this.analysisCache.size > 200) {
      // Evict oldest
      const firstKey = this.analysisCache.keys().next().value;
      if (firstKey) this.analysisCache.delete(firstKey);
    }
    this.analysisCache.set(key, { result, timestamp: Date.now() });
  }

  // ==========================================
  // 5. ACCOUNT-SPECIFIC RESOURCE TRACKING
  // ==========================================

  public recordRequestStart(userId?: string | null): void {
    const key = userId || 'guest';
    let state = this.accountStates.get(key);
    if (!state) {
      state = {
        userId: key,
        totalRequests: 1,
        sessionRequests: 1,
        lastRequestTime: Date.now(),
        consecutiveErrors: 0,
        thinkingCapacity: this.defaultCapacity
      };
      this.accountStates.set(key, state);
    } else {
      state.totalRequests += 1;
      state.sessionRequests += 1;
      state.lastRequestTime = Date.now();
    }
  }

  public recordRequestSuccess(userId?: string | null): void {
    const key = userId || 'guest';
    const state = this.accountStates.get(key);
    if (state) {
      state.consecutiveErrors = 0;
      state.lastErrorType = undefined;
    }
    // CRITICAL FIX: Stale quota/error notification must be dismissed immediately on success
    this.dismissNotification();
  }

  /**
   * Resets local quota error counters, caches, and dismisses any stale quota banners
   * so requests resume cleanly once provider quota/API key state is refreshed.
   */
  public resetQuota(userId?: string | null): void {
    const targets = userId ? [userId] : Array.from(this.accountStates.keys());
    for (const key of targets) {
      const state = this.accountStates.get(key);
      if (state) {
        state.consecutiveErrors = 0;
        state.lastErrorType = undefined;
        state.sessionRequests = 0;
        state.lastQuotaResetEstimated = Date.now();
      }
    }
    this.analysisCache.clear();
    this.dismissNotification();
  }

  public isZeroQuotaLimit(error: any): boolean {
    if (!error) return false;
    if (error?.isZeroLimit === true || error?.errorCode === 'QUOTA_ZERO_LIMIT' || error?.rateLimitKind === 'zero_limit') return true;
    const msg = String(error?.message || error || '').toLowerCase();
    return /limit:\s*0\b/i.test(msg) || (msg.includes('free_tier_requests') && msg.includes('limit: 0'));
  }

  public getQuotaSubType(error: any): 'zero_limit' | 'daily_rpd' | 'rpm' | 'tpm' | 'rate_limit' {
    if (this.isZeroQuotaLimit(error)) return 'zero_limit';
    const explicit = error?.rateLimitKind;
    if (explicit === 'daily_rpd' || explicit === 'rpm' || explicit === 'tpm' || explicit === 'rate_limit') {
      return explicit;
    }
    const msg = `${error?.quotaId || ''} ${error?.errorCode || ''} ${error?.message || error || ''}`.toLowerCase();
    const retryAfter = Number(error?.retryAfterSeconds) || this.extractRetryAfterSeconds(error);
    if (msg.includes('quota_daily_exhausted') || msg.includes('perday') || msg.includes('per_day') || (retryAfter !== undefined && retryAfter > 300)) {
      return 'daily_rpd';
    }
    if (msg.includes('rate_limited_tpm') || msg.includes('tokensperminute') || msg.includes('tokens_per_minute')) {
      return 'tpm';
    }
    if (msg.includes('perminute') || msg.includes('per_minute')) {
      return 'rpm';
    }
    return 'rate_limit';
  }

  public recordRequestError(error: any, userId?: string | null): ApiErrorClassification {
    const classification = this.classifyError(error);
    const key = userId || 'guest';
    let state = this.accountStates.get(key);
    if (state) {
      state.consecutiveErrors += 1;
      state.lastErrorType = classification;
    }

    // Only show quota notification when the error is genuinely confirmed as 429 / RESOURCE_EXHAUSTED
    if (classification === ApiErrorClassification.QUOTA_EXHAUSTED) {
      const retryAfter = error?.retryAfterSeconds ?? this.extractRetryAfterSeconds(error);
      const quotaKind = this.getQuotaSubType(error);

      this.showQuotaNotification({
        type: ApiErrorClassification.QUOTA_EXHAUSTED,
        message: quotaKind === 'zero_limit'
          ? `This model has zero Free Tier API quota (limit: 0) on the active key.`
          : quotaKind === 'daily_rpd'
            ? (retryAfter ? `Daily Free Tier request quota exhausted. Resets in ~${this.formatDuration(retryAfter)}.` : `Daily Free Tier request quota reached for this model.`)
            : quotaKind === 'tpm'
              ? `Token-per-minute rate limit reached. Try a shorter prompt or wait a moment.`
              : (retryAfter ? `Request rate limit reached. Try again in approximately ${this.formatDuration(retryAfter)}.` : `Rate limit reached. Please wait a moment before trying again.`),
        retryAfterSeconds: quotaKind === 'zero_limit' ? undefined : retryAfter,
        timestamp: Date.now()
      });
    }

    return classification;
  }

  // ==========================================
  // 6. REAL ERROR CLASSIFICATION (NO FAKE NOTIFICATIONS)
  // ==========================================

  public classifyError(error: any): ApiErrorClassification {
    if (!error) return ApiErrorClassification.UNKNOWN;

    const errorCode = String(error?.errorCode || error?.code || '').toUpperCase();
    const status = error?.status || error?.code || (error?.error && error.error.code);
    const errorStr = (typeof error === 'string'
      ? error
      : `${error.message || ''} ${error.name || ''} ${error.status || ''} ${error.code || ''} ${error.errorCode || ''} ${JSON.stringify(error)}`).toLowerCase();

    // 1. Timeout (Never misclassify as 503 SERVICE_UNAVAILABLE)
    if (
      errorCode === 'TIMEOUT' ||
      error?.name === 'TimeoutError' ||
      status === 504 ||
      errorStr.includes('request_timeout') ||
      errorStr.includes('timed out waiting for') ||
      errorStr.includes('stream stalled waiting for response') ||
      errorStr.includes('exceeded') && errorStr.includes('timeout')
    ) {
      return ApiErrorClassification.TIMEOUT;
    }

    // 2. Response Parse / Empty Stream Failure (Never misclassify as 503)
    if (
      errorCode === 'RESPONSE_PARSE_ERROR' ||
      errorStr.includes('response_parse_error') ||
      errorStr.includes('model completed stream with empty output') ||
      errorStr.includes('streaming body reader is unavailable')
    ) {
      return ApiErrorClassification.RESPONSE_PARSE_ERROR;
    }

    // 3. Quota Exhausted / Rate Limit (Must be authentic HTTP 429 or RESOURCE_EXHAUSTED from API provider)
    const isExplicit429 = status === 429 || status === 'RESOURCE_EXHAUSTED' || errorCode.startsWith('QUOTA_') || errorCode.startsWith('RATE_LIMITED');
    const hasExplicitQuotaError = errorStr.includes('resource_exhausted') || 
                                  errorStr.includes('quota_zero_limit') ||
                                  errorStr.includes('quota_daily_exhausted') ||
                                  errorStr.includes('quota exceeded for quota metric') ||
                                  errorStr.includes('exhausted your quota') ||
                                  errorStr.includes('rate limit exceeded') ||
                                  (errorStr.includes('429') && errorStr.includes('too many requests'));

    if (isExplicit429 || hasExplicitQuotaError) {
      return ApiErrorClassification.QUOTA_EXHAUSTED;
    }

    // 4. Network Failure
    if (
      errorStr.includes('failed to fetch') ||
      errorStr.includes('networkerror') ||
      errorStr.includes('network error') ||
      errorStr.includes('offline') ||
      errorStr.includes('enotfound') ||
      errorStr.includes('econnrefused') ||
      errorStr.includes('load failed')
    ) {
      return ApiErrorClassification.NETWORK_FAILURE;
    }

    // 4b. Free-Only Policy Guard Blocks (not an API key auth failure)
    if (
      errorCode === 'FREE_ONLY_PAID_MODEL_BLOCKED' ||
      errorCode === 'FREE_ONLY_VIDEO_UNAVAILABLE'
    ) {
      return ApiErrorClassification.QUOTA_EXHAUSTED;
    }

    // 5. Auth Failure / API Key Invalid
    if (
      status === 401 ||
      status === 403 ||
      errorCode === 'AUTH_ERROR' ||
      status === 'UNAUTHENTICATED' ||
      status === 'PERMISSION_DENIED' ||
      errorStr.includes('api key not valid') ||
      errorStr.includes('invalid api key') ||
      errorStr.includes('auth/invalid-credential') ||
      errorStr.includes('unauthenticated') ||
      errorStr.includes('permission_denied')
    ) {
      return ApiErrorClassification.AUTH_FAILURE;
    }

    // 6. Invalid Request (HTTP 400)
    if (status === 400 || errorCode === 'INVALID_REQUEST' || status === 'INVALID_ARGUMENT' || errorStr.includes('invalid argument')) {
      return ApiErrorClassification.INVALID_REQUEST;
    }

    // 7. Model Availability / High Demand (Strictly HTTP 503 / UNAVAILABLE)
    if (
      status === 503 ||
      status === 'UNAVAILABLE' ||
      errorCode === 'SERVICE_UNAVAILABLE' ||
      errorStr.includes('503') ||
      errorStr.includes('high demand') ||
      errorStr.includes('spikes in demand') ||
      errorStr.includes('service unavailable')
    ) {
      return ApiErrorClassification.MODEL_UNAVAILABLE;
    }

    // 8. Server Error (500 / 502 / 404)
    if (
      status === 500 ||
      status === 502 ||
      status === 404 ||
      status === 'INTERNAL' ||
      errorStr.includes('500 internal') ||
      errorStr.includes('502 bad gateway')
    ) {
      return ApiErrorClassification.SERVER_ERROR;
    }

    return ApiErrorClassification.UNKNOWN;
  }

  private extractRetryAfterSeconds(error: any): number | undefined {
    try {
      // Check response headers if present
      if (error?.headers && typeof error.headers.get === 'function') {
        const retryHeader = error.headers.get('retry-after');
        if (retryHeader) {
          const parsed = parseInt(retryHeader, 10);
          if (!isNaN(parsed) && parsed > 0) return parsed;
        }
      }

      // Check error details for retryDelay (Gemini API standard error format: e.g. "retryDelay: 32s")
      const msg = String(error?.message || '');
      const match = msg.match(/retry\s*after\s*(\d+)\s*(s|sec|seconds)?/i) || msg.match(/retryDelay[:\s]+(\d+)s/i);
      if (match && match[1]) {
        const parsed = parseInt(match[1], 10);
        if (!isNaN(parsed) && parsed > 0) return parsed;
      }
    } catch (e) {}
    return undefined;
  }

  private formatDuration(seconds: number): string {
    if (seconds < 60) return `${seconds}s`;
    const mins = Math.ceil(seconds / 60);
    return `${mins} min${mins > 1 ? 's' : ''}`;
  }

  // ==========================================
  // 7. QUOTA NOTIFICATION SYSTEM (FLOATING UI)
  // ==========================================

  public showQuotaNotification(data: QuotaNotificationData): void {
    this.activeNotification = data;
    this.notifyNotificationListeners(data);

    if (this.notificationTimeout) {
      clearTimeout(this.notificationTimeout);
    }

    // Auto-dismiss after 6.5 seconds unless it specifies a longer duration
    const dismissDuration = (data.retryAfterSeconds ? Math.min(data.retryAfterSeconds, 15) : 7) * 1000;
    this.notificationTimeout = setTimeout(() => {
      this.dismissNotification();
    }, dismissDuration);
  }

  public dismissNotification(): void {
    this.activeNotification = null;
    if (this.notificationTimeout) {
      clearTimeout(this.notificationTimeout);
      this.notificationTimeout = null;
    }
    this.notifyNotificationListeners(null);
  }

  public getActiveNotification(): QuotaNotificationData | null {
    return this.activeNotification;
  }

  public subscribeNotification(listener: (notification: QuotaNotificationData | null) => void): () => void {
    this.notificationListeners.push(listener);
    return () => {
      this.notificationListeners = this.notificationListeners.filter(l => l !== listener);
    };
  }

  private notifyNotificationListeners(notification: QuotaNotificationData | null): void {
    this.notificationListeners.forEach(listener => {
      try { listener(notification); } catch (e) {}
    });
  }

  // ==========================================
  // 8. RESOURCE STATUS SUMMARY (NO FABRICATED NUMBERS)
  // ==========================================

  public getResourceStatusSummary(userId?: string | null) {
    const key = userId || 'guest';
    const state = this.accountStates.get(key);
    const capacity = this.getThinkingCapacity(userId);

    return {
      capacity,
      accountKey: key === 'guest' ? 'Guest Session' : 'Authenticated Account',
      sessionRequests: state?.sessionRequests || 0,
      activeOptimization: true,
      lastErrorType: state?.lastErrorType
    };
  }
}

export const quotaManager = QuotaManager.getInstance();
