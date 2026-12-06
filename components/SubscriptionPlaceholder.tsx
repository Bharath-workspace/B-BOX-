import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, Sparkles, Zap, ShieldCheck, Crown } from 'lucide-react';

interface SubscriptionPlaceholderProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
}

const SubscriptionPlaceholder: React.FC<SubscriptionPlaceholderProps> = ({ 
  isOpen, 
  onClose, 
  theme,
  uiStyle = 'glass'
}) => {
  const isGlass = uiStyle === 'glass';
  return (
    <AnimatePresence>
      {isOpen && (
        <motion.div 
          key="sub-placeholder-wrapper"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[200] flex items-center justify-center p-4"
        >
          {/* Glass Overlay Background */}
          <motion.div
            key="sub-placeholder-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className={`absolute inset-0 backdrop-blur-xl ${
              theme === 'dark' 
                ? 'bg-black/60 shadow-[inset_0_0_100px_rgba(0,0,0,0.5)]' 
                : 'bg-slate-900/20 shadow-[inset_0_0_100px_rgba(255,255,255,0.4)]'
            }`}
          />
          
          {/* Glass Content Card */}
          <motion.div
            key="sub-placeholder-card"
            initial={{ opacity: 0, scale: 0.94, y: 18 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.94, y: 18 }}
            transition={{ duration: 0.34, ease: [0.16, 1, 0.3, 1] }}
            className={`relative w-full max-w-xl p-10 sm:p-12 rounded-[48px] border overflow-hidden ${
              isGlass
                ? `glass-panel-elevated ${theme === 'dark' ? 'text-white' : 'text-slate-900'}`
                : theme === 'dark' 
                  ? 'bg-[#080a0f] border-white/10 text-white shadow-[0_32px_100px_-20px_rgba(0,0,0,0.65)]' 
                  : 'bg-white border-slate-200 text-slate-900 shadow-[0_32px_100px_-20px_rgba(0,0,0,0.1)]'
            }`}
          >
            {/* Background Decor */}
            <div className={`absolute top-0 right-0 w-64 h-64 rounded-full blur-[100px] pointer-events-none transition-colors duration-1000 ${
              theme === 'dark' ? 'bg-blue-600/15' : 'bg-blue-400/15'
            }`} />
            <div className={`absolute bottom-0 left-0 w-64 h-64 rounded-full blur-[100px] pointer-events-none transition-colors duration-1000 ${
              theme === 'dark' ? 'bg-purple-600/15' : 'bg-purple-400/15'
            }`} />

            <div className="relative z-10 flex flex-col items-center text-center">
              <motion.div
                initial={{ scale: 0 }}
                animate={{ scale: 1 }}
                transition={{ type: "spring", delay: 0.2 }}
                className={`w-20 h-20 rounded-[30px] flex items-center justify-center mb-8 relative ${
                  theme === 'dark' ? 'bg-blue-600/20 text-blue-400' : 'bg-blue-50 text-blue-600'
                }`}
              >
                <div className={`absolute inset-0 rounded-[30px] animate-pulse border-2 ${
                  theme === 'dark' ? 'border-blue-400/30' : 'border-blue-600/30'
                }`} />
                <Crown className="w-10 h-10" />
              </motion.div>

              <h2 className={`text-4xl font-bold tracking-tight mb-4 ${
                theme === 'dark' ? 'text-white' : 'text-slate-900'
              }`}>
                B BOX Pro Plans
              </h2>
              
              <div className="space-y-4 mb-10">
                <p className={`text-lg font-semibold leading-snug ${
                  theme === 'dark' ? 'text-blue-400' : 'text-blue-600'
                }`}>
                  Subscription plans are currently under development.
                </p>
                <p className={`text-[15px] font-normal leading-relaxed max-w-sm mx-auto ${
                  theme === 'dark' ? 'text-slate-300' : 'text-slate-600'
                }`}>
                  We are currently building premium features and advanced AI tools for future updates of B BOX.
                </p>
                <p className={`text-[13px] font-medium uppercase tracking-widest opacity-70 ${
                  theme === 'dark' ? 'text-slate-400' : 'text-slate-500'
                }`}>
                  This feature will become available in upcoming updates.
                </p>
              </div>

              {/* Plan Preview Icons */}
              <div className="grid grid-cols-3 gap-4 w-full max-w-xs mb-10">
                {[
                  { icon: <Sparkles className="w-5 h-5" />, label: 'Fast' },
                  { icon: <Zap className="w-5 h-5" />, label: 'Pro' },
                  { icon: <ShieldCheck className="w-5 h-5" />, label: 'Secure' }
                ].map((item) => (
                  <div key={`plan-preview-${item.label}`} className="flex flex-col items-center gap-2">
                    <div className={`p-3 rounded-2xl ${
                      isGlass
                        ? `glass-surface ${theme === 'dark' ? 'text-blue-400' : 'text-blue-500'}`
                        : theme === 'dark' ? 'bg-white/5 text-blue-400 border border-white/10' : 'bg-slate-100/80 text-blue-600'
                    }`}>
                      {item.icon}
                    </div>
                    <span className={`text-[10px] font-medium uppercase tracking-wider opacity-70 ${theme === 'dark' ? 'text-slate-300' : 'text-slate-700'}`}>{item.label}</span>
                  </div>
                ))}
              </div>

              <button
                onClick={onClose}
                className={`w-full max-w-xs py-4 px-8 rounded-2xl font-medium text-sm transition-all active:scale-[0.98] ${
                  isGlass
                    ? 'glass-btn-primary'
                    : theme === 'dark' 
                      ? 'bg-white text-black hover:bg-slate-200 shadow-xl shadow-white/5' 
                      : 'bg-slate-900 text-white hover:bg-slate-800 shadow-xl shadow-slate-900/10'
                }`}
              >
                Got it
              </button>
            </div>

            <button
              onClick={onClose}
              className={`absolute top-6 right-6 p-3 rounded-full transition-all ${
                isGlass
                  ? 'glass-btn-grey'
                  : theme === 'dark' 
                    ? 'text-slate-500 hover:text-white hover:bg-white/10' 
                    : 'text-slate-400 hover:text-slate-900 hover:bg-black/5'
              }`}
            >
              <X className="w-5 h-5" />
            </button>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

export default SubscriptionPlaceholder;
