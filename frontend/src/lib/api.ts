const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

function getAuthToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('auth_token');
}

async function fetchAPI<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const token = getAuthToken();

  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  });

  if (res.status === 401) {
    // Unauthorized - redirect to login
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

// Auth API (no token required for these)
export const authAPI = {
  register: (data: { name: string; email: string; team?: string; team_codes?: string[]; requested_role?: 'player' | 'coach' }) =>
    fetch(`${API_BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    }).then(async res => {
      if (!res.ok) {
        const error = await res.json().catch(() => ({ detail: 'Registration failed' }));
        throw new Error(error.detail);
      }
      return res.json();
    }),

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

  logout: () => {
    const token = getAuthToken();
    return fetch(`${API_BASE}/api/auth/logout`, {
      method: 'POST',
      headers: token ? { 'Authorization': `Bearer ${token}` } : {},
    });
  },

  me: () => fetchAPI<User>('/api/auth/me'),

  getMyTeams: () => fetchAPI<Team[]>('/api/auth/my-teams'),

  joinTeam: (teamCode: string) =>
    fetchAPI<Team>('/api/auth/join-team', {
      method: 'POST',
      body: JSON.stringify({ team_code: teamCode }),
    }),

  leaveTeam: (teamId: number) =>
    fetchAPI(`/api/auth/leave-team/${teamId}`, { method: 'DELETE' }),
};

// Team type
export interface Team {
  id: number;
  name: string;
  team_code: string;
  created_at: string;
}

// Admin API
export const adminAPI = {
  getPendingRegistrations: () => fetchAPI<User[]>('/api/admin/pending-registrations'),

  approveRegistration: (userId: number, data: { role?: string; player_id?: number }) =>
    fetchAPI<UserWithAccessCode>(`/api/admin/approve-registration/${userId}`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  rejectRegistration: (userId: number) =>
    fetchAPI(`/api/admin/reject-registration/${userId}`, { method: 'POST' }),

  getUsers: (filters?: { status?: string; role?: string }) => {
    const params = new URLSearchParams();
    if (filters?.status) params.append('status', filters.status);
    if (filters?.role) params.append('role', filters.role);
    const query = params.toString();
    return fetchAPI<UserWithAccessCode[]>(`/api/admin/users${query ? `?${query}` : ''}`);
  },

  getUser: (id: number) => fetchAPI<UserWithAccessCode>(`/api/admin/users/${id}`),

  updateUser: (id: number, data: Partial<User>) =>
    fetchAPI<UserWithAccessCode>(`/api/admin/users/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  regenerateCode: (id: number) =>
    fetchAPI<UserWithAccessCode>(`/api/admin/users/${id}/regenerate-code`, { method: 'POST' }),

  deleteUser: (id: number) =>
    fetchAPI(`/api/admin/users/${id}`, { method: 'DELETE' }),

  // Team management
  getTeams: () => fetchAPI<Team[]>('/api/admin/teams'),

  createTeam: (name: string) =>
    fetchAPI<Team>('/api/admin/teams', {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),

  deleteTeam: (id: number) =>
    fetchAPI(`/api/admin/teams/${id}`, { method: 'DELETE' }),

  getTeamMembers: (teamId: number) =>
    fetchAPI<{ team: Team; members: { id: number; name: string; email: string; role: string }[] }>(
      `/api/admin/teams/${teamId}/members`
    ),
};

// Players API
export const playersAPI = {
  getAll: (team?: string) => {
    const params = team ? `?team=${encodeURIComponent(team)}` : '';
    return fetchAPI<Player[]>(`/api/players${params}`);
  },
  getOne: (id: number) => fetchAPI<Player>(`/api/players/${id}`),
  create: (data: PlayerCreate) => fetchAPI<Player>('/api/players', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  update: (id: number, data: Partial<Player>) => fetchAPI<Player>(`/api/players/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  delete: (id: number) => fetchAPI(`/api/players/${id}`, { method: 'DELETE' }),
  getSeasonStats: (id: number) => fetchAPI<PlayerSeasonStats>(`/api/players/${id}/season-stats`),
};

// Matches API
export const matchesAPI = {
  getAll: () => fetchAPI<Match[]>('/api/matches'),
  getOne: (id: number) => fetchAPI<Match>(`/api/matches/${id}`),
  create: (data: MatchCreate) => fetchAPI<Match>('/api/matches', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  update: (id: number, data: Partial<Match>) => fetchAPI<Match>(`/api/matches/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  delete: (id: number) => fetchAPI(`/api/matches/${id}`, { method: 'DELETE' }),
};

// Stats API
export const statsAPI = {
  getAll: (filters?: { player_id?: number; match_id?: number }) => {
    const params = new URLSearchParams();
    if (filters?.player_id) params.append('player_id', String(filters.player_id));
    if (filters?.match_id) params.append('match_id', String(filters.match_id));
    const query = params.toString();
    return fetchAPI<PlayerStats[]>(`/api/stats${query ? `?${query}` : ''}`);
  },
  create: (data: PlayerStatsCreate) => fetchAPI<PlayerStats>('/api/stats', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  update: (id: number, data: Partial<PlayerStats>) => fetchAPI<PlayerStats>(`/api/stats/${id}`, {
    method: 'PUT',
    body: JSON.stringify(data),
  }),
  delete: (id: number) => fetchAPI(`/api/stats/${id}`, { method: 'DELETE' }),
};

// Positions API (for heat maps)
export const positionsAPI = {
  getAll: (filters?: { player_id?: number; match_id?: number }) => {
    const params = new URLSearchParams();
    if (filters?.player_id) params.append('player_id', String(filters.player_id));
    if (filters?.match_id) params.append('match_id', String(filters.match_id));
    const query = params.toString();
    return fetchAPI<Position[]>(`/api/positions${query ? `?${query}` : ''}`);
  },
  create: (data: PositionCreate) => fetchAPI<Position>('/api/positions', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  createBulk: (positions: PositionCreate[]) => fetchAPI<Position[]>('/api/positions/bulk', {
    method: 'POST',
    body: JSON.stringify({ positions }),
  }),
};

// Team Stats API
export const teamAPI = {
  getSeasonStats: () => fetchAPI<TeamPlayerStats[]>('/api/team/season-stats'),
};

// Coach AI API
export const coachAPI = {
  chat: (data: CoachAIRequest) => fetchAPI<CoachAIResponse>('/api/coach-ai', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
};

// Types
export interface User {
  id: number;
  name: string;
  email: string;
  role: 'admin' | 'coach' | 'player';
  status: 'pending' | 'approved' | 'rejected';
  player_id: number | null;
  team: string | null;
  created_at: string;
  last_login: string | null;
}

export interface UserWithAccessCode extends User {
  access_code: string | null;
}

export interface Player {
  id: number;
  name: string;
  number: number | null;
  position: string | null;
  alternative_positions: string | null;  // Comma-separated: "CM,CDM,CAM"
  team: string | null;  // Team: School Varsity, YPL U18, First Team
  photo_url: string | null;
  created_at: string;
}

export interface PlayerCreate {
  name: string;
  number?: number;
  position?: string;
  alternative_positions?: string;
  team?: string;
  photo_url?: string;
}

export interface Match {
  id: number;
  date: string;
  opponent: string;
  team: string;
  home_score: number;
  away_score: number;
  venue: string | null;
  notes: string | null;
  created_at: string;
}

export interface MatchCreate {
  date: string;
  opponent: string;
  team?: string;
  home_score?: number;
  away_score?: number;
  venue?: string;
  notes?: string;
}

export interface PlayerStats {
  id: number;
  player_id: number;
  match_id: number;
  half: number | null;  // 1 = first half, 2 = second half, null = total
  position_played: string | null;  // Position played in this match
  minutes_played: number;
  goals: number;
  assists: number;
  shots: number;
  shots_on_target: number;
  xg: number;
  passes_completed: number;
  passes_attempted: number;
  long_passes_completed: number;
  long_passes_attempted: number;
  dribbles_completed: number;
  dribbles_attempted: number;
  duels_won: number;
  duels_total: number;
  interceptions: number;
  clearances: number;
  tackles: number;
  tackles_won: number;
  fouls: number;
  fouls_suffered: number;
  distance_covered: number;
  high_speed_distance: number;
  sprints: number;
  crosses_completed: number;
  crosses_attempted: number;
  passes_final_third_completed: number;
  passes_final_third_attempted: number;
  yellow_cards: number;
  red_cards: number;
  created_at: string;
}

export interface PlayerStatsCreate {
  player_id: number;
  match_id: number;
  half?: number | null;  // 1 = first half, 2 = second half, null = total
  position_played?: string | null;  // Position played in this match
  minutes_played?: number;
  goals?: number;
  assists?: number;
  shots?: number;
  shots_on_target?: number;
  xg?: number;
  passes_completed?: number;
  passes_attempted?: number;
  long_passes_completed?: number;
  long_passes_attempted?: number;
  dribbles_completed?: number;
  dribbles_attempted?: number;
  duels_won?: number;
  duels_total?: number;
  interceptions?: number;
  clearances?: number;
  tackles?: number;
  tackles_won?: number;
  fouls?: number;
  fouls_suffered?: number;
  distance_covered?: number;
  high_speed_distance?: number;
  sprints?: number;
  crosses_completed?: number;
  crosses_attempted?: number;
  passes_final_third_completed?: number;
  passes_final_third_attempted?: number;
  yellow_cards?: number;
  red_cards?: number;
}

export interface PlayerSeasonStats {
  player_id: number;
  player_name: string;
  matches_played: number;
  total_minutes: number;
  total_goals: number;
  total_assists: number;
  total_shots: number;
  total_passes_completed: number;
  total_passes_attempted: number;
  pass_accuracy: number;
  total_distance: number;
  avg_distance_per_match: number;
}

export interface TeamPlayerStats {
  player_id: number;
  name: string;
  position: string | null;
  number: number | null;
  matches: number;
  goals: number;
  assists: number;
  minutes: number;
}

export interface Position {
  id: number;
  player_id: number;
  match_id: number;
  timestamp: number | null;
  x: number;
  y: number;
}

export interface PositionCreate {
  player_id: number;
  match_id: number;
  timestamp?: number;
  x: number;
  y: number;
}

export interface CoachAIRequest {
  player_id?: number;
  question: string;
  include_stats?: boolean;
}

export interface CoachAIResponse {
  response: string;
  stats_context: Record<string, unknown> | null;
}

// Chat Types
export interface ParticipantInfo {
  user_id: number;
  name: string;
  role: string;
}

export interface MessageResponse {
  id: number;
  conversation_id: number;
  sender_id: number;
  sender_name: string | null;
  content: string;
  event_id: number | null;
  event_type: string | null;
  event_player: string | null;
  event_minute: number | null;
  match_id: number | null;
  match_info: string | null;
  created_at: string;
}

export interface ConversationResponse {
  id: number;
  title: string | null;
  participants: ParticipantInfo[];
  last_message: MessageResponse | null;
  unread_count: number;
  created_at: string;
  updated_at: string;
}

export interface ConversationDetail extends ConversationResponse {
  messages: MessageResponse[];
}

export interface MessageCreate {
  content: string;
  event_id?: number;
  event_type?: string;
  event_player?: string;
  event_minute?: number;
  match_id?: number;
}

export interface ConversationCreate {
  participant_ids: number[];
  title?: string;
  initial_message?: string;
}

// League Table Types
export interface LeagueStanding {
  id: number;
  league_table_id: number;
  position: number;
  team_name: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goals_for: number;
  goals_against: number;
  goal_difference: number;
  points: number;
  is_our_team: number;
}

export interface LeagueStandingCreate {
  position: number;
  team_name: string;
  played?: number;
  won?: number;
  drawn?: number;
  lost?: number;
  goals_for?: number;
  goals_against?: number;
  goal_difference?: number;
  points?: number;
  is_our_team?: number;
}

export interface LeagueTable {
  id: number;
  our_team: string;
  league_name: string;
  scrape_url: string | null;
  updated_at: string;
  standings: LeagueStanding[];
}

export interface LeagueTableCreate {
  our_team: string;
  league_name: string;
  scrape_url?: string;
  standings?: LeagueStandingCreate[];
}

// League API
export const leagueAPI = {
  getTables: (ourTeam?: string) => {
    const params = ourTeam ? `?our_team=${encodeURIComponent(ourTeam)}` : '';
    return fetchAPI<LeagueTable[]>(`/api/league/tables${params}`);
  },
  getTable: (id: number) => fetchAPI<LeagueTable>(`/api/league/tables/${id}`),
  createTable: (data: LeagueTableCreate) => fetchAPI<LeagueTable>('/api/league/tables', {
    method: 'POST',
    body: JSON.stringify(data),
  }),
  updateTable: (id: number, data: { our_team?: string; league_name?: string; scrape_url?: string }) =>
    fetchAPI<LeagueTable>(`/api/league/tables/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),
  deleteTable: (id: number) => fetchAPI(`/api/league/tables/${id}`, { method: 'DELETE' }),
  updateStandings: (tableId: number, standings: LeagueStandingCreate[]) =>
    fetchAPI<LeagueTable>(`/api/league/tables/${tableId}/standings`, {
      method: 'POST',
      body: JSON.stringify(standings),
    }),
  scrapeStandings: (tableId: number, url: string, ourTeamName?: string, dropdownSelection?: string) =>
    fetchAPI<LeagueTable>(`/api/league/tables/${tableId}/scrape`, {
      method: 'POST',
      body: JSON.stringify({ url, our_team_name: ourTeamName, dropdown_selection: dropdownSelection }),
    }),
};

// Chat API
export const chatAPI = {
  getConversations: () => fetchAPI<ConversationResponse[]>('/api/chat/conversations'),

  getConversation: (id: number) => fetchAPI<ConversationDetail>(`/api/chat/conversations/${id}`),

  createConversation: (data: ConversationCreate) =>
    fetchAPI<ConversationResponse>('/api/chat/conversations', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  updateConversation: (id: number, data: { title?: string }) =>
    fetchAPI<ConversationResponse>(`/api/chat/conversations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    }),

  addParticipants: (conversationId: number, userIds: number[]) =>
    fetchAPI<ConversationResponse>(`/api/chat/conversations/${conversationId}/participants`, {
      method: 'POST',
      body: JSON.stringify({ user_ids: userIds }),
    }),

  sendMessage: (conversationId: number, data: MessageCreate) =>
    fetchAPI<MessageResponse>(`/api/chat/conversations/${conversationId}/messages`, {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getChatUsers: () => fetchAPI<ParticipantInfo[]>('/api/chat/users'),
};

// Video Types
export type VideoStatus = 'pending' | 'processing' | 'ready' | 'failed';
export type HighlightType = 'match' | 'player' | 'custom';

export interface MatchVideo {
  id: number;
  match_id: number | null;
  title: string;
  filename: string;
  storage_path: string;
  duration: number | null;
  thumbnail_path: string | null;
  uploaded_by: number;
  created_at: string;
  match?: Match | null;
}

export interface VideoClip {
  id: number;
  video_id: number;
  event_id: number | null;
  title: string;
  start_time: number;
  end_time: number;
  storage_path: string | null;
  thumbnail_path: string | null;
  status: VideoStatus;
  player_name: string | null;
  event_type: string | null;
  share_token: string | null;
  created_at: string;
  video?: MatchVideo | null;
}

export interface VideoClipCreate {
  video_id: number;
  title: string;
  start_time: number;
  end_time: number;
  event_id?: number;
  player_name?: string;
  event_type?: string;
}

export interface VideoClipFromEvent {
  video_id: number;
  event_id: number;
  event_type: string;
  event_minute: number;
  player_name?: string;
  title?: string;
  padding_before?: number;
  padding_after?: number;
}

export interface HighlightClipInfo {
  clip_id: number;
  order_index: number;
  clip?: VideoClip | null;
}

export interface Highlight {
  id: number;
  title: string;
  highlight_type: HighlightType;
  match_id: number | null;
  player_id: number | null;
  storage_path: string | null;
  thumbnail_path: string | null;
  status: VideoStatus;
  share_token: string | null;
  created_by: number;
  created_at: string;
  clips?: HighlightClipInfo[];
  match?: Match | null;
  player?: Player | null;
}

export interface HighlightCreate {
  title: string;
  highlight_type?: HighlightType;
  match_id?: number;
  player_id?: number;
  clip_ids?: number[];
}

export interface ShareResponse {
  share_token: string;
  share_url: string;
}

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
  highlight_type: HighlightType;
  duration: number | null;
  thumbnail_url: string | null;
  stream_url: string;
  clips: SharedClip[];
}

// Chunked upload configuration
const CHUNK_SIZE = 5 * 1024 * 1024; // 5MB chunks

export interface UploadProgress {
  phase: 'initializing' | 'uploading' | 'processing' | 'complete' | 'error';
  progress: number; // 0-100
  chunksUploaded: number;
  totalChunks: number;
  message: string;
}

// Videos API
export const videosAPI = {
  // Regular upload (for small files < 50MB)
  upload: async (file: File, title: string, matchId?: number): Promise<MatchVideo> => {
    const token = getAuthToken();
    const formData = new FormData();
    formData.append('file', file);
    formData.append('title', title);
    if (matchId) formData.append('match_id', String(matchId));

    const res = await fetch(`${API_BASE}/api/videos/upload`, {
      method: 'POST',
      headers: token ? { Authorization: `Bearer ${token}` } : {},
      body: formData,
    });

    if (!res.ok) {
      const error = await res.json().catch(() => ({ detail: 'Upload failed' }));
      throw new Error(error.detail);
    }
    return res.json();
  },

  // Chunked upload (for large files)
  uploadChunked: async (
    file: File,
    title: string,
    matchId: number | undefined,
    onProgress: (progress: UploadProgress) => void
  ): Promise<MatchVideo> => {
    const token = getAuthToken();
    const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};

    const totalChunks = Math.ceil(file.size / CHUNK_SIZE);

    // Phase 1: Initialize upload
    onProgress({
      phase: 'initializing',
      progress: 0,
      chunksUploaded: 0,
      totalChunks,
      message: 'Initializing upload...',
    });

    const initFormData = new FormData();
    initFormData.append('filename', file.name);
    initFormData.append('filesize', String(file.size));
    initFormData.append('total_chunks', String(totalChunks));
    initFormData.append('title', title);
    if (matchId) initFormData.append('match_id', String(matchId));

    const initRes = await fetch(`${API_BASE}/api/videos/upload/init`, {
      method: 'POST',
      headers,
      body: initFormData,
    });

    if (!initRes.ok) {
      const error = await initRes.json().catch(() => ({ detail: 'Failed to initialize upload' }));
      throw new Error(error.detail);
    }

    const { upload_id } = await initRes.json();

    // Phase 2: Upload chunks
    for (let i = 0; i < totalChunks; i++) {
      const start = i * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, file.size);
      const chunk = file.slice(start, end);

      const chunkFormData = new FormData();
      chunkFormData.append('upload_id', upload_id);
      chunkFormData.append('chunk_index', String(i));
      chunkFormData.append('chunk', chunk);

      const chunkRes = await fetch(`${API_BASE}/api/videos/upload/chunk`, {
        method: 'POST',
        headers,
        body: chunkFormData,
      });

      if (!chunkRes.ok) {
        // Try to cancel the upload
        await fetch(`${API_BASE}/api/videos/upload/${upload_id}`, {
          method: 'DELETE',
          headers,
        }).catch(() => {});

        const error = await chunkRes.json().catch(() => ({ detail: 'Chunk upload failed' }));
        throw new Error(error.detail);
      }

      onProgress({
        phase: 'uploading',
        progress: Math.round(((i + 1) / totalChunks) * 90), // 0-90% for uploading
        chunksUploaded: i + 1,
        totalChunks,
        message: `Uploading... ${i + 1}/${totalChunks} chunks`,
      });
    }

    // Phase 3: Complete upload
    onProgress({
      phase: 'processing',
      progress: 95,
      chunksUploaded: totalChunks,
      totalChunks,
      message: 'Assembling file...',
    });

    const completeFormData = new FormData();
    completeFormData.append('upload_id', upload_id);

    const completeRes = await fetch(`${API_BASE}/api/videos/upload/complete`, {
      method: 'POST',
      headers,
      body: completeFormData,
    });

    if (!completeRes.ok) {
      const error = await completeRes.json().catch(() => ({ detail: 'Failed to complete upload' }));
      throw new Error(error.detail);
    }

    const video = await completeRes.json();

    onProgress({
      phase: 'complete',
      progress: 100,
      chunksUploaded: totalChunks,
      totalChunks,
      message: 'Upload complete! Processing video...',
    });

    return video;
  },

  // Smart upload - uses chunked for large files, regular for small
  smartUpload: async (
    file: File,
    title: string,
    matchId: number | undefined,
    onProgress?: (progress: UploadProgress) => void
  ): Promise<MatchVideo> => {
    const CHUNK_THRESHOLD = 50 * 1024 * 1024; // 50MB

    if (file.size > CHUNK_THRESHOLD) {
      // Use chunked upload for large files
      return videosAPI.uploadChunked(file, title, matchId, onProgress || (() => {}));
    } else {
      // Use regular upload for small files
      if (onProgress) {
        onProgress({
          phase: 'uploading',
          progress: 50,
          chunksUploaded: 0,
          totalChunks: 1,
          message: 'Uploading...',
        });
      }
      const result = await videosAPI.upload(file, title, matchId);
      if (onProgress) {
        onProgress({
          phase: 'complete',
          progress: 100,
          chunksUploaded: 1,
          totalChunks: 1,
          message: 'Upload complete!',
        });
      }
      return result;
    }
  },

  getAll: (matchId?: number) => {
    const params = matchId ? `?match_id=${matchId}` : '';
    return fetchAPI<MatchVideo[]>(`/api/videos${params}`);
  },

  getOne: (id: number) => fetchAPI<MatchVideo>(`/api/videos/${id}`),

  getStreamUrl: (id: number) => `${API_BASE}/api/videos/${id}/stream`,

  getThumbnailUrl: (id: number) => `${API_BASE}/api/videos/${id}/thumbnail`,

  delete: (id: number) => fetchAPI(`/api/videos/${id}`, { method: 'DELETE' }),
};

// Clips API
export const clipsAPI = {
  create: (data: VideoClipCreate) =>
    fetchAPI<VideoClip>('/api/clips', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  createFromEvent: (data: VideoClipFromEvent) =>
    fetchAPI<VideoClip>('/api/clips/from-event', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getAll: (filters?: { video_id?: number; player_name?: string; event_type?: string; status?: string }) => {
    const params = new URLSearchParams();
    if (filters?.video_id) params.append('video_id', String(filters.video_id));
    if (filters?.player_name) params.append('player_name', filters.player_name);
    if (filters?.event_type) params.append('event_type', filters.event_type);
    if (filters?.status) params.append('status', filters.status);
    const query = params.toString();
    return fetchAPI<VideoClip[]>(`/api/clips${query ? `?${query}` : ''}`);
  },

  getOne: (id: number) => fetchAPI<VideoClip>(`/api/clips/${id}`),

  getStreamUrl: (id: number) => `${API_BASE}/api/clips/${id}/stream`,

  getThumbnailUrl: (id: number) => `${API_BASE}/api/clips/${id}/thumbnail`,

  share: (id: number) =>
    fetchAPI<ShareResponse>(`/api/clips/${id}/share`, { method: 'POST' }),

  delete: (id: number) => fetchAPI(`/api/clips/${id}`, { method: 'DELETE' }),
};

// Highlights API
export const highlightsAPI = {
  create: (data: HighlightCreate) =>
    fetchAPI<Highlight>('/api/highlights', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

  getAll: (filters?: { highlight_type?: string; match_id?: number; player_id?: number }) => {
    const params = new URLSearchParams();
    if (filters?.highlight_type) params.append('highlight_type', filters.highlight_type);
    if (filters?.match_id) params.append('match_id', String(filters.match_id));
    if (filters?.player_id) params.append('player_id', String(filters.player_id));
    const query = params.toString();
    return fetchAPI<Highlight[]>(`/api/highlights${query ? `?${query}` : ''}`);
  },

  getOne: (id: number) => fetchAPI<Highlight>(`/api/highlights/${id}`),

  addClips: (id: number, clipIds: number[]) =>
    fetchAPI(`/api/highlights/${id}/clips`, {
      method: 'POST',
      body: JSON.stringify({ clip_ids: clipIds }),
    }),

  reorderClips: (id: number, clipOrder: number[]) =>
    fetchAPI(`/api/highlights/${id}/clips/reorder`, {
      method: 'PUT',
      body: JSON.stringify({ clip_order: clipOrder }),
    }),

  removeClip: (highlightId: number, clipId: number) =>
    fetchAPI(`/api/highlights/${highlightId}/clips/${clipId}`, { method: 'DELETE' }),

  render: (id: number) =>
    fetchAPI<{ message: string; status: string }>(`/api/highlights/${id}/render`, { method: 'POST' }),

  getStatus: (id: number) =>
    fetchAPI<{ status: string; storage_path: string | null; thumbnail_path: string | null }>(
      `/api/highlights/${id}/status`
    ),

  getStreamUrl: (id: number) => `${API_BASE}/api/highlights/${id}/stream`,

  getThumbnailUrl: (id: number) => `${API_BASE}/api/highlights/${id}/thumbnail`,

  share: (id: number) =>
    fetchAPI<ShareResponse>(`/api/highlights/${id}/share`, { method: 'POST' }),

  delete: (id: number) => fetchAPI(`/api/highlights/${id}`, { method: 'DELETE' }),
};

// Share API (public, no auth)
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
// UNIFIED EVENT TYPES
// =============================================================================

// Event Type Enum
export type EventType =
  | 'Pass' | 'Shot' | 'Goal' | 'Cross' | 'Dribble' | 'Carry' | 'Ball Receipt'
  | 'Tackle' | 'Interception' | 'Clearance' | 'Block' | 'Aerial Duel' | 'Ground Duel' | 'Pressure'
  | 'Free Kick' | 'Corner' | 'Throw In' | 'Penalty' | 'Goal Kick'
  | 'Dispossessed' | 'Miscontrol' | 'Ball Recovery'
  | 'Foul Committed' | 'Foul Won' | 'Yellow Card' | 'Red Card'
  | 'Goalkeeper Save' | 'Goalkeeper Punch' | 'Goalkeeper Claim'
  | 'Offside' | 'Substitution' | 'Injury Stoppage';

// Outcome Enum
export type Outcome = 'Success' | 'Failure' | 'Blocked' | 'Saved' | 'Off Target' | 'On Target' | 'Goal' | 'Won' | 'Lost';

// Body Part Enum
export type BodyPart = 'Right Foot' | 'Left Foot' | 'Head' | 'Chest' | 'Other';

// Data Source Enum
export type DataSource = 'manual' | 'metrica' | 'statsbomb' | 'cv' | 'gps' | 'hybrid';

// Event Categories
export const EVENT_CATEGORIES = {
  attacking: ['Pass', 'Shot', 'Goal', 'Cross', 'Dribble', 'Carry', 'Ball Receipt'],
  defensive: ['Tackle', 'Interception', 'Clearance', 'Block', 'Aerial Duel', 'Ground Duel', 'Pressure'],
  set_pieces: ['Free Kick', 'Corner', 'Throw In', 'Penalty', 'Goal Kick'],
  possession: ['Dispossessed', 'Miscontrol', 'Ball Recovery'],
  fouls: ['Foul Committed', 'Foul Won', 'Yellow Card', 'Red Card'],
  goalkeeper: ['Goalkeeper Save', 'Goalkeeper Punch', 'Goalkeeper Claim'],
  other: ['Offside', 'Substitution', 'Injury Stoppage'],
} as const;

// Unified Event Interface
export interface UnifiedEvent {
  id: string;
  match_id: number;
  timestamp: number;
  period: number;
  team: string;
  event_type: EventType;
  x: number;  // 0-120 (StatsBomb)
  y: number;  // 0-80 (StatsBomb)
  source: DataSource;
  player_name?: string | null;
  player_id?: number | null;
  end_x?: number | null;
  end_y?: number | null;
  outcome?: Outcome | null;
  body_part?: BodyPart | null;
  sub_type?: string | null;
  xg?: number | null;
  is_progressive: boolean;
  confidence?: number | null;
  created_at: string;
  updated_at: string;
}

// Create Unified Event Request
export interface UnifiedEventCreate {
  match_id: number;
  timestamp: number;
  period: number;
  team: string;
  event_type: EventType;
  x: number;
  y: number;
  source: DataSource;
  player_name?: string | null;
  player_id?: number | null;
  end_x?: number | null;
  end_y?: number | null;
  outcome?: Outcome | null;
  body_part?: BodyPart | null;
  sub_type?: string | null;
  xg?: number | null;
  is_progressive?: boolean;
  confidence?: number | null;
  raw_source_data?: Record<string, unknown> | null;
}

// Unified Event Filter
export interface UnifiedEventFilter {
  match_id?: number;
  team?: string;
  player_name?: string;
  player_id?: number;
  event_type?: EventType;
  category?: keyof typeof EVENT_CATEGORIES;
  source?: DataSource;
  period?: number;
  outcome?: Outcome;
  is_progressive?: boolean;
  min_x?: number;
  max_x?: number;
  min_y?: number;
  max_y?: number;
  limit?: number;
  offset?: number;
}

// Unified Event Stats
export interface UnifiedEventStats {
  total_events: number;
  events_by_type: Record<string, number>;
  events_by_team: Record<string, number>;
  events_by_source: Record<string, number>;
  events_by_outcome: Record<string, number>;
}

// Event Types Response
export interface EventTypesResponse {
  event_types: EventType[];
  categories: Record<string, EventType[]>;
  outcomes: Outcome[];
  body_parts: BodyPart[];
  sources: DataSource[];
}

// Pipeline Import Types
export type SourceFormat = 'cv_events' | 'cv_tracking' | 'cv_summary' | 'unified';

export interface ImportResult {
  imported: number;
  table: string;
  validation_errors: string[];
  db_errors: string[];
  message: string;
  total_before_filter?: number;  // Only for cv_tracking
}

// =============================================================================
// COORDINATE CONVERSION UTILITIES
// =============================================================================

/**
 * Convert coordinates from normalized 0-100 to StatsBomb 120x80
 */
export function toStatsBombCoords(x: number, y: number): { x: number; y: number } {
  return {
    x: (x / 100) * 120,
    y: (y / 100) * 80,
  };
}

/**
 * Convert coordinates from StatsBomb 120x80 to normalized 0-100
 */
export function fromStatsBombCoords(x: number, y: number): { x: number; y: number } {
  return {
    x: (x / 120) * 100,
    y: (y / 80) * 100,
  };
}

/**
 * Check if an action is progressive (moves ball toward goal)
 */
export function isProgressiveAction(
  startX: number,
  startY: number,
  endX: number,
  endY: number,
  threshold: number = 10
): boolean {
  return endX - startX >= threshold;
}

// =============================================================================
// UNIFIED EVENTS API
// =============================================================================

export const unifiedEventsAPI = {
  getAll: (filters?: UnifiedEventFilter) => {
    const params = new URLSearchParams();
    if (filters?.match_id) params.append('match_id', String(filters.match_id));
    if (filters?.team) params.append('team', filters.team);
    if (filters?.player_name) params.append('player_name', filters.player_name);
    if (filters?.player_id) params.append('player_id', String(filters.player_id));
    if (filters?.event_type) params.append('event_type', filters.event_type);
    if (filters?.category) params.append('category', filters.category);
    if (filters?.source) params.append('source', filters.source);
    if (filters?.period) params.append('period', String(filters.period));
    if (filters?.outcome) params.append('outcome', filters.outcome);
    if (filters?.is_progressive !== undefined) params.append('is_progressive', String(filters.is_progressive));
    if (filters?.min_x !== undefined) params.append('min_x', String(filters.min_x));
    if (filters?.max_x !== undefined) params.append('max_x', String(filters.max_x));
    if (filters?.min_y !== undefined) params.append('min_y', String(filters.min_y));
    if (filters?.max_y !== undefined) params.append('max_y', String(filters.max_y));
    if (filters?.limit) params.append('limit', String(filters.limit));
    if (filters?.offset) params.append('offset', String(filters.offset));
    const query = params.toString();
    return fetchAPI<UnifiedEvent[]>(`/api/events/unified${query ? `?${query}` : ''}`);
  },

  getOne: (id: string) => fetchAPI<UnifiedEvent>(`/api/events/unified/${id}`),

  create: (event: UnifiedEventCreate) =>
    fetchAPI<UnifiedEvent>('/api/events/unified', {
      method: 'POST',
      body: JSON.stringify(event),
    }),

  createBulk: (events: UnifiedEventCreate[]) =>
    fetchAPI<{ created: number; errors: Array<{ index: number; errors: string[] }>; message: string }>(
      '/api/events/unified/bulk',
      {
        method: 'POST',
        body: JSON.stringify(events),
      }
    ),

  importCSV: async (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    const token = getAuthToken();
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

    const token = getAuthToken();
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

  getStats: (filters?: { match_id?: number; team?: string }) => {
    const params = new URLSearchParams();
    if (filters?.match_id) params.append('match_id', String(filters.match_id));
    if (filters?.team) params.append('team', filters.team);
    const query = params.toString();
    return fetchAPI<UnifiedEventStats>(`/api/events/unified/stats${query ? `?${query}` : ''}`);
  },

  getTypes: () => fetchAPI<EventTypesResponse>('/api/events/unified/types'),

  migrateLegacy: (matchId?: number) => {
    const params = matchId ? `?match_id=${matchId}` : '';
    return fetchAPI<{ migrated: number; errors: string[]; message: string }>(
      `/api/events/unified/migrate-legacy${params}`,
      { method: 'POST' }
    );
  },

  delete: (id: string) =>
    fetchAPI<{ deleted: boolean }>(`/api/events/unified/${id}`, { method: 'DELETE' }),

  deleteAll: () =>
    fetchAPI<{ deleted: number }>('/api/events/unified', { method: 'DELETE' }),
};
