
import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  X,
  HelpCircle,
  Globe,
  Moon,
  Sun,
  Brain,
  CreditCard,
  User,
  Sparkles,
  RotateCcw,
  Zap,
  LogIn,
  LogOut,
  Link2,
  Activity,
  ShieldCheck,
  RefreshCw,
  AlertTriangle,
  CheckCircle2,
  XCircle,
  Lock
} from 'lucide-react';
import { memoryService } from '../services/memoryService';
import Logo from './Logo';
import { getDoc, setDoc, doc } from 'firebase/firestore';
import { db, handleFirestoreError } from '../lib/firebase';
import { Language, LANGUAGES } from '../types';
import SubscriptionPlaceholder from './SubscriptionPlaceholder';
import { ConnectionsManager } from './ConnectionsManager';
import {
  fetchStudioStatus,
  runManualQuotaRecheck,
  type StudioStatusSnapshot,
  type StudioManualRecheckResponse,
  type StudioModelTier,
  type StudioDomainStatus
} from '../services/videoProjectService';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'light' | 'dark';
  onThemeChange: (theme: 'light' | 'dark') => void;
  language: Language;
  onLanguageChange: (lang: Language) => void;
  firebaseUser: any;
  onGuestRestriction: (type: 'chat' | 'upload' | 'memory' | 'personalization') => void;
  onLogin: () => void;
  onLogout: () => void;
  isLoggingIn: boolean;
  onOpenPolicies?: (section?: string) => void;
  uiStyle?: 'glass' | 'classic';
  onUiStyleChange?: (style: 'glass' | 'classic') => void;
}

type SettingsCategory = 'General' | 'Studio Status' | 'Subscription' | 'Personalisation' | 'Connections' | 'Advanced';

const SettingsModal: React.FC<SettingsModalProps> = ({ 
  isOpen, 
  onClose, 
  theme, 
  onThemeChange,
  language,
  onLanguageChange,
  firebaseUser,
  onGuestRestriction,
  onLogin,
  onLogout,
  isLoggingIn,
  onOpenPolicies,
  uiStyle = 'glass',
  onUiStyleChange
}) => {
  const [activeCategory, setActiveCategory] = useState<SettingsCategory>('General');
  const [memory, setMemory] = useState(memoryService.getEnabled());
  const [profile, setProfile] = useState<any>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showSubscriptionPlaceholder, setShowSubscriptionPlaceholder] = useState(false);
  const [studioStatus, setStudioStatus] = useState<StudioStatusSnapshot | null>(null);
  const [isLoadingStatus, setIsLoadingStatus] = useState(false);
  const [isRecheckingQuota, setIsRecheckingQuota] = useState(false);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [lastRecheckResult, setLastRecheckResult] = useState<StudioManualRecheckResponse | null>(null);

  useEffect(() => {
    if (activeCategory === 'Personalisation' && firebaseUser) {
      const fetchProfile = async () => {
        const docRef = doc(db, 'users', firebaseUser.uid, 'profile', 'settings');
        const docSnap = await getDoc(docRef);
        if (docSnap.exists()) {
          setProfile(docSnap.data());
        } else {
          setProfile({ customInstructions: '', preferredTone: 'Friendly', lastUpdated: Date.now() });
        }
      };
      fetchProfile();
    }
  }, [activeCategory, firebaseUser]);

  const handleSaveProfile = async () => {
    if (!firebaseUser || !profile) return;
    setIsSaving(true);
    try {
      const docRef = doc(db, 'users', firebaseUser.uid, 'profile', 'settings');
      await setDoc(docRef, { ...profile, lastUpdated: Date.now() });
    } catch (error) {
      handleFirestoreError(error, 'update', `users/${firebaseUser.uid}/profile/settings`);
    } finally {
      setIsSaving(false);
    }
  };

  // Passive Studio Status fetch ONLY (never triggers live generation probes automatically)
  const loadPassiveStudioStatus = useCallback(async () => {
    setIsLoadingStatus(true);
    setStatusError(null);
    try {
      const snap = await fetchStudioStatus();
      setStudioStatus(snap);
    } catch (err: any) {
      setStatusError(err?.userMessage || err?.message || 'Unable to load cached studio status.');
    } finally {
      setIsLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen && activeCategory === 'Studio Status') {
      void loadPassiveStudioStatus();
    }
  }, [isOpen, activeCategory, loadPassiveStudioStatus]);

  const handleManualQuotaRecheck = async () => {
    if (isRecheckingQuota) return;
    setIsRecheckingQuota(true);
    setStatusError(null);
    try {
      const result = await runManualQuotaRecheck();
      setLastRecheckResult(result);
      if (result.snapshot) {
        setStudioStatus(result.snapshot);
      }
    } catch (err: any) {
      setStatusError(err?.userMessage || err?.message || 'Manual quota re-check failed.');
    } finally {
      setIsRecheckingQuota(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      setMemory(memoryService.getEnabled());
    }
  }, [isOpen]);

  const handleMemoryToggle = () => {
    if (!firebaseUser) {
      onGuestRestriction('memory');
      return;
    }
    const newState = !memory;
    setMemory(newState);
    memoryService.setEnabled(newState);
  };

  const handleClearMemory = () => {
    if (window.confirm('Are you sure you want to clear your AI memory? This will erase everything B BOX has learned about you.')) {
      memoryService.clearMemory();
    }
  };

  const categories: { id: SettingsCategory; icon: React.ReactNode }[] = [
    { id: 'General', icon: <Globe className="w-4 h-4" /> },
    { id: 'Studio Status', icon: <Activity className="w-4 h-4" /> },
    { id: 'Subscription', icon: <CreditCard className="w-4 h-4" /> },
    { id: 'Personalisation', icon: <User className="w-4 h-4" /> },
    { id: 'Connections', icon: <Link2 className="w-4 h-4" /> },
    { id: 'Advanced', icon: <Zap className="w-4 h-4" /> },
  ];

  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  const renderContent = () => {
    switch (activeCategory) {
      case 'General':
        return (
          <div className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-300 max-md:space-y-4">
            {/* Language */}
            <div className="space-y-2">
              <div className={`relative flex items-center p-0 rounded-2xl transition-colors ${
                isGlass
                  ? 'glass-input'
                  : (isDark ? 'bg-[#080a0f] border border-white/10' : 'bg-slate-50 border border-slate-200')
              }`}>
                <Globe className={`absolute left-4 w-4 h-4 pointer-events-none ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
                <select 
                  value={language}
                  onChange={(e) => onLanguageChange(e.target.value as Language)}
                  className={`w-full bg-transparent border-none pl-12 pr-10 py-3.5 text-sm font-medium outline-none appearance-none cursor-pointer ${
                    isDark ? 'text-slate-200' : 'text-slate-800'
                  }`}
                >
                  {Object.entries(LANGUAGES).map(([key, config]) => (
                    <option key={key} value={key} className={isDark ? 'bg-[#080a0f] text-white' : 'bg-white text-slate-900'}>
                      {config.nativeName} ({config.name})
                    </option>
                  ))}
                </select>
                <div className="absolute right-4 pointer-events-none opacity-50">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m6 9 6 6 6-6"/></svg>
                </div>
              </div>
            </div>

            {/* Theme */}
            <div className="space-y-2">
              <div 
                onClick={() => onThemeChange(theme === 'light' ? 'dark' : 'light')}
                className={`flex items-center justify-between p-4 rounded-2xl cursor-pointer transition-all duration-200 ${
                  isGlass
                    ? 'glass-card glass-surface'
                    : (isDark ? 'bg-[#0d0f15] hover:bg-[#141821] border border-white/10' : 'bg-white hover:bg-slate-50 border border-slate-200 shadow-sm')
                }`}
              >
                <div className="flex items-center gap-2.5">
                  {theme === 'light' ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-blue-400" />}
                  <span className={`text-sm font-medium ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>Theme</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-2.5 py-1 rounded-full font-semibold uppercase tracking-wider ${
                    isGlass ? 'glass-btn-grey' : (isDark ? 'bg-[#141821] text-slate-300 border border-white/10' : 'bg-slate-100 text-slate-700')
                  }`}>
                    {theme}
                  </span>
                </div>
              </div>
            </div>

            {/* UI Style (Glassmorphism vs Classic) */}
            <div className="space-y-2">
              <div 
                onClick={() => {
                  if (onUiStyleChange) {
                    onUiStyleChange(uiStyle === 'glass' ? 'classic' : 'glass');
                  }
                }}
                className={`flex items-center justify-between p-4 rounded-2xl cursor-pointer transition-all duration-200 ${
                  isGlass
                    ? 'glass-card glass-surface'
                    : (isDark ? 'bg-[#0d0f15] hover:bg-[#141821] border border-white/10' : 'bg-white hover:bg-slate-50 border border-slate-200 shadow-sm')
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <Sparkles className="w-4 h-4 text-blue-500" />
                  <div className="flex flex-col text-left">
                    <span className={`text-sm font-medium ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>UI Style</span>
                    <span className={`text-[11px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                      Glassmorphism &amp; Liquid Glass surfaces
                    </span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <span className={`text-xs px-3 py-1 rounded-full font-semibold transition-all ${
                    uiStyle === 'glass' 
                      ? 'glass-btn-primary shadow-sm' 
                      : isDark ? 'bg-slate-800 text-slate-300' : 'bg-slate-200 text-slate-700'
                  }`}>
                    {uiStyle === 'glass' ? 'Glass UI' : 'Classic'}
                  </span>
                </div>
              </div>
            </div>

            {/* Memory Toggle */}
            <div className={`flex items-center justify-between p-4 rounded-2xl ${
              isGlass
                ? 'glass-surface'
                : `border ${isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-slate-200 shadow-sm'}`
            }`}>
              <div className="space-y-0.5">
                <span className={`text-sm font-medium ${isDark ? 'text-slate-200' : 'text-slate-800'}`}>Smart Memory</span>
                <p className={`text-[10px] font-medium uppercase tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Across Chats</p>
              </div>
              <button 
                onClick={handleMemoryToggle}
                className={`w-12 h-6 rounded-full transition-all relative cursor-pointer ${!firebaseUser ? 'opacity-50 cursor-not-allowed' : ''} ${
                  memory && firebaseUser
                    ? 'bg-blue-600 shadow-[0_0_12px_rgba(37,99,235,0.4)]'
                    : isDark ? 'bg-slate-700' : 'bg-slate-300'
                }`}
              >
                <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all shadow-sm ${memory && firebaseUser ? 'left-7' : 'left-1'}`} />
              </button>
            </div>

            {/* Auth Button */}
            <div className="pt-2">
              {firebaseUser ? (
                <button
                  onClick={onLogout}
                  className="w-full py-3.5 bg-red-500 hover:bg-red-600 text-white font-semibold rounded-2xl transition-all active:scale-95 shadow-lg shadow-red-900/15 flex items-center justify-center gap-3 cursor-pointer"
                >
                  <LogOut className="w-5 h-5" />
                  Logout
                </button>
              ) : (
                <button
                  onClick={onLogin}
                  disabled={isLoggingIn}
                  className={`w-full py-3.5 rounded-2xl flex items-center justify-center gap-3 font-semibold transition-all active:scale-95 cursor-pointer ${
                    isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-[0_8px_20px_rgba(37,99,235,0.25)]'
                  }`}
                >
                  <LogIn className="w-5 h-5" />
                  {isLoggingIn ? "Signing in..." : "Login with Google"}
                </button>
              )}
            </div>

            {/* Copyright Footer */}
            <div className="pt-4 text-center">
              <p className={`text-[10px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                © 2026 B BOX. All rights reserved.<br />
                Powered by Google AI technology.
              </p>
            </div>
          </div>
        );
      case 'Studio Status': {
        const formatDomainPill = (status: StudioDomainStatus) => {
          if (status === 'available') {
            return {
              label: 'Available (Free)',
              cls: isDark ? 'bg-emerald-500/10 text-emerald-400 border-emerald-500/25' : 'bg-emerald-50 text-emerald-700 border-emerald-200',
              icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
            };
          }
          if (status === 'daily_exhausted') {
            return {
              label: 'Daily Cooldown',
              cls: isDark ? 'bg-amber-500/10 text-amber-400 border-amber-500/25' : 'bg-amber-50 text-amber-700 border-amber-200',
              icon: <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            };
          }
          if (status === 'blocked_zero_limit') {
            return {
              label: 'Limit: 0 (Blocked)',
              cls: isDark ? 'bg-rose-500/10 text-rose-400 border-rose-500/25' : 'bg-rose-50 text-rose-700 border-rose-200',
              icon: <XCircle className="w-3.5 h-3.5 shrink-0" />
            };
          }
          return {
            label: 'Unavailable',
            cls: isDark ? 'bg-slate-500/10 text-slate-400 border-slate-500/25' : 'bg-slate-100 text-slate-600 border-slate-200',
            icon: <XCircle className="w-3.5 h-3.5 shrink-0" />
          };
        };

        const formatTierLabel = (tier: StudioModelTier) => {
          switch (tier) {
            case 'free_verified':
              return { label: 'FREE VERIFIED', cls: isDark ? 'text-emerald-400 border-emerald-500/30 bg-emerald-500/10' : 'text-emerald-700 border-emerald-200 bg-emerald-50' };
            case 'free_exhausted':
              return { label: 'QUOTA COOLDOWN', cls: isDark ? 'text-amber-400 border-amber-500/30 bg-amber-500/10' : 'text-amber-700 border-amber-200 bg-amber-50' };
            case 'zero_limit':
              return { label: 'LIMIT: 0 (FREE)', cls: isDark ? 'text-rose-400 border-rose-500/30 bg-rose-500/10' : 'text-rose-700 border-rose-200 bg-rose-50' };
            case 'paid_only':
              return { label: 'PAID BLOCKED', cls: isDark ? 'text-amber-300 border-amber-500/30 bg-amber-500/10' : 'text-amber-800 border-amber-200 bg-amber-50' };
            case 'unlisted':
              return { label: 'UNLISTED', cls: isDark ? 'text-slate-400 border-white/10 bg-white/5' : 'text-slate-600 border-slate-200 bg-slate-100' };
            default:
              return { label: 'UNKNOWN', cls: isDark ? 'text-slate-400 border-white/10 bg-white/5' : 'text-slate-600 border-slate-200 bg-slate-100' };
          }
        };

        const surfaceCls = isDark
          ? 'bg-[#0b0e14] border border-white/[0.10]'
          : 'bg-slate-50/80 border border-slate-200';

        const domainsList = studioStatus
          ? [studioStatus.domains.text, studioStatus.domains.image, studioStatus.domains.video]
          : [];

        return (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
            {/* Active Free-Only Policy Strip */}
            <div className={`p-3.5 rounded-2xl flex items-center justify-between gap-3 ${surfaceCls}`}>
              <div className="flex items-center gap-2.5 min-w-0">
                <ShieldCheck className="w-4 h-4 text-emerald-500 shrink-0" />
                <div className="min-w-0">
                  <div className={`text-xs font-semibold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                    Strict Free-Only Server Guard Active
                  </div>
                  <div className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    Paid models, billing APIs, and silent paid fallbacks are blocked before Google API dispatch.
                  </div>
                </div>
              </div>
              <span className={`shrink-0 px-2 py-0.5 rounded-md border text-[10px] font-mono font-semibold tabular-nums ${
                isDark ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-400' : 'border-emerald-200 bg-emerald-50 text-emerald-700'
              }`}>
                FREE ONLY
              </span>
            </div>

            {/* Domain Isolation Grid */}
            {isLoadingStatus && !studioStatus ? (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {[0, 1, 2].map(idx => (
                  <div key={idx} className={`h-28 rounded-2xl animate-pulse ${surfaceCls}`} />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                {domainsList.map(dom => {
                  const pill = formatDomainPill(dom.status);
                  return (
                    <div key={dom.domain} className={`p-3.5 rounded-2xl flex flex-col justify-between gap-2 ${surfaceCls}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className={`text-xs font-semibold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                          {dom.label}
                        </span>
                        <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-semibold ${pill.cls}`}>
                          {pill.icon}
                          {pill.label}
                        </span>
                      </div>

                      <div className={`text-[11px] leading-snug ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                        {dom.userSummaryMessage}
                      </div>

                      <div className={`pt-1.5 border-t flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums ${
                        isDark ? 'border-white/[0.07] text-slate-400' : 'border-slate-200 text-slate-500'
                      }`}>
                        <span className="truncate">{dom.lastExecutionModel || dom.lastRequestedModel || dom.configuredModel}</span>
                        {(dom.lastHttpStatus || dom.technicalErrorCode) && (
                          <span className="shrink-0">
                            {dom.lastHttpStatus ? `HTTP ${dom.lastHttpStatus}` : ''} {dom.technicalErrorCode || ''}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Upfront Quota Caution + Manual Protected Re-Check */}
            <div className={`p-3.5 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${surfaceCls}`}>
              <div className="flex items-start gap-2.5 min-w-0">
                <AlertTriangle className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                <div className="space-y-0.5 min-w-0">
                  <p className={`text-xs font-semibold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                    Manual Live Quota Re-Check
                  </p>
                  <p className={`text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>
                    {studioStatus?.recheckGuard.quotaConsumptionWarning ||
                      'Manual checks send controlled single-model probes to non-paid models outside cooldown and may consume Free-Tier quota if a model becomes active.'}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleManualQuotaRecheck}
                disabled={isRecheckingQuota || (studioStatus?.recheckGuard.nextAllowedInSec || 0) > 0}
                className={`shrink-0 inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                  isDark
                    ? 'bg-blue-600/20 hover:bg-blue-600/30 border-blue-500/35 text-blue-300'
                    : 'bg-blue-600 hover:bg-blue-700 border-blue-600 text-white'
                }`}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isRecheckingQuota ? 'animate-spin' : ''}`} />
                <span className="tabular-nums">
                  {isRecheckingQuota
                    ? 'Probing Models...'
                    : (studioStatus?.recheckGuard.nextAllowedInSec || 0) > 0
                      ? `Cooldown (${studioStatus?.recheckGuard.nextAllowedInSec}s)`
                      : 'Re-Check Free Quota'}
                </span>
              </button>
            </div>

            {statusError && (
              <div className={`px-3.5 py-2.5 rounded-xl border text-xs ${
                isDark ? 'bg-rose-500/10 border-rose-500/25 text-rose-300' : 'bg-rose-50 border-rose-200 text-rose-800'
              }`}>
                {statusError}
              </div>
            )}

            {lastRecheckResult && (
              <div className={`px-3.5 py-2.5 rounded-xl border text-[11px] flex flex-wrap items-center justify-between gap-2 ${
                isDark ? 'bg-blue-500/10 border-blue-500/25 text-blue-200' : 'bg-blue-50 border-blue-200 text-blue-900'
              }`}>
                <span>
                  Manual check completed ({new Date(lastRecheckResult.checkedAt).toLocaleTimeString()}):{' '}
                  {lastRecheckResult.alreadyInFlight
                    ? 'Joined in-flight probe.'
                    : `${lastRecheckResult.outcomes.filter(o => o.action === 'probed').length} probed, ${lastRecheckResult.outcomes.filter(o => o.action === 'skipped_cooldown').length} skipped (cooldown), ${lastRecheckResult.outcomes.filter(o => o.action === 'skipped_paid').length} skipped (paid-only).`}
                </span>
                <span className="font-mono tabular-nums opacity-80">
                  Listed models: {lastRecheckResult.listedModelsCount}
                </span>
              </div>
            )}

            {/* Verified Model Availability Matrix */}
            <div className={`rounded-2xl overflow-hidden ${surfaceCls}`}>
              <div className={`px-3.5 py-2.5 border-b flex items-center justify-between ${
                isDark ? 'border-white/[0.08]' : 'border-slate-200'
              }`}>
                <span className={`text-xs font-semibold ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                  Verified Model Matrix (Technical Diagnostics)
                </span>
                <span className={`text-[10px] font-mono tabular-nums ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                  {studioStatus ? `${studioStatus.models.length} models` : '—'}
                </span>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-[11px]">
                  <thead>
                    <tr className={`border-b text-[10px] uppercase tracking-wider ${
                      isDark ? 'border-white/[0.08] text-slate-400 bg-white/[0.02]' : 'border-slate-200 text-slate-500 bg-slate-100/70'
                    }`}>
                      <th className="py-2 px-3 font-semibold">Model / API</th>
                      <th className="py-2 px-2 font-semibold">Domain</th>
                      <th className="py-2 px-2 font-semibold">Status</th>
                      <th className="py-2 px-2 font-semibold">HTTP / Code</th>
                      <th className="py-2 px-3 font-semibold">Cooldown</th>
                    </tr>
                  </thead>
                  <tbody className={isDark ? 'divide-y divide-white/[0.06]' : 'divide-y divide-slate-200'}>
                    {isRecheckingQuota ? (
                      [0, 1, 2, 3].map(idx => (
                        <tr key={idx}>
                          <td colSpan={5} className="py-2.5 px-3">
                            <div className={`h-4 rounded animate-pulse ${isDark ? 'bg-white/[0.06]' : 'bg-slate-200'}`} />
                          </td>
                        </tr>
                      ))
                    ) : (
                      (studioStatus?.models || []).map(model => {
                        const badge = formatTierLabel(model.tierClassification);
                        return (
                          <tr key={model.modelId} className={isDark ? 'hover:bg-white/[0.02]' : 'hover:bg-slate-100/60'}>
                            <td className="py-2 px-3">
                              <div className="flex items-center gap-1.5">
                                <span className={`font-mono font-semibold ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
                                  {model.modelId}
                                </span>
                                <span className={`text-[9px] font-mono px-1 rounded ${
                                  isDark ? 'bg-white/[0.06] text-slate-400' : 'bg-slate-200 text-slate-600'
                                }`}>
                                  {model.apiVersion}
                                </span>
                                {model.tierClassification === 'paid_only' && (
                                  <Lock className="w-3 h-3 text-amber-400 shrink-0" aria-label="Paid model blocked" />
                                )}
                              </div>
                              <div className={`text-[10px] truncate max-w-[260px] ${isDark ? 'text-slate-400' : 'text-slate-500'}`} title={model.note}>
                                {model.note}
                              </div>
                            </td>
                            <td className="py-2 px-2 uppercase font-mono text-[10px] opacity-80">
                              {model.domain}
                            </td>
                            <td className="py-2 px-2">
                              <span className={`inline-block px-1.5 py-0.5 rounded border text-[9px] font-mono font-semibold whitespace-nowrap ${badge.cls}`}>
                                {badge.label}
                              </span>
                            </td>
                            <td className="py-2 px-2 font-mono tabular-nums whitespace-nowrap">
                              <div className={isDark ? 'text-slate-200' : 'text-slate-800'}>
                                {model.lastHttpStatus ? `${model.lastHttpStatus}` : '—'}
                              </div>
                              {model.lastErrorCode && (
                                <div className="text-[9px] opacity-75">{model.lastErrorCode}</div>
                              )}
                            </td>
                            <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                              {model.remainingCooldownSec > 0 ? `${model.remainingCooldownSec}s` : 'Ready'}
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      }
      case 'Subscription':
        return (
          <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className={`p-6 rounded-[24px] space-y-4 ${
              isGlass
                ? 'glass-surface'
                : (isDark ? 'bg-blue-900/10 border border-blue-900/20' : 'bg-blue-50/50 border border-blue-100/50')
            }`}>
              <div className="flex items-center justify-between">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-blue-500 uppercase tracking-[0.2em]">Current Plan</p>
                  <p className={`text-3xl font-semibold ${isDark ? 'text-white' : 'text-slate-900'}`}>Free Tier</p>
                </div>
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center shadow-sm ${
                  isGlass ? 'glass-btn-grey' : (isDark ? 'bg-slate-800 border border-slate-700' : 'bg-white border border-blue-100')
                }`}>
                  <Sparkles className="w-6 h-6 text-blue-500" />
                </div>
              </div>
              <p className={`text-sm font-medium leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                You are currently using the free version of B BOX. Upgrade to Pro for faster responses and advanced models.
              </p>
            </div>
            
            <button 
              onClick={() => setShowSubscriptionPlaceholder(true)}
              className={`w-full py-4 font-semibold rounded-2xl transition-all active:scale-[0.98] flex items-center justify-center gap-3 cursor-pointer ${
                isGlass ? 'glass-btn-primary' : 'bg-blue-600 text-white hover:bg-blue-700 shadow-[0_8px_24px_rgba(59,130,246,0.3)]'
              }`}
            >
              Upgrade to Pro Plan
            </button>
          </div>
        );
      case 'Personalisation':
        return (
          <div className="space-y-6 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className="space-y-3">
              <p className={`text-[15px] font-medium ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>Custom Instructions</p>
              <textarea 
                value={profile?.customInstructions || ''}
                onChange={(e) => setProfile({ ...profile, customInstructions: e.target.value })}
                placeholder="Tell B BOX how you like it to behave..."
                className={`w-full h-36 rounded-2xl px-5 py-3.5 text-[15px] font-medium outline-none transition-all resize-none ${
                  isGlass
                    ? 'glass-input'
                    : (isDark ? 'bg-[#0d0f15] text-slate-200 placeholder-slate-500 border border-white/10' : 'bg-slate-50 text-slate-700 border border-slate-200')
                }`}
              />
            </div>
            
            <button 
              onClick={handleSaveProfile}
              disabled={isSaving}
              className={`w-full py-4 font-semibold rounded-2xl transition-all active:scale-[0.98] flex items-center justify-center gap-3 mt-4 cursor-pointer ${
                isGlass
                  ? 'glass-btn-primary'
                  : (isDark ? 'bg-blue-600 text-white hover:bg-blue-700 shadow-lg' : 'bg-slate-900 text-white hover:bg-slate-800 shadow-lg')
              }`}
            >
              {isSaving ? "Saving..." : "Save Profile"}
            </button>
          </div>
        );
      case 'Connections':
        return (
          <div className="animate-in fade-in slide-in-from-right-4 duration-300 pb-6">
            <ConnectionsManager 
              theme={theme}
              uiStyle={uiStyle}
              firebaseUser={firebaseUser} 
              onRequireAuth={() => {
                onClose();
                onLogin();
              }} 
            />
          </div>
        );
      case 'Advanced':
        return (
          <div className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300">
            <div className={`flex items-center justify-between p-4 rounded-2xl ${
              isGlass ? 'glass-surface' : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-white border border-slate-200 shadow-sm')
            }`}>
              <div className="space-y-1">
                <p className={`text-[15px] font-medium ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>Reset All Settings</p>
                <p className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Revert all configurations to factory defaults</p>
              </div>
              <button className={`px-5 py-2.5 text-sm font-medium rounded-xl transition-all active:scale-95 flex items-center gap-2 cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : (isDark ? 'bg-[#080a0f] border border-white/10 text-slate-300 hover:bg-[#141821]' : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50')
              }`}>
                <RotateCcw className="w-4 h-4" /> Reset
              </button>
            </div>

            <div className={`flex items-center justify-between p-4 rounded-2xl ${
              isGlass ? 'glass-surface' : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-white border border-slate-200 shadow-sm')
            }`}>
              <div className="space-y-1">
                <p className={`text-[15px] font-medium ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>Clear AI Memory</p>
                <p className={`text-xs font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>Delete all stored facts and preferences</p>
              </div>
              <button 
                onClick={handleClearMemory}
                className={`px-5 py-2.5 text-sm font-medium rounded-xl transition-all active:scale-95 flex items-center gap-2 cursor-pointer ${
                  isGlass
                    ? 'glass-btn-grey hover:!text-red-500'
                    : (isDark ? 'bg-[#080a0f] border border-white/10 text-slate-300 hover:bg-[#141821] hover:text-red-400' : 'bg-white border border-slate-200 text-slate-700 hover:bg-red-50 hover:text-red-600')
                }`}
              >
                <Brain className="w-4 h-4" /> Clear Memory
              </button>
            </div>
          </div>
        );
    }
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div 
          key="settings-modal-wrapper"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6"
        >
          <motion.div
            key="settings-overlay"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-black/55 backdrop-blur-md"
          />
          
          <motion.div
            key="settings-modal-content"
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full max-w-4xl rounded-[36px] overflow-hidden flex flex-row h-[640px] max-md:h-[580px] transition-colors duration-300 ${
              isGlass
                ? 'glass-panel-elevated'
                : (isDark ? 'bg-[#06080d] border border-white/10 text-white shadow-[0_32px_80px_rgba(0,0,0,0.75)]' : 'bg-white border border-slate-200 text-slate-900 shadow-[0_32px_80px_rgba(0,0,0,0.2)]')
            }`}
          >
            {/* Left Panel: Menu */}
            <div className={`w-[270px] max-md:w-[140px] border-r p-7 max-md:p-4 flex flex-col transition-colors duration-300 ${
              isGlass
                ? (isDark ? 'bg-black/25 border-white/10' : 'bg-white/45 border-white/75')
                : (isDark ? 'bg-[#080a0f] border-white/10' : 'bg-slate-50/90 border-slate-200')
            }`}>
              <div className="flex items-center gap-3 mb-10 max-md:mb-6">
                <Logo className="w-11 h-11 max-md:w-9 max-md:h-9" />
                <h2 className={`text-xl font-semibold tracking-tight max-md:hidden ${isDark ? 'text-white' : 'text-slate-900'}`}>Settings</h2>
              </div>

              <nav className="space-y-2 flex-1">
                {categories.map((cat) => {
                  const isLocked = !firebaseUser && (cat.id === 'Personalisation' || cat.id === 'Advanced');
                  const isActive = activeCategory === cat.id;
                  return (
                    <button
                      key={`settings-cat-${cat.id}`}
                      onClick={() => {
                        if (isLocked) {
                          onLogin();
                        } else {
                          setActiveCategory(cat.id);
                        }
                      }}
                      className={`w-full flex flex-col items-start gap-1 px-4 py-3.5 max-md:px-3 max-md:py-2.5 rounded-2xl max-md:rounded-xl text-[14px] max-md:text-xs font-semibold transition-all duration-200 group relative overflow-hidden cursor-pointer ${
                        isLocked
                          ? 'opacity-50 hover:opacity-80'
                          : isActive
                            ? isGlass
                              ? 'glass-btn-primary'
                              : (isDark ? 'bg-[#0d0f15] text-blue-400 border border-white/10' : 'bg-white text-blue-600 border border-blue-100 shadow-sm')
                            : isDark ? 'text-slate-300 hover:text-white hover:bg-white/5' : 'text-slate-600 hover:text-slate-900 hover:bg-black/5'
                      }`}
                    >
                      <div className="flex items-center gap-3.5 max-md:gap-2 w-full">
                        <div className={`relative z-10 transition-colors duration-200 max-md:hidden ${
                          isLocked
                            ? 'text-slate-500'
                            : isActive
                              ? (isGlass ? 'text-white' : (isDark ? 'text-blue-400' : 'text-blue-600'))
                              : (isDark ? 'text-slate-400 group-hover:text-blue-400' : 'text-slate-500 group-hover:text-blue-600')
                        }`}>
                          {isLocked ? (
                            <svg className="w-4 h-4 text-slate-500" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                              <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                            </svg>
                          ) : cat.icon}
                        </div>
                        <span className="relative z-10 font-sans tracking-tight">
                          {cat.id === 'Personalisation' ? 'Personalization' : cat.id}
                        </span>
                      </div>
                      {isLocked && (
                        <span className={`text-[9px] font-bold uppercase tracking-wider block mt-0.5 leading-none max-md:hidden ${
                          isActive && isGlass ? 'text-blue-100' : 'text-blue-500'
                        }`}>
                          Sign in to unlock
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>

              <div className="pt-6 mt-auto max-md:hidden">
                <button 
                  onClick={() => onOpenPolicies?.('terms')}
                  className={`w-full flex items-center gap-3 p-3.5 rounded-2xl transition-all duration-300 group cursor-pointer ${
                    isGlass
                      ? 'glass-btn-grey'
                      : (isDark ? 'bg-[#080a0f] border border-white/10 text-slate-400 hover:text-white' : 'bg-white border border-slate-200 text-slate-600 hover:text-slate-900')
                  }`}
                >
                  <HelpCircle className="w-5 h-5 text-blue-500 group-hover:scale-110 transition-transform" />
                  <span className="text-sm font-medium">Terms &amp; Policies</span>
                </button>
              </div>
            </div>

            {/* Right Panel: Content */}
            <div className={`flex-1 flex flex-col transition-colors duration-300 ${
              isGlass ? 'bg-transparent' : (isDark ? 'bg-[#06080d]' : 'bg-white')
            }`}>
              <div className="flex items-center justify-between p-8 pb-4 max-md:p-6 max-md:pb-2">
                <h3 className={`text-2xl font-semibold tracking-tight max-md:text-xl ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  {activeCategory === 'Personalisation' ? 'Personalization' : activeCategory}
                </h3>
                <div className="flex items-center gap-2">
                  <button 
                    onClick={() => onOpenPolicies?.('terms')}
                    className={`p-2 rounded-xl transition-all max-md:p-1.5 cursor-pointer ${
                      isGlass
                        ? 'glass-btn-grey'
                        : (isDark ? 'text-slate-400 hover:text-blue-400 hover:bg-slate-800' : 'text-slate-500 hover:text-blue-600 hover:bg-slate-100')
                    }`}
                    title="Terms & Policies"
                  >
                    <HelpCircle className="w-5 h-5 max-md:w-4 max-md:h-4" />
                  </button>
                  <button 
                    onClick={onClose}
                    className={`p-2 rounded-xl transition-all active:scale-90 max-md:p-1.5 cursor-pointer ${
                      isGlass
                        ? 'glass-btn-grey hover:!text-red-500'
                        : (isDark ? 'text-slate-400 hover:text-red-400 hover:bg-red-900/20' : 'text-slate-500 hover:text-red-500 hover:bg-red-50')
                    }`}
                  >
                    <X className="w-5 h-5 max-md:w-4 max-md:h-4" />
                  </button>
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-8 pt-4 max-md:p-6 max-md:pt-2 custom-scrollbar">
                {renderContent()}
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
      
      <SubscriptionPlaceholder 
        isOpen={showSubscriptionPlaceholder}
        onClose={() => setShowSubscriptionPlaceholder(false)}
        theme={theme}
        uiStyle={uiStyle}
      />
    </AnimatePresence>
  );
};

export default SettingsModal;
