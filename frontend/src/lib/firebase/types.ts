// =============================================================================
// FIREBASE / FIRESTORE TYPE DEFINITIONS
// =============================================================================
// All Firestore documents use camelCase field naming convention.
// IDs are strings (Firestore doc IDs).

// --- Role Permissions ---
export type PageKey =
  | 'dashboard' | 'matches' | 'teamStats' | 'events' | 'manualTagging'
  | 'personalStats' | 'visuals' | 'videos' | 'highlights' | 'messages'
  | 'fitness' | 'coachAi' | 'players' | 'admin';

export type CapabilityKey =
  | 'managePlayers' | 'selectAnyPlayer' | 'manageVideos' | 'manageHighlights'
  | 'manageClips' | 'viewTeamMonitoring' | 'adminFitnessActions'
  | 'viewCoachDashboard' | 'manageMatches';

export interface RolePermissions {
  pages: Record<PageKey, boolean>;
  capabilities: Record<CapabilityKey, boolean>;
  updatedAt: string | null;
  updatedBy: string | null;
}

export interface PageMeta {
  key: PageKey;
  label: string;
  description: string;
}

export interface CapabilityMeta {
  key: CapabilityKey;
  label: string;
  description: string;
}

/** Hard-coded defaults that exactly match current behavior */
export const DEFAULT_PERMISSIONS: Record<string, RolePermissions> = {
  admin: {
    pages: {
      dashboard: true, matches: true, teamStats: true, events: true, manualTagging: true,
      personalStats: true, visuals: true, videos: true, highlights: true, messages: true,
      fitness: true, coachAi: true, players: true, admin: true,
    },
    capabilities: {
      managePlayers: true, selectAnyPlayer: true, manageVideos: true, manageHighlights: true,
      manageClips: true, viewTeamMonitoring: true, adminFitnessActions: true,
      viewCoachDashboard: true, manageMatches: true,
    },
    updatedAt: null, updatedBy: null,
  },
  coach: {
    pages: {
      dashboard: true, matches: true, teamStats: true, events: true, manualTagging: true,
      personalStats: false, visuals: true, videos: true, highlights: true, messages: true,
      fitness: true, coachAi: false, players: true, admin: false,
    },
    capabilities: {
      managePlayers: true, selectAnyPlayer: true, manageVideos: true, manageHighlights: true,
      manageClips: true, viewTeamMonitoring: true, adminFitnessActions: false,
      viewCoachDashboard: true, manageMatches: true,
    },
    updatedAt: null, updatedBy: null,
  },
  player: {
    pages: {
      dashboard: true, matches: false, teamStats: true, events: true, manualTagging: true,
      personalStats: true, visuals: true, videos: true, highlights: true, messages: true,
      fitness: true, coachAi: true, players: false, admin: false,
    },
    capabilities: {
      managePlayers: false, selectAnyPlayer: false, manageVideos: true, manageHighlights: true,
      manageClips: true, viewTeamMonitoring: false, adminFitnessActions: false,
      viewCoachDashboard: false, manageMatches: false,
    },
    updatedAt: null, updatedBy: null,
  },
  analyst: {
    pages: {
      dashboard: true, matches: true, teamStats: true, events: true, manualTagging: false,
      personalStats: false, visuals: true, videos: true, highlights: true, messages: false,
      fitness: false, coachAi: false, players: true, admin: false,
    },
    capabilities: {
      managePlayers: false, selectAnyPlayer: false, manageVideos: false, manageHighlights: false,
      manageClips: false, viewTeamMonitoring: false, adminFitnessActions: false,
      viewCoachDashboard: false, manageMatches: false,
    },
    updatedAt: null, updatedBy: null,
  },
};

// --- Auth & Users ---
export type UserRole = 'admin' | 'coach' | 'player' | 'analyst';
export type UserStatus = 'pending' | 'approved' | 'rejected' | 'deactivated';

export interface FirestoreUser {
  name: string;
  email: string;
  role: UserRole;
  status: UserStatus;
  playerId: string | null;
  team: string | null;
  legacyId: number | null;
  accessCode: string | null;
  createdAt: string;
  lastLogin: string | null;
}

/** User document with Firestore doc ID attached */
export interface User extends FirestoreUser {
  id: string; // Firebase Auth UID
}

export interface UserWithAccessCode extends User {
  accessCode: string | null;
}

// --- Teams ---
export interface FirestoreTeam {
  name: string;
  teamCode: string;
  createdAt: string;
}

export interface Team extends FirestoreTeam {
  id: string;
}

export interface FirestoreTeamMember {
  userId: string;
  role: UserRole;
  joinedAt: string;
}

export interface TeamMember extends FirestoreTeamMember {
  id: string;
}

// --- Players ---
export interface FirestorePlayer {
  name: string;
  number: number | null;
  position: string | null;
  alternativePositions: string | null;
  team: string | null;
  photoUrl: string | null;
  createdAt: string;
}

export interface Player extends FirestorePlayer {
  id: string;
}

export interface PlayerCreate {
  name: string;
  number?: number;
  position?: string;
  alternativePositions?: string;
  team?: string;
  photoUrl?: string;
}

// --- Matches ---
export type MatchStatus = 'scheduled' | 'live' | 'completed' | 'cancelled';

export interface FirestoreMatch {
  date: string;
  opponent: string;
  team: string;
  homeScore: number;
  awayScore: number;
  venue: string | null;
  notes: string | null;
  status: MatchStatus;
  seasonId: string | null;
  fixtureId: string | null;
  isPublished: boolean;
  createdAt: string;
}

export interface Match extends FirestoreMatch {
  id: string;
}

export interface MatchCreate {
  date: string;
  opponent: string;
  team?: string;
  homeScore?: number;
  awayScore?: number;
  venue?: string;
  notes?: string;
  status?: MatchStatus;
  seasonId?: string;
  fixtureId?: string;
  isPublished?: boolean;
}

// --- Player Stats ---
export interface FirestorePlayerStats {
  playerId: string;
  matchId: string;
  half: number | null;
  positionPlayed: string | null;
  minutesPlayed: number;
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  xg: number;
  passesCompleted: number;
  passesAttempted: number;
  longPassesCompleted: number;
  longPassesAttempted: number;
  dribblesCompleted: number;
  dribblesAttempted: number;
  duelsWon: number;
  duelsTotal: number;
  interceptions: number;
  clearances: number;
  tackles: number;
  tacklesWon: number;
  fouls: number;
  foulsSuffered: number;
  distanceCovered: number;
  highSpeedDistance: number;
  sprints: number;
  crossesCompleted: number;
  crossesAttempted: number;
  passesFinalThirdCompleted: number;
  passesFinalThirdAttempted: number;
  yellowCards: number;
  redCards: number;
  createdAt: string;
}

export interface PlayerStats extends FirestorePlayerStats {
  id: string;
}

export interface PlayerStatsCreate {
  playerId: string;
  matchId: string;
  half?: number | null;
  positionPlayed?: string | null;
  minutesPlayed?: number;
  goals?: number;
  assists?: number;
  shots?: number;
  shotsOnTarget?: number;
  xg?: number;
  passesCompleted?: number;
  passesAttempted?: number;
  longPassesCompleted?: number;
  longPassesAttempted?: number;
  dribblesCompleted?: number;
  dribblesAttempted?: number;
  duelsWon?: number;
  duelsTotal?: number;
  interceptions?: number;
  clearances?: number;
  tackles?: number;
  tacklesWon?: number;
  fouls?: number;
  foulsSuffered?: number;
  distanceCovered?: number;
  highSpeedDistance?: number;
  sprints?: number;
  crossesCompleted?: number;
  crossesAttempted?: number;
  passesFinalThirdCompleted?: number;
  passesFinalThirdAttempted?: number;
  yellowCards?: number;
  redCards?: number;
}

export interface PlayerSeasonStats {
  playerId: string;
  playerName: string;
  matchesPlayed: number;
  totalMinutes: number;
  totalGoals: number;
  totalAssists: number;
  totalShots: number;
  totalPassesCompleted: number;
  totalPassesAttempted: number;
  passAccuracy: number;
  totalDistance: number;
  avgDistancePerMatch: number;
}

export interface TeamPlayerStats {
  playerId: string;
  name: string;
  position: string | null;
  number: number | null;
  matches: number;
  goals: number;
  assists: number;
  minutes: number;
}

// --- Positions (batched) ---
export interface PositionPoint {
  timestamp: number | null;
  x: number;
  y: number;
}

export interface FirestorePositionBatch {
  matchId: string;
  playerId: string;
  batchIndex: number;
  positions: PositionPoint[];
}

export interface PositionBatch extends FirestorePositionBatch {
  id: string;
}

export interface PositionCreate {
  playerId: string;
  matchId: string;
  timestamp?: number;
  x: number;
  y: number;
}

// --- Unified Events ---
export type EventType =
  | 'Pass' | 'Shot' | 'Goal' | 'Cross' | 'Dribble' | 'Carry' | 'Ball Receipt'
  | 'Tackle' | 'Interception' | 'Clearance' | 'Block' | 'Aerial Duel' | 'Ground Duel' | 'Pressure'
  | 'Free Kick' | 'Corner' | 'Throw In' | 'Penalty' | 'Goal Kick'
  | 'Dispossessed' | 'Miscontrol' | 'Ball Recovery'
  | 'Foul Committed' | 'Foul Won' | 'Yellow Card' | 'Red Card'
  | 'Goalkeeper Save' | 'Goalkeeper Punch' | 'Goalkeeper Claim'
  | 'Offside' | 'Substitution' | 'Injury Stoppage';

export type Outcome = 'Success' | 'Failure' | 'Blocked' | 'Saved' | 'Off Target' | 'On Target' | 'Goal' | 'Won' | 'Lost';
export type BodyPart = 'Right Foot' | 'Left Foot' | 'Head' | 'Chest' | 'Other';
export type DataSource = 'manual' | 'metrica' | 'statsbomb' | 'cv' | 'gps' | 'hybrid';

export const EVENT_CATEGORIES = {
  attacking: ['Pass', 'Shot', 'Goal', 'Cross', 'Dribble', 'Carry', 'Ball Receipt'],
  defensive: ['Tackle', 'Interception', 'Clearance', 'Block', 'Aerial Duel', 'Ground Duel', 'Pressure'],
  set_pieces: ['Free Kick', 'Corner', 'Throw In', 'Penalty', 'Goal Kick'],
  possession: ['Dispossessed', 'Miscontrol', 'Ball Recovery'],
  fouls: ['Foul Committed', 'Foul Won', 'Yellow Card', 'Red Card'],
  goalkeeper: ['Goalkeeper Save', 'Goalkeeper Punch', 'Goalkeeper Claim'],
  other: ['Offside', 'Substitution', 'Injury Stoppage'],
} as const;

export interface FirestoreUnifiedEvent {
  matchId: string;
  timestamp: number;
  period: number;
  team: string;
  eventType: EventType;
  x: number;
  y: number;
  source: DataSource;
  playerName: string | null;
  playerId: string | null;
  endX: number | null;
  endY: number | null;
  outcome: Outcome | null;
  bodyPart: BodyPart | null;
  subType: string | null;
  xg: number | null;
  isProgressive: boolean;
  confidence: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface UnifiedEvent extends FirestoreUnifiedEvent {
  id: string;
}

export interface UnifiedEventCreate {
  matchId: string;
  timestamp: number;
  period: number;
  team: string;
  eventType: EventType;
  x: number;
  y: number;
  source: DataSource;
  playerName?: string | null;
  playerId?: string | null;
  endX?: number | null;
  endY?: number | null;
  outcome?: Outcome | null;
  bodyPart?: BodyPart | null;
  subType?: string | null;
  xg?: number | null;
  isProgressive?: boolean;
  confidence?: number | null;
}

export interface UnifiedEventFilter {
  matchId?: string;
  team?: string;
  playerName?: string;
  playerId?: string;
  eventType?: EventType;
  category?: keyof typeof EVENT_CATEGORIES;
  source?: DataSource;
  period?: number;
  outcome?: Outcome;
  isProgressive?: boolean;
  limit?: number;
  cursor?: unknown; // Firestore document snapshot for cursor pagination
}

export interface UnifiedEventStats {
  totalEvents: number;
  eventsByType: Record<string, number>;
  eventsByTeam: Record<string, number>;
  eventsBySource: Record<string, number>;
  eventsByOutcome: Record<string, number>;
}

export interface EventTypesResponse {
  eventTypes: EventType[];
  categories: Record<string, EventType[]>;
  outcomes: Outcome[];
  bodyParts: BodyPart[];
  sources: DataSource[];
}

// --- Match Stats (pre-computed aggregations) ---
export interface FirestoreMatchStats {
  eventsByType: Record<string, number>;
  eventsByTeam: Record<string, number>;
  eventsByOutcome: Record<string, number>;
  totalEvents: number;
  updatedAt: string;
}

export interface MatchStats extends FirestoreMatchStats {
  id: string; // matchId
}

// --- Conversations & Messages ---
export interface FirestoreConversation {
  title: string | null;
  participantIds: string[];
  lastMessage: {
    content: string;
    senderId: string;
    senderName: string;
    createdAt: string;
  } | null;
  createdAt: string;
  updatedAt: string;
}

export interface Conversation extends FirestoreConversation {
  id: string;
}

export interface FirestoreMessage {
  senderId: string;
  senderName: string;
  content: string;
  eventRef: string | null;
  eventType: string | null;
  eventPlayer: string | null;
  eventMinute: number | null;
  matchId: string | null;
  matchInfo: string | null;
  clipId: string | null;
  clipTitle: string | null;
  createdAt: string;
}

export interface Message extends FirestoreMessage {
  id: string;
}

export interface MessageCreate {
  content: string;
  eventRef?: string;
  eventType?: string;
  eventPlayer?: string;
  eventMinute?: number;
  matchId?: string;
  clipId?: string;
  clipTitle?: string;
}

export interface ConversationCreate {
  participantIds: string[];
  title?: string;
  initialMessage?: string;
}

export interface ConversationDetail extends Conversation {
  messages: Message[];
  participants: ParticipantInfo[];
}

export interface ParticipantInfo {
  userId: string;
  name: string;
  role: string;
}

// --- League Tables ---
export interface FirestoreLeagueTable {
  ourTeam: string;
  leagueName: string;
  scrapeUrl: string | null;
  updatedAt: string;
}

export interface LeagueTable extends FirestoreLeagueTable {
  id: string;
  standings: LeagueStanding[];
}

export interface LeagueStanding {
  id: string;
  leagueTableId: string;
  position: number;
  teamName: string;
  played: number;
  won: number;
  drawn: number;
  lost: number;
  goalsFor: number;
  goalsAgainst: number;
  goalDifference: number;
  points: number;
  isOurTeam: boolean;
}

export interface LeagueTableCreate {
  ourTeam: string;
  leagueName: string;
  scrapeUrl?: string;
  standings?: LeagueStandingCreate[];
}

export interface LeagueStandingCreate {
  position: number;
  teamName: string;
  played?: number;
  won?: number;
  drawn?: number;
  lost?: number;
  goalsFor?: number;
  goalsAgainst?: number;
  goalDifference?: number;
  points?: number;
  isOurTeam?: boolean;
}

// --- Videos ---
export type VideoStatus = 'pending' | 'processing' | 'ready' | 'failed' | 'linked' | 'downloading';
export type HighlightType = 'match' | 'player' | 'custom';

export interface FirestoreMatchVideo {
  matchId: string | null;
  title: string;
  filename: string;
  storagePath: string;
  duration: number | null;
  thumbnailPath: string | null;
  uploadedBy: string;
  status: VideoStatus;
  youtubeUrl: string | null;
  youtubeVideoId: string | null;
  backendStreamUrl?: string | null;
  createdAt: string;
}

export interface MatchVideo extends FirestoreMatchVideo {
  id: string;
  match?: Match | null;
}

export interface FirestoreVideoClip {
  videoId: string;
  eventId: string | null;
  title: string;
  startTime: number;
  endTime: number;
  storagePath: string | null;
  thumbnailPath: string | null;
  status: VideoStatus;
  playerName: string | null;
  eventType: string | null;
  shareToken: string | null;
  createdAt: string;
}

export interface VideoClip extends FirestoreVideoClip {
  id: string;
  video?: MatchVideo | null;
}

export interface VideoClipCreate {
  videoId: string;
  title: string;
  startTime: number;
  endTime: number;
  eventId?: string;
  playerName?: string;
  eventType?: string;
}

export interface VideoClipFromEvent {
  videoId: string;
  eventId: string;
  eventType: string;
  eventMinute: number;
  playerName?: string;
  title?: string;
  paddingBefore?: number;
  paddingAfter?: number;
}

export interface FirestoreHighlight {
  title: string;
  highlightType: HighlightType;
  matchId: string | null;
  playerId: string | null;
  storagePath: string | null;
  thumbnailPath: string | null;
  status: VideoStatus;
  shareToken: string | null;
  createdBy: string;
  createdAt: string;
}

export interface Highlight extends FirestoreHighlight {
  id: string;
  clips?: HighlightClipInfo[];
  match?: Match | null;
  player?: Player | null;
}

export interface HighlightClipInfo {
  clipId: string;
  orderIndex: number;
  clip?: VideoClip | null;
}

export interface HighlightCreate {
  title: string;
  highlightType?: HighlightType;
  matchId?: string;
  playerId?: string;
  clipIds?: string[];
}

export interface ShareResponse {
  shareToken: string;
  shareUrl: string;
}

export interface SharedClip {
  id: string;
  title: string;
  playerName: string | null;
  eventType: string | null;
  duration: number;
  thumbnailUrl: string | null;
  streamUrl: string;
}

export interface SharedHighlight {
  id: string;
  title: string;
  highlightType: HighlightType;
  duration: number | null;
  thumbnailUrl: string | null;
  streamUrl: string;
  clips: SharedClip[];
}

// --- Upload Progress ---
export interface UploadProgress {
  phase: 'initializing' | 'uploading' | 'compressing' | 'processing' | 'complete' | 'error';
  progress: number;
  message: string;
}

// --- Pipeline Import (still goes through FastAPI) ---
export type SourceFormat = 'cv_events' | 'cv_tracking' | 'cv_summary' | 'unified';

export interface ImportResult {
  imported: number;
  table: string;
  validationErrors: string[];
  dbErrors: string[];
  message: string;
  totalBeforeFilter?: number;
}

// --- Coach AI (still goes through FastAPI) ---
export interface CoachAIRequest {
  playerId?: string;
  question: string;
  includeStats?: boolean;
}

export interface CoachAIResponse {
  response: string;
  statsContext: Record<string, unknown> | null;
}

// --- Seasons ---
export interface FirestoreSeason {
  name: string;
  startDate: string;
  endDate: string;
  isActive: boolean;
  teamId: string | null;
  createdAt: string;
}

export interface Season extends FirestoreSeason {
  id: string;
}

export interface SeasonCreate {
  name: string;
  startDate: string;
  endDate: string;
  isActive?: boolean;
  teamId?: string;
}

// --- Fixtures ---
export type FixtureStatus = 'scheduled' | 'cancelled' | 'postponed' | 'completed';

export interface FirestoreFixture {
  seasonId: string;
  matchId: string | null;
  date: string;
  opponent: string;
  team: string;
  venue: string | null;
  competition: string | null;
  status: FixtureStatus;
  notes: string | null;
  createdAt: string;
}

export interface Fixture extends FirestoreFixture {
  id: string;
}

export interface FixtureCreate {
  seasonId: string;
  date: string;
  opponent: string;
  team: string;
  venue?: string;
  competition?: string;
  status?: FixtureStatus;
  notes?: string;
}

// --- Announcements ---
export type AnnouncementType = 'info' | 'warning' | 'success' | 'urgent';

export interface FirestoreAnnouncement {
  title: string;
  content: string;
  type: AnnouncementType;
  targetRoles: string[];
  targetTeamIds: string[];
  createdBy: string;
  createdAt: string;
  expiresAt: string | null;
  readBy: string[];
}

export interface Announcement extends FirestoreAnnouncement {
  id: string;
}

export interface AnnouncementCreate {
  title: string;
  content: string;
  type?: AnnouncementType;
  targetRoles?: string[];
  targetTeamIds?: string[];
  expiresAt?: string;
}

// --- Feedback ---
export type FeedbackType = 'bug' | 'feature' | 'question' | 'other';
export type FeedbackStatus = 'open' | 'in_progress' | 'resolved';

export interface FirestoreFeedback {
  type: FeedbackType;
  title: string;
  description: string;
  submittedBy: string;
  submittedByName: string;
  status: FeedbackStatus;
  adminResponse: string | null;
  respondedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface Feedback extends FirestoreFeedback {
  id: string;
}

export interface FeedbackCreate {
  type: FeedbackType;
  title: string;
  description: string;
}

// --- Coordinate Utilities ---
export function toStatsBombCoords(x: number, y: number): { x: number; y: number } {
  return { x: (x / 100) * 120, y: (y / 100) * 80 };
}

export function fromStatsBombCoords(x: number, y: number): { x: number; y: number } {
  return { x: (x / 120) * 100, y: (y / 80) * 100 };
}

export function isProgressiveAction(
  startX: number, startY: number, endX: number, endY: number, threshold: number = 10
): boolean {
  return endX - startX >= threshold;
}
