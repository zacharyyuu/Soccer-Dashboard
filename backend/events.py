from fastapi import APIRouter, UploadFile, File, Depends, HTTPException, Query
from sqlalchemy.orm import Session
from sqlalchemy import Column, Integer, String, Float
from typing import List, Optional
from pydantic import BaseModel
import csv
import io
import json
import uuid
from datetime import datetime

from database import Base, get_db
from auth import require_auth, require_role
import models
from unified_schema import (
    EventType, Outcome, BodyPart, DataSource,
    UnifiedEvent as UnifiedEventSchema,
    UnifiedEventCreate, UnifiedEventFilter, UnifiedEventStats,
    UnifiedEventBulkCreate, CoordinateConverter, EVENT_CATEGORIES
)
from validators import EventValidator, validate_for_visualization
from adapters.legacy import LegacyAdapter
from adapters.cv_pipeline import CVPipelineAdapter

# Event Model
class Event(Base):
    __tablename__ = "events"

    id = Column(Integer, primary_key=True, index=True)
    match_id = Column(Integer, nullable=True)
    team = Column(String(50))
    player = Column(String(50))
    event_type = Column(String(100))
    mins = Column(Integer)
    secs = Column(Integer)
    x = Column(Float)
    y = Column(Float)
    x2 = Column(Float, nullable=True)
    y2 = Column(Float, nullable=True)


# Pydantic Schemas
class EventSchema(BaseModel):
    id: int
    match_id: Optional[int]
    team: str
    player: str
    event_type: str
    mins: int
    secs: int
    x: float
    y: float
    x2: Optional[float]
    y2: Optional[float]

    class Config:
        from_attributes = True


class EventCreate(BaseModel):
    match_id: Optional[int] = None
    team: str
    player: str
    event_type: str
    mins: int = 0
    secs: int = 0
    x: float
    y: float
    x2: Optional[float] = None
    y2: Optional[float] = None


class EventStats(BaseModel):
    event_type: str
    count: int
    players: List[str]


router = APIRouter(prefix="/api/events", tags=["events"])


@router.get("", response_model=List[EventSchema])
def get_events(
    team: Optional[str] = None,
    player: Optional[str] = None,
    event_type: Optional[str] = None,
    match_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    query = db.query(Event)

    # Players can only see events where they are the player (if linked to a Player record)
    if current_user.role == models.UserRole.player and current_user.player_id:
        # Get the player's name to filter events
        linked_player = db.query(models.Player).filter(
            models.Player.id == current_user.player_id
        ).first()
        if linked_player:
            query = query.filter(Event.player == linked_player.name)

    if team:
        query = query.filter(Event.team == team)
    if player:
        # If player role requests different player, deny
        if current_user.role == models.UserRole.player:
            linked_player = db.query(models.Player).filter(
                models.Player.id == current_user.player_id
            ).first()
            if linked_player and player != linked_player.name:
                raise HTTPException(status_code=403, detail="Access denied")
        query = query.filter(Event.player == player)
    if event_type:
        query = query.filter(Event.event_type == event_type)
    if match_id:
        query = query.filter(Event.match_id == match_id)
    return query.order_by(Event.mins, Event.secs).all()


@router.post("", response_model=EventSchema)
def create_event(
    event: EventCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    db_event = Event(**event.model_dump())
    db.add(db_event)
    db.commit()
    db.refresh(db_event)
    return db_event


@router.post("/import-csv")
async def import_csv(
    file: UploadFile = File(...),
    match_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Import events from a CSV file"""
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="File must be a CSV")

    content = await file.read()
    decoded = content.decode('utf-8')
    reader = csv.DictReader(io.StringIO(decoded))

    imported = 0
    errors = []

    for row_num, row in enumerate(reader, start=2):
        try:
            # Parse coordinates, handling "-" as None
            x = float(row.get('X', 0)) if row.get('X', '-') != '-' else 0
            y = float(row.get('Y', 0)) if row.get('Y', '-') != '-' else 0
            x2 = float(row.get('X2')) if row.get('X2', '-') != '-' else None
            y2 = float(row.get('Y2')) if row.get('Y2', '-') != '-' else None

            event = Event(
                match_id=match_id,
                team=row.get('Team', ''),
                player=row.get('Player', ''),
                event_type=row.get('Event', ''),
                mins=int(row.get('Mins', 0)),
                secs=int(row.get('Secs', 0)),
                x=x,
                y=y,
                x2=x2,
                y2=y2
            )
            db.add(event)
            imported += 1
        except Exception as e:
            errors.append(f"Row {row_num}: {str(e)}")

    db.commit()
    return {
        "imported": imported,
        "errors": errors,
        "message": f"Successfully imported {imported} events"
    }


@router.get("/stats")
def get_event_stats(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get aggregated event statistics"""
    query = db.query(Event)

    # Players can only see their own event stats
    if current_user.role == models.UserRole.player and current_user.player_id:
        linked_player = db.query(models.Player).filter(
            models.Player.id == current_user.player_id
        ).first()
        if linked_player:
            query = query.filter(Event.player == linked_player.name)

    events = query.all()

    # Group by event type
    event_counts = {}
    player_events = {}

    for event in events:
        # Count by event type
        if event.event_type not in event_counts:
            event_counts[event.event_type] = {"count": 0, "players": set()}
        event_counts[event.event_type]["count"] += 1
        event_counts[event.event_type]["players"].add(event.player)

        # Count by player
        if event.player not in player_events:
            player_events[event.player] = {}
        if event.event_type not in player_events[event.player]:
            player_events[event.player][event.event_type] = 0
        player_events[event.player][event.event_type] += 1

    return {
        "by_event_type": [
            {"event_type": k, "count": v["count"], "players": list(v["players"])}
            for k, v in event_counts.items()
        ],
        "by_player": player_events,
        "total_events": len(events)
    }


@router.get("/players")
def get_unique_players(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get list of unique players from events"""
    # Players can only see themselves
    if current_user.role == models.UserRole.player and current_user.player_id:
        linked_player = db.query(models.Player).filter(
            models.Player.id == current_user.player_id
        ).first()
        if linked_player:
            return [linked_player.name]
        return []

    players = db.query(Event.player).distinct().all()
    return [p[0] for p in players]


@router.get("/types")
def get_event_types(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get list of unique event types"""
    types = db.query(Event.event_type).distinct().all()
    return [t[0] for t in types]


@router.delete("")
def delete_all_events(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Delete all events (for re-importing)"""
    count = db.query(Event).delete()
    db.commit()
    return {"deleted": count}


# =============================================================================
# UNIFIED EVENT ENDPOINTS
# =============================================================================

# Pydantic schemas for unified events API
class UnifiedEventResponse(BaseModel):
    id: str
    match_id: int
    timestamp: float
    period: int
    team: str
    event_type: str
    x: float
    y: float
    source: str
    player_name: Optional[str] = None
    player_id: Optional[int] = None
    end_x: Optional[float] = None
    end_y: Optional[float] = None
    outcome: Optional[str] = None
    body_part: Optional[str] = None
    sub_type: Optional[str] = None
    xg: Optional[float] = None
    is_progressive: bool = False
    confidence: Optional[float] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class UnifiedEventCreateRequest(BaseModel):
    match_id: int
    timestamp: float
    period: int
    team: str
    event_type: str
    x: float
    y: float
    source: str
    player_name: Optional[str] = None
    player_id: Optional[int] = None
    end_x: Optional[float] = None
    end_y: Optional[float] = None
    outcome: Optional[str] = None
    body_part: Optional[str] = None
    sub_type: Optional[str] = None
    xg: Optional[float] = None
    is_progressive: bool = False
    confidence: Optional[float] = None
    raw_source_data: Optional[dict] = None


@router.get("/unified", response_model=List[UnifiedEventResponse])
def get_unified_events(
    match_id: Optional[int] = None,
    team: Optional[str] = None,
    player_name: Optional[str] = None,
    player_id: Optional[int] = None,
    event_type: Optional[str] = None,
    category: Optional[str] = None,
    source: Optional[str] = None,
    period: Optional[int] = None,
    outcome: Optional[str] = None,
    is_progressive: Optional[bool] = None,
    min_x: Optional[float] = None,
    max_x: Optional[float] = None,
    min_y: Optional[float] = None,
    max_y: Optional[float] = None,
    limit: int = Query(default=1000, le=10000),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """
    Get unified events with filtering.

    Supports filtering by match, team, player, event type, category,
    source, period, outcome, and coordinate ranges.
    """
    query = db.query(models.UnifiedEvent)

    # Apply filters
    if match_id:
        query = query.filter(models.UnifiedEvent.match_id == match_id)
    if team:
        query = query.filter(models.UnifiedEvent.team == team)
    if player_name:
        query = query.filter(models.UnifiedEvent.player_name == player_name)
    if player_id:
        query = query.filter(models.UnifiedEvent.player_id == player_id)
    if event_type:
        query = query.filter(models.UnifiedEvent.event_type == event_type)
    if category and category in EVENT_CATEGORIES:
        category_types = [et.value for et in EVENT_CATEGORIES[category]]
        query = query.filter(models.UnifiedEvent.event_type.in_(category_types))
    if source:
        query = query.filter(models.UnifiedEvent.source == source)
    if period:
        query = query.filter(models.UnifiedEvent.period == period)
    if outcome:
        query = query.filter(models.UnifiedEvent.outcome == outcome)
    if is_progressive is not None:
        query = query.filter(models.UnifiedEvent.is_progressive == is_progressive)
    if min_x is not None:
        query = query.filter(models.UnifiedEvent.x >= min_x)
    if max_x is not None:
        query = query.filter(models.UnifiedEvent.x <= max_x)
    if min_y is not None:
        query = query.filter(models.UnifiedEvent.y >= min_y)
    if max_y is not None:
        query = query.filter(models.UnifiedEvent.y <= max_y)

    # Player-level access control
    if current_user.role == models.UserRole.player and current_user.player_id:
        linked_player = db.query(models.Player).filter(
            models.Player.id == current_user.player_id
        ).first()
        if linked_player:
            query = query.filter(models.UnifiedEvent.player_name == linked_player.name)

    # Order and paginate
    query = query.order_by(models.UnifiedEvent.timestamp)
    query = query.offset(offset).limit(limit)

    return query.all()


@router.post("/unified", response_model=UnifiedEventResponse)
def create_unified_event(
    event: UnifiedEventCreateRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Create a single unified event"""
    # Validate the event
    event_dict = event.model_dump()
    validation_result = EventValidator.validate_event(event_dict)

    if not validation_result.is_valid:
        errors = [f"{e.field}: {e.message}" for e in validation_result.errors]
        raise HTTPException(status_code=400, detail={"errors": errors})

    # Create the event
    db_event = models.UnifiedEvent(
        id=str(uuid.uuid4()),
        match_id=event.match_id,
        timestamp=event.timestamp,
        period=event.period,
        team=event.team,
        event_type=event.event_type,
        x=event.x,
        y=event.y,
        source=event.source,
        player_name=event.player_name,
        player_id=event.player_id,
        end_x=event.end_x,
        end_y=event.end_y,
        outcome=event.outcome,
        body_part=event.body_part,
        sub_type=event.sub_type,
        xg=event.xg,
        is_progressive=event.is_progressive,
        confidence=event.confidence,
        raw_source_data=json.dumps(event.raw_source_data) if event.raw_source_data else None,
    )

    db.add(db_event)
    db.commit()
    db.refresh(db_event)
    return db_event


@router.post("/unified/bulk")
def create_unified_events_bulk(
    events: List[UnifiedEventCreateRequest],
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Bulk create unified events"""
    created = 0
    errors = []

    for i, event in enumerate(events):
        try:
            event_dict = event.model_dump()
            validation_result = EventValidator.validate_event(event_dict)

            if not validation_result.is_valid:
                error_msgs = [f"{e.field}: {e.message}" for e in validation_result.errors]
                errors.append({"index": i, "errors": error_msgs})
                continue

            db_event = models.UnifiedEvent(
                id=str(uuid.uuid4()),
                match_id=event.match_id,
                timestamp=event.timestamp,
                period=event.period,
                team=event.team,
                event_type=event.event_type,
                x=event.x,
                y=event.y,
                source=event.source,
                player_name=event.player_name,
                player_id=event.player_id,
                end_x=event.end_x,
                end_y=event.end_y,
                outcome=event.outcome,
                body_part=event.body_part,
                sub_type=event.sub_type,
                xg=event.xg,
                is_progressive=event.is_progressive,
                confidence=event.confidence,
                raw_source_data=json.dumps(event.raw_source_data) if event.raw_source_data else None,
            )
            db.add(db_event)
            created += 1
        except Exception as e:
            errors.append({"index": i, "errors": [str(e)]})

    db.commit()

    return {
        "created": created,
        "errors": errors,
        "message": f"Created {created} unified events"
    }


@router.post("/unified/import-csv")
async def import_unified_csv(
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Import unified events from CSV file"""
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="File must be a CSV")

    content = await file.read()
    decoded = content.decode('utf-8')
    reader = csv.DictReader(io.StringIO(decoded))

    imported = 0
    errors = []

    for row_num, row in enumerate(reader, start=2):
        try:
            # Parse row into event
            event_id = row.get('id') or str(uuid.uuid4())

            db_event = models.UnifiedEvent(
                id=event_id,
                match_id=int(row.get('match_id', 0)),
                timestamp=float(row.get('timestamp', 0)),
                period=int(row.get('period', 1)),
                team=row.get('team', ''),
                event_type=row.get('event_type', ''),
                x=float(row.get('x', 0)),
                y=float(row.get('y', 0)),
                source=row.get('source', 'manual'),
                player_name=row.get('player_name') if row.get('player_name') else None,
                player_id=int(row.get('player_id')) if row.get('player_id') else None,
                end_x=float(row.get('end_x')) if row.get('end_x') else None,
                end_y=float(row.get('end_y')) if row.get('end_y') else None,
                outcome=row.get('outcome') if row.get('outcome') else None,
                body_part=row.get('body_part') if row.get('body_part') else None,
                sub_type=row.get('sub_type') if row.get('sub_type') else None,
                xg=float(row.get('xg')) if row.get('xg') else None,
                is_progressive=row.get('is_progressive', '').lower() == 'true',
                confidence=float(row.get('confidence')) if row.get('confidence') else None,
            )

            # Validate
            event_dict = {
                'match_id': db_event.match_id,
                'timestamp': db_event.timestamp,
                'period': db_event.period,
                'team': db_event.team,
                'event_type': db_event.event_type,
                'x': db_event.x,
                'y': db_event.y,
                'source': db_event.source,
                'end_x': db_event.end_x,
                'end_y': db_event.end_y,
                'xg': db_event.xg,
            }
            validation_result = EventValidator.validate_event(event_dict)

            if not validation_result.is_valid:
                error_msgs = [f"{e.field}: {e.message}" for e in validation_result.errors]
                errors.append(f"Row {row_num}: {'; '.join(error_msgs)}")
                continue

            db.add(db_event)
            imported += 1

        except Exception as e:
            errors.append(f"Row {row_num}: {str(e)}")

    db.commit()

    return {
        "imported": imported,
        "errors": errors,
        "message": f"Successfully imported {imported} unified events"
    }


@router.post("/unified/import")
async def import_pipeline_data(
    file: UploadFile = File(...),
    source_format: str = Query(
        default="cv_events",
        description="Format: cv_events, cv_tracking, cv_summary, unified"
    ),
    match_id: Optional[int] = Query(default=None, description="Override match_id for all rows"),
    sample_rate: int = Query(default=25, ge=1, le=100, description="For tracking: keep every Nth frame"),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """
    Import data from various pipeline formats.

    Supported source_format values:
    - cv_events: CV pipeline events.csv → unified_events table
    - cv_tracking: CV pipeline tracking.csv → positions table
    - cv_summary: CV pipeline summary.csv → player_stats table
    - unified: Already in unified schema format (same as /import-csv)
    """
    if not file.filename.endswith('.csv'):
        raise HTTPException(status_code=400, detail="File must be a CSV")

    content = await file.read()
    decoded = content.decode('utf-8')

    if source_format == "cv_events":
        events, adapter_errors = CVPipelineAdapter.convert_events_csv(decoded, match_id)

        imported = 0
        db_errors = []
        for event in events:
            try:
                db_event = models.UnifiedEvent(
                    id=str(uuid.uuid4()),
                    match_id=event.match_id,
                    timestamp=event.timestamp,
                    period=event.period,
                    team=event.team,
                    event_type=event.event_type.value,
                    x=event.x,
                    y=event.y,
                    source=event.source.value,
                    player_name=event.player_name,
                    player_id=event.player_id,
                    end_x=event.end_x,
                    end_y=event.end_y,
                    outcome=event.outcome.value if event.outcome else None,
                    body_part=event.body_part.value if event.body_part else None,
                    sub_type=event.sub_type,
                    xg=event.xg,
                    is_progressive=event.is_progressive,
                    confidence=event.confidence,
                    raw_source_data=json.dumps(event.raw_source_data) if event.raw_source_data else None,
                )
                db.add(db_event)
                imported += 1
            except Exception as e:
                db_errors.append(str(e))

        db.commit()
        return {
            "imported": imported,
            "table": "unified_events",
            "validation_errors": adapter_errors,
            "db_errors": db_errors,
            "message": f"Imported {imported} CV pipeline events"
        }

    elif source_format == "cv_tracking":
        if match_id is None:
            raise HTTPException(status_code=400, detail="match_id is required for tracking data")

        positions, adapter_errors = CVPipelineAdapter.convert_tracking_csv(
            decoded, match_id, sample_rate=sample_rate
        )

        imported = 0
        skipped_unmapped = 0
        db_errors = []
        for pos in positions:
            try:
                # Skip positions with negative player_id (unmapped trackers)
                if pos["player_id"] < 0:
                    skipped_unmapped += 1
                    continue
                db_pos = models.Position(
                    player_id=pos["player_id"],
                    match_id=pos["match_id"],
                    timestamp=pos["timestamp"],
                    x=pos["x"],
                    y=pos["y"],
                )
                db.add(db_pos)
                imported += 1
            except Exception as e:
                db_errors.append(str(e))

        db.commit()

        message = f"Imported {imported} tracking positions (sample_rate={sample_rate})"
        if skipped_unmapped > 0 and imported == 0:
            message = (
                f"No positions imported — all {skipped_unmapped} positions have unmapped tracker IDs. "
                f"Tracker-to-player mapping is needed to link tracking data to players."
            )
        elif skipped_unmapped > 0:
            message += f", skipped {skipped_unmapped} with unmapped tracker IDs"

        return {
            "imported": imported,
            "table": "positions",
            "total_before_filter": len(positions),
            "validation_errors": adapter_errors,
            "db_errors": db_errors,
            "message": message
        }

    elif source_format == "cv_summary":
        if match_id is None:
            raise HTTPException(status_code=400, detail="match_id is required for summary data")

        stats_list, adapter_errors = CVPipelineAdapter.convert_summary_csv(
            decoded, match_id
        )

        imported = 0
        db_errors = []
        for stats in stats_list:
            try:
                db_stats = models.PlayerStats(**stats)
                db.add(db_stats)
                imported += 1
            except Exception as e:
                db_errors.append(str(e))

        db.commit()

        unmapped_count = sum(1 for e in adapter_errors if 'no player_id mapping' in e)
        message = f"Imported {imported} player summary stats"
        if imported == 0 and unmapped_count > 0:
            message = (
                f"No stats imported — {unmapped_count} players have unmapped tracker IDs. "
                f"Players must be registered in the dashboard and mapped to tracker IDs before summary data can be imported."
            )

        return {
            "imported": imported,
            "table": "player_stats",
            "validation_errors": adapter_errors,
            "db_errors": db_errors,
            "message": message
        }

    elif source_format == "unified":
        # Delegate to the existing import-csv logic inline
        reader = csv.DictReader(io.StringIO(decoded))
        imported = 0
        errors = []

        for row_num, row in enumerate(reader, start=2):
            try:
                event_id = row.get('id') or str(uuid.uuid4())
                db_event = models.UnifiedEvent(
                    id=event_id,
                    match_id=int(row.get('match_id', 0)),
                    timestamp=float(row.get('timestamp', 0)),
                    period=int(row.get('period', 1)),
                    team=row.get('team', ''),
                    event_type=row.get('event_type', ''),
                    x=float(row.get('x', 0)),
                    y=float(row.get('y', 0)),
                    source=row.get('source', 'manual'),
                    player_name=row.get('player_name') if row.get('player_name') else None,
                    player_id=int(row.get('player_id')) if row.get('player_id') else None,
                    end_x=float(row.get('end_x')) if row.get('end_x') else None,
                    end_y=float(row.get('end_y')) if row.get('end_y') else None,
                    outcome=row.get('outcome') if row.get('outcome') else None,
                    body_part=row.get('body_part') if row.get('body_part') else None,
                    sub_type=row.get('sub_type') if row.get('sub_type') else None,
                    xg=float(row.get('xg')) if row.get('xg') else None,
                    is_progressive=row.get('is_progressive', '').lower() == 'true',
                    confidence=float(row.get('confidence')) if row.get('confidence') else None,
                )
                db.add(db_event)
                imported += 1
            except Exception as e:
                errors.append(f"Row {row_num}: {str(e)}")

        db.commit()
        return {
            "imported": imported,
            "table": "unified_events",
            "validation_errors": errors,
            "db_errors": [],
            "message": f"Imported {imported} unified events"
        }

    else:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown source_format: '{source_format}'. "
                   f"Supported: cv_events, cv_tracking, cv_summary, unified"
        )


@router.get("/unified/stats")
def get_unified_event_stats(
    match_id: Optional[int] = None,
    team: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get aggregated statistics for unified events"""
    query = db.query(models.UnifiedEvent)

    if match_id:
        query = query.filter(models.UnifiedEvent.match_id == match_id)
    if team:
        query = query.filter(models.UnifiedEvent.team == team)

    events = query.all()

    # Aggregate stats
    events_by_type = {}
    events_by_team = {}
    events_by_source = {}
    events_by_outcome = {}

    for event in events:
        # By type
        events_by_type[event.event_type] = events_by_type.get(event.event_type, 0) + 1

        # By team
        events_by_team[event.team] = events_by_team.get(event.team, 0) + 1

        # By source
        events_by_source[event.source] = events_by_source.get(event.source, 0) + 1

        # By outcome
        if event.outcome:
            events_by_outcome[event.outcome] = events_by_outcome.get(event.outcome, 0) + 1

    return {
        "total_events": len(events),
        "events_by_type": events_by_type,
        "events_by_team": events_by_team,
        "events_by_source": events_by_source,
        "events_by_outcome": events_by_outcome
    }


@router.get("/unified/types")
def get_unified_event_types(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get all available event types and categories"""
    return {
        "event_types": [et.value for et in EventType],
        "categories": {k: [et.value for et in v] for k, v in EVENT_CATEGORIES.items()},
        "outcomes": [o.value for o in Outcome],
        "body_parts": [bp.value for bp in BodyPart],
        "sources": [ds.value for ds in DataSource]
    }


@router.post("/unified/migrate-legacy")
def migrate_legacy_events(
    match_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Migrate legacy events to unified format"""
    query = db.query(Event)
    if match_id:
        query = query.filter(Event.match_id == match_id)

    legacy_events = query.all()

    migrated = 0
    errors = []

    for legacy_event in legacy_events:
        try:
            # Convert using legacy adapter
            unified = LegacyAdapter.convert_event({
                "id": legacy_event.id,
                "match_id": legacy_event.match_id,
                "team": legacy_event.team,
                "player": legacy_event.player,
                "event_type": legacy_event.event_type,
                "mins": legacy_event.mins,
                "secs": legacy_event.secs,
                "x": legacy_event.x,
                "y": legacy_event.y,
                "x2": legacy_event.x2,
                "y2": legacy_event.y2,
            })

            if unified:
                db_event = models.UnifiedEvent(
                    id=str(uuid.uuid4()),
                    match_id=unified.match_id,
                    timestamp=unified.timestamp,
                    period=unified.period,
                    team=unified.team,
                    event_type=unified.event_type.value,
                    x=unified.x,
                    y=unified.y,
                    source=unified.source.value,
                    player_name=unified.player_name,
                    player_id=unified.player_id,
                    end_x=unified.end_x,
                    end_y=unified.end_y,
                    outcome=unified.outcome.value if unified.outcome else None,
                    body_part=unified.body_part.value if unified.body_part else None,
                    sub_type=unified.sub_type,
                    xg=unified.xg,
                    is_progressive=unified.is_progressive,
                    confidence=unified.confidence,
                    raw_source_data=json.dumps(unified.raw_source_data) if unified.raw_source_data else None,
                )
                db.add(db_event)
                migrated += 1

        except Exception as e:
            errors.append(f"Event {legacy_event.id}: {str(e)}")

    db.commit()

    return {
        "migrated": migrated,
        "errors": errors,
        "message": f"Migrated {migrated} events to unified format"
    }


@router.delete("/unified")
def delete_all_unified_events(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Delete all unified events (for re-importing)"""
    count = db.query(models.UnifiedEvent).delete()
    db.commit()
    return {"deleted": count}


@router.get("/unified/{event_id}", response_model=UnifiedEventResponse)
def get_unified_event(
    event_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get a single unified event by ID"""
    event = db.query(models.UnifiedEvent).filter(
        models.UnifiedEvent.id == event_id
    ).first()

    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    return event


@router.delete("/unified/{event_id}")
def delete_unified_event(
    event_id: str,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    """Delete a single unified event"""
    event = db.query(models.UnifiedEvent).filter(
        models.UnifiedEvent.id == event_id
    ).first()

    if not event:
        raise HTTPException(status_code=404, detail="Event not found")

    db.delete(event)
    db.commit()
    return {"deleted": True}
