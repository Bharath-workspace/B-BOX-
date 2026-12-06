import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  FolderGit2, 
  FileSpreadsheet, 
  Mail, 
  Calendar, 
  FileText, 
  Presentation, 
  CheckSquare, 
  MessageSquare, 
  FileCheck, 
  StickyNote, 
  Video, 
  Users, 
  GraduationCap, 
  MousePointerClick,
  MapPin,
  X,
  Search,
  ExternalLink,
  Plus,
  Loader2,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Sparkles,
  Link,
  ArrowRight
} from 'lucide-react';
import { User } from 'firebase/auth';
import { workspaceService, WorkspaceFile, CalendarEvent, GmailMessage, GoogleTask, GoogleContact, ClassroomCourse } from '../services/workspaceService';
import { connectorService } from '../services/connectorService';
import { ConnectorLogo } from './ConnectorLogo';
import { GoogleMapsViewer } from './GoogleMapsViewer';

interface WorkspaceHubProps {
  isOpen: boolean;
  onClose: () => void;
  theme: 'light' | 'dark';
  uiStyle?: 'glass' | 'classic';
  firebaseUser: User | null;
  onRequireAuth: () => void;
  onInsertContextToChat?: (text: string) => void;
  initialTab?: string;
}

type WorkspaceTab = 
  | 'drive' 
  | 'sheets' 
  | 'gmail' 
  | 'calendar' 
  | 'docs' 
  | 'slides' 
  | 'tasks' 
  | 'chat' 
  | 'forms' 
  | 'keep' 
  | 'meet' 
  | 'contacts' 
  | 'picker' 
  | 'classroom' 
  | 'maps';

interface TabItem {
  id: WorkspaceTab;
  label: string;
  connectorId: string;
  icon: any;
  color: string;
  description: string;
}

const TABS: TabItem[] = [
  { id: 'drive', label: 'Drive', connectorId: 'google-drive', icon: FolderGit2, color: 'text-amber-500', description: 'Search & browse Drive files' },
  { id: 'sheets', label: 'Sheets', connectorId: 'google-sheets', icon: FileSpreadsheet, color: 'text-emerald-500', description: 'Create & analyze spreadsheets' },
  { id: 'gmail', label: 'Gmail', connectorId: 'gmail', icon: Mail, color: 'text-red-500', description: 'Check inbox & draft emails' },
  { id: 'calendar', label: 'Calendar', connectorId: 'google-calendar', icon: Calendar, color: 'text-blue-500', description: 'Schedule & upcoming meetings' },
  { id: 'docs', label: 'Docs', connectorId: 'google-docs', icon: FileText, color: 'text-blue-600', description: 'Create & edit documents' },
  { id: 'slides', label: 'Slides', connectorId: 'google-slides', icon: Presentation, color: 'text-amber-600', description: 'Create presentation slide decks' },
  { id: 'tasks', label: 'Tasks', connectorId: 'google-tasks', icon: CheckSquare, color: 'text-blue-400', description: 'Track to-dos and action items' },
  { id: 'chat', label: 'Chat', connectorId: 'google-chat', icon: MessageSquare, color: 'text-emerald-600', description: 'Team spaces and conversations' },
  { id: 'forms', label: 'Forms', connectorId: 'google-forms', icon: FileCheck, color: 'text-purple-500', description: 'Surveys and form questionnaires' },
  { id: 'keep', label: 'Keep', connectorId: 'google-keep', icon: StickyNote, color: 'text-amber-400', description: 'Quick notes and scratchpad' },
  { id: 'meet', label: 'Meet', connectorId: 'google-meet', icon: Video, color: 'text-emerald-500', description: 'Instant video calls & conference' },
  { id: 'contacts', label: 'Contacts', connectorId: 'google-contacts', icon: Users, color: 'text-indigo-500', description: 'Search directory and address book' },
  { id: 'picker', label: 'Picker', connectorId: 'google-picker', icon: MousePointerClick, color: 'text-rose-500', description: 'Granular file selector dialog' },
  { id: 'classroom', label: 'Classroom', connectorId: 'google-classroom', icon: GraduationCap, color: 'text-emerald-700', description: 'Courses & coursework rosters' },
  { id: 'maps', label: 'Maps', connectorId: 'google-maps', icon: MapPin, color: 'text-emerald-500', description: 'Interactive Google Maps Platform' }
];

export const WorkspaceHub: React.FC<WorkspaceHubProps> = ({
  isOpen,
  onClose,
  theme,
  uiStyle = 'glass',
  firebaseUser,
  onRequireAuth,
  onInsertContextToChat,
  initialTab = 'drive'
}) => {
  const [activeTab, setActiveTab] = useState<WorkspaceTab>((initialTab as WorkspaceTab) || 'drive');
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  // Tab data states
  const [driveFiles, setDriveFiles] = useState<WorkspaceFile[]>([]);
  const [calendarEvents, setCalendarEvents] = useState<CalendarEvent[]>([]);
  const [gmailMessages, setGmailMessages] = useState<GmailMessage[]>([]);
  const [tasks, setTasks] = useState<GoogleTask[]>([]);
  const [contacts, setContacts] = useState<GoogleContact[]>([]);
  const [classroomCourses, setClassroomCourses] = useState<ClassroomCourse[]>([]);
  
  // Creation input states
  const [newItemTitle, setNewItemTitle] = useState('');
  const [newItemNotes, setNewItemNotes] = useState('');
  const [newItemDate, setNewItemDate] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [createdUrl, setCreatedUrl] = useState<{ url: string; label: string } | null>(null);

  const isDark = theme === 'dark';
  const isGlass = uiStyle === 'glass';

  // Helper for notification toast
  const showToast = (msg: string, isErr = false) => {
    if (isErr) {
      setError(msg);
      setTimeout(() => setError(null), 5000);
    } else {
      setSuccessMsg(msg);
      setTimeout(() => setSuccessMsg(null), 4000);
    }
  };

  // Load data for active tab
  const loadActiveTabData = async () => {
    if (activeTab === 'maps' || activeTab === 'picker') return;

    if (!firebaseUser) {
      return;
    }

    setIsLoading(true);
    setError(null);
    try {
      if (activeTab === 'drive') {
        const files = await workspaceService.listDriveFiles(20);
        setDriveFiles(files);
      } else if (activeTab === 'calendar') {
        const events = await workspaceService.listCalendarEvents(15);
        setCalendarEvents(events);
      } else if (activeTab === 'gmail') {
        const msgs = await workspaceService.listGmailMessages(10);
        setGmailMessages(msgs);
      } else if (activeTab === 'tasks') {
        const tList = await workspaceService.listTasks(25);
        setTasks(tList);
      } else if (activeTab === 'contacts') {
        const cList = await workspaceService.listContacts(20);
        setContacts(cList);
      } else if (activeTab === 'classroom') {
        const courses = await workspaceService.listClassroomCourses(20);
        setClassroomCourses(courses);
      }
    } catch (err: any) {
      console.error(`Error loading workspace tab ${activeTab}:`, err);
      setError(err?.message || 'Failed to load workspace data. Please verify your connection.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadActiveTabData();
    }
  }, [isOpen, activeTab, firebaseUser]);

  // Action Handlers
  const handleCreateSheet = async () => {
    if (!firebaseUser) { onRequireAuth(); return; }
    setIsLoading(true);
    try {
      const res = await workspaceService.createSpreadsheet(newItemTitle || 'B-Box Analysis Sheet');
      setCreatedUrl({ url: res.spreadsheetUrl, label: 'Open Google Sheet' });
      showToast('Spreadsheet created successfully!');
      setNewItemTitle('');
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateDoc = async () => {
    if (!firebaseUser) { onRequireAuth(); return; }
    setIsLoading(true);
    try {
      const res = await workspaceService.createDocument(newItemTitle || 'B-Box Document');
      setCreatedUrl({ url: `https://docs.google.com/document/d/${res.documentId}/edit`, label: 'Open Google Doc' });
      showToast('Document created successfully!');
      setNewItemTitle('');
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateSlide = async () => {
    if (!firebaseUser) { onRequireAuth(); return; }
    setIsLoading(true);
    try {
      const res = await workspaceService.createPresentation(newItemTitle || 'B-Box Presentation');
      setCreatedUrl({ url: `https://docs.google.com/presentation/d/${res.presentationId}/edit`, label: 'Open Google Slides' });
      showToast('Presentation created successfully!');
      setNewItemTitle('');
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateTask = async () => {
    if (!firebaseUser) { onRequireAuth(); return; }
    if (!newItemTitle.trim()) return;
    setIsLoading(true);
    try {
      await workspaceService.createTask(newItemTitle, newItemNotes, newItemDate || undefined);
      showToast('Task added to Google Tasks!');
      setNewItemTitle('');
      setNewItemNotes('');
      setNewItemDate('');
      loadActiveTabData();
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateCalendarEvent = async () => {
    if (!firebaseUser) { onRequireAuth(); return; }
    if (!newItemTitle.trim()) return;
    setIsLoading(true);
    try {
      const start = newItemDate || new Date(Date.now() + 3600000).toISOString();
      const end = new Date(new Date(start).getTime() + 3600000).toISOString();
      await workspaceService.createCalendarEvent({
        summary: newItemTitle,
        description: newItemNotes || 'Created via B-Box AI Workspace',
        startTime: start,
        endTime: end
      });
      showToast('Calendar event scheduled!');
      setNewItemTitle('');
      setNewItemNotes('');
      setNewItemDate('');
      loadActiveTabData();
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleCreateInstantMeet = async () => {
    if (!firebaseUser) { onRequireAuth(); return; }
    setIsLoading(true);
    try {
      const meet = await workspaceService.createInstantMeeting(newItemTitle || 'B-Box Video Call');
      setCreatedUrl({ url: meet.meetingUrl, label: 'Join Google Meet' });
      showToast('Google Meet space generated!');
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setIsLoading(false);
    }
  };

  const handleTriggerPicker = async () => {
    if (!firebaseUser) { onRequireAuth(); return; }
    setIsLoading(true);
    try {
      await workspaceService.openGooglePicker((picked) => {
        showToast(`Picked: ${picked.name}`);
        if (onInsertContextToChat) {
          onInsertContextToChat(`[Google Drive File Attached: ${picked.name}] (${picked.url})`);
        }
      });
    } catch (err: any) {
      showToast(err.message, true);
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div id="workspace-hub-modal-overlay" className={`fixed inset-0 z-50 flex items-center justify-center p-4 backdrop-blur-md ${isDark ? 'bg-black/65' : 'bg-slate-900/25'}`}>
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
          className={`relative w-full max-w-5xl h-[85vh] max-h-[800px] flex flex-col rounded-3xl shadow-2xl border overflow-hidden ${
            isGlass
              ? `glass-panel-elevated ${isDark ? 'text-white' : 'text-slate-900'}`
              : isDark ? 'bg-[#080a0f] border-white/10 text-white' : 'bg-white border-neutral-200 text-neutral-900'
          }`}
        >
          {/* Header */}
          <div className={`px-6 py-4 border-b flex items-center justify-between ${
            isGlass
              ? isDark ? 'border-white/10 bg-black/45' : 'border-slate-200/70 bg-white/45'
              : isDark ? 'border-white/10 bg-[#0d0f15]' : 'border-neutral-200 bg-neutral-50'
          }`}>
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-500/20 via-emerald-500/20 to-amber-500/20 flex items-center justify-center border border-white/20 shadow-sm">
                <Sparkles className="w-5 h-5 text-emerald-500" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-bold text-base tracking-tight">Google Workspace & Maps Hub</h2>
                  <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-500 font-bold border border-emerald-500/20">
                    Live Integrated
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Drive, Sheets, Gmail, Calendar, Docs, Slides, Tasks, Meet, Maps & more
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                id="workspace-refresh-btn"
                onClick={loadActiveTabData}
                disabled={isLoading}
                title="Refresh Workspace Data"
                className={`p-2 rounded-xl transition-colors border cursor-pointer ${
                  isGlass
                    ? 'glass-btn-grey'
                    : isDark ? 'border-white/10 bg-[#0d0f15] text-neutral-300 hover:bg-white/10' : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100'
                }`}
              >
                <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin' : ''}`} />
              </button>
              <button
                id="workspace-close-btn"
                onClick={onClose}
                className={`p-2 rounded-xl transition-colors cursor-pointer ${
                  isGlass
                    ? 'glass-btn-grey'
                    : isDark ? 'hover:bg-white/10 text-neutral-400 hover:text-white' : 'hover:bg-neutral-200 text-neutral-500 hover:text-black'
                }`}
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Toast / Notification Banner */}
          {error && (
            <div className="px-6 py-2.5 bg-red-500/10 text-red-500 text-xs border-b border-red-500/20 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0" />
                <span>{error}</span>
              </div>
              {!firebaseUser && (
                <button
                  onClick={onRequireAuth}
                  className="px-2.5 py-1 bg-red-500 text-white rounded text-[11px] font-semibold hover:bg-red-600"
                >
                  Sign In with Google
                </button>
              )}
            </div>
          )}
          {successMsg && (
            <div className="px-6 py-2.5 bg-emerald-500/10 text-emerald-500 text-xs border-b border-emerald-500/20 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          {/* Body Container with Sidebar Tabs */}
          <div className="flex-1 flex overflow-hidden">
            {/* Left Nav Tabs */}
            <div className={`w-52 border-r p-2 overflow-y-auto space-y-1 ${
              isGlass
                ? isDark ? 'border-white/10 bg-black/25' : 'border-slate-200/70 bg-white/35'
                : isDark ? 'border-white/10 bg-[#06080d]' : 'border-neutral-200 bg-neutral-50/50'
            }`}>
              <div className="px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400 font-mono">
                Google Services
              </div>
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isSelected = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    id={`workspace-tab-${tab.id}`}
                    onClick={() => {
                      setActiveTab(tab.id);
                      setCreatedUrl(null);
                    }}
                    className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all cursor-pointer ${
                      isSelected
                        ? isGlass
                          ? 'glass-btn-primary font-semibold'
                          : isDark
                            ? 'bg-[#0d0f15] text-white shadow-sm border border-white/15 font-semibold'
                            : 'bg-white text-neutral-900 shadow-sm border border-neutral-200 font-semibold'
                        : isDark
                        ? 'text-slate-400 hover:text-slate-100 hover:bg-white/5'
                        : 'text-slate-600 hover:text-slate-900 hover:bg-white/60'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isSelected && isGlass ? 'text-white' : tab.color}`} />
                    <span className="truncate">{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Right Stage Panel */}
            <div className="flex-1 flex flex-col overflow-y-auto p-6">
              {/* If user not logged in for personal workspace data */}
              {!firebaseUser && activeTab !== 'maps' && (
                <div className={`mb-6 p-4 rounded-xl border flex items-center justify-between ${
                  isGlass
                    ? 'glass-card glass-surface'
                    : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-blue-50/50 border-blue-200'
                }`}>
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-blue-500/10 text-blue-500 flex items-center justify-center font-bold">
                      G
                    </div>
                    <div>
                      <h4 className="text-xs font-semibold">Sign in with Google required</h4>
                      <p className={`text-[11px] ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>
                        Authorize your account to sync your personal Google Workspace items.
                      </p>
                    </div>
                  </div>
                  <button
                    onClick={onRequireAuth}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors shadow-sm cursor-pointer ${
                      isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-700 text-white'
                    }`}
                  >
                    Authorize Account
                  </button>
                </div>
              )}

              {/* Created URL Action Card */}
              {createdUrl && (
                <div className={`mb-6 p-4 rounded-xl border ${isDark ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-emerald-50 border-emerald-200'} flex items-center justify-between`}>
                  <div className="flex items-center gap-2.5 text-xs text-emerald-600 dark:text-emerald-400 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Item ready to use:</span>
                  </div>
                  <a
                    href={createdUrl.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold shadow-sm transition-colors"
                  >
                    <span>{createdUrl.label}</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              )}

              {/* TAB CONTENT: MAPS */}
              {activeTab === 'maps' && (
                <div className="w-full h-full min-h-[480px]">
                  <GoogleMapsViewer theme={theme} uiStyle={uiStyle} isEmbedded />
                </div>
              )}

              {/* TAB CONTENT: DRIVE */}
              {activeTab === 'drive' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold">Google Drive Files</h3>
                      <p className="text-xs text-neutral-500">Recent files from your Google Drive</p>
                    </div>
                    <button
                      onClick={handleTriggerPicker}
                      className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 shadow-sm"
                    >
                      <MousePointerClick className="w-3.5 h-3.5" />
                      <span>Open File Picker</span>
                    </button>
                  </div>

                  {isLoading ? (
                    <div className="py-12 flex flex-col items-center justify-center gap-2 text-neutral-400">
                      <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                      <span className="text-xs">Loading Drive documents...</span>
                    </div>
                  ) : driveFiles.length === 0 ? (
                    <div className={`p-8 text-center rounded-xl border border-dashed ${
                      isGlass
                        ? 'glass-surface'
                        : isDark ? 'border-white/10 text-neutral-400' : 'border-neutral-200 text-neutral-500'
                    }`}>
                      <FolderGit2 className="w-8 h-8 mx-auto mb-2 text-amber-500 opacity-60" />
                      <p className="text-xs font-medium">No Drive files found or authorization needed.</p>
                      <p className="text-[11px] text-neutral-400 mt-1">Click "Open File Picker" above to browse and grant access to files.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {driveFiles.map((file) => (
                        <div
                          key={file.id}
                          className={`p-3 rounded-xl border transition-all flex items-start justify-between gap-3 ${
                            isGlass
                              ? 'glass-card glass-surface'
                              : isDark ? 'bg-[#0d0f15] border-white/10 hover:border-white/20' : 'bg-white border-neutral-200 hover:border-neutral-300 shadow-sm'
                          }`}
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="p-2 rounded-lg bg-amber-500/10 text-amber-500 mt-0.5">
                              <FolderGit2 className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <h4 className="text-xs font-semibold truncate leading-tight">{file.name}</h4>
                              <p className="text-[10px] text-neutral-400 mt-0.5 truncate">{file.mimeType}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 flex-shrink-0">
                            {file.webViewLink && (
                              <a
                                href={file.webViewLink}
                                target="_blank"
                                rel="noreferrer"
                                className="p-1.5 rounded-lg hover:bg-neutral-700/20 text-neutral-400 hover:text-blue-500 transition-colors"
                                title="Open in Google Drive"
                              >
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            )}
                            {onInsertContextToChat && (
                              <button
                                onClick={() => onInsertContextToChat(`[Drive File: ${file.name}] (${file.webViewLink || file.id})`)}
                                className="p-1.5 rounded-lg hover:bg-neutral-700/20 text-neutral-400 hover:text-emerald-500 transition-colors"
                                title="Attach to Chat"
                              >
                                <Plus className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB CONTENT: SHEETS */}
              {activeTab === 'sheets' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-bold">Google Sheets</h3>
                    <p className="text-xs text-neutral-500">Create new spreadsheets or analyze numerical tables</p>
                  </div>

                  <div className={`p-4 rounded-xl border ${
                    isGlass
                      ? 'glass-card glass-surface'
                      : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-emerald-50/30 border-emerald-200'
                  }`}>
                    <h4 className="text-xs font-bold mb-2 flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
                      <Plus className="w-4 h-4" />
                      <span>Create New Spreadsheet</span>
                    </h4>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Spreadsheet Title (e.g. Q3 Financial Model)"
                        value={newItemTitle}
                        onChange={(e) => setNewItemTitle(e.target.value)}
                        className={`flex-1 px-3 py-2 text-xs rounded-lg border outline-none ${
                          isGlass
                            ? 'glass-input'
                            : isDark ? 'bg-[#06080d] border-white/10 text-white' : 'bg-white border-neutral-200 text-neutral-900'
                        }`}
                      />
                      <button
                        onClick={handleCreateSheet}
                        disabled={isLoading}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm"
                      >
                        {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileSpreadsheet className="w-3.5 h-3.5" />}
                        <span>Create Sheet</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB CONTENT: GMAIL */}
              {activeTab === 'gmail' && (
                <div className="space-y-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold">Gmail Messages</h3>
                      <p className="text-xs text-neutral-500">Read authorized email threads and draft responses</p>
                    </div>
                    <a
                      href="https://mail.google.com/mail/u/0/#compose"
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 bg-red-600 hover:bg-red-700 text-white rounded-lg text-xs font-medium flex items-center gap-1.5 shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Compose in Gmail</span>
                    </a>
                  </div>

                  {isLoading ? (
                    <div className="py-12 flex flex-col items-center justify-center gap-2 text-neutral-400">
                      <Loader2 className="w-6 h-6 animate-spin text-red-500" />
                      <span className="text-xs">Loading inbox messages...</span>
                    </div>
                  ) : gmailMessages.length === 0 ? (
                    <div className={`p-8 text-center rounded-xl border border-dashed ${isDark ? 'border-white/10 text-neutral-400' : 'border-neutral-200 text-neutral-500'}`}>
                      <Mail className="w-8 h-8 mx-auto mb-2 text-red-500 opacity-60" />
                      <p className="text-xs font-medium">No recent email summaries available.</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {gmailMessages.map((msg) => (
                        <div
                          key={msg.id}
                          className={`p-3 rounded-xl border transition-all ${
                            isGlass
                              ? 'glass-card glass-surface'
                              : isDark ? 'bg-[#0d0f15] border-white/10 hover:border-white/20' : 'bg-white border-neutral-200 hover:border-neutral-300 shadow-sm'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs font-semibold mb-1">
                            <span className="text-red-500">{msg.from}</span>
                            <span className="text-[10px] text-neutral-400 font-normal">{msg.date}</span>
                          </div>
                          <h4 className={`text-xs font-bold leading-tight mb-1 ${isDark ? 'text-white' : 'text-neutral-900'}`}>{msg.subject}</h4>
                          <p className={`text-[11px] line-clamp-2 ${isDark ? 'text-neutral-400' : 'text-neutral-500'}`}>{msg.snippet}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB CONTENT: CALENDAR */}
              {activeTab === 'calendar' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="text-sm font-bold">Google Calendar</h3>
                      <p className="text-xs text-neutral-500">Upcoming schedule and meeting agenda briefings</p>
                    </div>
                  </div>

                  {/* Create Event Card */}
                  <div className={`p-4 rounded-xl border ${
                    isGlass
                      ? 'glass-card glass-surface'
                      : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-blue-50/30 border-blue-200'
                  }`}>
                    <h4 className="text-xs font-bold mb-3 flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                      <Plus className="w-4 h-4" />
                      <span>Schedule New Event</span>
                    </h4>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-2 mb-2">
                      <input
                        type="text"
                        placeholder="Event Title (e.g. AI Strategy Sync)"
                        value={newItemTitle}
                        onChange={(e) => setNewItemTitle(e.target.value)}
                        className={`px-3 py-1.5 text-xs rounded-lg border outline-none ${
                          isGlass ? 'glass-input' : isDark ? 'bg-[#06080d] border-white/10 text-white' : 'bg-white border-neutral-200 text-neutral-900'
                        }`}
                      />
                      <input
                        type="datetime-local"
                        value={newItemDate}
                        onChange={(e) => setNewItemDate(e.target.value)}
                        className={`px-3 py-1.5 text-xs rounded-lg border outline-none ${
                          isGlass ? 'glass-input' : isDark ? 'bg-[#06080d] border-white/10 text-white' : 'bg-white border-neutral-200 text-neutral-900'
                        }`}
                      />
                    </div>
                    <button
                      onClick={handleCreateCalendarEvent}
                      disabled={isLoading}
                      className={`w-full py-1.5 text-white rounded-lg text-xs font-semibold transition-colors flex items-center justify-center gap-1.5 shadow-sm cursor-pointer ${
                        isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-700'
                      }`}
                    >
                      {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Calendar className="w-3.5 h-3.5" />}
                      <span>Add to Calendar</span>
                    </button>
                  </div>

                  {/* Events list */}
                  <div className="space-y-2">
                    <h4 className="text-xs font-bold text-neutral-400 uppercase font-mono">Upcoming Events</h4>
                    {calendarEvents.length === 0 ? (
                      <p className="text-xs text-neutral-500 italic">No upcoming events found.</p>
                    ) : (
                      calendarEvents.map((evt) => (
                        <div
                          key={evt.id}
                          className={`p-3 rounded-xl border flex items-center justify-between gap-3 ${
                            isGlass ? 'glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-neutral-200 shadow-sm'
                          }`}
                        >
                          <div>
                            <h5 className="text-xs font-bold">{evt.summary}</h5>
                            <p className="text-[11px] text-neutral-400">
                              {evt.start.dateTime ? new Date(evt.start.dateTime).toLocaleString() : evt.start.date}
                            </p>
                          </div>
                          {evt.htmlLink && (
                            <a
                              href={evt.htmlLink}
                              target="_blank"
                              rel="noreferrer"
                              className="text-xs text-blue-500 hover:text-blue-600 font-semibold flex items-center gap-1"
                            >
                              <span>Details</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}

              {/* TAB CONTENT: DOCS */}
              {activeTab === 'docs' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-bold">Google Docs</h3>
                    <p className="text-xs text-neutral-500">Create new documents and draft essays</p>
                  </div>

                  <div className={`p-4 rounded-xl border ${
                    isGlass ? 'glass-card glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-blue-50/30 border-blue-200'
                  }`}>
                    <h4 className="text-xs font-bold mb-2 flex items-center gap-1.5 text-blue-600 dark:text-blue-400">
                      <Plus className="w-4 h-4" />
                      <span>Create New Document</span>
                    </h4>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Document Title (e.g. Project Proposal)"
                        value={newItemTitle}
                        onChange={(e) => setNewItemTitle(e.target.value)}
                        className={`flex-1 px-3 py-2 text-xs rounded-lg border outline-none ${
                          isGlass ? 'glass-input' : isDark ? 'bg-[#06080d] border-white/10 text-white' : 'bg-white border-neutral-200 text-neutral-900'
                        }`}
                      />
                      <button
                        onClick={handleCreateDoc}
                        disabled={isLoading}
                        className={`px-4 py-2 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer ${
                          isGlass ? 'glass-btn-primary' : 'bg-blue-600 hover:bg-blue-700'
                        }`}
                      >
                        {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <FileText className="w-3.5 h-3.5" />}
                        <span>Create Doc</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB CONTENT: SLIDES */}
              {activeTab === 'slides' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-bold">Google Slides</h3>
                    <p className="text-xs text-neutral-500">Create presentations and pitch decks</p>
                  </div>

                  <div className={`p-4 rounded-xl border ${
                    isGlass ? 'glass-card glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-amber-50/30 border-amber-200'
                  }`}>
                    <h4 className="text-xs font-bold mb-2 flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
                      <Plus className="w-4 h-4" />
                      <span>Create New Presentation</span>
                    </h4>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Presentation Title (e.g. Product Launch Keynote)"
                        value={newItemTitle}
                        onChange={(e) => setNewItemTitle(e.target.value)}
                        className={`flex-1 px-3 py-2 text-xs rounded-lg border outline-none ${
                          isGlass ? 'glass-input' : isDark ? 'bg-[#06080d] border-white/10 text-white' : 'bg-white border-neutral-200 text-neutral-900'
                        }`}
                      />
                      <button
                        onClick={handleCreateSlide}
                        disabled={isLoading}
                        className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer"
                      >
                        {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Presentation className="w-3.5 h-3.5" />}
                        <span>Create Deck</span>
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* TAB CONTENT: TASKS */}
              {activeTab === 'tasks' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-bold">Google Tasks</h3>
                    <p className="text-xs text-neutral-500">Manage to-do lists and deadline action items</p>
                  </div>

                  {/* Add task card */}
                  <div className={`p-4 rounded-xl border ${
                    isGlass ? 'glass-card glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-blue-50/30 border-blue-200'
                  }`}>
                    <h4 className="text-xs font-bold mb-2 flex items-center gap-1.5 text-blue-500">
                      <Plus className="w-4 h-4" />
                      <span>Add New Task</span>
                    </h4>
                    <div className="flex gap-2">
                      <input
                        type="text"
                        placeholder="Task title..."
                        value={newItemTitle}
                        onChange={(e) => setNewItemTitle(e.target.value)}
                        className={`flex-1 px-3 py-2 text-xs rounded-lg border outline-none ${
                          isGlass ? 'glass-input' : isDark ? 'bg-[#06080d] border-white/10 text-white' : 'bg-white border-neutral-200 text-neutral-900'
                        }`}
                      />
                      <button
                        onClick={handleCreateTask}
                        disabled={isLoading}
                        className={`px-4 py-2 text-white rounded-lg text-xs font-semibold transition-colors flex items-center gap-1.5 shadow-sm cursor-pointer ${
                          isGlass ? 'glass-btn-primary' : 'bg-blue-500 hover:bg-blue-600'
                        }`}
                      >
                        {isLoading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckSquare className="w-3.5 h-3.5" />}
                        <span>Add Task</span>
                      </button>
                    </div>
                  </div>

                  {/* Task list */}
                  <div className="space-y-2">
                    {tasks.map((task) => (
                      <div
                        key={task.id}
                        className={`p-3 rounded-xl border flex items-center justify-between ${
                          isGlass ? 'glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-neutral-200 shadow-sm'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <CheckCircle2 className={`w-4 h-4 ${task.status === 'completed' ? 'text-emerald-500' : 'text-neutral-400'}`} />
                          <span className={`text-xs ${task.status === 'completed' ? 'line-through text-neutral-400' : 'font-medium'}`}>
                            {task.title}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* TAB CONTENT: MEET */}
              {activeTab === 'meet' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-bold">Google Meet</h3>
                    <p className="text-xs text-neutral-500">Start an instant conference call or generate a meeting space</p>
                  </div>

                  <div className={`p-6 text-center rounded-2xl border ${
                    isGlass ? 'glass-card glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-emerald-50/40 border-emerald-200'
                  }`}>
                    <div className="w-12 h-12 rounded-2xl bg-emerald-500/20 text-emerald-500 flex items-center justify-center mx-auto mb-3">
                      <Video className="w-6 h-6" />
                    </div>
                    <h4 className="text-sm font-bold mb-1">Instant Google Meet Space</h4>
                    <p className="text-xs text-neutral-500 mb-4 max-w-sm mx-auto">
                      Generate a live meeting link and invite collaborators right away.
                    </p>
                    <button
                      onClick={handleCreateInstantMeet}
                      disabled={isLoading}
                      className="px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition-all shadow-md inline-flex items-center gap-2 cursor-pointer"
                    >
                      {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Video className="w-4 h-4" />}
                      <span>Launch Instant Meeting</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB CONTENT: CONTACTS */}
              {activeTab === 'contacts' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold">Google Contacts</h3>
                    <p className="text-xs text-neutral-500">Search directory contacts and verified email addresses</p>
                  </div>

                  {contacts.length === 0 ? (
                    <p className="text-xs text-neutral-500 italic">No contacts loaded.</p>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {contacts.map((contact) => (
                        <div
                          key={contact.resourceName}
                          className={`p-3 rounded-xl border flex items-center gap-3 ${
                            isGlass ? 'glass-card glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-neutral-200 shadow-sm'
                          }`}
                        >
                          <div className="w-8 h-8 rounded-full bg-indigo-500/20 text-indigo-500 flex items-center justify-center font-bold text-xs">
                            {contact.displayName.charAt(0)}
                          </div>
                          <div className="min-w-0">
                            <h5 className="text-xs font-bold truncate">{contact.displayName}</h5>
                            <p className="text-[11px] text-neutral-400 truncate">{contact.email || contact.phone}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB CONTENT: CLASSROOM */}
              {activeTab === 'classroom' && (
                <div className="space-y-4">
                  <div>
                    <h3 className="text-sm font-bold">Google Classroom</h3>
                    <p className="text-xs text-neutral-500">Active classroom courses and coursework materials</p>
                  </div>

                  {classroomCourses.length === 0 ? (
                    <div className={`p-8 text-center rounded-xl border border-dashed ${isDark ? 'border-white/10 text-neutral-400' : 'border-neutral-200 text-neutral-500'}`}>
                      <GraduationCap className="w-8 h-8 mx-auto mb-2 text-emerald-600 opacity-60" />
                      <p className="text-xs font-medium">No enrolled Classroom courses found.</p>
                    </div>
                  ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      {classroomCourses.map((course) => (
                        <div
                          key={course.id}
                          className={`p-3 rounded-xl border ${
                            isGlass ? 'glass-card glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-white border-neutral-200 shadow-sm'
                          }`}
                        >
                          <h4 className="text-xs font-bold">{course.name}</h4>
                          <p className="text-[11px] text-neutral-400">{course.section || 'General'}</p>
                          {course.alternateLink && (
                            <a
                              href={course.alternateLink}
                              target="_blank"
                              rel="noreferrer"
                              className="text-[11px] text-emerald-600 font-semibold mt-2 inline-flex items-center gap-1"
                            >
                              <span>Open Course</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* TAB CONTENT: PICKER */}
              {activeTab === 'picker' && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-bold">Google Picker</h3>
                    <p className="text-xs text-neutral-500">Granular document selection dialog</p>
                  </div>

                  <div className={`p-6 text-center rounded-2xl border ${
                    isGlass ? 'glass-card glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-rose-50/40 border-rose-200'
                  }`}>
                    <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-500 flex items-center justify-center mx-auto mb-3">
                      <MousePointerClick className="w-6 h-6" />
                    </div>
                    <h4 className="text-sm font-bold mb-1">Launch Google Drive Picker</h4>
                    <p className="text-xs text-neutral-500 mb-4 max-w-sm mx-auto">
                      Select specific documents or spreadsheets from your Google Drive without granting blanket access.
                    </p>
                    <button
                      onClick={handleTriggerPicker}
                      disabled={isLoading}
                      className="px-6 py-2.5 bg-rose-600 hover:bg-rose-700 text-white rounded-xl text-xs font-bold transition-all shadow-md inline-flex items-center gap-2 cursor-pointer"
                    >
                      {isLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <MousePointerClick className="w-4 h-4" />}
                      <span>Open Picker Dialog</span>
                    </button>
                  </div>
                </div>
              )}

              {/* TAB CONTENT: FORMS, CHAT, KEEP (General overview) */}
              {(activeTab === 'forms' || activeTab === 'chat' || activeTab === 'keep') && (
                <div className="space-y-6">
                  <div>
                    <h3 className="text-sm font-bold capitalize">Google {activeTab}</h3>
                    <p className="text-xs text-neutral-500">Direct integration for {activeTab} workflows</p>
                  </div>

                  <div className={`p-6 rounded-2xl border ${
                    isGlass ? 'glass-card glass-surface' : isDark ? 'bg-[#0d0f15] border-white/10' : 'bg-neutral-50 border-neutral-200'
                  }`}>
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center font-bold">
                        ✓
                      </div>
                      <div>
                        <h4 className="text-xs font-bold capitalize">Google {activeTab} Integration Connected</h4>
                        <p className="text-[11px] text-neutral-400">
                          B-Box AI is authorized to reference your {activeTab} resources during conversations.
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2 mt-4">
                      <a
                        href={
                          activeTab === 'forms' 
                            ? 'https://forms.google.com' 
                            : activeTab === 'chat' 
                            ? 'https://chat.google.com' 
                            : 'https://keep.google.com'
                        }
                        target="_blank"
                        rel="noreferrer"
                        className={`px-4 py-2 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shadow-sm ${
                          isGlass
                            ? 'glass-btn-primary'
                            : isDark ? 'bg-white text-black hover:bg-slate-200' : 'bg-slate-900 text-white hover:bg-slate-800'
                        }`}
                      >
                        <span>Open Google {activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}</span>
                        <ExternalLink className="w-3.5 h-3.5" />
                      </a>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

export default WorkspaceHub;
