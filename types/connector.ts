export type ConnectorCategory = 
  | 'google'
  | 'productivity'
  | 'storage'
  | 'communication'
  | 'development'
  | 'education'
  | 'database'
  | 'maps';

export type ConnectorStatus = 'connected' | 'disconnected' | 'attention' | 'loading' | 'connecting';

export type ConnectorType = 'workspace' | 'developer' | 'infrastructure' | 'auth';

export interface ConnectorInfoContent {
  whatItIs: string;
  whyUseful: string;
  whatBBoxCanDo: string;
  informationAccessed: string;
  permissionsRequested: string;
  isOptional: boolean;
}

export interface ConnectorDefinition {
  id: string;
  provider: string;
  name: string;
  description: string;
  category: ConnectorCategory;
  type: ConnectorType;
  capabilities: string[];
  requiredScopes?: string[];
  informationContent: ConnectorInfoContent;
  aliases: string[];
  isInfrastructure?: boolean;
  setupRequired?: boolean;
  setupInstructions?: string;
}

export interface UserConnectionRecord {
  id: string;
  provider: string;
  name: string;
  status: 'connected' | 'disconnected' | 'attention';
  connectedAt: number;
  accountEmail?: string;
  userId: string;
  scopes?: string[];
  metadata?: Record<string, any>;
}
