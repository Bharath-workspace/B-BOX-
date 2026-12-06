
import React, { useState, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { MoreHorizontal, Plus, Search, X, Settings, LogOut, MessageSquare, Trash2, Home, Code, PenTool, Database, ChevronDown, Images, Video, Sparkles } from 'lucide-react';
import Logo from './Logo';
import { User, ChatSession, SkillMode } from '../types';
import { useTypingGlow } from '../utils/useTypingGlow';

interface SidebarSessionRowProps {
  session: ChatSession;
  isActive: boolean;
  isRefreshing: boolean;
  theme: 'light' | 'dark';
  hasRegenerate: boolean;
  onSelect: (id: string) => void;
  onRefreshTitle: (id: string) => Promise<void>;
  onRequestDelete: (session: ChatSession) => void;
}

const SidebarSessionRow = React.memo<SidebarSessionRowProps>(({
  session,
  isActive,
  isRefreshing,
  theme,
  hasRegenerate,
  onSelect,
  onRefreshTitle,
  onRequestDelete,
}) => {
  const handleSelectClick = useCallback(() => {
    onSelect(session.id);
  }, [onSelect, session.id]);

  const handleRefreshClick = useCallback(async (e: React.MouseEvent) => {
    e.stopPropagation();
    await onRefreshTitle(session.id);
  }, [onRefreshTitle, session.id]);

  const handleDeleteClick = useCallback((e: React.MouseEvent) => {
    e.stopPropagation();
    onRequestDelete(session);
  }, [onRequestDelete, session]);

  return (
    <div className="group relative w-full px-1 flex items-center h-10">
      <button
        onClick={handleSelectClick}
        className={`w-full h-full text-left px-3.5 flex items-center rounded-xl text-[13.5px] truncate transition-all duration-150 pr-16 border cursor-pointer ${
          isActive
            ? theme === 'dark' ? 'bg-blue-500/15 text-blue-400 font-semibold border-blue-500/30 shadow-sm' : 'bg-blue-50/90 text-blue-700 font-semibold border-blue-200/80 shadow-sm'
            : theme === 'dark' ? 'text-slate-400 hover:bg-white/[0.06] hover:text-slate-100 font-medium border-transparent' : 'text-slate-600 hover:bg-white/65 hover:text-slate-900 font-medium border-transparent'
        }`}
      >
        <span className="truncate">{session.title}</span>
      </button>
      <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5 z-10">
        {hasRegenerate && (
          <button
            onClick={handleRefreshClick}
            className={`w-7 h-7 flex items-center justify-center rounded-lg ${
              isRefreshing
                ? 'opacity-100 text-blue-500'
                : 'opacity-0 group-hover:opacity-100 focus:opacity-100'
            } transition-all duration-150 ${
              theme === 'dark' ? 'text-slate-500 hover:text-blue-400 hover:bg-blue-500/10' : 'text-slate-400 hover:text-blue-600 hover:bg-blue-50'
            }`}
            title="Generate conversational title from history"
            aria-label={`Update title for: ${session.title}`}
            disabled={isRefreshing}
          >
            <Sparkles className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin text-blue-500' : ''}`} />
          </button>
        )}
        <button
          onClick={handleDeleteClick}
          className={`w-7 h-7 flex items-center justify-center rounded-lg opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity duration-150 ${
            theme === 'dark' ? 'text-slate-500 hover:text-rose-400 hover:bg-rose-500/10' : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50'
          }`}
          title="Delete chat"
          aria-label={`Delete chat: ${session.title}`}
        >
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
});

interface SidebarProps {
  firebaseUser: any;
  onLogin: () => void;
  isLoggingIn: boolean;
  sessions: ChatSession[];
  isOpen: boolean;
  onClose: () => void;
  onNewChat: () => void;
  activeSessionId: string | null;
  onSelectSession: (id: string) => void;
  onDeleteSession: (id: string) => void;
  onClearAllChats: () => void;
  onLogout: () => void;
  skillMode: SkillMode;
  onSkillModeChange: (mode: SkillMode) => void;
  onOpenSettings: () => void;
  onOpenGallery?: () => void;
  onOpenVideo?: () => void;
  onRegenerateTitle?: (id: string) => Promise<void> | void;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
}

const Sidebar: React.FC<SidebarProps> = React.memo(({ 
  firebaseUser,
  onLogin,
  isLoggingIn,
  sessions, 
  isOpen, 
  onClose, 
  onNewChat,
  activeSessionId,
  onSelectSession,
  onDeleteSession,
  onClearAllChats,
  onLogout,
  skillMode,
  onSkillModeChange,
  onOpenSettings,
  onOpenGallery,
  onOpenVideo,
  onRegenerateTitle,
  theme,
  uiStyle = 'glass'
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [sessionToDelete, setSessionToDelete] = useState<ChatSession | null>(null);
  const [isModuleSelectorOpen, setIsModuleSelectorOpen] = useState(false);
  const [refreshingTitleId, setRefreshingTitleId] = useState<string | null>(null);
  const searchGlow = useTypingGlow();
  const isGlass = uiStyle === 'glass';

  const modules = useMemo(() => [
    { mode: SkillMode.GENERAL, label: 'General Assistant', icon: <Home className="w-4 h-4" /> },
    { mode: SkillMode.CODING, label: 'Code Assistant', icon: <Code className="w-4 h-4" /> },
    { mode: SkillMode.CREATIVE, label: 'Creative Writing', icon: <PenTool className="w-4 h-4" /> },
    { mode: SkillMode.RESEARCH, label: 'Research & Analysis', icon: <Database className="w-4 h-4" /> }
  ], []);

  const activeModule = useMemo(() => modules.find(m => m.mode === skillMode) || modules[0], [modules, skillMode]);
  const otherModules = useMemo(() => modules.filter(m => m.mode !== skillMode), [modules, skillMode]);

  const filteredSessions = useMemo(() => {
    if (!searchQuery.trim()) return sessions;
    return sessions.filter(session => 
      session.title.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [sessions, searchQuery]);

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
  }, []);

  const handleSearchChange = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
    searchGlow.triggerTypingGlow(e.currentTarget, e.target.value.length);
  }, [searchGlow]);

  const handleNewChatClick = useCallback(() => {
    onNewChat();
    onClose();
    setSearchQuery('');
  }, [onNewChat, onClose]);

  const handleGalleryClick = useCallback(() => {
    if (onOpenGallery) onOpenGallery();
    onClose();
  }, [onOpenGallery, onClose]);

  const handleVideoClick = useCallback(() => {
    if (onOpenVideo) onOpenVideo();
    onClose();
  }, [onOpenVideo, onClose]);

  const handleToggleModules = useCallback(() => {
    setIsModuleSelectorOpen(prev => !prev);
  }, []);

  const handleCloseModules = useCallback(() => {
    setIsModuleSelectorOpen(false);
  }, []);

  const handleSelectSessionAndClose = useCallback((id: string) => {
    onSelectSession(id);
    onClose();
  }, [onSelectSession, onClose]);

  const handleRefreshSessionTitle = useCallback(async (id: string) => {
    if (!onRegenerateTitle) return;
    setRefreshingTitleId(id);
    try {
      await onRegenerateTitle(id);
    } finally {
      setRefreshingTitleId(null);
    }
  }, [onRegenerateTitle]);

  const handleConfirmDeleteSession = useCallback(() => {
    if (!sessionToDelete) return;
    const idToDelete = sessionToDelete.id;
    setSessionToDelete(null);
    onDeleteSession(idToDelete);
  }, [sessionToDelete, onDeleteSession]);

  const handleCancelDeleteSession = useCallback(() => {
    setSessionToDelete(null);
  }, []);

  const handleOpenClearConfirm = useCallback(() => {
    setShowClearConfirm(true);
  }, []);

  const handleConfirmClearAll = useCallback(() => {
    onClearAllChats();
    setShowClearConfirm(false);
  }, [onClearAllChats]);

  const handleCancelClearAll = useCallback(() => {
    setShowClearConfirm(false);
  }, []);

  const isSearching = searchQuery.trim().length > 0;

  return (
    <>
      {/* Backdrop overlay when sidebar is open */}
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            key="sidebar-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.3 }}
            className={`fixed inset-0 backdrop-blur-sm z-40 ${theme === 'dark' ? 'bg-black/65' : 'bg-slate-900/20'}`}
            onClick={onClose}
          />
        )}
      </AnimatePresence>

      {/* Sidebar Container - Drawer style */}
      <AnimatePresence>
        {isOpen && (
          <motion.div 
            key="sidebar-drawer"
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "spring", damping: 28, stiffness: 240 }}
            className={`fixed inset-y-0 left-0 z-50 flex flex-col font-sans w-[285px] border-r transition-colors duration-300 ${
              isGlass
                ? 'glass-surface text-slate-800 dark:text-slate-100 rounded-none border-y-0 border-l-0'
                : (theme === 'dark' ? 'bg-[#06080d] border-white/10 text-slate-200 shadow-2xl' : 'bg-white border-slate-200 text-slate-800 shadow-2xl')
            }`}
          >
        {/* Top Section: Logo & Close Button */}
        <motion.div 
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="flex items-center justify-between p-5 w-full"
        >
          <div className="flex items-center gap-3">
             <Logo className="text-xl font-bold" />
          </div>
          
          <button 
            onClick={onClose} 
            className={`transition-all p-2 rounded-xl flex items-center justify-center cursor-pointer ${
              isGlass
                ? 'glass-btn-grey'
                : (theme === 'dark' ? 'text-slate-400 hover:text-white bg-[#0d0f15] border border-white/10' : 'text-slate-500 hover:text-slate-800 bg-slate-100 border border-slate-200')
            }`}
            title="Close Menu"
          >
             <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
               <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
             </svg>
          </button>
        </motion.div>

        {/* Search Box with Typing-Reactive Ambient Glow */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.2 }}
          className="px-4 mb-3 relative"
        >
          <div
            {...(isGlass ? searchGlow.wrapperProps : {})}
            className="relative group search-glow-wrapper rounded-xl"
          >
            {isGlass && <div className="search-glow-backdrop" />}

            <input 
              type="text"
              value={searchQuery}
              onChange={handleSearchChange}
              onFocus={searchGlow.inputProps.onFocus}
              onBlur={searchGlow.inputProps.onBlur}
              onKeyUp={searchGlow.inputProps.onKeyUp}
              onClick={searchGlow.inputProps.onClick}
              placeholder="Search chats..."
              className={`w-full rounded-xl py-2 pl-9 pr-9 text-[13px] font-medium transition-all outline-none search-glow-surface ${
                isGlass
                  ? 'glass-input'
                  : (theme === 'dark' ? 'bg-[#0d0f15] text-slate-100 placeholder-slate-500 border border-white/10' : 'bg-slate-100 text-slate-800 placeholder-slate-400 border border-slate-200')
              }`}
            />
            <div className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-medium">
              <Search className="w-3.5 h-3.5" />
            </div>
            {searchQuery && (
              <button 
                onClick={handleClearSearch}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1 rounded-full hover:bg-slate-200/50 transition-all"
                title="Cancel Search"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </motion.div>

        {/* New Chat Button (Luminous Glass Primary) */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.3 }}
          className="px-4 mb-2.5"
        >
          <button 
            onClick={handleNewChatClick}
            className={`w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-semibold text-[13px] transition-all duration-200 uppercase tracking-widest active:scale-95 cursor-pointer ${
              isGlass ? 'glass-btn-primary shadow-lg' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md'
            }`}
          >
            <Plus className="w-4 h-4 group-hover:rotate-90 transition-transform" />
            <span>New Chat</span>
          </button>
        </motion.div>

        {/* Gallery & Video Studio Menu Entries */}
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.35 }}
          className="px-4 mb-3 space-y-1.5"
        >
          <button 
            onClick={handleGalleryClick}
            className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl font-medium text-[13px] group transition-all duration-200 cursor-pointer ${
              isGlass
                ? `glass-btn-grey ${theme === 'dark' ? 'text-slate-200 hover:text-white' : 'text-slate-700 hover:text-blue-600'}`
                : (theme === 'dark' ? 'bg-[#0d0f15] border border-white/10 text-slate-300 hover:text-white hover:bg-[#141821]' : 'bg-slate-50 border border-slate-200 text-slate-700 hover:text-blue-600 hover:bg-slate-100')
            }`}
          >
            <div className="flex items-center gap-3">
              <Images className="w-4 h-4 text-blue-500 group-hover:scale-110 transition-transform" />
              <span className="font-semibold tracking-tight">Gallery</span>
            </div>
            <span className="text-[10px] font-mono font-bold text-blue-500/90 bg-blue-500/10 px-2 py-0.5 rounded-md uppercase tracking-wider">
              Images
            </span>
          </button>

          <button 
            onClick={handleVideoClick}
            className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl font-medium text-[13px] group transition-all duration-200 cursor-pointer ${
              isGlass
                ? `glass-btn-grey ${theme === 'dark' ? 'text-slate-200 hover:text-white' : 'text-slate-700 hover:text-blue-600'}`
                : (theme === 'dark' ? 'bg-[#0d0f15] border border-white/10 text-slate-300 hover:text-white hover:bg-[#141821]' : 'bg-slate-50 border border-slate-200 text-slate-700 hover:text-blue-600 hover:bg-slate-100')
            }`}
          >
            <div className="flex items-center gap-3">
              <Video className="w-4 h-4 text-blue-500 group-hover:scale-110 transition-transform" />
              <span className="font-semibold tracking-tight">Video</span>
            </div>
            <span className="text-[10px] font-mono font-bold text-blue-500/90 bg-blue-500/10 px-2 py-0.5 rounded-md uppercase tracking-wider">
              Studio
            </span>
          </button>
        </motion.div>

        {/* Minimized Modules Section */}
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ delay: 0.4 }}
          className="px-4 mb-4 relative z-[60]"
        >
          <div className="text-[10px] font-medium text-slate-500 uppercase tracking-[0.2em] mb-2 px-2">Modules</div>
          
          <div className="relative">
            <button
              onClick={handleToggleModules}
              className={`w-full flex items-center justify-between px-4 py-2.5 rounded-xl text-[13px] font-semibold transition-all duration-200 border cursor-pointer group ${
                isGlass
                  ? 'glass-btn-grey text-blue-600 dark:text-blue-400'
                  : (theme === 'dark' ? 'bg-[#0d0f15] border-white/10 text-blue-400' : 'bg-slate-50 border-slate-200 text-blue-600')
              }`}
            >
              <div className="flex items-center gap-3">
                <div className="text-blue-500">
                  {activeModule.icon}
                </div>
                <span className="uppercase tracking-tight whitespace-nowrap">{activeModule.label}</span>
              </div>
              <MoreHorizontal className="w-4 h-4 text-slate-500 group-hover:text-blue-400 transition-colors" />
            </button>

            <AnimatePresence>
              {isModuleSelectorOpen && (
                <React.Fragment key="module-selector-frag">
                  <motion.div 
                    key="module-selector-backdrop"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="fixed inset-0 z-[55]" 
                    onClick={handleCloseModules} 
                  />
                  <motion.div
                    key="module-selector-dropdown"
                    initial={{ opacity: 0, y: -10, scale: 0.95 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -10, scale: 0.95 }}
                    transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
                    className={`absolute top-full left-0 right-0 mt-2 z-[60] p-1.5 rounded-2xl border overflow-hidden ${
                      isGlass
                        ? 'glass-panel-elevated'
                        : (theme === 'dark' ? 'bg-[#080a0f] border-white/10 shadow-2xl' : 'bg-white border-slate-200 shadow-2xl')
                    }`}
                  >
                    {otherModules.map((item) => (
                      <button
                        key={`sidebar-mode-${item.mode}`}
                        onClick={() => {
                          onSkillModeChange(item.mode);
                          setIsModuleSelectorOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-4 py-2.5 text-[12px] font-semibold transition-all duration-200 rounded-xl uppercase tracking-tight text-left cursor-pointer ${
                          theme === 'dark' ? 'text-slate-200 hover:bg-white/10 hover:text-white' : 'text-slate-700 hover:bg-blue-50/70 hover:text-blue-600'
                        }`}
                      >
                         <div className="text-blue-500">{item.icon}</div>
                         <span>{item.label}</span>
                      </button>
                    ))}
                  </motion.div>
                </React.Fragment>
              )}
            </AnimatePresence>
          </div>
        </motion.div>

        {/* Chat History Area - Main visible area */}
        <div className="flex-1 overflow-y-auto w-full flex flex-col px-2 custom-scrollbar no-scrollbar scroll-smooth">
          {!isSearching && <div className="px-4 text-[10px] font-medium text-slate-400 uppercase tracking-[0.2em] mb-2 mt-2">Chat History</div>}
          {isSearching && <div className="px-4 text-[10px] font-medium text-blue-500 uppercase tracking-[0.2em] mb-2 mt-2">Results</div>}
          
          <div className="space-y-1 w-full pb-6">
            {filteredSessions.length > 0 ? (
              <>
                {filteredSessions.map((session, sIdx) => (
                  <SidebarSessionRow
                    key={`sidebar-session-${session.id}-${sIdx}`}
                    session={session}
                    isActive={activeSessionId === session.id}
                    isRefreshing={refreshingTitleId === session.id}
                    theme={theme}
                    hasRegenerate={Boolean(onRegenerateTitle)}
                    onSelect={handleSelectSessionAndClose}
                    onRefreshTitle={handleRefreshSessionTitle}
                    onRequestDelete={setSessionToDelete}
                  />
                ))}
                
                {filteredSessions.length > 3 && (
                  <div className="pt-2 px-1">
                    <button
                      onClick={handleOpenClearConfirm}
                      className={`w-full py-2 rounded-xl transition-all font-medium text-[10px] uppercase tracking-widest border border-dashed flex items-center justify-center gap-2 ${
                        theme === 'dark'
                          ? 'text-slate-600 border-slate-800 hover:text-red-400 hover:border-red-400/30'
                          : 'text-slate-400 border-slate-200 hover:text-red-600 hover:border-red-200'
                      }`}
                    >
                      <Trash2 className="w-3 h-3" />
                      Clear History
                    </button>
                  </div>
                )}
              </>
            ) : (
              !isSearching && (
                <div className="px-4 py-8 text-center text-slate-500 text-xs font-bold uppercase tracking-tighter opacity-40">
                  No conversations
                </div>
              )
            )}
          </div>
        </div>

        {/* Bottom Section: Profile Optimization */}
        <div className={`p-3 w-full mt-auto border-t transition-colors duration-300 ${
          isGlass
            ? (theme === 'dark' ? 'border-white/10 bg-black/40 backdrop-blur-xl' : 'border-white/75 bg-white/45 backdrop-blur-xl')
            : (theme === 'dark' ? 'border-white/10 bg-[#080a0f]' : 'border-slate-200 bg-slate-50')
        }`}>
          <div className="flex items-center justify-between gap-2">
            {firebaseUser ? (
              <div className="flex items-center gap-2.5 min-w-0 flex-1 px-2 py-1.5 rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/5 group">
                <div className={`w-8 h-8 rounded-lg flex-shrink-0 flex items-center justify-center font-bold overflow-hidden shadow-sm border ${theme === 'dark' ? 'border-white/10' : 'border-black/5'}`}>
                  <img src={firebaseUser.photoURL || `https://ui-avatars.com/api/?name=${firebaseUser.displayName || 'User'}&background=random`} alt={firebaseUser.displayName} className="w-full h-full object-cover" />
                </div>
                <div className="flex flex-col min-w-0 pr-2">
                  <p className={`text-[12px] font-semibold truncate leading-tight ${theme === 'dark' ? 'text-slate-100' : 'text-slate-900'}`}>{firebaseUser.displayName}</p>
                  <p className={`text-[10px] font-medium truncate opacity-60 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>{firebaseUser.email?.split('@')[0]}</p>
                </div>
              </div>
            ) : (
              <button 
                onClick={() => onLogin()}
                className={`flex-1 flex items-center justify-center gap-2 py-2.5 px-4 font-semibold text-[12px] rounded-xl transition-all active:scale-95 uppercase tracking-widest cursor-pointer shadow-md ${
                  isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-500 text-white'
                }`}
              >
                Sign-in
              </button>
            )}
            
            <button 
              onClick={onOpenSettings}
              className={`p-2.5 rounded-xl transition-all active:scale-90 cursor-pointer ${
                isGlass
                  ? 'glass-btn-grey'
                  : (theme === 'dark' ? 'bg-[#0d0f15] border border-white/10 text-slate-300 hover:text-white' : 'bg-white border border-slate-200 text-slate-600 hover:text-blue-600')
              }`}
              title="Settings"
            >
              <Settings className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Single Chat Deletion Confirmation Modal */}
        {sessionToDelete && (
          <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md animate-in fade-in duration-200">
            <div className={`w-full max-w-[320px] rounded-3xl p-6 sm:p-7 border glass-enter-smooth ${isGlass ? 'glass-panel-elevated text-slate-900 dark:text-white' : (theme === 'dark' ? 'bg-[#080a0f] border-white/10 text-white shadow-2xl' : 'bg-white border-slate-200 text-slate-900 shadow-2xl')}`}>
              <div className="flex flex-col items-center text-center gap-4">
                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center ${theme === 'dark' ? 'bg-rose-500/15 text-rose-400 border border-rose-500/20' : 'bg-rose-50 text-rose-600 border border-rose-100'}`}>
                  <Trash2 className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h3 className="text-lg font-bold">
                    Delete this conversation?
                  </h3>
                  <p className={`text-xs ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'} leading-relaxed`}>
                    This conversation will be deleted. This action cannot be undone.
                  </p>
                </div>
                <div className="flex items-center w-full gap-3 mt-2">
                  <button
                    onClick={handleCancelDeleteSession}
                    className={`flex-1 py-3 font-semibold text-xs rounded-xl transition-all active:scale-95 uppercase tracking-wider cursor-pointer ${
                      isGlass
                        ? 'glass-btn-grey'
                        : (theme === 'dark' ? 'bg-[#141821] text-slate-200' : 'bg-slate-100 text-slate-700')
                    }`}
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleConfirmDeleteSession}
                    className="flex-1 py-3 bg-rose-600 hover:bg-rose-700 text-white font-semibold text-xs rounded-xl transition-all active:scale-95 shadow-lg shadow-rose-900/20 uppercase tracking-wider cursor-pointer"
                  >
                    Delete
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Clear Chats Confirmation Popup */}
        {showClearConfirm && (
          <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/65 backdrop-blur-md animate-in fade-in duration-200">
            <div className={`w-full max-w-[280px] rounded-[32px] p-7 border glass-enter-smooth ${isGlass ? 'glass-panel-elevated text-slate-900 dark:text-white' : (theme === 'dark' ? 'bg-[#080a0f] border-white/10 text-white shadow-2xl' : 'bg-white border-slate-200 text-slate-900 shadow-2xl')}`}>
               <div className="flex flex-col items-center text-center gap-5">
                  <div className="w-14 h-14 bg-red-500/15 text-red-500 rounded-2xl flex items-center justify-center border border-red-500/20">
                     <svg className="w-7 h-7" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" /></svg>
                  </div>
                  <h3 className="text-xl font-bold">Clear Chats?</h3>
                  <div className="flex flex-col w-full gap-2.5">
                     <button 
                        onClick={handleConfirmClearAll}
                        className="w-full py-3.5 bg-red-600 hover:bg-red-700 text-white font-bold rounded-2xl transition-all active:scale-95 shadow-lg shadow-red-900/20 cursor-pointer"
                     >
                        Confirm
                     </button>
                     <button 
                        onClick={handleCancelClearAll}
                        className={`w-full py-3.5 font-semibold rounded-2xl transition-all active:scale-95 cursor-pointer ${
                          isGlass ? 'glass-btn-grey' : (theme === 'dark' ? 'bg-[#141821] text-slate-200' : 'bg-slate-100 text-slate-600')
                        }`}
                     >
                        Cancel
                     </button>
                  </div>
               </div>
            </div>
          </div>
        )}

          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
});

export default Sidebar;
