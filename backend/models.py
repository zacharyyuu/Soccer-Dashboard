from sqlalchemy import Column, Integer, String, Float, ForeignKey, DateTime, Text, Enum, Boolean
from sqlalchemy.orm import relationship
from datetime import datetime
from database import Base
import enum


class UserRole(enum.Enum):
    admin = "admin"
    coach = "coach"
    player = "player"


class UserStatus(enum.Enum):
    pending = "pending"
    approved = "approved"
    rejected = "rejected"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(255), unique=True, nullable=False)
    access_code = Column(String(6), unique=True, nullable=True)
    role = Column(Enum(UserRole), default=UserRole.player)
    status = Column(Enum(UserStatus), default=UserStatus.pending)
    player_id = Column(Integer, ForeignKey("players.id"), nullable=True)
    team = Column(String(100), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    last_login = Column(DateTime, nullable=True)

    player = relationship("Player", backref="user_account")
    access_code_logs = relationship("AccessCodeLog", back_populates="user", foreign_keys="AccessCodeLog.user_id")


class AccessCodeLog(Base):
    __tablename__ = "access_code_logs"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    access_code = Column(String(6), nullable=False)
    generated_at = Column(DateTime, default=datetime.utcnow)
    generated_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    revoked_at = Column(DateTime, nullable=True)

    user = relationship("User", back_populates="access_code_logs", foreign_keys=[user_id])


class Player(Base):
    __tablename__ = "players"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    number = Column(Integer)
    position = Column(String(50))  # Primary position
    alternative_positions = Column(String(200))  # Comma-separated alternative positions
    team = Column(String(100), nullable=True)  # Team: School Varsity, YPL U18, First Team, etc.
    photo_url = Column(String(500))
    created_at = Column(DateTime, default=datetime.utcnow)

    stats = relationship("PlayerStats", back_populates="player")
    positions = relationship("Position", back_populates="player")


class Match(Base):
    __tablename__ = "matches"

    id = Column(Integer, primary_key=True, index=True)
    date = Column(DateTime, nullable=False)
    opponent = Column(String(100), nullable=False)
    team = Column(String(50), default="School Varsity")  # School Varsity, Club U16, First Team
    home_score = Column(Integer, default=0)
    away_score = Column(Integer, default=0)
    venue = Column(String(100))
    notes = Column(Text)
    created_at = Column(DateTime, default=datetime.utcnow)

    player_stats = relationship("PlayerStats", back_populates="match")
    positions = relationship("Position", back_populates="match")


class PlayerStats(Base):
    __tablename__ = "player_stats"

    id = Column(Integer, primary_key=True, index=True)
    player_id = Column(Integer, ForeignKey("players.id"), nullable=False)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=False)
    half = Column(Integer, nullable=True)  # 1 = first half, 2 = second half, null = total/full match
    position_played = Column(String(50), nullable=True)  # Position played in this match
    minutes_played = Column(Integer, default=0)
    goals = Column(Integer, default=0)
    assists = Column(Integer, default=0)
    shots = Column(Integer, default=0)
    shots_on_target = Column(Integer, default=0)
    xg = Column(Float, default=0.0)  # Expected Goals
    passes_completed = Column(Integer, default=0)
    passes_attempted = Column(Integer, default=0)
    long_passes_completed = Column(Integer, default=0)
    long_passes_attempted = Column(Integer, default=0)
    dribbles_completed = Column(Integer, default=0)
    dribbles_attempted = Column(Integer, default=0)
    duels_won = Column(Integer, default=0)
    duels_total = Column(Integer, default=0)
    interceptions = Column(Integer, default=0)
    clearances = Column(Integer, default=0)
    tackles = Column(Integer, default=0)
    tackles_won = Column(Integer, default=0)
    fouls = Column(Integer, default=0)
    fouls_suffered = Column(Integer, default=0)
    distance_covered = Column(Float, default=0.0)  # in meters
    high_speed_distance = Column(Float, default=0.0)  # in meters
    sprints = Column(Integer, default=0)
    crosses_completed = Column(Integer, default=0)
    crosses_attempted = Column(Integer, default=0)
    passes_final_third_completed = Column(Integer, default=0)
    passes_final_third_attempted = Column(Integer, default=0)
    yellow_cards = Column(Integer, default=0)
    red_cards = Column(Integer, default=0)
    created_at = Column(DateTime, default=datetime.utcnow)

    player = relationship("Player", back_populates="stats")
    match = relationship("Match", back_populates="player_stats")


class Position(Base):
    __tablename__ = "positions"

    id = Column(Integer, primary_key=True, index=True)
    player_id = Column(Integer, ForeignKey("players.id"), nullable=False)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=False)
    timestamp = Column(Float)  # seconds into match
    x = Column(Float, nullable=False)  # 0-100 (percentage of field width)
    y = Column(Float, nullable=False)  # 0-100 (percentage of field length)

    player = relationship("Player", back_populates="positions")
    match = relationship("Match", back_populates="positions")


class Team(Base):
    __tablename__ = "teams"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False, unique=True)
    team_code = Column(String(6), unique=True, nullable=False)  # Code for players to join
    created_at = Column(DateTime, default=datetime.utcnow)

    members = relationship("TeamMember", back_populates="team")


class TeamMember(Base):
    __tablename__ = "team_members"

    id = Column(Integer, primary_key=True, index=True)
    team_id = Column(Integer, ForeignKey("teams.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    joined_at = Column(DateTime, default=datetime.utcnow)

    team = relationship("Team", back_populates="members")
    user = relationship("User", backref="team_memberships")


class LeagueTable(Base):
    __tablename__ = "league_tables"

    id = Column(Integer, primary_key=True, index=True)
    our_team = Column(String(50), nullable=False)  # School Varsity, Club U16, First Team
    league_name = Column(String(100), nullable=False)
    scrape_url = Column(String(500))  # URL to scrape standings from
    updated_at = Column(DateTime, default=datetime.utcnow)


class LeagueStanding(Base):
    __tablename__ = "league_standings"

    id = Column(Integer, primary_key=True, index=True)
    league_table_id = Column(Integer, ForeignKey("league_tables.id"), nullable=False)
    position = Column(Integer, nullable=False)
    team_name = Column(String(100), nullable=False)
    played = Column(Integer, default=0)
    won = Column(Integer, default=0)
    drawn = Column(Integer, default=0)
    lost = Column(Integer, default=0)
    goals_for = Column(Integer, default=0)
    goals_against = Column(Integer, default=0)
    goal_difference = Column(Integer, default=0)
    points = Column(Integer, default=0)
    is_our_team = Column(Integer, default=0)  # 1 if this is our team in the league

    league_table = relationship("LeagueTable", backref="standings")


# Chat Models
class Conversation(Base):
    __tablename__ = "conversations"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=True)  # Optional conversation title
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    participants = relationship("ConversationParticipant", back_populates="conversation")
    messages = relationship("Message", back_populates="conversation", order_by="Message.created_at")


class ConversationParticipant(Base):
    __tablename__ = "conversation_participants"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("conversations.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    last_read_at = Column(DateTime, nullable=True)
    joined_at = Column(DateTime, default=datetime.utcnow)

    conversation = relationship("Conversation", back_populates="participants")
    user = relationship("User")


class Message(Base):
    __tablename__ = "messages"

    id = Column(Integer, primary_key=True, index=True)
    conversation_id = Column(Integer, ForeignKey("conversations.id"), nullable=False)
    sender_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    content = Column(Text, nullable=False)
    # Optional event reference for discussing specific game events
    event_id = Column(Integer, nullable=True)
    event_type = Column(String(50), nullable=True)  # Goal, Shot, Pass, etc.
    event_player = Column(String(100), nullable=True)
    event_minute = Column(Integer, nullable=True)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    conversation = relationship("Conversation", back_populates="messages")
    sender = relationship("User")
    match = relationship("Match")


# Video/Highlight Models
class VideoStatus(enum.Enum):
    pending = "pending"
    processing = "processing"
    ready = "ready"
    failed = "failed"


class HighlightType(enum.Enum):
    match = "match"
    player = "player"
    custom = "custom"


class MatchVideo(Base):
    __tablename__ = "match_videos"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=True)
    title = Column(String(255), nullable=False)
    filename = Column(String(255), nullable=False)
    storage_path = Column(String(500), nullable=False)
    duration = Column(Float, nullable=True)  # Duration in seconds
    thumbnail_path = Column(String(500), nullable=True)
    uploaded_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    match = relationship("Match", backref="videos")
    uploader = relationship("User", backref="uploaded_videos")
    clips = relationship("VideoClip", back_populates="video", cascade="all, delete-orphan")


class VideoClip(Base):
    __tablename__ = "video_clips"

    id = Column(Integer, primary_key=True, index=True)
    video_id = Column(Integer, ForeignKey("match_videos.id"), nullable=False)
    event_id = Column(Integer, nullable=True)  # Optional link to Event
    title = Column(String(255), nullable=False)
    start_time = Column(Float, nullable=False)  # Start timestamp in seconds
    end_time = Column(Float, nullable=False)  # End timestamp in seconds
    storage_path = Column(String(500), nullable=True)  # Path to extracted clip
    thumbnail_path = Column(String(500), nullable=True)
    status = Column(Enum(VideoStatus), default=VideoStatus.pending)
    player_name = Column(String(100), nullable=True)  # Player featured in clip
    event_type = Column(String(50), nullable=True)  # Goal, Shot, Pass, Tackle, etc.
    share_token = Column(String(64), unique=True, nullable=True)  # For public sharing
    created_at = Column(DateTime, default=datetime.utcnow)

    video = relationship("MatchVideo", back_populates="clips")
    highlight_clips = relationship("HighlightClip", back_populates="clip", cascade="all, delete-orphan")


class Highlight(Base):
    __tablename__ = "highlights"

    id = Column(Integer, primary_key=True, index=True)
    title = Column(String(255), nullable=False)
    highlight_type = Column(Enum(HighlightType), default=HighlightType.custom)
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=True)  # For match highlights
    player_id = Column(Integer, ForeignKey("players.id"), nullable=True)  # For player highlights
    storage_path = Column(String(500), nullable=True)  # Path to combined video
    thumbnail_path = Column(String(500), nullable=True)
    status = Column(Enum(VideoStatus), default=VideoStatus.pending)
    share_token = Column(String(64), unique=True, nullable=True)  # For public sharing
    created_by = Column(Integer, ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    match = relationship("Match", backref="highlights")
    player = relationship("Player", backref="highlights")
    creator = relationship("User", backref="created_highlights")
    highlight_clips = relationship("HighlightClip", back_populates="highlight", cascade="all, delete-orphan")


class HighlightClip(Base):
    __tablename__ = "highlight_clips"

    id = Column(Integer, primary_key=True, index=True)
    highlight_id = Column(Integer, ForeignKey("highlights.id"), nullable=False)
    clip_id = Column(Integer, ForeignKey("video_clips.id"), nullable=False)
    order_index = Column(Integer, nullable=False)  # Order in highlight

    highlight = relationship("Highlight", back_populates="highlight_clips")
    clip = relationship("VideoClip", back_populates="highlight_clips")


# =============================================================================
# UNIFIED EVENT SCHEMA
# =============================================================================

class EventTypeEnum(enum.Enum):
    """Unified event types"""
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


class OutcomeEnum(enum.Enum):
    """Event outcomes"""
    SUCCESS = "Success"
    FAILURE = "Failure"
    BLOCKED = "Blocked"
    SAVED = "Saved"
    OFF_TARGET = "Off Target"
    ON_TARGET = "On Target"
    GOAL = "Goal"
    WON = "Won"
    LOST = "Lost"


class BodyPartEnum(enum.Enum):
    """Body parts used for events"""
    RIGHT_FOOT = "Right Foot"
    LEFT_FOOT = "Left Foot"
    HEAD = "Head"
    CHEST = "Chest"
    OTHER = "Other"


class DataSourceEnum(enum.Enum):
    """Data source types"""
    MANUAL = "manual"
    METRICA = "metrica"
    STATSBOMB = "statsbomb"
    CV = "cv"
    GPS = "gps"
    HYBRID = "hybrid"


class UnifiedEvent(Base):
    """
    Unified event model for all data sources.

    Coordinate System: StatsBomb standard 120 x 80
    - x: 0-120 (attacking left to right)
    - y: 0-80 (bottom to top)
    """
    __tablename__ = "unified_events"

    # Identity
    id = Column(String(36), primary_key=True, index=True)  # UUID v4

    # Required fields
    match_id = Column(Integer, ForeignKey("matches.id"), nullable=False, index=True)
    timestamp = Column(Float, nullable=False)  # Seconds from match start
    period = Column(Integer, nullable=False)  # 1=1st half, 2=2nd half, 3-5=extra/penalties
    team = Column(String(100), nullable=False, index=True)
    event_type = Column(String(50), nullable=False, index=True)  # Using string for flexibility
    x = Column(Float, nullable=False)  # 0-120 (StatsBomb)
    y = Column(Float, nullable=False)  # 0-80 (StatsBomb)
    source = Column(String(20), nullable=False, index=True)  # manual/metrica/statsbomb/cv/gps/hybrid

    # Contextual fields
    player_name = Column(String(100), nullable=True, index=True)
    player_id = Column(Integer, ForeignKey("players.id"), nullable=True)

    # Optional fields (based on event type)
    end_x = Column(Float, nullable=True)  # For passes, shots, carries
    end_y = Column(Float, nullable=True)
    outcome = Column(String(20), nullable=True)  # Success/Failure/Goal/etc.
    body_part = Column(String(20), nullable=True)  # Right Foot/Left Foot/Head/etc.
    sub_type = Column(String(50), nullable=True)  # Event-specific sub-type
    xg = Column(Float, nullable=True)  # Expected goals (shots only, 0-1)
    is_progressive = Column(Boolean, default=False)  # Moves ball >10m toward goal
    confidence = Column(Float, nullable=True)  # CV/AI confidence (0-1)

    # Metadata
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    raw_source_data = Column(Text, nullable=True)  # JSON string of original data

    # Relationships
    match = relationship("Match", backref="unified_events")
    player = relationship("Player", backref="unified_events")
