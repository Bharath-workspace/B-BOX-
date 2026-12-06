import { ConnectorDefinition } from '../types/connector';

export const BBOX_INFRASTRUCTURE_CONNECTORS: ConnectorDefinition[] = [
  {
    id: 'firebase-auth',
    provider: 'Google Firebase',
    name: 'Firebase Authentication',
    description: 'Cloud identity and secure user session management for B-Box AI accounts.',
    category: 'development',
    type: 'infrastructure',
    isInfrastructure: true,
    capabilities: [
      'Secure multi-account authentication',
      'Token lifecycle & identity verification',
      'Encrypted session state preservation'
    ],
    informationContent: {
      whatItIs: 'Firebase Authentication provides backend services and easy-to-use SDKs to authenticate users to B-Box AI.',
      whyUseful: 'Protects user data, chat sessions, and personalization behind zero-trust identity verification.',
      whatBBoxCanDo: 'Maintains authenticated sessions and isolates private data per user account.',
      informationAccessed: 'User UID, email address, profile name, and token authentication state.',
      permissionsRequested: 'Account identity verification.',
      isOptional: false
    },
    aliases: ['firebase', 'auth', 'authentication', 'identity', 'login', 'security']
  },
  {
    id: 'cloud-firestore',
    provider: 'Google Cloud Firebase',
    name: 'Cloud Firestore',
    description: 'Real-time NoSQL cloud database persisting user conversations and configurations.',
    category: 'database',
    type: 'infrastructure',
    isInfrastructure: true,
    capabilities: [
      'Document database persistence',
      'Real-time multi-device synchronization',
      'Strict security rules isolation per account'
    ],
    informationContent: {
      whatItIs: 'Cloud Firestore is a flexible, scalable database for mobile, web, and server development from Firebase and Google Cloud.',
      whyUseful: 'Ensures your chat history, memory facts, and preferences are durably stored and synced across devices.',
      whatBBoxCanDo: 'Persists user-specific conversations, custom instructions, and connector statuses.',
      informationAccessed: 'User chat logs, settings, preferences, and connection metadata under users/{userId}.',
      permissionsRequested: 'Authenticated account document storage access.',
      isOptional: false
    },
    aliases: ['firestore', 'database', 'nosql', 'storage', 'cloud firestore', 'db']
  },
  {
    id: 'firebase-storage',
    provider: 'Google Cloud Firebase',
    name: 'Firebase Storage / Cloud Storage',
    description: 'Secure cloud object storage for user attachments, media assets, and generated files.',
    category: 'storage',
    type: 'infrastructure',
    isInfrastructure: true,
    capabilities: [
      'Cloud object and file storage',
      'Secure access control rules',
      'Optimized CDN asset delivery'
    ],
    informationContent: {
      whatItIs: 'Firebase Storage and Google Cloud Storage provide robust, high-availability object storage for user files and media.',
      whyUseful: 'Stores conversation attachments, uploaded reference documents, and generated assets securely in the cloud.',
      whatBBoxCanDo: 'Uploads, secures, and delivers user attachments and generated documents for the active project.',
      informationAccessed: 'Uploaded file binaries, mime-types, and secure storage download URLs.',
      permissionsRequested: 'Authenticated project object storage access.',
      isOptional: false
    },
    aliases: ['storage', 'firebase storage', 'cloud storage', 'files', 'media', 'bucket', 'gcs']
  }
];

export const AVAILABLE_CONNECTORS_CATALOG: ConnectorDefinition[] = [
  {
    id: 'google-drive',
    provider: 'Google Workspace',
    name: 'Google Drive',
    description: 'Work with authorized files, find/read supported files, use selected files as AI context and assist with file workflows.',
    category: 'storage',
    type: 'workspace',
    capabilities: [
      'Work with authorized files and folders',
      'Find and read supported files in Drive',
      'Use selected Drive files as AI grounding context',
      'Assist with document and file organization workflows'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/drive.readonly'],
    informationContent: {
      whatItIs: 'Google Drive is a cloud-based file storage and synchronization service provided by Google.',
      whyUseful: 'Allows B-Box AI to securely inspect authorized files in your Google Drive to answer questions and assist your workflow.',
      whatBBoxCanDo: 'Work with authorized files, find/read supported files, use selected files as AI context and assist with file workflows.',
      informationAccessed: 'Metadata and contents of files explicitly shared or authorized by the user.',
      permissionsRequested: 'Read-only access to files in Google Drive (https://www.googleapis.com/auth/drive.readonly).',
      isOptional: true
    },
    aliases: ['drive', 'google drive', 'cloud storage', 'files', 'docs storage', 'gdrive']
  },
  {
    id: 'google-sheets',
    provider: 'Google Workspace',
    name: 'Google Sheets',
    description: 'Read authorized spreadsheet data, analyze tables and assist with spreadsheet workflows.',
    category: 'productivity',
    type: 'workspace',
    capabilities: [
      'Read authorized spreadsheet data and cell ranges',
      'Analyze tables, numerical data, and matrices',
      'Assist with formulas and spreadsheet workflows',
      'Summarize financial and operational sheets'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
    informationContent: {
      whatItIs: 'Google Sheets is an online spreadsheet program included as part of the Google Docs Editors suite.',
      whyUseful: 'Enables B-Box AI to extract structured numbers, perform statistical synthesis, and generate formulas from your spreadsheets.',
      whatBBoxCanDo: 'Read authorized spreadsheet data, analyze tables and assist with spreadsheet workflows.',
      informationAccessed: 'Spreadsheet structure, grid values, formulas, and sheet tab metadata.',
      permissionsRequested: 'Read-only access to spreadsheets (https://www.googleapis.com/auth/spreadsheets.readonly).',
      isOptional: true
    },
    aliases: ['sheets', 'google sheets', 'spreadsheet', 'excel', 'tables', 'csv', 'gsheets']
  },
  {
    id: 'gmail',
    provider: 'Google Workspace',
    name: 'Gmail',
    description: 'Find/summarize authorized emails and assist with drafting/email workflows. Do not automatically send emails without explicit user action and required permission.',
    category: 'communication',
    type: 'workspace',
    capabilities: [
      'Find and summarize authorized email threads',
      'Assist with drafting replies and executive briefings',
      'Extract action items and key deadlines from correspondence',
      'Always requires explicit user action before sending'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/gmail.readonly'],
    informationContent: {
      whatItIs: 'Gmail is a free email service developed by Google used by billions worldwide.',
      whyUseful: 'Enables B-Box AI to help you triage messages, catch up on thread discussions, and draft concise responses.',
      whatBBoxCanDo: 'Find/summarize authorized emails and assist with drafting/email workflows. Do not automatically send emails without explicit user action and required permission.',
      informationAccessed: 'Subject headers, message bodies, thread timelines, and sender/recipient details of authorized emails.',
      permissionsRequested: 'Read-only access to email messages and settings (https://www.googleapis.com/auth/gmail.readonly).',
      isOptional: true
    },
    aliases: ['mail', 'gmail', 'google mail', 'email', 'inbox', 'messages']
  },
  {
    id: 'google-calendar',
    provider: 'Google Workspace',
    name: 'Google Calendar',
    description: 'View authorized events, summarize schedules and assist with calendar workflows.',
    category: 'productivity',
    type: 'workspace',
    capabilities: [
      'View authorized calendar events and daily schedule',
      'Summarize upcoming meetings and free/busy time slots',
      'Assist with scheduling preparation and agenda briefings',
      'Highlight conflicting time commitments'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/calendar.readonly'],
    informationContent: {
      whatItIs: 'Google Calendar is a time-management and scheduling calendar service developed by Google.',
      whyUseful: 'Helps B-Box AI understand your availability, prepare you for upcoming meetings, and organize your day.',
      whatBBoxCanDo: 'View authorized events, summarize schedules and assist with calendar workflows.',
      informationAccessed: 'Event titles, timestamps, attendee lists, descriptions, and meeting locations.',
      permissionsRequested: 'Read-only access to calendar events (https://www.googleapis.com/auth/calendar.readonly).',
      isOptional: true
    },
    aliases: ['calendar', 'google calendar', 'events', 'schedule', 'meetings', 'agenda', 'gcal']
  },
  {
    id: 'google-docs',
    provider: 'Google Workspace',
    name: 'Google Docs',
    description: 'Read authorized documents, summarize and assist with document writing/analysis.',
    category: 'productivity',
    type: 'workspace',
    capabilities: [
      'Read authorized text documents and formatted drafts',
      'Summarize multi-page reports and articles',
      'Assist with copywriting, editing, and tone enhancement',
      'Extract headings, bullet points, and research citations'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/documents.readonly'],
    informationContent: {
      whatItIs: 'Google Docs is an online word processor included as part of Google Workspace.',
      whyUseful: 'Empowers B-Box AI to review, summarize, critique, and extend your written prose and documents.',
      whatBBoxCanDo: 'Read authorized documents, summarize and assist with document writing/analysis.',
      informationAccessed: 'Document text content, heading hierarchy, structural elements, and metadata.',
      permissionsRequested: 'Read-only access to documents (https://www.googleapis.com/auth/documents.readonly).',
      isOptional: true
    },
    aliases: ['docs', 'google docs', 'document', 'word', 'writing', 'gdocs']
  },
  {
    id: 'google-slides',
    provider: 'Google Workspace',
    name: 'Google Slides',
    description: 'Read authorized presentations, summarize slides and assist with presentation content.',
    category: 'productivity',
    type: 'workspace',
    capabilities: [
      'Read authorized presentation slide decks',
      'Summarize slide content and speaker notes',
      'Assist with pitch deck structuring and slide outlines',
      'Extract key takeaways from presentation visual text'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/presentations.readonly'],
    informationContent: {
      whatItIs: 'Google Slides is an online presentation program included as part of Google Workspace.',
      whyUseful: 'Allows B-Box AI to digest presentation decks, extract key slides, and assist in crafting presentation narratives.',
      whatBBoxCanDo: 'Read authorized presentations, summarize slides and assist with presentation content.',
      informationAccessed: 'Slide titles, text boxes, speaker notes, and presentation structural metadata.',
      permissionsRequested: 'Read-only access to presentations (https://www.googleapis.com/auth/presentations.readonly).',
      isOptional: true
    },
    aliases: ['slides', 'google slides', 'presentation', 'powerpoint', 'deck', 'pitch deck', 'gslides']
  },
  {
    id: 'google-tasks',
    provider: 'Google Workspace',
    name: 'Google Tasks',
    description: 'View and organize authorized tasks and assist with task workflows.',
    category: 'productivity',
    type: 'workspace',
    capabilities: [
      'View and organize authorized to-do lists and task items',
      'Assist with task breakdown and productivity prioritization',
      'Track task due dates and completion status',
      'Synthesize to-dos from conversations into structured task items'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/tasks.readonly'],
    informationContent: {
      whatItIs: 'Google Tasks lets you keep track of your daily tasks, organize multiple lists, and track important deadlines.',
      whyUseful: 'Enables B-Box AI to align your assistant chats with your actual daily action items and to-do lists.',
      whatBBoxCanDo: 'View and organize authorized tasks and assist with task workflows.',
      informationAccessed: 'Task titles, notes, due dates, list identifiers, and completion flags.',
      permissionsRequested: 'Read-only access to task lists (https://www.googleapis.com/auth/tasks.readonly).',
      isOptional: true
    },
    aliases: ['tasks', 'google tasks', 'todos', 'todo list', 'reminders', 'checklist', 'gtasks']
  },
  {
    id: 'google-chat',
    provider: 'Google Workspace',
    name: 'Google Chat',
    description: 'Use authorized Chat information/features only where the actual integration supports them.',
    category: 'communication',
    type: 'workspace',
    capabilities: [
      'Use authorized Chat information/features only where supported',
      'Assist with team communication summaries and channel notes',
      'Respect space and membership permissions',
      'Operates strictly within authorized workspace boundaries'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/chat.spaces.readonly'],
    informationContent: {
      whatItIs: 'Google Chat is an intelligent and secure communication tool built for teams in Google Workspace.',
      whyUseful: 'Enables B-Box AI to summarize project spaces and assist team collaboration within supported channels.',
      whatBBoxCanDo: 'Use authorized Chat information/features only where the actual integration supports them.',
      informationAccessed: 'Authorized space names, membership lists, and supported channel topic information.',
      permissionsRequested: 'Read-only access to Chat spaces (https://www.googleapis.com/auth/chat.spaces.readonly).',
      isOptional: true
    },
    aliases: ['chat', 'google chat', 'spaces', 'messages', 'hangouts', 'team chat', 'gchat']
  },
  {
    id: 'google-forms',
    provider: 'Google Workspace',
    name: 'Google Forms',
    description: 'Work with authorized forms and supported associated information.',
    category: 'productivity',
    type: 'workspace',
    capabilities: [
      'Work with authorized forms and question structures',
      'Analyze question item schemas and response types',
      'Assist with survey design and questionnaire optimization',
      'Review supported response summary information'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/forms.body.readonly'],
    informationContent: {
      whatItIs: 'Google Forms is a survey administration software included as part of the Google Docs Editors suite.',
      whyUseful: 'Allows B-Box AI to evaluate questionnaire structure, generate survey questions, and review forms.',
      whatBBoxCanDo: 'Work with authorized forms and supported associated information.',
      informationAccessed: 'Form titles, descriptions, question configurations, and answer choices.',
      permissionsRequested: 'Read-only access to form body and structure (https://www.googleapis.com/auth/forms.body.readonly).',
      isOptional: true
    },
    aliases: ['forms', 'google forms', 'surveys', 'questionnaires', 'quiz', 'gforms']
  },
  {
    id: 'google-keep',
    provider: 'Google Workspace',
    name: 'Google Keep',
    description: 'Work with authorized notes and supported note-related information.',
    category: 'productivity',
    type: 'workspace',
    capabilities: [
      'Work with authorized notes and pinboards',
      'Review checklists, scratchpads, and labeled thoughts',
      'Assist with organizing unstructured note collections',
      'Synthesize quick ideas into coherent documentation'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/keep.readonly'],
    informationContent: {
      whatItIs: 'Google Keep is a note-taking service developed by Google that captures notes, lists, and audio.',
      whyUseful: 'Provides B-Box AI context from your quick scratchpads, personal snippets, and brainstorm notes.',
      whatBBoxCanDo: 'Work with authorized notes and supported note-related information.',
      informationAccessed: 'Note text, checklist items, labels, and timestamps.',
      permissionsRequested: 'Read-only access to Keep notes (https://www.googleapis.com/auth/keep.readonly).',
      isOptional: true
    },
    aliases: ['keep', 'google keep', 'notes', 'memos', 'scratchpad', 'gkeep']
  },
  {
    id: 'google-meet',
    provider: 'Google Workspace',
    name: 'Google Meet',
    description: 'Support authorized meeting-related workflows only where the actual APIs support them. Do not claim access to meeting content without real support.',
    category: 'communication',
    type: 'workspace',
    capabilities: [
      'Support authorized meeting-related workflows where supported by APIs',
      'Inspect meeting space identifiers and scheduled call links',
      'Assist with pre-meeting briefings and agenda preparation',
      'Strictly adheres to official Google Meet API boundaries'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/meetings.space.readonly'],
    informationContent: {
      whatItIs: 'Google Meet is a video-communication service developed by Google.',
      whyUseful: 'Helps B-Box AI reference scheduled meeting spaces, call links, and prepare discussion agendas.',
      whatBBoxCanDo: 'Support authorized meeting-related workflows only where the actual APIs support them. Do not claim access to meeting content without real support.',
      informationAccessed: 'Meeting space metadata, scheduled conference codes, and access settings.',
      permissionsRequested: 'Read-only access to meeting spaces (https://www.googleapis.com/auth/meetings.space.readonly).',
      isOptional: true
    },
    aliases: ['meet', 'google meet', 'video call', 'conference', 'calls', 'gmeet']
  },
  {
    id: 'google-contacts',
    provider: 'Google Workspace',
    name: 'Google Contacts',
    description: 'Work with explicitly authorized contacts. Never expose unnecessary contact data.',
    category: 'communication',
    type: 'workspace',
    capabilities: [
      'Work with explicitly authorized contact names and email addresses',
      'Assist with addressing correspondence accurately',
      'Never exposes unnecessary contact data or unneeded attributes',
      'Safeguards contact privacy with strict scope minimization'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/contacts.readonly'],
    informationContent: {
      whatItIs: 'Google Contacts is a contact management tool by Google that stores and organizes your address book.',
      whyUseful: 'Enables B-Box AI to resolve colleague names and email addresses when assisting with drafting messages.',
      whatBBoxCanDo: 'Work with explicitly authorized contacts. Never expose unnecessary contact data.',
      informationAccessed: 'Contact names, primary email addresses, and phone numbers explicitly authorized.',
      permissionsRequested: 'Read-only access to contacts (https://www.googleapis.com/auth/contacts.readonly).',
      isOptional: true
    },
    aliases: ['contacts', 'google contacts', 'people', 'address book', 'phonebook', 'gcontacts']
  },
  {
    id: 'google-picker',
    provider: 'Google Workspace',
    name: 'Google Picker',
    description: 'Allow secure selection of authorized Google files/resources. Treat Picker primarily as a resource-selection mechanism where appropriate.',
    category: 'storage',
    type: 'workspace',
    capabilities: [
      'Allow secure user-driven selection of Google Drive files and resources',
      'Interactive dialog for selecting specific documents without blanket access',
      'Granular per-file authorization model',
      'Integrates seamlessly with B-Box AI chat attachments'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/drive.file'],
    informationContent: {
      whatItIs: 'Google Picker API is a visual file selector that lets users choose files from Google Drive to share with the app.',
      whyUseful: 'Gives you fine-grained control to pick exact individual files for B-Box AI without granting full Drive read access.',
      whatBBoxCanDo: 'Allow secure selection of authorized Google files/resources. Treat Picker primarily as a resource-selection mechanism where appropriate.',
      informationAccessed: 'Metadata and content of only the specific individual files you select in the Picker dialog.',
      permissionsRequested: 'Per-file access for chosen items (https://www.googleapis.com/auth/drive.file).',
      isOptional: true
    },
    aliases: ['picker', 'google picker', 'file picker', 'resource selector', 'file chooser']
  },
  {
    id: 'google-classroom',
    provider: 'Google Workspace',
    name: 'Google Classroom',
    description: 'Work with authorized Classroom information. Respect different teacher/student permissions and only request supported scopes.',
    category: 'education',
    type: 'workspace',
    capabilities: [
      'Work with authorized Classroom courses, rosters, and course materials',
      'Assist educators and students with study guides and assignment outlines',
      'Respects distinct teacher and student permission boundaries',
      'Only requests supported least-privilege educational scopes'
    ],
    requiredScopes: ['https://www.googleapis.com/auth/classroom.courses.readonly'],
    informationContent: {
      whatItIs: 'Google Classroom is a blended learning platform that simplifies creating, distributing, and grading assignments.',
      whyUseful: 'Enables B-Box AI to assist teachers with syllabus planning and help students understand course materials.',
      whatBBoxCanDo: 'Work with authorized Classroom information. Respect different teacher/student permissions and only request supported scopes.',
      informationAccessed: 'Course titles, section descriptions, announcement summaries, and coursework listings.',
      permissionsRequested: 'Read-only access to Classroom courses (https://www.googleapis.com/auth/classroom.courses.readonly).',
      isOptional: true
    },
    aliases: ['classroom', 'google classroom', 'education', 'courses', 'school', 'assignments', 'homework']
  },
  {
    id: 'cloud-sql',
    provider: 'Google Cloud Platform',
    name: 'Cloud SQL',
    description: 'Treat as a technical/developer connector, not a normal personal Workspace app. Require appropriate Google Cloud configuration and secure credentials. Never expose database credentials client-side.',
    category: 'database',
    type: 'developer',
    capabilities: [
      'Technical developer connector for relational databases (PostgreSQL/MySQL)',
      'Inspect schema definitions and query table structures securely',
      'Assist with SQL query generation, optimization, and indexing analysis',
      'Zero client-side credential exposure with secure proxy architecture'
    ],
    setupRequired: true,
    setupInstructions: 'Requires Google Cloud project configuration, Cloud SQL instance instance ID, and backend proxy authorization.',
    informationContent: {
      whatItIs: 'Cloud SQL is a fully managed relational database service for MySQL, PostgreSQL, and SQL Server on Google Cloud.',
      whyUseful: 'Empowers developers using B-Box AI to query schema diagrams, write optimized SQL queries, and diagnose database performance.',
      whatBBoxCanDo: 'Treat as a technical/developer connector, not a normal personal Workspace app. Require appropriate Google Cloud configuration and secure credentials. Never expose database credentials client-side.',
      informationAccessed: 'Database schemas, table DDL, and sanitized technical query execution outputs.',
      permissionsRequested: 'Google Cloud SQL Client connection credentials.',
      isOptional: true
    },
    aliases: ['sql', 'cloud sql', 'database', 'postgres', 'postgresql', 'mysql', 'relational', 'gcp sql']
  },
  {
    id: 'google-maps',
    provider: 'Google Cloud Platform',
    name: 'Google Maps Platform',
    description: 'Support configured Maps/location capabilities such as supported location, Places or route workflows. Do not claim unrestricted Maps access.',
    category: 'maps',
    type: 'developer',
    capabilities: [
      'Support configured Maps/location capabilities such as Places or route workflows',
      'Geocoding, address verification, and point-of-interest discovery',
      'Route estimation and travel direction planning',
      'Grounded location intelligence without claiming unrestricted Maps access'
    ],
    setupRequired: false,
    informationContent: {
      whatItIs: 'Google Maps Platform provides APIs and SDKs to bring real-world geographic context into applications.',
      whyUseful: 'Enables B-Box AI to provide accurate location recommendations, distance estimates, and route planning.',
      whatBBoxCanDo: 'Support configured Maps/location capabilities such as supported location, Places or route workflows. Do not claim unrestricted Maps access.',
      informationAccessed: 'Geographic queries, coordinate bounding boxes, and Places API search queries.',
      permissionsRequested: 'Google Maps Platform location & places services.',
      isOptional: true
    },
    aliases: ['maps', 'google maps', 'places', 'location', 'navigation', 'geocoding', 'routes', 'gmaps']
  },
  {
    id: 'google-auth',
    provider: 'Google Identity',
    name: 'Google Authentication / Auth',
    description: "Treat as authentication/identity infrastructure, not as a normal personal-data connector. Do not replace B-Box's existing authentication system.",
    category: 'development',
    type: 'auth',
    capabilities: [
      'Official Google Identity and OAuth2 token verification',
      'Multi-factor identity security powered by Google Accounts',
      'Scoped OAuth access delegation for connected apps',
      'Complements and strengthens B-Box AI account authentication'
    ],
    informationContent: {
      whatItIs: 'Google Identity services provide streamlined authentication and authorization across Google accounts.',
      whyUseful: 'Connects your primary Google Account to B-Box AI for unified identity and seamless connector authorization.',
      whatBBoxCanDo: "Treat as authentication/identity infrastructure, not as a normal personal-data connector. Do not replace B-Box's existing authentication system.",
      informationAccessed: 'Google profile identifier, verified email, and OAuth token issuance metadata.',
      permissionsRequested: 'Google account profile and email verification (userinfo.profile, userinfo.email).',
      isOptional: true
    },
    aliases: ['auth', 'google auth', 'google authentication', 'login', 'oauth', 'google sign in', 'sso', 'identity']
  }
];
