from pydantic import BaseModel, field_validator
from datetime import datetime
from typing import Optional, List
from enum import Enum
import re


# Auth Enums
class UserRole(str, Enum):
    admin = "admin"
    coach = "coach"
    player = "player"


class UserStatus(str, Enum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"


# Auth Schemas
class UserRegister(BaseModel):
    name: str
    email: str
    team: Optional[str] = None
    team_codes: Optional[List[str]] = None  # List of team codes to join
    requested_role: Optional[str] = None  # 'player' or 'coach'

    @field_validator('email')
    @classmethod
    def validate_email(cls, v):
        if not re.match(r'^[\w\.-]+@[\w\.-]+\.\w+$', v):
            raise ValueError('Invalid email format')
        return v

    @field_validator('requested_role')
    @classmethod
    def validate_requested_role(cls, v):
        if v is not None and v not in ['player', 'coach']:
            raise ValueError('Requested role must be player or coach')
        return v


class UserLogin(BaseModel):
    access_code: str


class UserBase(BaseModel):
    id: int
    name: str
    email: str
    role: UserRole
    status: UserStatus
    player_id: Optional[int] = None
    team: Optional[str] = None
    created_at: datetime
    last_login: Optional[datetime] = None

    class Config:
        from_attributes = True


class UserResponse(UserBase):
    pass


class UserWithAccessCode(UserBase):
    access_code: Optional[str] = None


class Token(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class UserUpdate(BaseModel):
    name: Optional[str] = None
    email: Optional[str] = None
    role: Optional[UserRole] = None
    player_id: Optional[int] = None
    team: Optional[str] = None

    @field_validator('email')
    @classmethod
    def validate_email(cls, v):
        if v is not None and not re.match(r'^[\w\.-]+@[\w\.-]+\.\w+$', v):
            raise ValueError('Invalid email format')
        return v


class ApproveRegistration(BaseModel):
    role: UserRole = UserRole.player
    player_id: Optional[int] = None


# Player Schemas
class PlayerBase(BaseModel):
    name: str
    number: Optional[int] = None
    position: Optional[str] = None
    alternative_positions: Optional[str] = None  # Comma-separated: "CM,CDM,CAM"
    team: Optional[str] = None  # Team: School Varsity, YPL U18, First Team
    photo_url: Optional[str] = None


class PlayerCreate(PlayerBase):
    pass


class PlayerUpdate(BaseModel):
    name: Optional[str] = None
    number: Optional[int] = None
    position: Optional[str] = None
    alternative_positions: Optional[str] = None
    team: Optional[str] = None
    photo_url: Optional[str] = None


class Player(PlayerBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


# Match Schemas
class MatchBase(BaseModel):
    date: datetime
    opponent: str
    team: str = "School Varsity"  # School Varsity, Club U16, First Team
    home_score: int = 0
    away_score: int = 0
    venue: Optional[str] = None
    notes: Optional[str] = None


class MatchCreate(MatchBase):
    pass


class MatchUpdate(BaseModel):
    date: Optional[datetime] = None
    opponent: Optional[str] = None
    team: Optional[str] = None
    home_score: Optional[int] = None
    away_score: Optional[int] = None
    venue: Optional[str] = None
    notes: Optional[str] = None


class Match(MatchBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


# PlayerStats Schemas
class PlayerStatsBase(BaseModel):
    player_id: int
    match_id: int
    half: Optional[int] = None  # 1 = first half, 2 = second half, None = total
    position_played: Optional[str] = None  # Position played in this match
    minutes_played: int = 0
    goals: int = 0
    assists: int = 0
    shots: int = 0
    shots_on_target: int = 0
    xg: float = 0.0
    passes_completed: int = 0
    passes_attempted: int = 0
    long_passes_completed: int = 0
    long_passes_attempted: int = 0
    dribbles_completed: int = 0
    dribbles_attempted: int = 0
    duels_won: int = 0
    duels_total: int = 0
    interceptions: int = 0
    clearances: int = 0
    tackles: int = 0
    tackles_won: int = 0
    fouls: int = 0
    fouls_suffered: int = 0
    distance_covered: float = 0.0
    high_speed_distance: float = 0.0
    sprints: int = 0
    crosses_completed: int = 0
    crosses_attempted: int = 0
    passes_final_third_completed: int = 0
    passes_final_third_attempted: int = 0
    yellow_cards: int = 0
    red_cards: int = 0


class PlayerStatsCreate(PlayerStatsBase):
    pass


class PlayerStatsUpdate(BaseModel):
    half: Optional[int] = None
    position_played: Optional[str] = None
    minutes_played: Optional[int] = None
    goals: Optional[int] = None
    assists: Optional[int] = None
    shots: Optional[int] = None
    shots_on_target: Optional[int] = None
    xg: Optional[float] = None
    passes_completed: Optional[int] = None
    passes_attempted: Optional[int] = None
    long_passes_completed: Optional[int] = None
    long_passes_attempted: Optional[int] = None
    dribbles_completed: Optional[int] = None
    dribbles_attempted: Optional[int] = None
    duels_won: Optional[int] = None
    duels_total: Optional[int] = None
    interceptions: Optional[int] = None
    clearances: Optional[int] = None
    tackles: Optional[int] = None
    tackles_won: Optional[int] = None
    fouls: Optional[int] = None
    fouls_suffered: Optional[int] = None
    distance_covered: Optional[float] = None
    high_speed_distance: Optional[float] = None
    sprints: Optional[int] = None
    crosses_completed: Optional[int] = None
    crosses_attempted: Optional[int] = None
    passes_final_third_completed: Optional[int] = None
    passes_final_third_attempted: Optional[int] = None
    yellow_cards: Optional[int] = None
    red_cards: Optional[int] = None


class PlayerStats(PlayerStatsBase):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


class PlayerStatsWithDetails(PlayerStats):
    player: Player
    match: Match


# Position Schemas
class PositionBase(BaseModel):
    player_id: int
    match_id: int
    timestamp: Optional[float] = None
    x: float
    y: float


class PositionCreate(PositionBase):
    pass


class PositionBulkCreate(BaseModel):
    positions: List[PositionCreate]


class Position(PositionBase):
    id: int

    class Config:
        from_attributes = True


# Aggregated Stats
class PlayerSeasonStats(BaseModel):
    player_id: int
    player_name: str
    matches_played: int
    total_minutes: int
    total_goals: int
    total_assists: int
    total_shots: int
    total_passes_completed: int
    total_passes_attempted: int
    pass_accuracy: float
    total_distance: float
    avg_distance_per_match: float


# Coach AI
class CoachAIRequest(BaseModel):
    player_id: Optional[int] = None
    question: str
    include_stats: bool = True


class CoachAIResponse(BaseModel):
    response: str
    stats_context: Optional[dict] = None


# League Table Schemas
class LeagueStandingBase(BaseModel):
    position: int
    team_name: str
    played: int = 0
    won: int = 0
    drawn: int = 0
    lost: int = 0
    goals_for: int = 0
    goals_against: int = 0
    goal_difference: int = 0
    points: int = 0
    is_our_team: int = 0


class LeagueStandingCreate(LeagueStandingBase):
    pass


class LeagueStanding(LeagueStandingBase):
    id: int
    league_table_id: int

    class Config:
        from_attributes = True


class LeagueTableBase(BaseModel):
    our_team: str  # School Varsity, Club U16, First Team
    league_name: str
    scrape_url: Optional[str] = None


class LeagueTableCreate(LeagueTableBase):
    standings: Optional[List[LeagueStandingCreate]] = None


class LeagueTableUpdate(BaseModel):
    our_team: Optional[str] = None
    league_name: Optional[str] = None
    scrape_url: Optional[str] = None


class LeagueTable(LeagueTableBase):
    id: int
    updated_at: datetime
    standings: List[LeagueStanding] = []

    class Config:
        from_attributes = True


class LeagueTableScrapeRequest(BaseModel):
    url: str
    our_team_name: Optional[str] = None  # Name to match in scraped data
    dropdown_selection: Optional[str] = None  # Text to select from dropdown (e.g., "U18" will match any option containing "U18")


# Team Schemas
class TeamBase(BaseModel):
    name: str


class TeamCreate(TeamBase):
    pass


class Team(TeamBase):
    id: int
    team_code: str
    created_at: datetime

    class Config:
        from_attributes = True


class TeamMemberBase(BaseModel):
    team_id: int
    user_id: int


class TeamMember(TeamMemberBase):
    id: int
    joined_at: datetime

    class Config:
        from_attributes = True


class TeamWithMembers(Team):
    members: List[TeamMember] = []


class JoinTeamRequest(BaseModel):
    team_code: str


# Chat Schemas
class MessageCreate(BaseModel):
    content: str
    event_id: Optional[int] = None
    event_type: Optional[str] = None
    event_player: Optional[str] = None
    event_minute: Optional[int] = None
    match_id: Optional[int] = None


class MessageResponse(BaseModel):
    id: int
    conversation_id: int
    sender_id: int
    sender_name: Optional[str] = None
    content: str
    event_id: Optional[int] = None
    event_type: Optional[str] = None
    event_player: Optional[str] = None
    event_minute: Optional[int] = None
    match_id: Optional[int] = None
    match_info: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class ConversationCreate(BaseModel):
    participant_ids: List[int]
    title: Optional[str] = None
    initial_message: Optional[str] = None


class ParticipantInfo(BaseModel):
    user_id: int
    name: str
    role: str


class ConversationResponse(BaseModel):
    id: int
    title: Optional[str] = None
    participants: List[ParticipantInfo]
    last_message: Optional[MessageResponse] = None
    unread_count: int = 0
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class ConversationDetail(ConversationResponse):
    messages: List[MessageResponse] = []


class ConversationUpdate(BaseModel):
    title: Optional[str] = None


class AddParticipants(BaseModel):
    user_ids: List[int]


# Video Enums
class VideoStatus(str, Enum):
    pending = "pending"
    processing = "processing"
    ready = "ready"
    failed = "failed"


class HighlightType(str, Enum):
    match = "match"
    player = "player"
    custom = "custom"


# MatchVideo Schemas
class MatchVideoBase(BaseModel):
    title: str
    match_id: Optional[int] = None


class MatchVideoCreate(MatchVideoBase):
    filename: str


class MatchVideoUpdate(BaseModel):
    title: Optional[str] = None
    match_id: Optional[int] = None


class MatchVideo(MatchVideoBase):
    id: int
    filename: str
    storage_path: str
    duration: Optional[float] = None
    thumbnail_path: Optional[str] = None
    uploaded_by: int
    created_at: datetime

    class Config:
        from_attributes = True


class MatchVideoWithMatch(MatchVideo):
    match: Optional[Match] = None


# VideoClip Schemas
class VideoClipBase(BaseModel):
    video_id: int
    title: str
    start_time: float
    end_time: float
    event_id: Optional[int] = None
    player_name: Optional[str] = None
    event_type: Optional[str] = None


class VideoClipCreate(VideoClipBase):
    pass


class VideoClipFromEvent(BaseModel):
    video_id: int
    event_id: int
    event_type: str
    event_minute: int
    player_name: Optional[str] = None
    title: Optional[str] = None
    padding_before: float = 5.0  # Seconds before event
    padding_after: float = 5.0  # Seconds after event


class VideoClipUpdate(BaseModel):
    title: Optional[str] = None
    player_name: Optional[str] = None
    event_type: Optional[str] = None


class VideoClip(VideoClipBase):
    id: int
    storage_path: Optional[str] = None
    thumbnail_path: Optional[str] = None
    status: VideoStatus
    share_token: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class VideoClipWithVideo(VideoClip):
    video: Optional[MatchVideo] = None


# Highlight Schemas
class HighlightBase(BaseModel):
    title: str
    highlight_type: HighlightType = HighlightType.custom
    match_id: Optional[int] = None
    player_id: Optional[int] = None


class HighlightCreate(HighlightBase):
    clip_ids: Optional[List[int]] = None


class HighlightUpdate(BaseModel):
    title: Optional[str] = None
    highlight_type: Optional[HighlightType] = None
    match_id: Optional[int] = None
    player_id: Optional[int] = None


class HighlightClipInfo(BaseModel):
    clip_id: int
    order_index: int
    clip: Optional[VideoClip] = None

    class Config:
        from_attributes = True


class Highlight(HighlightBase):
    id: int
    storage_path: Optional[str] = None
    thumbnail_path: Optional[str] = None
    status: VideoStatus
    share_token: Optional[str] = None
    created_by: int
    created_at: datetime

    class Config:
        from_attributes = True


class HighlightWithClips(Highlight):
    clips: List[HighlightClipInfo] = []
    match: Optional[Match] = None
    player: Optional[Player] = None


class AddClipsToHighlight(BaseModel):
    clip_ids: List[int]


class ReorderClips(BaseModel):
    clip_order: List[int]  # List of clip_ids in new order


# Share Response
class ShareResponse(BaseModel):
    share_token: str
    share_url: str


class SharedClip(BaseModel):
    id: int
    title: str
    player_name: Optional[str] = None
    event_type: Optional[str] = None
    duration: float
    thumbnail_url: Optional[str] = None
    stream_url: str


class SharedHighlight(BaseModel):
    id: int
    title: str
    highlight_type: HighlightType
    duration: Optional[float] = None
    thumbnail_url: Optional[str] = None
    stream_url: str
    clips: List[SharedClip] = []
