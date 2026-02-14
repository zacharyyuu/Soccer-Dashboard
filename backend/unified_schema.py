"""
Unified Event Schema for Soccer Analytics Dashboard

This module defines the unified event schema that serves as the contract between
all data sources (manual tagging, Metrica Sports, StatsBomb, CV, GPS) and
dashboard visualizations.

Coordinate System: StatsBomb standard 120 x 80 (attacking left to right)
"""

from enum import Enum
from typing import Optional, Any
from pydantic import BaseModel, Field, field_validator, model_validator
from datetime import datetime
import uuid


# =============================================================================
# ENUMS
# =============================================================================

class EventType(str, Enum):
    """Event types categorized by action type"""

    # Attacking
    PASS = "Pass"
    SHOT = "Shot"
    GOAL = "Goal"
    CROSS = "Cross"
    DRIBBLE = "Dribble"
    CARRY = "Carry"
    BALL_RECEIPT = "Ball Receipt"

    # Defensive
    TACKLE = "Tackle"
    INTERCEPTION = "Interception"
    CLEARANCE = "Clearance"
    BLOCK = "Block"
    AERIAL_DUEL = "Aerial Duel"
    GROUND_DUEL = "Ground Duel"
    PRESSURE = "Pressure"

    # Set Pieces
    FREE_KICK = "Free Kick"
    CORNER = "Corner"
    THROW_IN = "Throw In"
    PENALTY = "Penalty"
    GOAL_KICK = "Goal Kick"

    # Possession
    DISPOSSESSED = "Dispossessed"
    MISCONTROL = "Miscontrol"
    BALL_RECOVERY = "Ball Recovery"

    # Fouls
    FOUL_COMMITTED = "Foul Committed"
    FOUL_WON = "Foul Won"
    YELLOW_CARD = "Yellow Card"
    RED_CARD = "Red Card"

    # Goalkeeper
    GOALKEEPER_SAVE = "Goalkeeper Save"
    GOALKEEPER_PUNCH = "Goalkeeper Punch"
    GOALKEEPER_CLAIM = "Goalkeeper Claim"

    # Other
    OFFSIDE = "Offside"
    SUBSTITUTION = "Substitution"
    INJURY_STOPPAGE = "Injury Stoppage"


class Outcome(str, Enum):
    """Outcome of an event"""
    SUCCESS = "Success"
    FAILURE = "Failure"
    BLOCKED = "Blocked"
    SAVED = "Saved"
    OFF_TARGET = "Off Target"
    ON_TARGET = "On Target"
    GOAL = "Goal"
    WON = "Won"
    LOST = "Lost"


class BodyPart(str, Enum):
    """Body part used for the event"""
    RIGHT_FOOT = "Right Foot"
    LEFT_FOOT = "Left Foot"
    HEAD = "Head"
    CHEST = "Chest"
    OTHER = "Other"


class DataSource(str, Enum):
    """Source of the event data"""
    MANUAL = "manual"
    METRICA = "metrica"
    STATSBOMB = "statsbomb"
    CV = "cv"
    GPS = "gps"
    HYBRID = "hybrid"


# =============================================================================
# EVENT CATEGORIES (for filtering/grouping)
# =============================================================================

EVENT_CATEGORIES = {
    "attacking": [
        EventType.PASS, EventType.SHOT, EventType.GOAL, EventType.CROSS,
        EventType.DRIBBLE, EventType.CARRY, EventType.BALL_RECEIPT
    ],
    "defensive": [
        EventType.TACKLE, EventType.INTERCEPTION, EventType.CLEARANCE,
        EventType.BLOCK, EventType.AERIAL_DUEL, EventType.GROUND_DUEL,
        EventType.PRESSURE
    ],
    "set_pieces": [
        EventType.FREE_KICK, EventType.CORNER, EventType.THROW_IN,
        EventType.PENALTY, EventType.GOAL_KICK
    ],
    "possession": [
        EventType.DISPOSSESSED, EventType.MISCONTROL, EventType.BALL_RECOVERY
    ],
    "fouls": [
        EventType.FOUL_COMMITTED, EventType.FOUL_WON,
        EventType.YELLOW_CARD, EventType.RED_CARD
    ],
    "goalkeeper": [
        EventType.GOALKEEPER_SAVE, EventType.GOALKEEPER_PUNCH,
        EventType.GOALKEEPER_CLAIM
    ],
    "other": [
        EventType.OFFSIDE, EventType.SUBSTITUTION, EventType.INJURY_STOPPAGE
    ]
}

# Events that require end location
EVENTS_REQUIRING_END_LOCATION = {
    EventType.PASS, EventType.SHOT, EventType.GOAL,
    EventType.CROSS, EventType.CARRY
}

# Events that can have xG
EVENTS_WITH_XG = {EventType.SHOT, EventType.GOAL, EventType.PENALTY}


# =============================================================================
# PYDANTIC MODELS
# =============================================================================

class UnifiedEventCreate(BaseModel):
    """Schema for creating a new unified event"""

    # Required fields
    match_id: int = Field(..., description="Foreign key to matches table")
    timestamp: float = Field(..., ge=0, le=8100, description="Seconds from match start")
    period: int = Field(..., ge=1, le=5, description="1=1st half, 2=2nd half, 3-5=extra/penalties")
    team: str = Field(..., min_length=1, description="Team name")
    event_type: EventType = Field(..., description="Type of event")
    x: float = Field(..., ge=0, le=120, description="X coordinate (StatsBomb: 0-120)")
    y: float = Field(..., ge=0, le=80, description="Y coordinate (StatsBomb: 0-80)")
    source: DataSource = Field(..., description="Data source")

    # Contextual fields
    player_name: Optional[str] = Field(None, description="Player performing action")
    player_id: Optional[int] = Field(None, description="Foreign key to players table")

    # Optional fields based on event type
    end_x: Optional[float] = Field(None, ge=0, le=120, description="End X coordinate")
    end_y: Optional[float] = Field(None, ge=0, le=80, description="End Y coordinate")
    outcome: Optional[Outcome] = Field(None, description="Event outcome")
    body_part: Optional[BodyPart] = Field(None, description="Body part used")
    sub_type: Optional[str] = Field(None, description="Event-specific sub-type")
    xg: Optional[float] = Field(None, ge=0, le=1, description="Expected goals (shots only)")
    is_progressive: bool = Field(False, description="Moves ball >10m toward goal")
    confidence: Optional[float] = Field(None, ge=0, le=1, description="CV/AI confidence")

    # Metadata
    raw_source_data: Optional[dict] = Field(None, description="Original data for debugging")

    @field_validator('xg')
    @classmethod
    def validate_xg(cls, v, info):
        """xG should only be set for shots/goals/penalties"""
        if v is not None:
            event_type = info.data.get('event_type')
            if event_type and event_type not in EVENTS_WITH_XG:
                raise ValueError(f'xG can only be set for shot events, not {event_type}')
        return v

    @model_validator(mode='after')
    def validate_end_location(self):
        """Validate end location is provided for events that require it"""
        if self.event_type in EVENTS_REQUIRING_END_LOCATION:
            if self.end_x is None or self.end_y is None:
                raise ValueError(
                    f'{self.event_type.value} events require end_x and end_y coordinates'
                )
        return self


class UnifiedEvent(BaseModel):
    """Complete unified event schema with all fields"""

    # Identity
    id: str = Field(default_factory=lambda: str(uuid.uuid4()), description="UUID v4")

    # Required fields
    match_id: int
    timestamp: float
    period: int
    team: str
    event_type: EventType
    x: float
    y: float
    source: DataSource

    # Contextual fields
    player_name: Optional[str] = None
    player_id: Optional[int] = None

    # Optional fields
    end_x: Optional[float] = None
    end_y: Optional[float] = None
    outcome: Optional[Outcome] = None
    body_part: Optional[BodyPart] = None
    sub_type: Optional[str] = None
    xg: Optional[float] = None
    is_progressive: bool = False
    confidence: Optional[float] = None

    # Metadata
    created_at: datetime = Field(default_factory=datetime.utcnow)
    updated_at: datetime = Field(default_factory=datetime.utcnow)
    raw_source_data: Optional[dict] = None

    class Config:
        from_attributes = True


class UnifiedEventResponse(UnifiedEvent):
    """Response schema for unified events (includes computed fields)"""

    @property
    def category(self) -> str:
        """Get the category of this event type"""
        for category, types in EVENT_CATEGORIES.items():
            if self.event_type in types:
                return category
        return "other"

    @property
    def duration(self) -> Optional[float]:
        """Duration in seconds (only for carries)"""
        return None  # Could be computed from related events


class UnifiedEventBulkCreate(BaseModel):
    """Schema for bulk creating unified events"""
    events: list[UnifiedEventCreate]


class UnifiedEventFilter(BaseModel):
    """Filter options for querying unified events"""
    match_id: Optional[int] = None
    team: Optional[str] = None
    player_id: Optional[int] = None
    player_name: Optional[str] = None
    event_type: Optional[EventType] = None
    event_types: Optional[list[EventType]] = None
    category: Optional[str] = None
    source: Optional[DataSource] = None
    period: Optional[int] = None
    outcome: Optional[Outcome] = None
    is_progressive: Optional[bool] = None
    min_timestamp: Optional[float] = None
    max_timestamp: Optional[float] = None
    min_x: Optional[float] = None
    max_x: Optional[float] = None
    min_y: Optional[float] = None
    max_y: Optional[float] = None


class UnifiedEventStats(BaseModel):
    """Aggregated statistics for unified events"""
    total_events: int
    events_by_type: dict[str, int]
    events_by_team: dict[str, int]
    events_by_source: dict[str, int]
    events_by_outcome: dict[str, int]


# =============================================================================
# COORDINATE CONVERSION UTILITIES
# =============================================================================

class CoordinateConverter:
    """Convert between different coordinate systems"""

    # StatsBomb standard (target)
    STATSBOMB_X = 120.0
    STATSBOMB_Y = 80.0

    # Legacy normalized (0-100)
    NORMALIZED_MAX = 100.0

    # Metrica standard (0-1)
    METRICA_MAX = 1.0

    @classmethod
    def from_normalized(cls, x: float, y: float) -> tuple[float, float]:
        """Convert from 0-100 normalized to StatsBomb 120x80"""
        sb_x = (x / cls.NORMALIZED_MAX) * cls.STATSBOMB_X
        sb_y = (y / cls.NORMALIZED_MAX) * cls.STATSBOMB_Y
        return sb_x, sb_y

    @classmethod
    def to_normalized(cls, x: float, y: float) -> tuple[float, float]:
        """Convert from StatsBomb 120x80 to 0-100 normalized"""
        norm_x = (x / cls.STATSBOMB_X) * cls.NORMALIZED_MAX
        norm_y = (y / cls.STATSBOMB_Y) * cls.NORMALIZED_MAX
        return norm_x, norm_y

    @classmethod
    def from_metrica(cls, x: float, y: float) -> tuple[float, float]:
        """Convert from Metrica 0-1 to StatsBomb 120x80"""
        sb_x = x * cls.STATSBOMB_X
        sb_y = y * cls.STATSBOMB_Y
        return sb_x, sb_y

    @classmethod
    def to_metrica(cls, x: float, y: float) -> tuple[float, float]:
        """Convert from StatsBomb 120x80 to Metrica 0-1"""
        m_x = x / cls.STATSBOMB_X
        m_y = y / cls.STATSBOMB_Y
        return m_x, m_y

    @classmethod
    def is_progressive(
        cls,
        start_x: float,
        start_y: float,
        end_x: float,
        end_y: float,
        threshold: float = 10.0
    ) -> bool:
        """
        Check if action is progressive (moves ball toward goal).
        Progressive = moves ball at least threshold meters closer to goal.
        Assumes attacking left to right (goal at x=120).
        """
        # Simple horizontal progression check
        # In StatsBomb coords, higher x = closer to opponent goal
        x_progress = end_x - start_x
        return x_progress >= threshold


# =============================================================================
# VISUALIZATION REQUIREMENTS
# =============================================================================

VISUALIZATION_REQUIREMENTS = {
    "shot_map": {
        "required_fields": ["x", "y", "event_type", "xg", "outcome"],
        "event_types": [EventType.SHOT, EventType.GOAL],
        "description": "Shot locations with xG and outcome"
    },
    "pass_map": {
        "required_fields": ["x", "y", "end_x", "end_y", "event_type", "outcome"],
        "event_types": [EventType.PASS],
        "description": "Pass start/end with success/failure"
    },
    "heat_map": {
        "required_fields": ["x", "y"],
        "event_types": None,  # Any event type
        "description": "Position density visualization"
    },
    "pass_distribution": {
        "required_fields": ["x", "y", "event_type"],
        "event_types": [EventType.PASS],
        "description": "Pass origin distribution"
    },
    "defensive_map": {
        "required_fields": ["x", "y", "event_type"],
        "event_types": [EventType.TACKLE, EventType.INTERCEPTION, EventType.BLOCK],
        "description": "Defensive action locations"
    },
    "progressive_actions": {
        "required_fields": ["x", "y", "end_x", "end_y", "is_progressive"],
        "event_types": [EventType.PASS, EventType.CARRY],
        "filter": {"is_progressive": True},
        "description": "Actions that significantly advance ball position"
    }
}
