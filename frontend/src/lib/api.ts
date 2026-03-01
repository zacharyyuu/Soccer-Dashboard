// =============================================================================
// SLIMMED API CLIENT — FastAPI-only endpoints
// =============================================================================
// After Firebase migration, this file only contains calls to the FastAPI backend
// for server-only tasks: Coach AI, CV pipeline, web scraping, video processing.
//
// All CRUD operations (players, matches, stats, events, etc.) now go through
// the Firebase service layer at @/lib/firebase/index.ts
// =============================================================================

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

/** Get auth token — supports both Firebase ID tokens and legacy tokens */
async function getAuthToken(): Promise<string | null> {
  if (typeof window === 'undefined') return null;

  // Try to get Firebase ID token first
  try {
    const { getAuth } = await import('./firebase');
    const user = getAuth().currentUser;
    if (user) {
      return user.getIdToken();
    }
  } catch {
    // Firebase not initialized or no user
  }

  // Fall back to legacy token
  return localStorage.getItem('auth_token');
}

async function fetchAPI<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const token = await getAuthToken();

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  });

  if (res.status === 401) {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('auth_token');
      localStorage.removeItem('auth_user');
      window.location.href = '/login';
    }
    throw new Error('Session expired. Please log in again.');
  }

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: 'An error occurred' }));
    throw new Error(error.detail || `HTTP error! status: ${res.status}`);
  }

  return res.json();
}

// =============================================================================
// COACH AI API (requires Anthropic API key on server)
// =============================================================================

export interface CoachAIRequest {
  player_id?: number;
  question: string;
  include_stats?: boolean;
}

export interface CoachAIResponse {
  response: string;
  stats_context: Record<string, unknown> | null;
}

export const coachAPI = {
  chat: (data: CoachAIRequest) => fetchAPI<CoachAIResponse>('/api/coach-ai', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
};

// =============================================================================
// PIPELINE API (CV pipeline import — requires Python processing)
// =============================================================================

export type SourceFormat = 'cv_events' | 'cv_tracking' | 'cv_summary' | 'unified';

export interface ImportResult {
  imported: number;
  table: string;
  validation_errors: string[];
  db_errors: string[];
  message: string;
  total_before_filter?: number;
}

export const pipelineAPI = {
  importPipelineData: async (
    file: File,
    sourceFormat: SourceFormat,
    matchId?: number,
    sampleRate?: number,
  ): Promise<ImportResult> => {
    const params = new URLSearchParams();
    params.append('source_format', sourceFormat);
    if (matchId !== undefined) params.append('match_id', String(matchId));
    if (sampleRate !== undefined) params.append('sample_rate', String(sampleRate));

    const formData = new FormData();
    formData.append('file', file);

    const token = await getAuthToken();
    const res = await fetch(
      `${API_BASE}/api/events/unified/import?${params.toString()}`,
      {
        method: 'POST',
        headers: token ? { Authorization: `Bearer ${token}` } : {},
        body: formData,
      }
    );

    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: 'Import failed' }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  importCSV: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const token = await getAuthToken();
    const res = await fetch(`${API_BASE}/api/events/unified/import-csv`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: 'Import failed' }));
      throw new Error(error.detail);
    }
    return res.json() as Promise<{ imported: number; errors: string[]; message: string }>;
  },
};

// =============================================================================
// SCRAPING API (Playwright web scraping — requires server)
// =============================================================================

export const scrapingAPI = {
  scrapeStandings: (tableId: string, url: string, ourTeamName?: string, dropdownSelection?: string) =>
    fetchAPI(`/api/league/tables/${tableId}/scrape`, {
      method: 'POST',
      body: JSON.stringify({ url, our_team_name: ourTeamName, dropdown_selection: dropdownSelection }),
    }),
};

// =============================================================================
// VIDEO PROCESSING API (FFmpeg — requires server)
// =============================================================================

export const videoProcessingAPI = {
  extractClip: (data: { video_id: number; start_time: number; end_time: number; title: string }) =>
    fetchAPI('/api/clips', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  extractClipFromEvent: (data: {
    video_id: number;
    event_id: number;
    event_type: string;
    event_minute: number;
    player_name?: string;
    title?: string;
    padding_before?: number;
    padding_after?: number;
  }) =>
    fetchAPI('/api/clips/from-event', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  renderHighlight: (highlightId: number) =>
    fetchAPI<{ message: string; status: string }>(`/api/highlights/${highlightId}/render`, { method: 'POST' }),

  getHighlightStatus: (highlightId: number) =>
    fetchAPI<{ status: string; storage_path: string | null; thumbnail_path: string | null }>(
      `/api/highlights/${highlightId}/status`
    ),
};

// =============================================================================
// VIDEO UPLOAD API (chunked upload → server-side compression → Firebase Storage)
// =============================================================================

export const videoUploadAPI = {
  /** Initialise a chunked upload session on the backend. */
  initUpload: (data: {
    filename: string;
    file_size: number;
    match_id: string;
    title: string;
    quality?: string;
    total_chunks: number;
  }) =>
    fetchAPI<{ upload_id: string }>('/api/videos/firebase/upload/init', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  /** Upload a single binary chunk (multipart/form-data). */
  uploadChunk: async (uploadId: string, chunkIndex: number, chunk: Blob) => {
    const token = await getAuthToken();
    const formData = new FormData();
    formData.append('upload_id', uploadId);
    formData.append('chunk_index', String(chunkIndex));
    formData.append('chunk', chunk, 'chunk.bin');

    const res = await fetch(`${API_BASE}/api/videos/firebase/upload/chunk`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Chunk upload failed' }));
      throw new Error(err.detail);
    }
    return res.json() as Promise<{
      chunks_received: number;
      total_chunks: number;
    }>;
  },

  /** Tell the server to assemble, compress, and upload to Firebase Storage. */
  completeUpload: (uploadId: string) =>
    fetchAPI<{
      id: string;
      matchId: string;
      title: string;
      filename: string;
      storagePath: string;
      duration: number | null;
      thumbnailPath: string | null;
      status: string;
      compression: { original_size?: number; compressed_size?: number; compression_ratio?: number };
    }>('/api/videos/firebase/upload/complete', {
      method: 'POST',
      body: JSON.stringify({ upload_id: uploadId }),
    }),

  /** Cancel an in-progress upload. */
  cancelUpload: (uploadId: string) =>
    fetchAPI<{ message: string }>(`/api/videos/firebase/upload/${uploadId}`, {
      method: 'DELETE',
    }),

  /** Download a YouTube video, compress it, and store on backend. Returns stream URL. */
  downloadYouTube: (data: {
    youtube_url: string;
    video_doc_id: string;
    quality?: string;
  }) =>
    fetchAPI<{
      video_doc_id: string;
      duration: number | null;
      compression: { original_size?: number; compressed_size?: number; compression_ratio?: number };
      file_size: number;
      stream_url: string;
    }>('/api/videos/firebase/youtube-download', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  /** Fetch a temp-processed file from the backend as a Blob (for clips). */
  fetchTempFile: async (tempId: string): Promise<Blob> => {
    const token = await getAuthToken();
    const res = await fetch(`${API_BASE}/api/videos/firebase/temp-download/${tempId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    });
    if (!res.ok) throw new Error('Failed to fetch processed file');
    return res.blob();
  },

  /** Clean up a temp file on the backend. */
  cleanupTempFile: (tempId: string) =>
    fetchAPI<{ message: string }>(`/api/videos/firebase/temp-download/${tempId}`, {
      method: 'DELETE',
    }),

  /** Extract a clip from a video via FFmpeg. Returns temp_id for the clip blob. */
  extractClipFirebase: (data: {
    video_doc_id: string;
    source_url?: string;
    start_time: number;
    end_time: number;
  }) =>
    fetchAPI<{
      temp_id: string;
      file_size: number;
    }>('/api/videos/firebase/extract-clip', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  /** Get the base API URL (for constructing stream URLs). */
  getBaseUrl: () => API_BASE,
};

// =============================================================================
// LEGACY AUTH API (access code fallback)
// =============================================================================

export const legacyAuthAPI = {
  login: (accessCode: string) =>
    fetch(`${API_BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ access_code: accessCode }),
    }).then(async res => {
      if (!res.ok) {
        const error = await res.json().catch(() => ({ detail: 'Login failed' }));
        throw new Error(error.detail);
      }
      return res.json();
    }),
};

// =============================================================================
// SHARE API (public, no auth — still goes through FastAPI for streaming)
// =============================================================================

export interface SharedClip {
  id: number;
  title: string;
  player_name: string | null;
  event_type: string | null;
  duration: number;
  thumbnail_url: string | null;
  stream_url: string;
}

export interface SharedHighlight {
  id: number;
  title: string;
  highlight_type: string;
  duration: number | null;
  thumbnail_url: string | null;
  stream_url: string;
  clips: SharedClip[];
}

export const shareAPI = {
  getClip: (token: string) =>
    fetch(`${API_BASE}/api/share/clip/${token}`).then(async res => {
      if (!res.ok) throw new Error('Clip not found');
      return res.json() as Promise<SharedClip>;
    }),

  getClipStreamUrl: (token: string) => `${API_BASE}/api/share/clip/${token}/stream`,
  getClipThumbnailUrl: (token: string) => `${API_BASE}/api/share/clip/${token}/thumbnail`,

  getHighlight: (token: string) =>
    fetch(`${API_BASE}/api/share/highlight/${token}`).then(async res => {
      if (!res.ok) throw new Error('Highlight not found');
      return res.json() as Promise<SharedHighlight>;
    }),

  getHighlightStreamUrl: (token: string) => `${API_BASE}/api/share/highlight/${token}/stream`,
  getHighlightThumbnailUrl: (token: string) => `${API_BASE}/api/share/highlight/${token}/thumbnail`,
};

// =============================================================================
// RE-EXPORT COORDINATE UTILITIES (for backward compat)
// =============================================================================

export { toStatsBombCoords, fromStatsBombCoords, isProgressiveAction } from './firebase/types';
export { EVENT_CATEGORIES } from './firebase/types';

// Re-export Firebase types for pages that import from api.ts
export type {
  EventType, Outcome, BodyPart, DataSource,
  UnifiedEvent, UnifiedEventCreate, UnifiedEventFilter,
  UnifiedEventStats, EventTypesResponse,
  Player, PlayerCreate, Match, MatchCreate, MatchStatus,
  PlayerStats, PlayerStatsCreate, PlayerSeasonStats, TeamPlayerStats,
  User, UserRole, UserStatus, UserWithAccessCode, Team,
  MatchVideo, VideoClip, VideoClipCreate, VideoClipFromEvent,
  Highlight, HighlightCreate, HighlightClipInfo, HighlightType, VideoStatus,
  UploadProgress, ShareResponse,
  Conversation, ConversationCreate, ConversationDetail, Message, MessageCreate, ParticipantInfo,
  LeagueTable, LeagueTableCreate, LeagueStanding, LeagueStandingCreate,
  PositionCreate, PositionPoint, PositionBatch,
  Season, SeasonCreate, Fixture, FixtureCreate, FixtureStatus,
  Announcement, AnnouncementCreate, AnnouncementType,
  Feedback, FeedbackCreate, FeedbackType, FeedbackStatus,
  PageKey, CapabilityKey, RolePermissions, PageMeta, CapabilityMeta,
} from './firebase/types';
export { DEFAULT_PERMISSIONS } from './firebase/types';

// Position type (backward compat — old pages reference 'Position')
export type Position = import('./firebase/types').PositionPoint & { playerId: string; matchId: string };

// ConversationResponse type alias (old name)
export type ConversationResponse = import('./firebase/types').Conversation;
export type MessageResponse = import('./firebase/types').Message;

// Re-export Firebase service objects with legacy names for gradual migration
export { playersService as playersAPI } from './firebase/players';
export { matchesService as matchesAPI } from './firebase/matches';
export { statsService as statsAPI } from './firebase/stats';
export { eventsService as unifiedEventsAPI } from './firebase/events';
export { positionsService as positionsAPI } from './firebase/positions';
export { conversationsService as chatAPI } from './firebase/conversations';
export { videosService as videosAPI } from './firebase/videos';
export { clipsService as clipsAPI } from './firebase/clips';
export { highlightsService as highlightsAPI } from './firebase/highlights';
export { leagueService as leagueAPI } from './firebase/league';
export { adminService as adminAPI } from './firebase/admin';
export { teamsService as teamsAPI } from './firebase/teams';
export { firebaseAuth as authAPI } from './firebase/auth';
export { seasonsService as seasonsAPI } from './firebase/seasons';
export { fixturesService as fixturesAPI } from './firebase/fixtures';
export { announcementsService as announcementsAPI } from './firebase/announcements';
export { feedbackService as feedbackAPI } from './firebase/feedback';
export { analyticsService as analyticsAPI } from './firebase/analytics';
export { permissionsService as permissionsAPI } from './firebase/permissions';

// teamAPI — exposes getTeamSeasonStats + getSeasonStats (backward compat)
import { statsService } from './firebase/stats';
export const teamAPI = {
  getSeasonStats: () => statsService.getTeamSeasonStats(),
  getTeamSeasonStats: () => statsService.getTeamSeasonStats(),
};
