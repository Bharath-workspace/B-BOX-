import React from 'react';
import { motion } from 'motion/react';
import { 
  Plus, 
  Database, 
  Puzzle, 
  AudioLines, 
  Mic, 
  Code2, 
  AlertTriangle, 
  MessageSquare, 
  Rocket,
  Clock,
  ChevronRight
} from 'lucide-react';
import TypingEffect from './TypingEffect';
import { ChatSession } from '../types';
import { useTypingGlow } from '../utils/useTypingGlow';

interface CodeAssistantHomeProps {
  onSendMessage: (text?: string) => void;
  onAttach: () => void;
  onLive: () => void;
  onVoice: () => void;
  isListening: boolean;
  recentSessions: ChatSession[];
  onSelectSession: (id: string) => void;
  inputValue: string;
  setInputValue: (val: string) => void;
  firebaseUser: any;
  theme?: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  attachments?: any[];
}

const CodeAssistantHome: React.FC<CodeAssistantHomeProps> = React.memo(({
  onSendMessage,
  onAttach,
  onLive,
  onVoice,
  isListening,
  recentSessions,
  onSelectSession,
  inputValue,
  setInputValue,
  firebaseUser,
  theme = 'dark',
  uiStyle = 'glass',
  attachments = []
}) => {
  const composerGlow = useTypingGlow();
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  const actionButtons = React.useMemo(() => [
    { 
      label: 'Generate Code', 
      icon: <Code2 className="w-6 h-6 text-blue-500 dark:text-blue-400" />, 
      prompt: 'Create a program for: [describe your requirement]' 
    },
    { 
      label: 'Fix Errors', 
      icon: <AlertTriangle className="w-6 h-6 text-amber-500" />, 
      prompt: 'Fix errors in this code:\n[paste your code here]' 
    },
    { 
      label: 'Explain Code', 
      icon: <MessageSquare className="w-6 h-6 text-blue-500 dark:text-blue-400" />, 
      prompt: 'Explain this code:\n[paste your code here]' 
    },
    { 
      label: 'Optimize Code', 
      icon: <Rocket className="w-6 h-6 text-orange-500" />, 
      prompt: 'Optimize this code:\n[paste your code here]' 
    },
  ], []);

  const handleAction = React.useCallback((prompt: string) => {
    setInputValue(prompt);
  }, [setInputValue]);

  const recentTasks = React.useMemo(() => recentSessions.slice(0, 3), [recentSessions]);

  return (
    <div className={`w-full max-w-6xl px-4 sm:px-6 py-6 flex flex-col items-center animate-in fade-in slide-in-from-top-4 duration-200 bg-transparent ${isDark ? 'text-white' : 'text-slate-900'}`}>
      <div className="flex flex-col gap-4 w-full">
        {/* Main Title */}
        <motion.div
          initial={{ opacity: 0, x: -12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.22, ease: "easeOut" }}
          className="flex flex-col mb-2 sm:ml-4"
        >
          <span className="text-blue-600 dark:text-blue-400/80 font-medium text-xs uppercase tracking-[0.35em] mb-2 px-1">AI Powered Workspace</span>
          <h1 className="text-4xl sm:text-6xl md:text-7xl hero-title text-blue-600 dark:text-blue-400 text-left">
            <TypingEffect text="Code Assistant" />
          </h1>
        </motion.div>

        {/* Main Input Box with Typing-Reactive Glow */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          {...(isGlass ? composerGlow.wrapperProps : {})}
          className="w-full relative search-glow-wrapper rounded-[36px] mb-10"
        >
          {isGlass && <div className="search-glow-backdrop" />}
          <div className={`relative z-10 w-full rounded-[36px] p-6 sm:p-10 transition-all flex flex-col gap-6 search-glow-surface border ${
            isGlass
              ? 'glass-surface'
              : isDark ? 'bg-[#080a0f] border-slate-800 shadow-2xl' : 'bg-white border-slate-200 shadow-xl'
          }`}>
            <textarea
              value={inputValue}
              onChange={(e) => {
                setInputValue(e.target.value);
                composerGlow.triggerTypingGlow(e.currentTarget, e.target.value.length);
              }}
              onFocus={composerGlow.inputProps.onFocus}
              onBlur={composerGlow.inputProps.onBlur}
              onKeyUp={composerGlow.inputProps.onKeyUp}
              onClick={composerGlow.inputProps.onClick}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  if (inputValue.trim() || attachments.length > 0) onSendMessage();
                }
              }}
              placeholder={`Hi ${firebaseUser?.displayName?.split(' ')[0] || 'Developer'}, what are we building today?`}
              className={`w-full bg-transparent border-0 focus:ring-0 outline-none resize-none text-xl sm:text-3xl leading-relaxed min-h-[110px] font-medium ${
                isDark ? 'text-white placeholder-slate-500' : 'text-slate-900 placeholder-slate-400'
              }`}
            />
            <div className="flex items-center justify-between flex-wrap gap-4">
              <div className="flex items-center gap-3">
                <button 
                  onClick={onAttach} 
                  className={`p-3 rounded-2xl transition-all cursor-pointer ${
                    isGlass ? 'glass-btn-grey' : 'text-slate-400 hover:text-blue-500 hover:bg-blue-500/10'
                  }`}
                  title="Attach file"
                >
                  <Plus className="w-5 h-5" />
                </button>
              </div>
              <div className="flex items-center gap-3">
                <button onClick={onLive} className={`p-3 rounded-2xl transition-all cursor-pointer ${isGlass ? 'glass-btn-grey' : 'text-slate-400 hover:text-blue-400'}`} title="Live Mode">
                  <AudioLines className="w-5 h-5" />
                </button>
                <button 
                  onClick={onVoice} 
                  className={`p-3 rounded-2xl transition-all cursor-pointer ${
                    isListening
                      ? 'text-blue-500 bg-blue-500/15 border border-blue-500/30'
                      : isGlass ? 'glass-btn-grey' : 'text-slate-400 hover:text-blue-400'
                  }`} 
                  title="Voice Input"
                >
                  <Mic className="w-5 h-5" />
                </button>
                {(inputValue.trim() || attachments.length > 0) && (
                  <button 
                    onClick={() => onSendMessage()}
                    className="px-6 py-3 glass-btn-primary rounded-2xl font-bold text-sm tracking-widest uppercase transition-all active:scale-95 cursor-pointer"
                  >
                    Send
                  </button>
                )}
              </div>
            </div>
          </div>
        </motion.div>

        {/* Feature Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5 w-full mb-12">
          {actionButtons.map((btn, bIdx) => (
            <motion.button
              key={`action-${btn.label}`}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15 + bIdx * 0.05 }}
              onClick={() => handleAction(btn.prompt)}
              className={`flex items-center gap-4 px-5 py-5 rounded-[22px] font-bold transition-all active:scale-95 group cursor-pointer border ${
                isGlass
                  ? 'glass-card glass-surface text-slate-800 dark:text-white'
                  : isDark ? 'bg-[#0c0e14] border-slate-800 text-white hover:bg-[#141720]' : 'bg-white border-slate-200 text-slate-800 shadow-md hover:border-blue-300'
              }`}
            >
              <div className={`p-3 rounded-xl group-hover:scale-110 transition-transform ${isDark ? 'bg-blue-500/15' : 'bg-blue-500/10'}`}>
                {btn.icon}
              </div>
              <span className="text-[16px] tracking-tight">{btn.label}</span>
            </motion.button>
          ))}
        </div>

        {/* Bottom Explorer Section */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 sm:gap-12 w-full pb-24">
          {/* Recent Tasks */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-slate-500 dark:text-slate-400 font-bold text-xs uppercase tracking-[0.2em] flex items-center gap-2">
                <Clock className="w-4 h-4" />
                Recent
              </h3>
            </div>
            <div className="space-y-3">
              {recentTasks.length > 0 ? (
                recentTasks.map((session, sIdx) => (
                <button 
                  key={`recent-${session.id}-${sIdx}`}
                  onClick={() => onSelectSession(session.id)}
                  className={`w-full flex items-center justify-between p-5 rounded-[24px] transition-all group overflow-hidden relative cursor-pointer border ${
                    isGlass
                      ? 'glass-card glass-surface'
                      : isDark ? 'bg-[#0c0e14] border-slate-800 hover:bg-[#141720]' : 'bg-white border-slate-200 shadow-sm hover:border-blue-300'
                  }`}
                >
                  <div className="flex items-center gap-4 min-w-0">
                    <div className="p-3 bg-blue-500/15 rounded-2xl group-hover:scale-110 transition-transform duration-300">
                      <Code2 className="w-5 h-5 text-blue-500" />
                    </div>
                    <span className={`font-bold truncate max-w-[240px] ${isDark ? 'text-slate-200 group-hover:text-white' : 'text-slate-800 group-hover:text-blue-600'}`}>
                      {session.title}
                    </span>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-blue-500 group-hover:translate-x-1 transition-all shrink-0" />
                </button>
                ))
              ) : (
                <div className="p-6 text-slate-500 dark:text-slate-500 italic font-medium">No recent coding explorations...</div>
              )}
            </div>
          </div>

          {/* Quick Preview Card */}
          <motion.div 
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ delay: 0.12, duration: 0.24 }}
            className={`border rounded-[32px] p-8 font-mono text-sm relative overflow-hidden group min-h-[220px] ${
              isGlass
                ? 'glass-card glass-surface'
                : isDark ? 'bg-[#080a0f] border-slate-800 shadow-2xl' : 'bg-white border-slate-200 shadow-lg'
            }`}
          >
            <div className="flex items-center gap-2 mb-8">
              <div className="w-3 h-3 rounded-full bg-rose-500/50" />
              <div className="w-3 h-3 rounded-full bg-amber-500/50" />
              <div className="w-3 h-3 rounded-full bg-emerald-500/50" />
            </div>
            <div className="space-y-2">
              <div className="flex gap-4">
                <span className="text-blue-600 dark:text-blue-400 font-semibold">def</span>
                <span className={isDark ? 'text-blue-200' : 'text-indigo-700 font-semibold'}>
                  <TypingEffect text="greet" speed={150} delay={800} />
                </span>
                <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>(name):</span>
              </div>
              <div className="flex gap-4 pl-8">
                <span className="text-blue-600 dark:text-blue-400 font-semibold">print</span>
                <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>(</span>
                <span className={isDark ? 'text-amber-300' : 'text-emerald-600 font-semibold'}>
                  <TypingEffect text='f"Hello, {name}!"' speed={80} delay={1600} />
                </span>
                <span className={isDark ? 'text-slate-400' : 'text-slate-600'}>)</span>
              </div>
            </div>
            
            <div className="absolute -bottom-12 -right-12 w-32 h-32 bg-blue-500/15 blur-3xl rounded-full pointer-events-none" />
          </motion.div>
        </div>
      </div>
    </div>
  );
});

export default CodeAssistantHome;
