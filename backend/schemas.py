from pydantic import BaseModel
from datetime import datetime
from typing import Optional, List


# Player Schemas
class PlayerBase(BaseModel):
    name: str
    number: Optional[int] = None
    position: Optional[str] = None
    photo_url: Optional[str] = None


class PlayerCreate(PlayerBase):
    pass


class PlayerUpdate(BaseModel):
    name: Optional[str] = None
    number: Optional[int] = None
    position: Optional[str] = None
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
    home_score: int = 0
    away_score: int = 0
    venue: Optional[str] = None
    notes: Optional[str] = None


class MatchCreate(MatchBase):
    pass


class MatchUpdate(BaseModel):
    date: Optional[datetime] = None
    opponent: Optional[str] = None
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
    minutes_played: int = 0
    goals: int = 0
    assists: int = 0
    shots: int = 0
    shots_on_target: int = 0
    passes_completed: int = 0
    passes_attempted: int = 0
    tackles: int = 0
    tackles_won: int = 0
    distance_covered: float = 0.0
    sprints: int = 0


class PlayerStatsCreate(PlayerStatsBase):
    pass


class PlayerStatsUpdate(BaseModel):
    minutes_played: Optional[int] = None
    goals: Optional[int] = None
    assists: Optional[int] = None
    shots: Optional[int] = None
    shots_on_target: Optional[int] = None
    passes_completed: Optional[int] = None
    passes_attempted: Optional[int] = None
    tackles: Optional[int] = None
    tackles_won: Optional[int] = None
    distance_covered: Optional[float] = None
    sprints: Optional[int] = None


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
