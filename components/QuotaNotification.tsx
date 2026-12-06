import React, { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertCircle, Clock, X, Info } from 'lucide-react';
import { QuotaNotificationData, ApiErrorClassification } from '../types';
import { quotaManager } from '../services/quotaManager';

interface QuotaNotificationProps {
  theme?: string;
  uiStyle?: 'glass' | 'classic';
}

export const QuotaNotification: React.FC<QuotaNotificationProps> = React.memo(({
  theme = 'dark',
  uiStyle = 'glass'
}) => {
  const [notification, setNotification] = useState<QuotaNotificationData | null>(
    quotaManager.getActiveNotification()
  );
  const isDark = theme === 'dark';

  useEffect(() => {
    const unsubscribe = quotaManager.subscribeNotification((data) => {
      setNotification(data);
    });
    return unsubscribe;
  }, []);

  const handleDismiss = useCallback(() => {
    quotaManager.resetQuota();
  }, []);

  if (!notification) return null;

  const isQuota = notification.type === ApiErrorClassification.QUOTA_EXHAUSTED;

  return (
    <AnimatePresence>
      <motion.div
        id="notification-quota-banner"
        initial={{ opacity: 0, y: 12, scale: 0.95 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 8, scale: 0.95 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-xl mx-auto px-4 mb-2 z-40"
      >
        <div
          className={`flex items-center justify-between gap-3 px-4 py-2.5 rounded-2xl border transition-all ${
            uiStyle === 'glass'
              ? 'glass-panel-elevated text-amber-900 dark:text-amber-200 border-amber-500/30'
              : isDark
                ? 'bg-[#080a0f]/95 border-amber-500/30 text-amber-200 shadow-lg shadow-black/50'
                : 'bg-amber-50/95 border-amber-200 text-amber-900 shadow-lg shadow-amber-900/10'
          }`}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="p-1.5 rounded-xl bg-amber-500/15 text-amber-500 shrink-0">
              {isQuota ? <Clock className="w-4 h-4" /> : <AlertCircle className="w-4 h-4" />}
            </div>
            <div className="flex flex-col min-w-0">
              <span className="text-xs font-semibold leading-snug truncate">
                {notification.message}
              </span>
              <span className="text-[10px] opacity-75 font-medium">
                {isQuota 
                  ? 'B-Box is optimizing capacity to resume processing shortly.' 
                  : 'B-Box Resource Sentinel'}
              </span>
            </div>
          </div>

          <button
            id="btn-dismiss-quota-notification"
            onClick={handleDismiss}
            className={`p-1 rounded-lg transition-colors cursor-pointer shrink-0 ${
              isDark 
                ? 'hover:bg-white/10 text-slate-400 hover:text-slate-200' 
                : 'hover:bg-amber-100 text-amber-700'
            }`}
            title="Dismiss notification"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </motion.div>
    </AnimatePresence>
  );
});
