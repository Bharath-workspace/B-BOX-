import React, { useState, useEffect } from 'react';
import { Shield, CheckCircle, AlertTriangle, RefreshCw } from 'lucide-react';

interface FeatureStatus {
  name: string;
  id: string;
  status: 'active' | 'warning' | 'reconnected';
  description: string;
}

interface FeatureIntegritySentinelProps {
  theme: 'light' | 'dark';
  isUploadOpen: boolean;
  onRestoreUpload: () => void;
  isLiveModeActive: boolean;
  onRestoreLiveMode: () => void;
  messagesCount: number;
}

export const FeatureIntegritySentinel: React.FC<FeatureIntegritySentinelProps> = ({
  theme,
  isUploadOpen,
  onRestoreUpload,
  isLiveModeActive,
  onRestoreLiveMode
}) => {
  const [showStatusIndicator, setShowStatusIndicator] = useState(false);

  // Reactive self-healing check without polling intervals
  useEffect(() => {
    let changed = false;
    if (isUploadOpen === undefined) {
      onRestoreUpload();
      changed = true;
    }
    if (isLiveModeActive === undefined) {
      onRestoreLiveMode();
      changed = true;
    }

    if (changed) {
      setShowStatusIndicator(true);
      const timer = setTimeout(() => setShowStatusIndicator(false), 4000);
      return () => clearTimeout(timer);
    }
  }, [isUploadOpen, onRestoreUpload, isLiveModeActive, onRestoreLiveMode]);

  return (
    <>
      {showStatusIndicator && (
        <div className={`fixed bottom-6 right-6 z-[300] flex items-center gap-3 p-4 rounded-2xl shadow-xl border glass-panel-elevated glass-enter-smooth ${
          theme === 'dark' ? 'text-white border-white/15' : 'text-slate-900 border-slate-200/80'
        }`}>
          <Shield className="w-5 h-5 text-emerald-400 animate-pulse" />
          <div>
            <p className="text-xs font-bold leading-none">Feature healed automatically</p>
            <p className={`text-[10px] mt-1 ${theme === 'dark' ? 'text-slate-400' : 'text-slate-500'}`}>
              B BOX AI Integrity Sentinel reconnected components
            </p>
          </div>
        </div>
      )}
    </>
  );
};
