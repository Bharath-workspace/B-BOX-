import React from 'react';
import { motion } from 'motion/react';
import { X, Sparkles } from 'lucide-react';

interface LiveModeComingSoonProps {
  onClose: () => void;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  mode: 'general' | 'coding';
}

const LiveModeComingSoon: React.FC<LiveModeComingSoonProps> = ({ onClose, theme, uiStyle = 'glass', mode }) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';
  
  return (
    <motion.div 
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
      className={`fixed inset-0 z-[150] flex items-center justify-center p-6 backdrop-blur-lg ${
        isDark
          ? 'bg-black/65' 
          : 'bg-slate-900/20'
      }`}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.96, y: 12 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className={`relative max-w-2xl w-full rounded-[40px] p-10 sm:p-14 flex flex-col items-center text-center gap-8 ${
          isGlass
            ? `glass-panel-elevated ${isDark ? 'text-white' : 'text-slate-900'}`
            : isDark
              ? 'bg-[#080a0f] border border-white/10 text-white shadow-2xl'
              : 'bg-white border border-slate-200 text-slate-900 shadow-2xl'
        }`}
      >
        <button 
          onClick={onClose}
          className={`absolute top-6 right-6 p-3 rounded-full transition-all active:scale-90 cursor-pointer ${
            isGlass
              ? 'glass-btn-grey'
              : isDark
                ? 'bg-[#0d0f15] border border-white/10 text-slate-400 hover:text-white'
                : 'bg-slate-100 text-slate-500 hover:text-slate-800'
          }`}
        >
          <X className="w-5 h-5" />
        </button>

        <motion.div 
          initial={{ scale: 0.86, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
          className={`w-24 h-24 rounded-[32px] flex items-center justify-center shadow-2xl ${
            isDark
              ? 'bg-blue-600/20 text-blue-400 border border-blue-400/25 shadow-blue-500/20' 
              : 'bg-blue-100/90 text-blue-600 border border-blue-200 shadow-blue-200/50'
          }`}
        >
          <Sparkles className="w-12 h-12" />
        </motion.div>

        <div className="space-y-4">
          <motion.h2 
            initial={{ y: 14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.08, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className={`text-3xl md:text-4xl font-bold tracking-tight ${
              isDark ? 'text-white' : 'text-slate-900'
            }`}
          >
            Live Mode is currently <br /> under development.
          </motion.h2>
          
          <motion.p 
            initial={{ y: 14, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            transition={{ delay: 0.14, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
            className={`text-lg md:text-xl font-normal leading-relaxed max-w-lg mx-auto ${
              isDark ? 'text-slate-300' : 'text-slate-600'
            }`}
          >
            B BOX AI is continuously improving and this feature will arrive in a future update.
          </motion.p>
        </div>

        <motion.div
          initial={{ y: 14, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          transition={{ delay: 0.2, duration: 0.35, ease: [0.16, 1, 0.3, 1] }}
          className="space-y-6"
        >
          <p className={`text-base font-semibold tracking-wide ${isDark ? 'text-blue-400' : 'text-blue-600'}`}>
            Thank you for being an early user of B BOX.
          </p>
          
          <div className="flex flex-col items-center gap-2">
            <span className={`text-xs font-bold uppercase tracking-[0.3em] animate-pulse ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}>
              Coming Soon
            </span>
            <div className={`w-12 h-1 rounded-full overflow-hidden ${
              isDark ? 'bg-white/10' : 'bg-blue-100'
            }`}>
              <motion.div 
                animate={{ x: [-48, 48] }}
                transition={{ duration: 1.5, repeat: Infinity, ease: "linear" }}
                className="h-full w-full bg-blue-500"
              />
            </div>
          </div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
};

export default LiveModeComingSoon;
