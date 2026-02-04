const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

async function fetchAPI<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options?.headers,
    },
  });

  if (!res.ok) {
    const error = await res.json().catch(() => ({ detail: 'An error occurred' }));
    throw new Error(error.detail || `HTTP error! status: ${res.status}`);
  }

  return res.json();
}

// Players API
export const playersAPI = {
  getAll: () => fetchAPI<Player[]>('/api/players'),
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
export interface Player {
  id: number;
  name: string;
  number: number | null;
  position: string | null;
  photo_url: string | null;
  created_at: string;
}

export interface PlayerCreate {
  name: string;
  number?: number;
  position?: string;
  photo_url?: string;
}

export interface Match {
  id: number;
  date: string;
  opponent: string;
  home_score: number;
  away_score: number;
  venue: string | null;
  notes: string | null;
  created_at: string;
}

export interface MatchCreate {
  date: string;
  opponent: string;
  home_score?: number;
  away_score?: number;
  venue?: string;
  notes?: string;
}

export interface PlayerStats {
  id: number;
  player_id: number;
  match_id: number;
  minutes_played: number;
  goals: number;
  assists: number;
  shots: number;
  shots_on_target: number;
  passes_completed: number;
  passes_attempted: number;
  tackles: number;
  tackles_won: number;
  distance_covered: number;
  sprints: number;
  created_at: string;
}

export interface PlayerStatsCreate {
  player_id: number;
  match_id: number;
  minutes_played?: number;
  goals?: number;
  assists?: number;
  shots?: number;
  shots_on_target?: number;
  passes_completed?: number;
  passes_attempted?: number;
  tackles?: number;
  tackles_won?: number;
  distance_covered?: number;
  sprints?: number;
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
