import React, { useState, useEffect } from 'react';
import { User } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Search, 
  X, 
  Check, 
  Info, 
  Unlink, 
  Shield, 
  AlertCircle,
  Loader2,
  LogIn,
  RotateCcw
} from 'lucide-react';
import { ConnectorDefinition, UserConnectionRecord } from '../types/connector';
import { AVAILABLE_CONNECTORS_CATALOG, BBOX_INFRASTRUCTURE_CONNECTORS } from '../services/connectorRegistry';
import { connectorService, InfrastructureStatus } from '../services/connectorService';
import { ConnectorLogo } from './ConnectorLogo';
import { ConnectorInfoModal } from './ConnectorInfoModal';
import { useTypingGlow } from '../utils/useTypingGlow';

interface ConnectionsManagerProps {
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  firebaseUser: User | null;
  onRequireAuth: () => void;
}

export const ConnectionsManager: React.FC<ConnectionsManagerProps> = ({
  theme,
  uiStyle = 'glass',
  firebaseUser,
  onRequireAuth
}) => {
  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';
  const searchGlow = useTypingGlow();

  const [searchQuery, setSearchQuery] = useState('');
  const [userConnections, setUserConnections] = useState<Record<string, UserConnectionRecord>>({});
  const [selectedConnector, setSelectedConnector] = useState<ConnectorDefinition | null>(null);
  const [isInfoModalOpen, setIsInfoModalOpen] = useState(false);
  const [connectingId, setConnectingId] = useState<string | null>(null);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<{ text: string; type: 'success' | 'error' | 'info' } | null>(null);
  const [infraStatuses, setInfraStatuses] = useState<InfrastructureStatus[]>([]);

  // Dynamically check infrastructure services
  useEffect(() => {
    setInfraStatuses(connectorService.getInfrastructureServices());
  }, []);

  // Subscribe to authenticated user connections
  useEffect(() => {
    if (!firebaseUser) {
      setUserConnections({});
      return;
    }

    const unsubscribe = connectorService.subscribeUserConnections(
      firebaseUser.uid,
      (connections) => {
        setUserConnections(connections);
      },
      (err) => {
        console.error("Could not sync user connections:", err);
      }
    );

    return () => unsubscribe();
  }, [firebaseUser?.uid]);

  // Flash toast helper
  const showToast = (text: string, type: 'success' | 'error' | 'info' = 'info') => {
    setToastMessage({ text, type });
    setTimeout(() => {
      setToastMessage(null);
    }, 4000);
  };

  // Connect handler
  const handleConnect = async (connector: ConnectorDefinition) => {
    if (!firebaseUser) {
      onRequireAuth();
      return;
    }

    setConnectingId(connector.id);
    try {
      const result = await connectorService.connectConnector(
        connector.id,
        firebaseUser.uid,
        firebaseUser.email || undefined
      );

      if (result.success) {
        showToast(`${connector.name} connected successfully`, 'success');
        if (selectedConnector?.id === connector.id) {
          setIsInfoModalOpen(false);
        }
      } else {
        showToast(result.error || `Could not connect ${connector.name}`, 'error');
      }
    } catch (err: any) {
      showToast(err?.message || `Failed to connect ${connector.name}`, 'error');
    } finally {
      setConnectingId(null);
    }
  };

  // Disconnect handler
  const handleDisconnect = async (connector: ConnectorDefinition) => {
    if (!firebaseUser) return;

    if (connector.id === 'google-auth') {
      showToast('Google Authentication is your active B-Box account login session. Sign out to disconnect.', 'info');
      return;
    }

    setDisconnectingId(connector.id);
    try {
      const result = await connectorService.disconnectConnector(
        connector.id,
        firebaseUser.uid
      );

      if (result.success) {
        showToast(`${connector.name} disconnected`, 'info');
        if (selectedConnector?.id === connector.id) {
          setIsInfoModalOpen(false);
        }
      } else {
        showToast(result.error || `Could not disconnect ${connector.name}`, 'error');
      }
    } catch (err: any) {
      showToast(err?.message || `Failed to disconnect ${connector.name}`, 'error');
    } finally {
      setDisconnectingId(null);
    }
  };

  // Open info modal
  const handleOpenInfo = (connector: ConnectorDefinition) => {
    setSelectedConnector(connector);
    setIsInfoModalOpen(true);
  };

  // Check if authenticated user has genuine Google account login
  const isGoogleUser = !!firebaseUser && (
    firebaseUser.providerData.some((p) => p.providerId === 'google.com') || 
    (!!firebaseUser.email && !firebaseUser.isAnonymous)
  );

  const isConnectorConnected = (id: string) => {
    if (id === 'google-auth' && isGoogleUser) return true;
    return !!(userConnections[id] && (userConnections[id].status === 'connected' || userConnections[id].status === 'attention'));
  };

  // Filtered available connectors
  const filteredCatalog = connectorService.searchCatalog(searchQuery, AVAILABLE_CONNECTORS_CATALOG);
  
  // Genuinely connected user services for the current authenticated account
  const connectedConnectorsList = AVAILABLE_CONNECTORS_CATALOG.filter(
    (c) => isConnectorConnected(c.id)
  );

  // Available (unconnected) connectors
  const availableConnectorsList = filteredCatalog.filter(
    (c) => !isConnectorConnected(c.id)
  );

  // Filter infrastructure items
  const filteredInfrastructure = BBOX_INFRASTRUCTURE_CONNECTORS.filter((item) => {
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      item.aliases.some((a) => a.toLowerCase().includes(q))
    );
  });

  // If NOT signed in to B-Box, display clean locked state
  if (!firebaseUser) {
    return (
      <div className="w-full flex flex-col space-y-6">
        <div className={`p-8 sm:p-10 rounded-3xl text-center flex flex-col items-center justify-center transition-colors ${
          isGlass
            ? 'glass-surface'
            : (isDark ? 'bg-[#080a0f] border border-white/10 text-slate-300' : 'bg-slate-50/80 border border-slate-200 text-slate-700 shadow-sm')
        }`}>
          <div className={`w-14 h-14 rounded-2xl flex items-center justify-center mb-4 ${
            isGlass
              ? 'glass-btn-grey'
              : (isDark ? 'bg-[#0d0f15] border border-white/10 text-blue-400' : 'bg-white border border-slate-200 text-blue-600 shadow-sm')
          }`}>
            <LogIn className="w-6 h-6 text-blue-500" />
          </div>

          <h3 className={`text-lg sm:text-xl font-semibold mb-2 ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Sign in to connect your Google services
          </h3>
          
          <p className={`text-xs sm:text-sm max-w-md leading-relaxed mb-6 ${isDark ? 'text-slate-300' : 'text-slate-600'}`}>
            Sign in to B-Box AI to securely connect and manage your Google services from one place.
          </p>

          <button
            onClick={onRequireAuth}
            className={`px-6 py-3 rounded-2xl text-xs sm:text-sm font-semibold transition-all flex items-center gap-2 active:scale-95 cursor-pointer ${
              isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-md shadow-blue-600/25'
            }`}
          >
            <LogIn className="w-4 h-4" />
            <span>Sign In to B-Box</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col space-y-6">
      {/* Toast banner */}
      <AnimatePresence>
        {toastMessage && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className={`px-4 py-2.5 rounded-2xl text-xs font-medium flex items-center justify-between shadow-lg ${
              toastMessage.type === 'success'
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20'
                : toastMessage.type === 'error'
                ? 'bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/20'
                : 'bg-blue-500/15 text-blue-600 dark:text-blue-400 border border-blue-500/20'
            }`}
          >
            <div className="flex items-center gap-2">
              {toastMessage.type === 'success' && <Check className="w-4 h-4" />}
              {toastMessage.type === 'error' && <AlertCircle className="w-4 h-4" />}
              {toastMessage.type === 'info' && <Info className="w-4 h-4" />}
              <span>{toastMessage.text}</span>
            </div>
            <button onClick={() => setToastMessage(null)} className="opacity-70 hover:opacity-100 p-0.5 cursor-pointer">
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Header Info Note */}
      <div className={`p-4 rounded-2xl text-xs leading-relaxed transition-colors ${
        isGlass
          ? 'glass-surface'
          : (isDark ? 'bg-[#080a0f] border border-white/10 text-slate-300' : 'bg-slate-50/80 border border-slate-200 text-slate-600')
      }`}>
        <p className={`font-semibold mb-0.5 ${isDark ? 'text-slate-100' : 'text-slate-900'}`}>
          Account Workspace &amp; External Integrations
        </p>
        <p className={isDark ? 'text-slate-300' : 'text-slate-600'}>
          Connections are account-specific, fully optional, and can be disconnected at any time. Disconnecting removes access without deleting your Google files or data.
        </p>
      </div>

      {/* Search Bar with Typing-Reactive Illumination */}
      <div
        {...searchGlow.wrapperProps}
        className="relative w-full search-glow-wrapper rounded-2xl"
      >
        {isGlass && <div className="search-glow-backdrop" />}
        <div className={`relative z-10 flex items-center rounded-2xl transition-all ${
          isGlass
            ? 'glass-input search-glow-surface'
            : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-slate-50/80 border border-slate-200')
        }`}>
          <div className="pl-3.5 flex items-center pointer-events-none">
            <Search className={`w-4 h-4 ${isDark ? 'text-slate-400' : 'text-slate-500'}`} />
          </div>
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              searchGlow.triggerTypingGlow(e.currentTarget, e.target.value.length);
            }}
            onFocus={searchGlow.inputProps.onFocus}
            onBlur={searchGlow.inputProps.onBlur}
            onKeyUp={searchGlow.inputProps.onKeyUp}
            onClick={searchGlow.inputProps.onClick}
            placeholder="Search apps and services (e.g., Drive, Gmail, Calendar, Sheets, SQL)..."
            className={`w-full pl-3 pr-10 py-2.5 bg-transparent text-xs sm:text-sm outline-none ${
              isDark ? 'text-white placeholder-slate-400' : 'text-slate-900 placeholder-slate-500'
            }`}
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery('')}
              className="pr-3.5 flex items-center text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* 1. CONNECTED SECTION (Only if user has active connections) */}
      {connectedConnectorsList.length > 0 && (
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className={`text-[11px] font-bold tracking-wider uppercase ${
              theme === 'dark' ? 'text-slate-400' : 'text-slate-500'
            }`}>
              CONNECTED ({connectedConnectorsList.length})
            </h3>
            <span className="text-[11px] text-emerald-500 font-medium flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              User Services
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {connectedConnectorsList.map((connector) => {
              const rec = userConnections[connector.id] || (
                connector.id === 'google-auth' && isGoogleUser ? {
                  id: 'google-auth',
                  name: connector.name,
                  provider: connector.provider,
                  status: 'connected' as const,
                  accountEmail: firebaseUser?.email || undefined,
                  connectedAt: Date.now(),
                  userId: firebaseUser?.uid || ''
                } : undefined
              );
              const isDisconnecting = disconnectingId === connector.id;
              const isAttention = rec?.status === 'attention';

              return (
                <div
                  key={connector.id}
                  className={`glass-enter-smooth p-4 rounded-2xl transition-all flex flex-col justify-between ${
                    isGlass
                      ? `glass-card glass-surface ${isAttention ? '!border-amber-500/40' : '!border-emerald-500/35'}`
                      : `border ${
                          isAttention
                            ? isDark
                              ? 'bg-[#080a0f] border-amber-500/30'
                              : 'bg-white border-amber-500/30'
                            : isDark
                              ? 'bg-[#080a0f] border-emerald-500/30 shadow-sm hover:border-emerald-500/50'
                              : 'bg-white border-emerald-500/30 shadow-[0_2px_12px_rgba(16,185,129,0.08)] hover:border-emerald-500/50'
                        }`
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div 
                      onClick={() => handleOpenInfo(connector)}
                      className="flex items-center gap-3 cursor-pointer flex-1 min-w-0"
                    >
                      <div className={`p-2.5 rounded-xl shrink-0 ${
                        isGlass ? 'glass-btn-grey' : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-slate-100')
                      }`}>
                        <ConnectorLogo id={connector.id} className="w-6 h-6" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <h4 className={`font-semibold text-sm truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>{connector.name}</h4>
                          <span className={`w-2 h-2 rounded-full inline-block shrink-0 ${
                            isAttention ? 'bg-amber-500' : 'bg-emerald-500 animate-pulse'
                          }`} />
                        </div>
                        <p className={`text-[11px] font-medium truncate ${
                          isAttention 
                            ? 'text-amber-500' 
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}>
                          {isAttention 
                            ? 'Connection needs attention' 
                            : `Connected ${rec?.accountEmail ? `• ${rec.accountEmail}` : ''}`
                          }
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {isAttention ? (
                        <button
                          onClick={() => handleConnect(connector)}
                          disabled={connectingId === connector.id}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-semibold bg-amber-500/15 hover:bg-amber-500/25 text-amber-600 dark:text-amber-400 border border-amber-500/30 transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <RotateCcw className="w-3 h-3" />
                          <span>Reconnect</span>
                        </button>
                      ) : (
                        <button
                          onClick={() => handleDisconnect(connector)}
                          disabled={isDisconnecting}
                          className="px-3 py-1.5 rounded-xl text-[11px] font-medium bg-rose-500/15 hover:bg-rose-500/25 text-rose-500 border border-rose-500/25 transition-colors shrink-0 active:scale-95 disabled:opacity-50 cursor-pointer"
                          title="Disconnect service"
                        >
                          {isDisconnecting ? 'Disconnecting...' : 'Disconnect'}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Empty State when no connections */}
      {connectedConnectorsList.length === 0 && !searchQuery && (
        <div className={`p-5 rounded-2xl text-center transition-colors ${
          isGlass
            ? 'glass-surface'
            : (isDark ? 'bg-[#080a0f] border border-white/10' : 'bg-slate-50/50 border border-slate-200/60')
        }`}>
          <p className={`text-sm font-semibold ${isDark ? 'text-slate-200' : 'text-slate-700'}`}>
            No connections yet
          </p>
          <p className={`text-xs mt-0.5 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Connect an app below to extend what B-Box AI can do.
          </p>
        </div>
      )}

      {/* 2. B-BOX INFRASTRUCTURE SECTION */}
      {filteredInfrastructure.length > 0 && (
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h3 className={`text-[11px] font-bold tracking-wider uppercase ${
              isDark ? 'text-slate-400' : 'text-slate-500'
            }`}>
              B-BOX INFRASTRUCTURE
            </h3>
            <span className="text-[11px] text-blue-500 font-medium flex items-center gap-1">
              <Shield className="w-3 h-3" />
              Core System
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {filteredInfrastructure.map((infra) => {
              const liveStatus = infraStatuses.find((s) => s.id === infra.id);
              const isConfigured = liveStatus ? liveStatus.isReady : true;

              return (
                <div
                  key={infra.id}
                  onClick={() => handleOpenInfo(infra)}
                  className={`glass-enter-smooth p-3.5 rounded-2xl transition-all cursor-pointer flex items-center justify-between gap-3 ${
                    isGlass
                      ? 'glass-card glass-surface'
                      : `border ${isDark ? 'bg-[#080a0f] border-white/10 hover:border-blue-500/40' : 'bg-white border-slate-200 hover:border-blue-500/40'}`
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className={`p-2.5 rounded-xl shrink-0 ${
                      isGlass ? 'glass-btn-grey' : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-slate-100')
                    }`}>
                      <ConnectorLogo id={infra.id} className="w-5 h-5" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <h4 className={`font-semibold text-xs sm:text-sm truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>{infra.name}</h4>
                        <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                          isConfigured ? 'bg-emerald-500' : 'bg-amber-500'
                        }`} />
                      </div>
                      <p className={`text-[11px] truncate ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                        {isConfigured ? 'System Infrastructure • Connected' : 'Setup Required'}
                      </p>
                    </div>
                  </div>

                  <span className={`text-[11px] px-2.5 py-1 rounded-lg font-medium shrink-0 ${
                    isConfigured
                      ? isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-700'
                      : isDark ? 'bg-amber-500/15 text-amber-400' : 'bg-amber-50 text-amber-700'
                  }`}>
                    {isConfigured ? 'Active' : 'Setup'}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 3. AVAILABLE CONNECTORS SECTION */}
      <div className="space-y-3 pt-2">
        <div className="flex items-center justify-between">
          <h3 className={`text-[11px] font-bold tracking-wider uppercase ${
            isDark ? 'text-slate-400' : 'text-slate-500'
          }`}>
            AVAILABLE CONNECTORS ({availableConnectorsList.length})
          </h3>
          {searchQuery && (
            <span className="text-[11px] text-slate-500">
              Filtered by "{searchQuery}"
            </span>
          )}
        </div>

        {availableConnectorsList.length === 0 ? (
          <div className={`p-8 rounded-2xl text-center ${
            isGlass
              ? 'glass-surface'
              : (isDark ? 'bg-[#080a0f] border border-white/10' : 'bg-slate-50/50 border border-slate-200')
          }`}>
            <p className={`text-xs ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
              No matching connectors found for "{searchQuery}".
            </p>
            <button
              onClick={() => setSearchQuery('')}
              className="mt-2 text-xs text-blue-500 hover:underline font-medium cursor-pointer"
            >
              Clear search filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {availableConnectorsList.map((connector) => {
              const isConnecting = connectingId === connector.id;

              return (
                <div
                  key={connector.id}
                  className={`glass-enter-smooth p-4 rounded-2xl transition-all flex flex-col justify-between gap-3 ${
                    isGlass
                      ? 'glass-card glass-surface'
                      : `border ${isDark ? 'bg-[#080a0f] border-white/10 hover:border-white/20' : 'bg-white border-slate-200/90 hover:border-slate-300'}`
                  }`}
                >
                  <div 
                    onClick={() => handleOpenInfo(connector)}
                    className="flex items-start gap-3 cursor-pointer"
                  >
                    <div className={`p-2.5 rounded-xl shrink-0 mt-0.5 ${
                      isGlass ? 'glass-btn-grey' : (isDark ? 'bg-[#0d0f15] border border-white/10' : 'bg-slate-100')
                    }`}>
                      <ConnectorLogo id={connector.id} className="w-6 h-6" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <h4 className={`font-semibold text-xs sm:text-sm truncate ${isDark ? 'text-white' : 'text-slate-900'}`}>{connector.name}</h4>
                        <span className={`text-[10px] uppercase font-bold tracking-wider ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
                          {connector.category}
                        </span>
                      </div>
                      <p className={`text-[11px] line-clamp-2 mt-1 leading-snug ${
                        isDark ? 'text-slate-300' : 'text-slate-600'
                      }`}>
                        {connector.description}
                      </p>
                    </div>
                  </div>

                  <div className={`pt-2 border-t flex items-center justify-between gap-2 ${
                    isDark ? 'border-white/10' : 'border-slate-200/70'
                  }`}>
                    <button
                      onClick={() => handleOpenInfo(connector)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-medium transition-colors flex items-center gap-1 cursor-pointer ${
                        isGlass ? 'glass-btn-grey' : (isDark ? 'text-slate-400 hover:text-slate-200' : 'text-slate-500 hover:text-slate-800')
                      }`}
                    >
                      <Info className="w-3 h-3" />
                      Details
                    </button>

                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleConnect(connector);
                      }}
                      disabled={isConnecting}
                      className={`px-4 py-1.5 rounded-xl text-xs font-semibold transition-all flex items-center gap-1.5 active:scale-95 disabled:opacity-50 cursor-pointer ${
                        isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-500 text-white shadow-sm shadow-blue-600/20'
                      }`}
                    >
                      {isConnecting ? (
                        <>
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          <span>Authorizing…</span>
                        </>
                      ) : (
                        <span>Connect</span>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Detailed Connector Info Modal */}
      <ConnectorInfoModal
        isOpen={isInfoModalOpen}
        onClose={() => setIsInfoModalOpen(false)}
        connector={selectedConnector}
        connectionRecord={selectedConnector ? userConnections[selectedConnector.id] : undefined}
        theme={theme}
        uiStyle={uiStyle}
        onConnect={handleConnect}
        onDisconnect={handleDisconnect}
        isConnecting={selectedConnector ? connectingId === selectedConnector.id : false}
        isDisconnecting={selectedConnector ? disconnectingId === selectedConnector.id : false}
        isAuthenticated={!!firebaseUser}
        onRequireAuth={onRequireAuth}
      />
    </div>
  );
};
