
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { 
  Search, 
  Mic, 
  Send, 
  Paperclip, 
  FlaskConical, 
  Plus, 
  Globe, 
  Copy, 
  Maximize2, 
  ListRestart, 
  ExternalLink,
  ChevronDown,
  Scale,
  Sparkles,
  ArrowRight,
  User as UserIcon,
  RefreshCw,
  MoreVertical,
  History,
  Menu,
  X,
  FileText
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ChatSession, SkillMode } from '../types';
import Markdown from 'react-markdown';
import TypingEffect from './TypingEffect';
import SmartThinkingPlaceholder from './SmartThinkingPlaceholder';
import RichMarkdownRenderer from './chat/RichMarkdownRenderer';
import { ResponseActionRow } from './ResponseActionRow';
import { DocumentCard } from './DocumentCard';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { GeneratedDocumentData } from '../types';
import { useTypingGlow } from '../utils/useTypingGlow';
import { extractPromptMetadata } from '../services/geminiService';
import { InteractiveSuggestionCard } from './InteractiveSuggestionCard';
import { InteractiveGenerationPlaceholder } from './InteractiveGenerationPlaceholder';
import { InteractiveLiveRenderer } from './InteractiveLiveRenderer';

interface ResearchAssistantProps {
  theme?: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  inputValue: string;
  onInputChange: (val: string) => void;
  onSendMessage: (text?: string) => void;
  onVoiceInput: () => void;
  isListening: boolean;
  sessions: ChatSession[];
  onSelectSession: (id: string) => void;
  messages: any[];
  onOpenMenu: () => void;
  onNewChat: () => void;
  isGenerating: boolean;
  firebaseUser: any;
  aiStatus: string;
  onLogin?: () => void;
  onReadAloud?: (msg: any) => void;
  activeSpeechId?: string | null;
  onRegenerate?: (idx: number) => void;
  onOpenSources?: (msg: any) => void;
  onAttach?: () => void;
  attachments?: any[];
  onRemoveAttachment?: (id: string) => void;
  onPreviewImage?: (url: string) => void;
  onAcceptInteractiveSuggestion?: (topic?: string, userPrompt?: string, messageId?: string) => void;
  onDeclineInteractiveSuggestion?: (messageId: string) => void;
}

const ResearchAssistant: React.FC<ResearchAssistantProps> = React.memo(({
  theme = 'light',
  uiStyle = 'glass',
  inputValue,
  onInputChange,
  onSendMessage,
  onVoiceInput,
  isListening,
  sessions,
  onSelectSession,
  messages,
  onOpenMenu,
  onNewChat,
  isGenerating,
  firebaseUser,
  aiStatus,
  onLogin,
  onReadAloud,
  activeSpeechId,
  onRegenerate,
  onOpenSources,
  onAttach,
  attachments = [],
  onRemoveAttachment,
  onPreviewImage,
  onAcceptInteractiveSuggestion,
  onDeclineInteractiveSuggestion
}) => {
  const [researchDepth, setResearchDepth] = useState<'Quick' | 'Balanced' | 'Deep'>('Balanced');
  const [previewDoc, setPreviewDoc] = useState<GeneratedDocumentData | null>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const composerGlow = useTypingGlow();
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  // Auto-scroll to bottom when messages change
  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages, isGenerating]);

  const handleSend = useCallback(() => {
    if ((!inputValue.trim() && attachments.length === 0) || isGenerating) return;
    onSendMessage(`[DEPTH:${researchDepth}] ${inputValue}`);
  }, [inputValue, attachments.length, isGenerating, researchDepth, onSendMessage]);

  // Helper to get domain from URI
  const getDomain = useCallback((uri: string) => {
    try {
      const url = new URL(uri);
      return url.hostname.replace('www.', '');
    } catch (e) {
      return uri;
    }
  }, []);

  const getSourceIcon = useCallback((title: string) => {
    const t = title.toLowerCase();
    if (t.includes('wikipedia')) return 'W';
    if (t.includes('google')) return 'G';
    if (t.includes('mit')) return 'MIT';
    if (t.includes('openai')) return 'O';
    if (t.includes('news')) return 'N';
    return title.charAt(0).toUpperCase();
  }, []);

  return (
    <div className={`flex-1 flex flex-col h-full overflow-hidden font-sans no-scrollbar relative z-10 ${
      isGlass
        ? 'bg-transparent text-slate-900 dark:text-slate-100'
        : isDark ? 'bg-[#08090d] text-slate-100' : 'bg-[#fff9fb] text-slate-900'
    }`}>
      {/* Top Bar */}
      <header className={`flex items-center justify-between px-4 sm:px-6 py-4 border-b sticky top-0 z-[60] ${
        isGlass
          ? 'glass-surface border-white/60 dark:border-white/10'
          : isDark ? 'bg-[#080a0f]/95 border-slate-800 backdrop-blur-md' : 'bg-white/85 border-pink-100 backdrop-blur-md'
      }`}>
        <div className="flex items-center gap-3 sm:gap-4">
          <button 
            onClick={onOpenMenu}
            className={`p-2.5 rounded-xl transition-all active:scale-95 cursor-pointer ${
              isGlass
                ? 'glass-btn-grey text-pink-600 dark:text-pink-400'
                : isDark ? 'bg-[#0e1118] border border-slate-800 text-pink-400 hover:bg-slate-800' : 'bg-pink-50 border border-pink-100/50 text-pink-500 hover:bg-pink-100 shadow-sm'
            }`}
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center shadow-sm border ${
              isDark ? 'bg-pink-500/15 border-pink-400/25 text-pink-400' : 'bg-pink-50/90 border-pink-200/70 text-pink-600'
            }`}>
               <FlaskConical className="w-5 h-5" />
            </div>
            <div>
               <h1 className={`text-lg font-medium leading-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                 <TypingEffect text="Research & Analysis" />
               </h1>
               <p className={`text-[10px] font-medium tracking-wide uppercase ${isDark ? 'text-pink-400/80' : 'text-pink-600/80'}`}>Deep research. Real sources. Better insights.</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-bold border ${
            isGlass
              ? 'glass-btn-grey'
              : isDark ? 'bg-[#0c0e14] border-slate-800 text-slate-300' : 'bg-white border-pink-100 text-slate-600 shadow-sm'
          }`}>
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            Web Enabled
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.5)]" />
          </div>
          <button 
            onClick={onNewChat}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all active:scale-95 cursor-pointer ${
              isGlass
                ? 'glass-btn-grey text-pink-600 dark:text-pink-400'
                : isDark ? 'bg-[#0c0e14] border border-slate-800 text-pink-400 hover:bg-slate-800' : 'bg-white border border-pink-200 text-pink-600 shadow-sm hover:bg-pink-50'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span className="hidden sm:inline">New Chat</span>
          </button>
        </div>
      </header>

      {/* Chat Area */}
      <div 
        ref={chatContainerRef}
        className="flex-1 overflow-y-auto px-4 py-8 custom-scrollbar no-scrollbar scroll-smooth"
      >
        <div className="max-w-5xl mx-auto space-y-10">
          {messages.length === 0 ? (
            <div className="flex flex-col items-center justify-center min-h-[60vh] text-center space-y-6">
              <motion.div 
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className={`w-20 h-20 rounded-[30%] flex items-center justify-center border shadow-lg ${
                  isGlass
                    ? 'glass-surface text-pink-500 dark:text-pink-400'
                    : 'bg-gradient-to-br from-pink-50 to-pink-100 text-pink-500 border-pink-100'
                }`}
              >
                <FlaskConical className="w-10 h-10" />
              </motion.div>
              <div className="space-y-2">
                <h2 className={`text-2xl sm:text-3xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  <TypingEffect text="Ready for deep research?" />
                </h2>
                <motion.p 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.8, duration: 0.8 }}
                  className={`font-medium max-w-sm mx-auto leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}
                >
                  Ask anything complex. I'll search the web, analyze multiple sources, and give you detailed insights.
                </motion.p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-4">
                {['Impact of AI in 2024', 'Climate change solutions', 'Quantum computing basics'].map((topic, tIdx) => (
                   <button 
                    key={`topic-${tIdx}-${topic}`}
                    onClick={() => onSendMessage(topic)}
                    className={`px-4 py-2.5 rounded-2xl text-sm font-bold transition-all cursor-pointer border ${
                      isGlass
                        ? 'glass-card glass-btn-grey'
                        : isDark ? 'bg-[#0c0e14] border-slate-800 text-slate-200 hover:bg-slate-800' : 'bg-white border-pink-100 text-slate-700 shadow-sm hover:bg-pink-50'
                    }`}
                   >
                     {topic}
                   </button>
                ))}
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <motion.div
                key={`research-msg-${msg.id}-${idx}`}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                {msg.role === 'user' ? (
                  <div className="group relative max-w-[85%] sm:max-w-2xl flex flex-col items-end gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex flex-col items-end">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest leading-none mb-1">
                          {firebaseUser?.displayName || 'User'}
                        </span>
                        <span className="text-[9px] font-medium text-slate-400">
                           {new Date(msg.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div className="w-8 h-8 rounded-xl overflow-hidden border border-pink-100 shadow-sm">
                        {firebaseUser?.photoURL ? (
                          <img src={firebaseUser.photoURL} alt="User" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full bg-pink-100 flex items-center justify-center text-[10px] font-bold text-pink-600">
                             {firebaseUser?.displayName?.charAt(0) || 'U'}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className={`p-5 rounded-3xl rounded-tr-none chat-bubble border ${
                      isGlass
                        ? 'glass-surface'
                        : isDark ? 'bg-[#0c0e14] border-slate-800 shadow-md' : 'bg-white border-pink-100 shadow-sm'
                    }`}>
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-3 mb-3 justify-end">
                          {msg.attachments.filter((a: any) => a.type === 'image').map((img: any, imgIdx: number) => (
                            <div 
                              key={`research-img-${msg.id}-${img.id || imgIdx}-${imgIdx}`} 
                              className="relative rounded-2xl overflow-hidden border border-pink-200/40 bg-pink-500/10 group shadow-sm hover:shadow-md transition-all cursor-pointer max-w-[280px]"
                              onClick={() => {
                                if (img.previewUrl && onPreviewImage) onPreviewImage(img.previewUrl);
                              }}
                              title="Click to view full screen"
                            >
                              <img 
                                src={img.previewUrl} 
                                alt={img.name || "Sent Image"} 
                                className="max-h-60 max-w-full rounded-2xl object-contain hover:scale-[1.01] transition-transform duration-300"
                              />
                            </div>
                          ))}
                          {msg.attachments.filter((a: any) => a.type !== 'image').map((file: any, fileIdx: number) => (
                            <div key={`research-file-${msg.id}-${file.id || fileIdx}-${fileIdx}`} className={`flex items-center gap-2.5 border px-3.5 py-2.5 rounded-xl text-xs font-semibold shadow-sm max-w-[220px] ${isDark ? 'bg-pink-500/10 border-pink-500/20 text-pink-300' : 'bg-pink-50 border-pink-100 text-pink-700'}`}>
                              <FileText className="w-5 h-5 text-pink-500 shrink-0" />
                              <div className="flex flex-col gap-0.5 min-w-0">
                                <span className="truncate block font-bold leading-tight">{file.name || 'document'}</span>
                                <span className="text-[9px] font-mono opacity-55 uppercase font-bold leading-none">{file.mimeType?.split('/')[1]?.toUpperCase() || 'FILE'}</span>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                      <p className={`text-[15px] font-medium leading-relaxed ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>
                        {extractPromptMetadata(msg.content || '').cleanText || (msg.attachments?.length ? 'Analyze attached file' : msg.content)}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="w-full max-w-5xl space-y-4">
                    <div className="flex items-center gap-3 mb-1">
                      <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-pink-500 to-rose-500 flex items-center justify-center text-white shadow-lg shadow-pink-500/20">
                        <FlaskConical className="w-4 h-4" />
                      </div>
                      <span className={`text-[10px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {new Date(msg.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div className="relative group">
                      <div className={`rounded-[32px] p-6 sm:p-8 border overflow-hidden chat-bubble relative transition-all ${
                        isGlass
                          ? `glass-surface ${msg.isStreaming ? 'glass-responding-glow' : ''}`
                          : isDark ? 'bg-[#0c0e14] border-slate-800 shadow-xl' : 'bg-white border-pink-100/60 shadow-[0_20px_60px_rgba(219,39,119,0.06)]'
                      }`}>
                        {/* Gradient Glow */}
                        <div className="absolute top-0 right-0 w-64 h-64 bg-pink-500/10 rounded-full blur-3xl -mr-32 -mt-32 pointer-events-none" />
                        
                        {msg.isLocked ? (
                          <div className="flex flex-col items-center text-center gap-6 py-4 px-2 max-w-md mx-auto relative z-10">
                            <div className="w-14 h-14 rounded-2xl bg-amber-500/15 text-amber-500 border border-amber-500/25 flex items-center justify-center">
                              <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth="2.5">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 10.5V6.75a4.5 4.5 0 10-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 002.25-2.25v-6.75a2.25 2.25 0 00-2.25-2.25H6.75a2.25 2.25 0 00-2.25 2.25v6.75a2.25 2.25 0 002.25 2.25z" />
                              </svg>
                            </div>
                            <div className="space-y-2">
                              <p className={`text-[17px] font-semibold leading-relaxed ${isDark ? 'text-white' : 'text-slate-800'}`}>
                                {msg.content}
                              </p>
                              <p className={`text-sm font-medium ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                                Sign in to unlock professional research, web grounding, and advanced paper summarizations.
                              </p>
                            </div>
                            <button
                              onClick={onLogin}
                              className="px-8 py-3.5 glass-btn-primary text-sm font-bold rounded-2xl transition-all duration-300 uppercase tracking-wider cursor-pointer"
                            >
                              Sign In
                            </button>
                          </div>
                        ) : (
                          <div className="prose prose-slate dark:prose-invert max-w-none relative z-10">
                            <div className={`leading-relaxed font-medium ${isDark ? 'text-slate-100' : 'text-slate-700'}`}>
                              {msg.isThinking ? (
                                <SmartThinkingPlaceholder 
                                  mode="research" 
                                  userPrompt={idx > 0 ? messages[idx - 1]?.content : ''} 
                                  theme={theme} 
                                  uiStyle={uiStyle}
                                />
                              ) : (
                                <div className="space-y-4">
                                  {msg.interactiveUIState === 'generating' && (
                                    <InteractiveGenerationPlaceholder
                                      theme={theme}
                                      uiStyle={uiStyle}
                                      topic={msg.interactiveOpportunityTopic}
                                    />
                                  )}
                                  {(msg.interactiveUIState === 'ready' || msg.interactiveUI) && (
                                    <InteractiveLiveRenderer
                                      spec={msg.interactiveUI}
                                      theme={theme}
                                      uiStyle={uiStyle}
                                    />
                                  )}
                                  {msg.content && (
                                    <RichMarkdownRenderer
                                      content={msg.content}
                                      theme={theme}
                                      isStreaming={msg.isStreaming || false}
                                    />
                                  )}
                                  {msg.interactiveUIState === 'suggestion' && !msg.isStreaming && (
                                    <InteractiveSuggestionCard
                                      theme={theme}
                                      uiStyle={uiStyle}
                                      topic={msg.interactiveOpportunityTopic}
                                      onAccept={() =>
                                        onAcceptInteractiveSuggestion?.(
                                          msg.interactiveOpportunityTopic,
                                          idx > 0 ? messages[idx - 1]?.content : '',
                                          msg.id
                                        )
                                      }
                                      onDecline={() => onDeclineInteractiveSuggestion?.(msg.id)}
                                    />
                                  )}
                                </div>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Sources Section */}
                        {!msg.isThinking && !msg.isLocked && msg.groundingLinks && msg.groundingLinks.length > 0 && (
                          <div className={`mt-8 pt-6 border-t ${isDark ? 'border-white/10' : 'border-pink-100'}`}>
                            <div className="flex items-center justify-between mb-4">
                              <h4 className="text-[11px] font-bold text-pink-500 uppercase tracking-[0.2em]">Sources</h4>
                              <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${isDark ? 'bg-white/10 text-slate-300' : 'bg-slate-100 text-slate-600'}`}>{msg.groundingLinks.length} results</span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                              {msg.groundingLinks.map((source: any, sIdx: number) => (
                                <a 
                                  key={`source-${msg.id}-${sIdx}`} 
                                  href={source.uri}
                                  target="_blank"
                                  rel="noreferrer"
                                  className={`flex items-center gap-3 p-3 rounded-2xl border transition-colors cursor-pointer group/source ${
                                    isGlass
                                      ? 'glass-card glass-btn-grey'
                                      : isDark ? 'bg-[#080a0f] border-white/10 hover:bg-white/5' : 'bg-pink-50/40 border-pink-100 hover:bg-pink-50'
                                  }`}
                                >
                                  <div className={`w-8 h-8 rounded-lg border flex items-center justify-center text-[10px] font-bold shadow-sm ${isDark ? 'bg-[#0d0f15] border-white/10 text-pink-400' : 'bg-white border-pink-100 text-pink-600'}`}>
                                    {getSourceIcon(source.title)}
                                  </div>
                                  <div className="min-w-0 flex-1">
                                    <h5 className={`text-[11px] font-bold truncate ${isDark ? 'text-slate-100' : 'text-slate-800'}`}>{source.title}</h5>
                                    <p className="text-[9px] text-slate-400 font-medium truncate">{getDomain(source.uri)}</p>
                                  </div>
                                  <ExternalLink className="w-3 h-3 text-slate-400 ml-auto group-hover/source:text-pink-400 transition-colors shrink-0" />
                                </a>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>

                      {/* Quick Action Buttons */}
                      {!msg.isThinking && !msg.isLocked && (
                        <div className="px-4 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                          <ResponseActionRow
                            msg={msg}
                            idx={idx}
                            theme={theme}
                            uiStyle={uiStyle}
                            activeSpeechId={activeSpeechId}
                            onReadAloud={onReadAloud}
                            onRegenerate={onRegenerate}
                            onOpenSources={onOpenSources}
                          />
                        </div>
                      )}

                      {!msg.isLocked && msg.generatedDocument && (
                        <div className="mt-4 px-2">
                          <DocumentCard
                            doc={msg.generatedDocument}
                            theme={theme}
                            uiStyle={uiStyle}
                            onPreview={(doc) => setPreviewDoc(doc)}
                          />
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </motion.div>
            ))
          )}
          {isGenerating && messages[messages.length - 1]?.role !== 'model' && (
             <div className="flex flex-col items-start space-y-4 glass-enter-smooth">
                  <div className="flex items-center gap-3 mb-1">
                      <div className="w-8 h-8 rounded-lg bg-pink-500/15 flex items-center justify-center text-pink-500">
                        <FlaskConical className="w-4 h-4" />
                      </div>
                      <span className="text-xs font-bold text-pink-500 uppercase tracking-widest">RESEARCH</span>
                    </div>
                    <div className={`w-full rounded-[32px] p-8 border ${isGlass ? 'glass-surface glass-shimmer glass-thinking-pill' : isDark ? 'bg-[#0c0e14] border-slate-800' : 'bg-white border-pink-100'}`}>
                       <div className="flex flex-col items-center py-12 gap-4">
                            <div className="w-12 h-12 border-4 border-pink-500/20 border-t-pink-500 rounded-full animate-spin" />
                            <p className="text-xs font-bold text-pink-500 uppercase tracking-widest">Analyzing information...</p>
                        </div>
                    </div>
             </div>
          )}
        </div>
      </div>

      {/* Fixed Bottom Input Area */}
      <div className="p-4 sm:p-6 pb-8">
        <div className="max-w-4xl mx-auto space-y-4">
          <div
            {...(isGlass ? composerGlow.wrapperProps : {})}
            className="relative group search-glow-wrapper rounded-3xl"
          >
            {isGlass && <div className="search-glow-backdrop" />}
            {/* Input Background with Dropdown */}
            <div className={`relative z-10 rounded-[28px] border flex flex-col p-1.5 transition-all search-glow-surface ${
              isGlass
                ? 'glass-surface'
                : isDark ? 'bg-[#080a0f] border-slate-800 shadow-xl' : 'bg-white border-pink-100 shadow-lg'
            }`}>
              
              {/* Attachment Preview Chips */}
              {attachments && attachments.length > 0 && (
                <div className={`flex flex-wrap gap-3 px-4 py-3 border-b mb-3 animate-in fade-in slide-in-from-bottom-2 duration-300 ${
                  isDark ? 'border-white/10' : 'border-pink-200/60'
                }`}>
                  <AnimatePresence>
                    {attachments.map((att, attIdx) => {
                      if (att.type === 'image') {
                        return (
                          <motion.div
                            key={`research-att-img-${att.id || attIdx}-${attIdx}`}
                            initial={{ opacity: 0, scale: 0.9, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 5 }}
                            transition={{ type: "spring", stiffness: 350, damping: 25 }}
                            className={`relative group w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border shadow-sm hover:shadow-md overflow-hidden shrink-0 ${
                              isGlass
                                ? (isDark ? 'border-white/15 bg-black/50' : 'border-white bg-white/80')
                                : (isDark ? 'border-slate-800 bg-[#0d0f15]' : 'border-pink-100 bg-pink-50/30')
                            }`}
                          >
                            <img
                              src={att.previewUrl}
                              alt="Upload preview"
                              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-black/10 group-hover:bg-black/25 transition-colors pointer-events-none" />
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveAttachment && onRemoveAttachment(att.id);
                              }}
                              className="absolute top-1.5 right-1.5 p-1.5 bg-black/60 hover:bg-rose-600 hover:scale-110 text-white rounded-full transition-all shadow-md cursor-pointer z-20"
                              title="Remove image"
                            >
                              <X className="w-3 h-3 stroke-[2.5]" />
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveAttachment && onRemoveAttachment(att.id);
                                onAttach && onAttach();
                              }}
                              className="absolute bottom-1.5 right-1.5 p-1.5 bg-black/60 hover:bg-pink-600 hover:scale-110 text-white rounded-full transition-all shadow-md opacity-0 group-hover:opacity-100 cursor-pointer z-20"
                              title="Replace image"
                            >
                              <RefreshCw className="w-2.5 h-2.5" />
                            </button>
                          </motion.div>
                        );
                      } else {
                        return (
                          <motion.div
                            key={`research-att-file-${att.id || attIdx}-${attIdx}`}
                            initial={{ opacity: 0, scale: 0.9, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 5 }}
                            className={`flex items-center gap-2.5 border px-4 py-2 rounded-2xl shadow-sm transition-all duration-200 ${
                              isGlass
                                ? 'glass-btn-grey'
                                : (isDark ? 'bg-[#0d0f15] border-slate-800 text-pink-300' : 'bg-pink-50/80 border-pink-100 text-pink-800')
                            }`}
                          >
                            <div className="p-2 rounded-xl bg-pink-500/15 text-pink-500">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div className="flex flex-col gap-0.5">
                              <span className={`text-[13px] font-sans font-bold max-w-[130px] truncate leading-tight ${isDark ? 'text-slate-100' : 'text-pink-800'}`}>
                                {att.name || 'document'}
                              </span>
                              <span className="text-[10px] font-mono tracking-wider uppercase opacity-55 font-bold leading-none">
                                {att.mimeType?.split('/')[1]?.toUpperCase() || 'FILE'}
                              </span>
                            </div>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                onRemoveAttachment && onRemoveAttachment(att.id);
                              }}
                              className={`transition-colors p-1 rounded-lg shrink-0 cursor-pointer ${isDark ? 'text-slate-400 hover:text-rose-400 hover:bg-white/10' : 'text-pink-500 hover:text-rose-600 hover:bg-pink-100/60'}`}
                            >
                              <X className="w-4 h-4 stroke-[2]" />
                            </button>
                          </motion.div>
                        );
                      }
                    })}
                  </AnimatePresence>
                </div>
              )}

              <div className="flex items-center w-full">
                {/* Research Depth Toggle */}
                <div className={`hidden sm:flex items-center gap-2 pl-4 pr-3 border-r py-2 ${isDark ? 'border-white/10' : 'border-slate-200/70'}`}>
                   <div className={`p-2 rounded-xl ${isDark ? 'bg-pink-500/15 text-pink-400' : 'bg-pink-50 text-pink-600'}`}>
                      <Scale className="w-4 h-4" />
                   </div>
                   <div className="flex flex-col">
                      <span className="text-[9px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Research Depth</span>
                      <select 
                        value={researchDepth}
                        onChange={(e) => setResearchDepth(e.target.value as any)}
                        className={`text-xs font-bold bg-transparent border-none outline-none cursor-pointer appearance-none pr-4 ${isDark ? 'text-slate-100' : 'text-slate-800'}`}
                      >
                        <option value="Quick" className={isDark ? 'bg-[#080a0f] text-white' : 'bg-white text-slate-900'}>Quick</option>
                        <option value="Balanced" className={isDark ? 'bg-[#080a0f] text-white' : 'bg-white text-slate-900'}>Balanced</option>
                        <option value="Deep" className={isDark ? 'bg-[#080a0f] text-white' : 'bg-white text-slate-900'}>Deep</option>
                      </select>
                   </div>
                </div>

                <input 
                  type="text" 
                  value={inputValue}
                  onChange={(e) => {
                    onInputChange(e.target.value);
                    composerGlow.triggerTypingGlow(e.currentTarget, e.target.value.length);
                  }}
                  onFocus={composerGlow.inputProps.onFocus}
                  onBlur={composerGlow.inputProps.onBlur}
                  onKeyUp={composerGlow.inputProps.onKeyUp}
                  onClick={composerGlow.inputProps.onClick}
                  onKeyDown={(e) => e.key === 'Enter' && handleSend()}
                  placeholder="Ask anything for deep research..."
                  className={`flex-1 bg-transparent border-none outline-none px-4 sm:px-6 py-4 text-base font-medium ${isDark ? 'text-white placeholder-slate-400' : 'text-slate-800 placeholder-slate-500'}`}
                />
                
                <div className="flex items-center gap-2 pr-2">
                  <button 
                    onClick={() => onAttach && onAttach()}
                    className={`p-3 rounded-2xl transition-all cursor-pointer ${isGlass ? 'glass-btn-grey' : 'text-slate-400 hover:text-pink-500 hover:bg-pink-50'}`}
                  >
                    <Paperclip className="w-5 h-5" />
                  </button>
                
                <AnimatePresence>
                  {(inputValue.trim() || attachments.length > 0 || isGenerating) && (
                    <motion.button 
                      key="research-send-btn"
                      initial={{ scale: 0.5, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      exit={{ scale: 0.5, opacity: 0 }}
                      onClick={handleSend}
                      disabled={isGenerating}
                      className="p-3.5 glass-btn-primary rounded-[20px] transition-all active:scale-90 disabled:opacity-50 cursor-pointer"
                    >
                      <Send className="w-5 h-5 fill-current" />
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
          
        <div className="flex justify-center flex-col items-center gap-3">
             <div className={`flex items-center gap-4 text-[10px] font-bold uppercase tracking-[0.2em] ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                <span className="flex items-center gap-1.5"><Globe className="w-3 h-3" /> Real-time search</span>
                <span className="w-1 h-1 rounded-full bg-slate-400/50" />
                <span className="flex items-center gap-1.5"><ArrowRight className="w-3 h-3" /> Multi-source verification</span>
             </div>
             <div className="text-center">
               <span className="text-[10px] font-bold text-slate-400 tracking-tight">
                 B BOX AI can make mistakes. Double-check important information.
               </span>
             </div>
          </div>
        </div>
      </div>
      <DocumentPreviewModal doc={previewDoc} isOpen={!!previewDoc} onClose={() => setPreviewDoc(null)} theme={theme} uiStyle={uiStyle} />
    </div>
  );
});

export default ResearchAssistant;
