
import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { 
  Feather, 
  Menu, 
  Plus, 
  Globe, 
  Copy, 
  RefreshCw, 
  Maximize2, 
  Search, 
  Paperclip,
  Check,
  ChevronDown,
  Sparkles,
  Book,
  FileText,
  Quote,
  Mail,
  MessageSquare,
  Scroll,
  PenTool,
  History,
  Palette,
  X
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { ChatSession } from '../types';
import SmartThinkingPlaceholder from './SmartThinkingPlaceholder';
import TypingEffect from './TypingEffect';
import RichMarkdownRenderer from './chat/RichMarkdownRenderer';
import { ResponseActionRow } from './ResponseActionRow';
import { DocumentCard } from './DocumentCard';
import { DocumentPreviewModal } from './DocumentPreviewModal';
import { GeneratedDocumentData } from '../types';
import { useTypingGlow } from '../utils/useTypingGlow';
import { extractPromptMetadata } from '../services/geminiService';

interface CreativeWritingAssistantProps {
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
}

const CreativeWritingAssistant: React.FC<CreativeWritingAssistantProps> = React.memo(({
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
  onPreviewImage
}) => {
  const [writingStyle, setWritingStyle] = useState('Balanced');
  const [previewDoc, setPreviewDoc] = useState<GeneratedDocumentData | null>(null);
  const chatContainerRef = useRef<HTMLDivElement>(null);
  const composerGlow = useTypingGlow();
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  useEffect(() => {
    if (chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [messages, isGenerating]);

  const handleSend = useCallback(() => {
    if ((!inputValue.trim() && attachments.length === 0) || isGenerating) return;
    onSendMessage(`[STYLE:${writingStyle}] ${inputValue}`);
  }, [inputValue, attachments.length, isGenerating, writingStyle, onSendMessage]);

  const SHORTCUTS = useMemo(() => [
    { label: 'Short Story', icon: <Book className="w-3.5 h-3.5" />, prompt: 'Write a short story about ' },
    { label: 'Blog Post', icon: <FileText className="w-3.5 h-3.5" />, prompt: 'Write a blog post about ' },
    { label: 'Poem', icon: <Feather className="w-3.5 h-3.5" />, prompt: 'Write a poem about ' },
    { label: 'Quote', icon: <Quote className="w-3.5 h-3.5" />, prompt: 'Generate a creative quote about ' },
    { label: 'Email', icon: <Mail className="w-3.5 h-3.5" />, prompt: 'Draft a professional email regarding ' },
    { label: 'Dialogue', icon: <MessageSquare className="w-3.5 h-3.5" />, prompt: 'Write a creative dialogue about ' },
    { label: 'Script', icon: <Scroll className="w-3.5 h-3.5" />, prompt: 'Write a cinematic script scene for ' },
    { label: 'Essay', icon: <FileText className="w-3.5 h-3.5" />, prompt: 'Write a creative essay on ' },
    { label: 'Custom', icon: <Sparkles className="w-3.5 h-3.5" />, prompt: '' }
  ], []);

  return (
    <div className={`flex-1 flex flex-col h-full overflow-hidden font-sans border-none no-scrollbar relative z-10 ${
      isGlass
        ? 'bg-transparent text-slate-900 dark:text-slate-100'
        : isDark ? 'bg-[#08090d] text-slate-100' : 'bg-[#f8fff9] text-slate-900'
    }`}>
      {/* Top Header */}
      <header className={`flex items-center justify-between px-4 sm:px-6 py-4 border-b sticky top-0 z-[60] ${
        isGlass
          ? 'glass-surface border-white/60 dark:border-white/10'
          : isDark ? 'bg-[#080a0f]/95 border-slate-800 backdrop-blur-md' : 'bg-white/85 border-green-100 backdrop-blur-md'
      }`}>
        <div className="flex items-center gap-3 sm:gap-4">
          <button 
            onClick={onOpenMenu}
            className={`p-2.5 rounded-xl transition-all active:scale-95 cursor-pointer ${
              isGlass
                ? 'glass-btn-grey text-emerald-600 dark:text-emerald-400'
                : isDark ? 'bg-[#0e1118] border border-slate-800 text-emerald-400 hover:bg-slate-800' : 'bg-green-50 border border-green-100/50 text-green-600 hover:bg-green-100 shadow-sm'
            }`}
          >
            <Menu className="w-5 h-5" />
          </button>
          <div className="flex items-center gap-3">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center shadow-sm border ${
              isDark ? 'bg-emerald-500/15 border-emerald-400/25 text-emerald-400' : 'bg-emerald-50/90 border-emerald-200/70 text-emerald-600'
            }`}>
               <Feather className="w-5 h-5" />
            </div>
            <div>
               <h1 className={`text-lg font-medium leading-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                 <TypingEffect text="Creative Writing" />
               </h1>
               <p className={`text-[10px] font-medium tracking-wide uppercase ${isDark ? 'text-emerald-400/80' : 'text-emerald-600/80'}`}>Write better. Create more. Express freely.</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className={`hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-full text-[11px] font-bold border ${
            isGlass
              ? 'glass-btn-grey'
              : isDark ? 'bg-[#0c0e14] border-slate-800 text-slate-300' : 'bg-white border-green-100 text-slate-600 shadow-sm'
          }`}>
            <Globe className="w-3.5 h-3.5 text-slate-400" />
            Web Enabled
            <div className="w-1.5 h-1.5 rounded-full bg-emerald-500 shadow-[0_0_8px_rgba(34,197,94,0.5)]" />
          </div>
          <button 
            onClick={onNewChat}
            className={`flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-bold transition-all active:scale-95 cursor-pointer ${
              isGlass
                ? 'glass-btn-grey text-emerald-600 dark:text-emerald-400'
                : isDark ? 'bg-[#0c0e14] border border-slate-800 text-emerald-400 hover:bg-slate-800' : 'bg-white border border-green-200 text-green-600 shadow-sm hover:bg-green-50'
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
                className={`w-20 h-20 rounded-full flex items-center justify-center border shadow-lg ${
                  isGlass
                    ? 'glass-surface text-emerald-500 dark:text-emerald-400'
                    : 'bg-green-50 text-green-500 border-green-100 shadow-inner'
                }`}
              >
                <Feather className="w-10 h-10" />
              </motion.div>
              <div className="space-y-2">
                <h2 className={`text-2xl sm:text-3xl font-bold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
                  <TypingEffect text="Ready to create magic?" />
                </h2>
                <motion.p 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: 0.8, duration: 0.8 }}
                  className={`font-medium max-w-sm mx-auto leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}
                >
                  Start writing stories, poems, or scripts. I'm here to help you craft beautiful narratives and creative content.
                </motion.p>
              </div>
            </div>
          ) : (
            messages.map((msg, idx) => (
              <motion.div
                key={`creative-msg-${msg.id}-${idx}`}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[85%] sm:max-w-2xl flex flex-col items-end gap-2">
                    <div className="flex items-center gap-3">
                      <div className="flex flex-col items-end">
                        <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest leading-none mb-1">
                          {firebaseUser?.displayName || 'User'}
                        </span>
                        <span className="text-[9px] font-medium text-slate-400">
                           {new Date(msg.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </span>
                      </div>
                      <div className="w-8 h-8 rounded-full overflow-hidden border border-green-100 shadow-sm">
                        {firebaseUser?.photoURL ? (
                          <img src={firebaseUser.photoURL} alt="User" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full bg-green-100 flex items-center justify-center text-[10px] font-bold text-green-600">
                             {firebaseUser?.displayName?.charAt(0) || 'U'}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className={`p-5 rounded-3xl rounded-tr-none chat-bubble border ${
                      isGlass
                        ? 'glass-surface'
                        : isDark ? 'bg-[#0c0e14] border-slate-800 shadow-md' : 'bg-[#f0fdf4] border-green-100 shadow-sm'
                    }`}>
                      {msg.attachments && msg.attachments.length > 0 && (
                        <div className="flex flex-wrap gap-3 mb-3 justify-end">
                          {msg.attachments.filter((a: any) => a.type === 'image').map((img: any, imgIdx: number) => (
                            <div 
                              key={`creative-img-${msg.id}-${img.id || imgIdx}-${imgIdx}`} 
                              className="relative rounded-2xl overflow-hidden border border-emerald-500/20 bg-emerald-500/10 group shadow-sm hover:shadow-md transition-all cursor-pointer max-w-[280px]"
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
                            <div key={`creative-file-${msg.id}-${file.id || fileIdx}-${fileIdx}`} className={`flex items-center gap-2.5 border px-3.5 py-2.5 rounded-xl text-xs font-semibold shadow-sm max-w-[220px] ${isDark ? 'bg-emerald-500/10 border-emerald-500/20 text-emerald-300' : 'bg-green-50 border-green-100 text-green-700'}`}>
                              <FileText className="w-5 h-5 text-emerald-500 shrink-0" />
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
                    <div className="flex items-center gap-3 mb-1 ml-4">
                      <div className={`w-8 h-8 rounded-full flex items-center justify-center shadow-sm ${isDark ? 'bg-emerald-500/20 text-emerald-400' : 'bg-emerald-100 text-emerald-600'}`}>
                        <Feather className="w-4 h-4" />
                      </div>
                      <span className={`text-[10px] font-bold ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {new Date(msg.timestamp || Date.now()).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>

                    <div className="relative group">
                      <div className={`rounded-[32px] p-6 sm:p-10 border relative overflow-hidden transition-all chat-bubble ${
                        isGlass
                          ? `glass-surface ${msg.isStreaming ? 'glass-responding-glow' : ''}`
                          : isDark ? 'bg-[#0c0e14] border-slate-800 shadow-xl' : 'bg-white border-green-100/60 shadow-[0_20px_50px_rgba(34,197,94,0.04)]'
                      }`}>
                        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none" />
                        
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
                                Sign in to unlock standard narratives and premium stories.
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
                          <div className={`relative z-10 leading-loose text-lg font-medium ${isDark ? 'text-slate-100' : 'text-slate-700'}`}>
                             {msg.isThinking ? (
                               <SmartThinkingPlaceholder 
                                 mode="creative" 
                                 userPrompt={idx > 0 ? messages[idx - 1]?.content : ''} 
                                 theme={theme} 
                                 uiStyle={uiStyle}
                               />
                             ) : (
                               <RichMarkdownRenderer
                                 content={msg.content}
                                 theme={theme}
                                 isStreaming={msg.isStreaming || false}
                               />
                             )}
                          </div>
                        )}
                      </div>

                      {/* Action Buttons */}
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
             <div className="w-full max-w-5xl space-y-4 glass-enter-smooth">
                <div className="flex items-center gap-3 mb-1 ml-4 animate-pulse">
                    <div className="w-8 h-8 rounded-full bg-emerald-500/15 flex items-center justify-center text-emerald-500">
                      <Feather className="w-4 h-4" />
                    </div>
                </div>
                <div className={`rounded-[32px] p-12 border ${isGlass ? 'glass-surface glass-shimmer glass-thinking-pill' : isDark ? 'bg-[#0c0e14] border-slate-800' : 'bg-white border-green-50 shadow-sm'}`}>
                   <div className="flex flex-col items-center gap-4">
                      <div className="w-32 h-2 bg-emerald-500/15 rounded-full overflow-hidden">
                         <motion.div 
                           className="h-full bg-emerald-500"
                           animate={{ x: [-128, 128] }}
                           transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                         />
                      </div>
                      <p className="text-[10px] font-bold text-emerald-500 uppercase tracking-widest">Crafting magic...</p>
                   </div>
                </div>
             </div>
          )}
        </div>
      </div>

      {/* Fixed Bottom Area */}
      <div className="p-4 sm:p-6 pb-8">
        <div className="max-w-4xl mx-auto space-y-5">
          <div
            {...(isGlass ? composerGlow.wrapperProps : {})}
            className="relative group search-glow-wrapper rounded-3xl"
          >
            {isGlass && <div className="search-glow-backdrop" />}
            {/* Input Background */}
            <div className={`relative z-10 rounded-[32px] border flex flex-col p-2 transition-all search-glow-surface ${
              isGlass
                ? 'glass-surface'
                : isDark ? 'bg-[#080a0f] border-slate-800 shadow-xl' : 'bg-white border-green-100 shadow-lg'
            }`}>
              
              {/* Attachment Preview Chips */}
              {attachments && attachments.length > 0 && (
                <div className={`flex flex-wrap gap-3 px-4 py-3 border-b mb-3 animate-in fade-in slide-in-from-bottom-2 duration-300 ${
                  isDark ? 'border-white/10' : 'border-emerald-200/60'
                }`}>
                  <AnimatePresence>
                    {attachments.map((att, attIdx) => {
                      if (att.type === 'image') {
                        return (
                          <motion.div
                            key={`creative-att-img-${att.id || attIdx}-${attIdx}`}
                            initial={{ opacity: 0, scale: 0.9, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 5 }}
                            transition={{ type: "spring", stiffness: 350, damping: 25 }}
                            className={`relative group w-20 h-20 sm:w-24 sm:h-24 rounded-2xl border shadow-sm hover:shadow-md overflow-hidden shrink-0 ${
                              isGlass
                                ? (isDark ? 'border-white/15 bg-black/50' : 'border-white bg-white/80')
                                : (isDark ? 'border-slate-800 bg-[#0d0f15]' : 'border-green-100 bg-green-50/30')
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
                              className="absolute bottom-1.5 right-1.5 p-1.5 bg-black/60 hover:bg-emerald-600 hover:scale-110 text-white rounded-full transition-all shadow-md opacity-0 group-hover:opacity-100 cursor-pointer z-20"
                              title="Replace image"
                            >
                              <RefreshCw className="w-2.5 h-2.5" />
                            </button>
                          </motion.div>
                        );
                      } else {
                        return (
                          <motion.div
                            key={`creative-att-file-${att.id || attIdx}-${attIdx}`}
                            initial={{ opacity: 0, scale: 0.9, y: 10 }}
                            animate={{ opacity: 1, scale: 1, y: 0 }}
                            exit={{ opacity: 0, scale: 0.9, y: 5 }}
                            className={`flex items-center gap-2.5 border px-4 py-2 rounded-2xl shadow-sm transition-all duration-200 ${
                              isGlass
                                ? 'glass-btn-grey'
                                : (isDark ? 'bg-[#0d0f15] border-slate-800 text-emerald-300' : 'bg-emerald-50/80 border-emerald-100 text-emerald-800')
                            }`}
                          >
                            <div className="p-2 rounded-xl bg-emerald-500/15 text-emerald-500">
                              <FileText className="w-5 h-5" />
                            </div>
                            <div className="flex flex-col gap-0.5">
                              <span className={`text-[13px] font-sans font-bold max-w-[130px] truncate leading-tight ${isDark ? 'text-slate-100' : 'text-emerald-800'}`}>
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
                              className={`transition-colors p-1 rounded-lg shrink-0 cursor-pointer ${isDark ? 'text-slate-400 hover:text-rose-400 hover:bg-white/10' : 'text-emerald-600 hover:text-rose-600 hover:bg-emerald-100/60'}`}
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
                {/* Style Dropdown */}
                <div className={`hidden sm:flex items-center gap-2 pl-4 pr-3 border-r py-2 ${isDark ? 'border-white/10' : 'border-slate-200/70'}`}>
                   <div className="text-emerald-500">
                      <PenTool className="w-4 h-4" />
                   </div>
                   <div className="flex flex-col min-w-[100px]">
                      <span className="text-[8px] font-bold text-slate-400 uppercase tracking-widest leading-none mb-1">Writing Style</span>
                      <div className="relative">
                        <select 
                          value={writingStyle}
                          onChange={(e) => setWritingStyle(e.target.value)}
                          className={`text-xs font-bold bg-transparent border-none outline-none cursor-pointer appearance-none pr-6 w-full ${isDark ? 'text-slate-100' : 'text-slate-800'}`}
                        >
                          <option value="Simple" className={isDark ? 'bg-[#080a0f] text-white' : 'bg-white text-slate-900'}>Simple</option>
                          <option value="Balanced" className={isDark ? 'bg-[#080a0f] text-white' : 'bg-white text-slate-900'}>Balanced</option>
                          <option value="Professional" className={isDark ? 'bg-[#080a0f] text-white' : 'bg-white text-slate-900'}>Professional</option>
                          <option value="Emotional" className={isDark ? 'bg-[#080a0f] text-white' : 'bg-white text-slate-900'}>Emotional</option>
                          <option value="Cinematic" className={isDark ? 'bg-[#080a0f] text-white' : 'bg-white text-slate-900'}>Cinematic</option>
                        </select>
                        <ChevronDown className="absolute right-0 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-400 pointer-events-none" />
                      </div>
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
                  placeholder="Describe what you want to write..."
                  className={`flex-1 bg-transparent border-none outline-none px-4 sm:px-6 py-4 text-base font-medium ${isDark ? 'text-white placeholder-slate-400' : 'text-slate-800 placeholder-slate-500'}`}
                />
                
                <div className="flex items-center gap-2 pr-2">
                  <button 
                    onClick={() => onAttach && onAttach()}
                    className={`p-3 rounded-2xl transition-all cursor-pointer ${isGlass ? 'glass-btn-grey' : 'text-slate-400 hover:text-green-500 hover:bg-green-50'}`}
                  >
                    <Paperclip className="w-5 h-5" />
                  </button>
                
                <AnimatePresence>
                  {(inputValue.trim() || attachments.length > 0 || isGenerating) && (
                    <motion.button 
                      key="creative-write-btn"
                      initial={{ scale: 0.5, opacity: 0, x: 20 }}
                      animate={{ scale: 1, opacity: 1, x: 0 }}
                      exit={{ scale: 0.5, opacity: 0, x: 20 }}
                      onClick={handleSend}
                      disabled={isGenerating}
                      className="flex items-center gap-3 pl-4 pr-6 py-3.5 glass-btn-primary rounded-2xl transition-all active:scale-90 disabled:opacity-50 cursor-pointer"
                    >
                      <Feather className="w-4 h-4" />
                      <span className="text-sm font-bold">Write</span>
                    </motion.button>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>
          
        {/* Bottom Shortcuts */}
          <div className="flex flex-wrap items-center justify-center gap-2">
            {SHORTCUTS.map((sc, scIdx) => (
              <button
                key={`shortcut-${sc.label}-${scIdx}`}
                onClick={() => onInputChange(sc.prompt)}
                className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[11px] font-bold transition-all active:scale-95 group cursor-pointer border ${
                  isGlass
                    ? 'glass-btn-grey'
                    : isDark ? 'bg-[#0c0e14] border-slate-800 text-slate-300 hover:text-white' : 'bg-white border-green-50 text-slate-600 shadow-sm hover:border-green-200 hover:text-green-600'
                }`}
              >
                <div className="text-emerald-500 group-hover:scale-110 transition-transform">
                  {sc.icon}
                </div>
                {sc.label}
              </button>
            ))}
          </div>

          {/* Global Disclaimer */}
          <div className="w-full text-center mt-2">
            <span className="text-[10px] font-bold text-slate-400 tracking-tight">
              B BOX AI can make mistakes. Double-check important information.
            </span>
          </div>
        </div>
      </div>
      <DocumentPreviewModal doc={previewDoc} isOpen={!!previewDoc} onClose={() => setPreviewDoc(null)} theme={theme} uiStyle={uiStyle} />
    </div>
  );
});

export default CreativeWritingAssistant;
