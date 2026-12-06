/**
 * Google Workspace & Google Services API Client
 * Provides direct API integration for Google Drive, Sheets, Gmail, Calendar,
 * Docs, Slides, Tasks, Chat, Forms, Meet, Contacts, Classroom, and Picker.
 */

import { auth } from '../lib/firebase';
import { connectorService } from './connectorService';
import firebaseConfig from '../firebase-applet-config.json';

// Helper to get active access token for a connector
async function getValidAccessToken(connectorId: string): Promise<string> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to access Google Workspace services.');
  }

  // Check cached token first
  const cached = connectorService.getCachedToken(user.uid, connectorId);
  if (cached) {
    return cached;
  }

  // If no cached token or token expired, trigger popup auth
  const connectResult = await connectorService.connectConnector(connectorId, user.uid, user.email || undefined);
  if (!connectResult.success) {
    throw new Error(connectResult.error || `Failed to authorize ${connectorId}`);
  }

  const token = connectorService.getCachedToken(user.uid, connectorId);
  if (!token) {
    throw new Error(`Could not obtain access token for ${connectorId}`);
  }
  return token;
}

export interface WorkspaceFile {
  id: string;
  name: string;
  mimeType: string;
  modifiedTime?: string;
  webViewLink?: string;
  iconLink?: string;
  size?: string;
  owners?: { displayName: string; emailAddress: string }[];
}

export interface CalendarEvent {
  id: string;
  summary: string;
  description?: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
  location?: string;
  htmlLink?: string;
  hangoutLink?: string;
}

export interface GmailMessage {
  id: string;
  threadId: string;
  snippet: string;
  subject?: string;
  from?: string;
  date?: string;
}

export interface GoogleTask {
  id: string;
  title: string;
  notes?: string;
  due?: string;
  status: 'needsAction' | 'completed';
  updated?: string;
}

export interface GoogleContact {
  resourceName: string;
  displayName: string;
  email?: string;
  phone?: string;
  photoUrl?: string;
}

export interface ClassroomCourse {
  id: string;
  name: string;
  section?: string;
  descriptionHeading?: string;
  alternateLink?: string;
  courseState?: string;
}

export class WorkspaceService {
  // ==========================================
  // GOOGLE DRIVE
  // ==========================================
  async listDriveFiles(pageSize = 20, query = "trashed = false"): Promise<WorkspaceFile[]> {
    const token = await getValidAccessToken('google-drive');
    const params = new URLSearchParams({
      pageSize: String(pageSize),
      q: query,
      fields: 'files(id, name, mimeType, modifiedTime, webViewLink, iconLink, size, owners)',
      orderBy: 'modifiedTime desc'
    });

    const res = await fetch(`https://www.googleapis.com/drive/v3/files?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Drive API error: ${res.statusText}`);
    }

    const data = await res.json();
    return data.files || [];
  }

  // ==========================================
  // GOOGLE SHEETS
  // ==========================================
  async createSpreadsheet(title: string): Promise<{ spreadsheetId: string; spreadsheetUrl: string }> {
    const token = await getValidAccessToken('google-sheets');
    const res = await fetch('https://sheets.googleapis.com/v4/spreadsheets', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        properties: { title: title || 'New B-Box Spreadsheet' }
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Sheets API error: ${res.statusText}`);
    }

    const data = await res.json();
    return {
      spreadsheetId: data.spreadsheetId,
      spreadsheetUrl: data.spreadsheetUrl
    };
  }

  async getSpreadsheetValues(spreadsheetId: string, range: string): Promise<any[][]> {
    const token = await getValidAccessToken('google-sheets');
    const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(range)}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Sheets API error: ${res.statusText}`);
    }

    const data = await res.json();
    return data.values || [];
  }

  // ==========================================
  // GMAIL
  // ==========================================
  async listGmailMessages(maxResults = 10, q = ''): Promise<GmailMessage[]> {
    const token = await getValidAccessToken('gmail');
    const params = new URLSearchParams({
      maxResults: String(maxResults),
      ...(q ? { q } : {})
    });

    const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Gmail API error: ${res.statusText}`);
    }

    const data = await res.json();
    const messages = data.messages || [];

    // Fetch message details for top messages
    const detailed = await Promise.all(
      messages.slice(0, 8).map(async (m: { id: string; threadId: string }) => {
        try {
          const mRes = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`, {
            headers: { Authorization: `Bearer ${token}` }
          });
          if (mRes.ok) {
            const mData = await mRes.json();
            const headers = mData.payload?.headers || [];
            const getH = (name: string) => headers.find((h: any) => h.name.toLowerCase() === name.toLowerCase())?.value;
            return {
              id: m.id,
              threadId: m.threadId,
              snippet: mData.snippet || '',
              subject: getH('Subject') || '(No Subject)',
              from: getH('From') || 'Unknown',
              date: getH('Date') || ''
            };
          }
        } catch {
          // Fallback
        }
        return {
          id: m.id,
          threadId: m.threadId,
          snippet: 'Message ID: ' + m.id
        };
      })
    );

    return detailed;
  }

  // ==========================================
  // GOOGLE CALENDAR
  // ==========================================
  async listCalendarEvents(maxResults = 10): Promise<CalendarEvent[]> {
    const token = await getValidAccessToken('google-calendar');
    const params = new URLSearchParams({
      maxResults: String(maxResults),
      timeMin: new Date().toISOString(),
      singleEvents: 'true',
      orderBy: 'startTime'
    });

    const res = await fetch(`https://www.googleapis.com/calendar/v3/calendars/primary/events?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Calendar API error: ${res.statusText}`);
    }

    const data = await res.json();
    return data.items || [];
  }

  async createCalendarEvent(event: { summary: string; description?: string; startTime: string; endTime: string; location?: string }): Promise<CalendarEvent> {
    const token = await getValidAccessToken('google-calendar');
    const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        summary: event.summary,
        description: event.description,
        location: event.location,
        start: { dateTime: new Date(event.startTime).toISOString() },
        end: { dateTime: new Date(event.endTime).toISOString() }
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Calendar API error: ${res.statusText}`);
    }

    return await res.json();
  }

  // ==========================================
  // GOOGLE DOCS
  // ==========================================
  async createDocument(title: string): Promise<{ documentId: string; title: string }> {
    const token = await getValidAccessToken('google-docs');
    const res = await fetch('https://docs.googleapis.com/v1/documents', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: title || 'New B-Box Document'
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Docs API error: ${res.statusText}`);
    }

    return await res.json();
  }

  // ==========================================
  // GOOGLE SLIDES
  // ==========================================
  async createPresentation(title: string): Promise<{ presentationId: string; title: string }> {
    const token = await getValidAccessToken('google-slides');
    const res = await fetch('https://slides.googleapis.com/v1/presentations', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title: title || 'New B-Box Presentation'
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Slides API error: ${res.statusText}`);
    }

    return await res.json();
  }

  // ==========================================
  // GOOGLE TASKS
  // ==========================================
  async listTasks(maxResults = 20): Promise<GoogleTask[]> {
    const token = await getValidAccessToken('google-tasks');
    const res = await fetch(`https://tasks.googleapis.com/tasks/v1/lists/@default/tasks?maxResults=${maxResults}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Tasks API error: ${res.statusText}`);
    }

    const data = await res.json();
    return data.items || [];
  }

  async createTask(title: string, notes?: string, due?: string): Promise<GoogleTask> {
    const token = await getValidAccessToken('google-tasks');
    const res = await fetch('https://tasks.googleapis.com/tasks/v1/lists/@default/tasks', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        title,
        notes,
        ...(due ? { due: new Date(due).toISOString() } : {})
      })
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Tasks API error: ${res.statusText}`);
    }

    return await res.json();
  }

  // ==========================================
  // GOOGLE CONTACTS
  // ==========================================
  async listContacts(pageSize = 20): Promise<GoogleContact[]> {
    const token = await getValidAccessToken('google-contacts');
    const res = await fetch(`https://people.googleapis.com/v1/people/me/connections?pageSize=${pageSize}&personFields=names,emailAddresses,phoneNumbers,photos`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Contacts API error: ${res.statusText}`);
    }

    const data = await res.json();
    const connections = data.connections || [];
    return connections.map((p: any) => ({
      resourceName: p.resourceName,
      displayName: p.names?.[0]?.displayName || 'Unnamed Contact',
      email: p.emailAddresses?.[0]?.value || '',
      phone: p.phoneNumbers?.[0]?.value || '',
      photoUrl: p.photos?.[0]?.url || ''
    }));
  }

  // ==========================================
  // GOOGLE CLASSROOM
  // ==========================================
  async listClassroomCourses(pageSize = 20): Promise<ClassroomCourse[]> {
    const token = await getValidAccessToken('google-classroom');
    const res = await fetch(`https://classroom.googleapis.com/v1/courses?pageSize=${pageSize}`, {
      headers: { Authorization: `Bearer ${token}` }
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.error?.message || `Classroom API error: ${res.statusText}`);
    }

    const data = await res.json();
    return data.courses || [];
  }

  // ==========================================
  // GOOGLE MEET (Instant Space / Link generator)
  // ==========================================
  async createInstantMeeting(topic = 'B-Box AI Collaboration'): Promise<{ meetingUrl: string; spaceName: string }> {
    // Uses Google Calendar with ConferenceData or instant Google Meet link
    try {
      const token = await getValidAccessToken('google-calendar');
      const res = await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events?conferenceDataVersion=1', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          summary: topic,
          description: 'Meeting generated via B-Box AI Workspace Integration',
          start: { dateTime: new Date().toISOString() },
          end: { dateTime: new Date(Date.now() + 60 * 60 * 1000).toISOString() },
          conferenceData: {
            createRequest: {
              requestId: 'bbox-meet-' + Date.now(),
              conferenceSolutionKey: { type: 'hangoutsMeet' }
            }
          }
        })
      });

      if (res.ok) {
        const data = await res.json();
        const meetUrl = data.hangoutLink || data.conferenceData?.entryPoints?.[0]?.uri;
        if (meetUrl) {
          return { meetingUrl: meetUrl, spaceName: topic };
        }
      }
    } catch {
      // Fallback
    }

    // Direct Google Meet landing url
    return {
      meetingUrl: 'https://meet.google.com/new',
      spaceName: topic
    };
  }

  // ==========================================
  // GOOGLE PICKER API LOADER
  // ==========================================
  async openGooglePicker(onPicked: (file: { id: string; name: string; url: string; mimeType: string }) => void): Promise<void> {
    const token = await getValidAccessToken('google-picker');
    const apiKey = (firebaseConfig as any).apiKey || '';
    const clientId = (firebaseConfig as any).oAuthClientId || '';

    // Load Google APIs client and Picker script dynamically
    await new Promise<void>((resolve, reject) => {
      if ((window as any).google?.picker) {
        resolve();
        return;
      }

      const script = document.createElement('script');
      script.src = 'https://apis.google.com/js/api.js';
      script.onload = () => {
        (window as any).gapi.load('picker', () => {
          resolve();
        });
      };
      script.onerror = reject;
      document.body.appendChild(script);
    });

    const google = (window as any).google;
    if (!google?.picker) {
      throw new Error('Google Picker library could not be loaded.');
    }

    const view = new google.picker.View(google.picker.ViewId.DOCS);
    view.setMimeTypes('image/png,image/jpeg,application/pdf,application/vnd.google-apps.document,application/vnd.google-apps.spreadsheet,application/vnd.google-apps.presentation,text/plain');

    const picker = new google.picker.PickerBuilder()
      .enableFeature(google.picker.Feature.NAV_HIDDEN)
      .enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
      .setAppId(clientId)
      .setOAuthToken(token)
      .addView(view)
      .addView(new google.picker.DocsUploadView())
      .setDeveloperKey(apiKey)
      .setCallback((data: any) => {
        if (data[google.picker.Response.ACTION] === google.picker.Action.PICKED) {
          const doc = data[google.picker.Response.DOCUMENTS][0];
          if (doc) {
            onPicked({
              id: doc[google.picker.Document.ID],
              name: doc[google.picker.Document.NAME],
              url: doc[google.picker.Document.URL],
              mimeType: doc[google.picker.Document.MIME_TYPE] || 'application/octet-stream'
            });
          }
        }
      })
      .build();

    picker.setVisible(true);
  }
}

export const workspaceService = new WorkspaceService();
