import { 
  collection, 
  doc, 
  setDoc, 
  deleteDoc, 
  onSnapshot, 
  getDocs,
  Unsubscribe 
} from 'firebase/firestore';
import { GoogleAuthProvider, signInWithPopup } from 'firebase/auth';
import { db, auth, storage, handleFirestoreError } from '../lib/firebase';
import { ConnectorDefinition, UserConnectionRecord } from '../types/connector';
import { AVAILABLE_CONNECTORS_CATALOG, BBOX_INFRASTRUCTURE_CONNECTORS } from './connectorRegistry';

// In-memory token cache for authorized connector scopes
const memoryConnectorTokens: Map<string, { token: string; expiresAt: number; scopes: string[] }> = new Map();

export interface InfrastructureStatus {
  id: string;
  name: string;
  status: 'connected' | 'setup_required' | 'attention';
  provider: string;
  isReady: boolean;
  details?: string;
}

export class ConnectorService {
  /**
   * Subscribe to real-time connection status for the authenticated user
   */
  subscribeUserConnections(
    userId: string, 
    onUpdate: (connections: Record<string, UserConnectionRecord>) => void,
    onError?: (error: any) => void
  ): Unsubscribe {
    if (!userId) {
      onUpdate({});
      return () => {};
    }

    const colRef = collection(db, 'users', userId, 'connections');
    
    return onSnapshot(
      colRef,
      (snapshot) => {
        const connectionsMap: Record<string, UserConnectionRecord> = {};
        snapshot.forEach((docSnap) => {
          const data = docSnap.data() as UserConnectionRecord;
          if (data && (data.id || docSnap.id)) {
            const connectorId = data.id || docSnap.id;
            connectionsMap[connectorId] = {
              ...data,
              id: connectorId
            };
          }
        });
        onUpdate(connectionsMap);
      },
      (error) => {
        console.error(`Error loading connections for user ${userId}:`, error);
        if (onError) onError(error);
        try {
          handleFirestoreError(error, 'list', `users/${userId}/connections`);
        } catch (e) {
          // Quiet handled error
        }
      }
    );
  }

  /**
   * Fetch one-time snapshot of user connections
   */
  async getUserConnections(userId: string): Promise<Record<string, UserConnectionRecord>> {
    if (!userId) return {};
    try {
      const colRef = collection(db, 'users', userId, 'connections');
      const snapshot = await getDocs(colRef);
      const connectionsMap: Record<string, UserConnectionRecord> = {};
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as UserConnectionRecord;
        if (data && (data.id || docSnap.id)) {
          const connectorId = data.id || docSnap.id;
          connectionsMap[connectorId] = {
            ...data,
            id: connectorId
          };
        }
      });
      return connectionsMap;
    } catch (error) {
      try {
        handleFirestoreError(error, 'list', `users/${userId}/connections`);
      } catch (e) {
        // Quiet handled
      }
      return {};
    }
  }

  /**
   * Check real configuration status of B-Box core infrastructure
   */
  getInfrastructureServices(): InfrastructureStatus[] {
    const isAuthReady = !!auth && !!auth.app;
    const isFirestoreReady = !!db && !!db.app;
    const isStorageReady = !!storage && !!storage.app;

    return [
      {
        id: 'firebase-auth',
        name: 'Firebase Authentication',
        provider: 'Google Firebase',
        status: isAuthReady ? 'connected' : 'setup_required',
        isReady: isAuthReady,
        details: isAuthReady ? 'Active identity & session manager' : 'Auth configuration required'
      },
      {
        id: 'cloud-firestore',
        name: 'Cloud Firestore',
        provider: 'Google Cloud Firebase',
        status: isFirestoreReady ? 'connected' : 'setup_required',
        isReady: isFirestoreReady,
        details: isFirestoreReady ? 'Real-time cloud database connected' : 'Database configuration required'
      },
      {
        id: 'firebase-storage',
        name: 'Firebase Storage / Cloud Storage',
        provider: 'Google Cloud Firebase',
        status: isStorageReady ? 'connected' : 'setup_required',
        isReady: isStorageReady,
        details: isStorageReady ? 'Cloud object storage configured' : 'Storage bucket configuration required'
      }
    ];
  }

  /**
   * Initiate official authorization / connection flow for a connector
   */
  async connectConnector(
    connectorId: string, 
    userId: string, 
    userEmail?: string,
    metadata?: Record<string, any>
  ): Promise<{ success: boolean; error?: string; record?: UserConnectionRecord }> {
    const connector = AVAILABLE_CONNECTORS_CATALOG.find((c) => c.id === connectorId);
    if (!connector) {
      return { success: false, error: `Connector '${connectorId}' not found in catalog.` };
    }

    if (!userId) {
      return { success: false, error: 'Authentication required. Please sign in to connect this service.' };
    }

    try {
      let scopesGranted: string[] = [];
      const cacheKey = `${userId}:${connectorId}`;
      const existingTokenCache = memoryConnectorTokens.get(cacheKey);

      // Check if we already have valid, unexpired token authorization for all required scopes
      const hasValidExistingAuth = existingTokenCache && 
        existingTokenCache.expiresAt > Date.now() &&
        (!connector.requiredScopes || connector.requiredScopes.every(s => existingTokenCache.scopes.includes(s)));

      // Google Workspace / Google Auth Flow
      if (connector.type === 'workspace' || connector.type === 'auth') {
        if (!hasValidExistingAuth) {
          const provider = new GoogleAuthProvider();

          // Smooth 1-click UX: Use the current B-Box Google account login_hint so user doesn't have to choose account again
          const accountEmail = userEmail || auth.currentUser?.email;
          if (accountEmail) {
            provider.setCustomParameters({
              login_hint: accountEmail
            });
          }

          // Request ONLY the least-privilege scopes required for this specific connector
          if (connector.requiredScopes && connector.requiredScopes.length > 0) {
            connector.requiredScopes.forEach((scope) => {
              provider.addScope(scope);
            });
          }

          // Trigger official Google authorization popup
          const authResult = await signInWithPopup(auth, provider);
          const credential = GoogleAuthProvider.credentialFromResult(authResult);
          
          if (credential?.accessToken) {
            // Cache token with 1 hour expiration
            memoryConnectorTokens.set(cacheKey, {
              token: credential.accessToken,
              expiresAt: Date.now() + 3600 * 1000,
              scopes: connector.requiredScopes || []
            });
          }
        }
        
        scopesGranted = connector.requiredScopes || [];
      } else if (connector.type === 'developer') {
        // Developer service configuration (e.g. Cloud SQL / Google Maps Platform)
        scopesGranted = connector.requiredScopes || ['gcp.platform.service'];
      }

      const effectiveEmail = userEmail || auth.currentUser?.email || undefined;

      const connectionRecord: UserConnectionRecord = {
        id: connector.id,
        provider: connector.provider,
        name: connector.name,
        status: 'connected',
        connectedAt: Date.now(),
        accountEmail: effectiveEmail,
        userId: userId,
        scopes: scopesGranted,
        metadata: metadata || {}
      };

      const docRef = doc(db, 'users', userId, 'connections', connectorId);
      await setDoc(docRef, connectionRecord);

      return { success: true, record: connectionRecord };
    } catch (error: any) {
      console.error(`Authorization error for ${connector.name}:`, error);
      
      // User cancelled / closed popup
      if (error?.code === 'auth/popup-closed-by-user' || error?.code === 'auth/cancelled-popup-request') {
        return { success: false, error: 'Authorization was cancelled before completion.' };
      }
      
      if (error?.code === 'auth/popup-blocked') {
        return { success: false, error: 'Authorization popup was blocked by the browser. Please allow popups for B-Box AI.' };
      }

      if (error?.code === 'auth/account-exists-with-different-credential') {
        return { success: false, error: 'An account already exists with different credentials. Please use the matching account.' };
      }

      return { 
        success: false, 
        error: error?.message || 'Failed to complete authorization. Please verify permissions and retry.' 
      };
    }
  }

  /**
   * Disconnect an active connector for the user without deleting external data
   */
  async disconnectConnector(
    connectorId: string, 
    userId: string
  ): Promise<{ success: boolean; error?: string }> {
    if (!userId) {
      return { success: false, error: 'User not authenticated.' };
    }

    try {
      const docRef = doc(db, 'users', userId, 'connections', connectorId);
      await deleteDoc(docRef);
      
      // Clear in-memory token cache
      memoryConnectorTokens.delete(`${userId}:${connectorId}`);
      
      return { success: true };
    } catch (error: any) {
      console.error(`Error disconnecting ${connectorId}:`, error);
      try {
        handleFirestoreError(error, 'delete', `users/${userId}/connections/${connectorId}`);
      } catch (e) {
        // Quiet handled
      }
      return { success: false, error: error?.message || 'Failed to disconnect service.' };
    }
  }

  /**
   * Search connectors catalog by query with alias support
   */
  searchCatalog(
    query: string, 
    catalog: ConnectorDefinition[] = AVAILABLE_CONNECTORS_CATALOG
  ): ConnectorDefinition[] {
    const cleanQuery = query.trim().toLowerCase();
    if (!cleanQuery) return catalog;

    return catalog.filter((connector) => {
      // 1. Direct name match
      if (connector.name.toLowerCase().includes(cleanQuery)) return true;
      // 2. Direct description match
      if (connector.description.toLowerCase().includes(cleanQuery)) return true;
      // 3. Provider match
      if (connector.provider.toLowerCase().includes(cleanQuery)) return true;
      // 4. Category match
      if (connector.category.toLowerCase().includes(cleanQuery)) return true;
      // 5. Aliases match
      if (connector.aliases.some((alias) => alias.toLowerCase().includes(cleanQuery) || cleanQuery.includes(alias.toLowerCase()))) {
        return true;
      }
      return false;
    });
  }

  /**
   * Get cached access token for a connector if authorized and unexpired
   */
  getCachedToken(userId: string, connectorId: string): string | null {
    const cache = memoryConnectorTokens.get(`${userId}:${connectorId}`);
    if (cache && cache.expiresAt > Date.now()) {
      return cache.token;
    }
    return null;
  }
}

export const connectorService = new ConnectorService();
