import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { X, ShieldCheck, Check, AlertCircle, Info, Sparkles, ExternalLink, Unlink } from 'lucide-react';
import { ConnectorDefinition, UserConnectionRecord } from '../types/connector';
import { ConnectorLogo } from './ConnectorLogo';

interface ConnectorInfoModalProps {
  isOpen: boolean;
  onClose: () => void;
  connector: ConnectorDefinition | null;
  connectionRecord?: UserConnectionRecord;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  onConnect: (connector: ConnectorDefinition) => Promise<void>;
  onDisconnect: (connector: ConnectorDefinition) => Promise<void>;
  isConnecting?: boolean;
  isDisconnecting?: boolean;
  isAuthenticated: boolean;
  onRequireAuth?: () => void;
}

export const ConnectorInfoModal: React.FC<ConnectorInfoModalProps> = ({
  isOpen,
  onClose,
  connector,
  connectionRecord,
  theme,
  uiStyle = 'glass',
  onConnect,
  onDisconnect,
  isConnecting = false,
  isDisconnecting = false,
  isAuthenticated,
  onRequireAuth
}) => {
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  if (!isOpen || !connector) return null;

  const isConnected = !!connectionRecord && connectionRecord.status === 'connected';
  const isInfrastructure = connector.isInfrastructure;

  const handleAction = async () => {
    setErrorMessage(null);
    if (!isAuthenticated) {
      if (onRequireAuth) onRequireAuth();
      return;
    }

    try {
      if (isConnected) {
        await onDisconnect(connector);
      } else {
        await onConnect(connector);
      }
    } catch (err: any) {
      setErrorMessage(err?.message || 'Action failed. Please try again.');
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-[120] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
        <motion.div
          key="info-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="fixed inset-0 bg-black/60 backdrop-blur-md"
        />

        <motion.div
          key="info-content"
          initial={{ opacity: 0, scale: 0.95, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 15 }}
          transition={{ duration: 0.28, ease: [0.16, 1, 0.3, 1] }}
          className={`relative w-full max-w-xl max-h-[90vh] overflow-y-auto rounded-[32px] sm:rounded-[36px] p-6 sm:p-8 flex flex-col transition-colors z-10 custom-scrollbar ${
            isGlass
              ? `glass-panel-elevated ${isDark ? 'text-white' : 'text-slate-900'}`
              : (isDark ? 'bg-[#080a0f] border border-white/10 text-white shadow-2xl' : 'bg-white border border-slate-200/90 text-slate-900 shadow-[0_25px_60px_rgba(0,0,0,0.12)]')
          }`}
        >
          {/* Close button */}
          <button
            onClick={onClose}
            className={`absolute top-5 right-5 p-2 rounded-full transition-all cursor-pointer ${
              isGlass
                ? 'glass-btn-grey'
                : (isDark ? 'text-slate-400 hover:text-white hover:bg-white/10' : 'text-slate-500 hover:text-slate-900 hover:bg-slate-100')
            }`}
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>

          {/* Top Visual: B-Box AI + Selected Service Logo */}
          <div className="flex items-center justify-center gap-4 pt-2 pb-5">
            <div className={`p-3.5 rounded-2xl shadow-sm flex items-center justify-center ${
              isGlass ? 'glass-surface' : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-slate-50 border border-slate-200')
            }`}>
              <ConnectorLogo id="bbox" className="w-9 h-9" />
            </div>

            <span className={`text-xl font-light ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>+</span>

            <div className={`p-3.5 rounded-2xl shadow-sm flex items-center justify-center ${
              isGlass ? 'glass-surface' : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-slate-50 border border-slate-200')
            }`}>
              <ConnectorLogo id={connector.id} className="w-9 h-9" />
            </div>
          </div>

          {/* Title & Provider */}
          <div className="text-center mb-6">
            <span className="text-[11px] font-semibold tracking-wider uppercase text-blue-500 mb-1 inline-block">
              {connector.provider}
            </span>
            <h2 className={`text-xl sm:text-2xl font-semibold tracking-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>
              Connect B-Box AI with {connector.name}
            </h2>
            <p className={`text-xs sm:text-sm mt-1.5 leading-relaxed max-w-md mx-auto ${
              isDark ? 'text-slate-300' : 'text-slate-600'
            }`}>
              {connector.description}
            </p>
          </div>

          {/* Error / Status Alert */}
          {errorMessage && (
            <div className="mb-4 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/20 text-rose-500 text-xs flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMessage}</span>
            </div>
          )}

          {/* Information Sections */}
          <div className="space-y-4 text-xs sm:text-sm flex-1 mb-6">
            {/* What It Is */}
            <div className={`p-4 rounded-2xl transition-colors ${
              isGlass ? 'glass-surface' : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-slate-50/70 border border-slate-200/80')
            }`}>
              <h4 className={`font-semibold mb-1 flex items-center gap-1.5 ${
                isDark ? 'text-slate-100' : 'text-slate-800'
              }`}>
                <Info className="w-3.5 h-3.5 text-blue-500" />
                What is {connector.name}?
              </h4>
              <p className={`leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {connector.informationContent.whatItIs}
              </p>
            </div>

            {/* Why Useful & Capabilities */}
            <div className={`p-4 rounded-2xl transition-colors ${
              isGlass ? 'glass-surface' : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-slate-50/70 border border-slate-200/80')
            }`}>
              <h4 className={`font-semibold mb-1.5 flex items-center gap-1.5 ${
                isDark ? 'text-slate-100' : 'text-slate-800'
              }`}>
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                What B-Box AI can do
              </h4>
              <p className={`leading-relaxed mb-2.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                {connector.informationContent.whatBBoxCanDo}
              </p>
              <ul className="space-y-1.5 pl-1">
                {connector.capabilities.map((cap, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-xs">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 mt-1.5 shrink-0" />
                    <span className={isDark ? 'text-slate-200' : 'text-slate-700'}>{cap}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Information Accessed & Permissions */}
            <div className={`p-4 rounded-2xl transition-colors ${
              isGlass ? 'glass-surface' : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-slate-50/70 border border-slate-200/80')
            }`}>
              <h4 className={`font-semibold mb-1 flex items-center gap-1.5 ${
                isDark ? 'text-slate-100' : 'text-slate-800'
              }`}>
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                Information &amp; Permissions Requested
              </h4>
              <p className={`leading-relaxed text-xs mb-1.5 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                <strong className={isDark ? 'text-slate-100' : 'text-slate-800'}>Data accessed: </strong>
                {connector.informationContent.informationAccessed}
              </p>
              <p className={`leading-relaxed text-xs font-mono break-all ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
                <strong className={isDark ? 'text-slate-100' : 'text-slate-800'}>Scope: </strong>
                {connector.informationContent.permissionsRequested}
              </p>
            </div>

            {/* Optional & Revocable Notice */}
            <div className={`px-1 text-[11px] leading-relaxed ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              Connections are completely optional. B-Box AI operates normally without external connectors, and you can disconnect this service at any time without deleting your external files or accounts.
            </div>
          </div>

          {/* Bottom Action Footer */}
          <div className={`pt-3 border-t flex flex-col sm:flex-row items-center justify-between gap-3 ${
            isDark ? 'border-white/10' : 'border-slate-200/80'
          }`}>
            {isConnected ? (
              <div className="flex items-center gap-2 text-xs text-emerald-600 dark:text-emerald-400 font-medium">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Connected {connectionRecord?.accountEmail ? `as ${connectionRecord.accountEmail}` : ''}
              </div>
            ) : isInfrastructure ? (
              <div className="flex items-center gap-2 text-xs text-blue-500 font-medium">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                Active System Infrastructure
              </div>
            ) : (
              <div className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                Ready to configure
              </div>
            )}

            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                onClick={onClose}
                className={`px-4 py-2.5 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                  isGlass
                    ? 'glass-btn-grey'
                    : (isDark ? 'bg-[#0d0f15] hover:bg-white/10 text-slate-300 border border-white/10' : 'bg-slate-100 hover:bg-slate-200 text-slate-700')
                }`}
              >
                Close
              </button>

              {!isInfrastructure && (
                isConnected ? (
                  <button
                    onClick={handleAction}
                    disabled={isDisconnecting}
                    className="flex-1 sm:flex-none px-5 py-2.5 rounded-xl text-xs font-medium bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 border border-rose-500/25 transition-all flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer"
                  >
                    <Unlink className="w-3.5 h-3.5" />
                    {isDisconnecting ? 'Disconnecting...' : 'Disconnect'}
                  </button>
                ) : (
                  <button
                    onClick={handleAction}
                    disabled={isConnecting}
                    className={`flex-1 sm:flex-none px-6 py-2.5 rounded-xl text-xs font-medium transition-all flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer ${
                      isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/20'
                    }`}
                  >
                    <Check className="w-3.5 h-3.5" />
                    {isConnecting ? 'Authorizing...' : 'Connect'}
                  </button>
                )
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
