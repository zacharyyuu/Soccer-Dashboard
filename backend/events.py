from fastapi import APIRouter, UploadFile, File, Depends, HTTPException
from sqlalchemy.orm import Session
from sqlalchemy import Column, Integer, String, Float
from typing import List, Optional
from pydantic import BaseModel
import csv
import io

from database import Base, get_db
from auth import require_auth, require_role
import models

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
