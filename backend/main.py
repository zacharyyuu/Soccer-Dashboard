from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import List, Optional
import os

from database import engine, get_db, Base
import models
import schemas
from events import router as events_router, Event
from league import router as league_router
from auth import router as auth_router, get_current_user, require_auth, require_role
from admin import router as admin_router
from chat import router as chat_router
from videos import router as videos_router

# Create tables
Base.metadata.create_all(bind=engine)

# Create events table
Event.__table__.create(bind=engine, checkfirst=True)

# Create league tables
models.LeagueTable.__table__.create(bind=engine, checkfirst=True)
models.LeagueStanding.__table__.create(bind=engine, checkfirst=True)

# Create user tables
models.User.__table__.create(bind=engine, checkfirst=True)
models.AccessCodeLog.__table__.create(bind=engine, checkfirst=True)

# Create team tables
models.Team.__table__.create(bind=engine, checkfirst=True)
models.TeamMember.__table__.create(bind=engine, checkfirst=True)

app = FastAPI(
    title="Soccer Analytics Dashboard API",
    description="API for youth soccer team analytics and performance tracking",
    version="1.0.0"
)

# CORS middleware for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(events_router)
app.include_router(league_router)
app.include_router(chat_router)
app.include_router(videos_router)

# Create chat tables
models.Conversation.__table__.create(bind=engine, checkfirst=True)
models.ConversationParticipant.__table__.create(bind=engine, checkfirst=True)
models.Message.__table__.create(bind=engine, checkfirst=True)

# Create video tables
models.MatchVideo.__table__.create(bind=engine, checkfirst=True)
models.VideoClip.__table__.create(bind=engine, checkfirst=True)
models.Highlight.__table__.create(bind=engine, checkfirst=True)
models.HighlightClip.__table__.create(bind=engine, checkfirst=True)


# Create default admin and team on startup
@app.on_event("startup")
def create_default_admin():
    db = next(get_db())
    try:
        # Check if admin exists
        admin = db.query(models.User).filter(
            models.User.role == models.UserRole.admin,
            models.User.status == models.UserStatus.approved
        ).first()

        if not admin:
            # Create default admin
            default_admin = models.User(
                name="Administrator",
                email="admin@soccer-analytics.local",
                access_code="ADMIN1",
                role=models.UserRole.admin,
                status=models.UserStatus.approved
            )
            db.add(default_admin)

            # Log the access code
            log = models.AccessCodeLog(
                user_id=1,  # Will be set after commit
                access_code="ADMIN1",
                generated_by=None
            )

            db.commit()

            # Update log with correct user_id
            log.user_id = default_admin.id
            db.add(log)
            db.commit()

            print("Default admin created with access code: ADMIN1")

        # Create default team if none exists
        team = db.query(models.Team).first()
        if not team:
            default_team = models.Team(
                name="School Varsity",
                team_code="TEAM01"
            )
            db.add(default_team)
            db.commit()
            print("Default team created: 'School Varsity' with team code: TEAM01")
    finally:
        db.close()


# ============== PLAYERS ==============

@app.get("/api/players", response_model=List[schemas.Player])
def get_players(
    skip: int = 0,
    limit: int = 100,
    team: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    # Players can only see themselves (if linked)
    if current_user.role == models.UserRole.player and current_user.player_id:
        players = db.query(models.Player).filter(
            models.Player.id == current_user.player_id
        ).all()
        return players

    # Admin and Coach can see all, optionally filtered by team
    query = db.query(models.Player)
    if team:
        query = query.filter(models.Player.team == team)
    players = query.offset(skip).limit(limit).all()
    return players


@app.get("/api/players/{player_id}", response_model=schemas.Player)
def get_player(
    player_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    # Players can only see themselves
    if current_user.role == models.UserRole.player:
        if current_user.player_id != player_id:
            raise HTTPException(status_code=403, detail="Access denied")

    player = db.query(models.Player).filter(models.Player.id == player_id).first()
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")
    return player


@app.post("/api/players", response_model=schemas.Player)
def create_player(
    player: schemas.PlayerCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    db_player = models.Player(**player.model_dump())
    db.add(db_player)
    db.commit()
    db.refresh(db_player)
    return db_player


@app.put("/api/players/{player_id}", response_model=schemas.Player)
def update_player(
    player_id: int,
    player: schemas.PlayerUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    db_player = db.query(models.Player).filter(models.Player.id == player_id).first()
    if not db_player:
        raise HTTPException(status_code=404, detail="Player not found")

    update_data = player.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_player, field, value)

    db.commit()
    db.refresh(db_player)
    return db_player


@app.delete("/api/players/{player_id}")
def delete_player(
    player_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    db_player = db.query(models.Player).filter(models.Player.id == player_id).first()
    if not db_player:
        raise HTTPException(status_code=404, detail="Player not found")
    db.delete(db_player)
    db.commit()
    return {"message": "Player deleted"}


# Helper function to get team names for a user
def get_user_team_names(user: models.User, db: Session) -> List[str]:
    """Get list of team names the user is a member of"""
    memberships = db.query(models.TeamMember).filter(models.TeamMember.user_id == user.id).all()
    team_ids = [m.team_id for m in memberships]
    if not team_ids:
        return []
    teams = db.query(models.Team).filter(models.Team.id.in_(team_ids)).all()
    return [t.name for t in teams]


# ============== MATCHES ==============

@app.get("/api/matches", response_model=List[schemas.Match])
def get_matches(
    skip: int = 0,
    limit: int = 100,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    query = db.query(models.Match)

    # Coaches can only see matches for teams they are members of
    if current_user.role == models.UserRole.coach:
        team_names = get_user_team_names(current_user, db)
        if team_names:
            query = query.filter(models.Match.team.in_(team_names))
        else:
            # No team membership, return empty
            return []

    matches = query.order_by(models.Match.date.desc()).offset(skip).limit(limit).all()
    return matches


@app.get("/api/matches/{match_id}", response_model=schemas.Match)
def get_match(
    match_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    match = db.query(models.Match).filter(models.Match.id == match_id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")
    return match


@app.post("/api/matches", response_model=schemas.Match)
def create_match(
    match: schemas.MatchCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    db_match = models.Match(**match.model_dump())
    db.add(db_match)
    db.commit()
    db.refresh(db_match)
    return db_match


@app.put("/api/matches/{match_id}", response_model=schemas.Match)
def update_match(
    match_id: int,
    match: schemas.MatchUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    db_match = db.query(models.Match).filter(models.Match.id == match_id).first()
    if not db_match:
        raise HTTPException(status_code=404, detail="Match not found")

    update_data = match.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_match, field, value)

    db.commit()
    db.refresh(db_match)
    return db_match


@app.delete("/api/matches/{match_id}")
def delete_match(
    match_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    db_match = db.query(models.Match).filter(models.Match.id == match_id).first()
    if not db_match:
        raise HTTPException(status_code=404, detail="Match not found")
    db.delete(db_match)
    db.commit()
    return {"message": "Match deleted"}


# ============== PLAYER STATS ==============

@app.get("/api/stats", response_model=List[schemas.PlayerStats])
def get_all_stats(
    player_id: Optional[int] = None,
    match_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    query = db.query(models.PlayerStats)

    # Players can only see their own stats
    if current_user.role == models.UserRole.player:
        if current_user.player_id:
            query = query.filter(models.PlayerStats.player_id == current_user.player_id)
        else:
            return []  # No linked player, return empty

    # Coaches can only see stats for matches belonging to their teams
    if current_user.role == models.UserRole.coach:
        team_names = get_user_team_names(current_user, db)
        if team_names:
            # Join with matches and filter by team
            query = query.join(models.Match, models.PlayerStats.match_id == models.Match.id)
            query = query.filter(models.Match.team.in_(team_names))
        else:
            return []  # No team membership

    if player_id:
        # If player role requests different player_id, deny
        if current_user.role == models.UserRole.player and player_id != current_user.player_id:
            raise HTTPException(status_code=403, detail="Access denied")
        query = query.filter(models.PlayerStats.player_id == player_id)
    if match_id:
        query = query.filter(models.PlayerStats.match_id == match_id)

    return query.all()


@app.get("/api/stats/{stat_id}", response_model=schemas.PlayerStatsWithDetails)
def get_stat(
    stat_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    stat = db.query(models.PlayerStats).filter(models.PlayerStats.id == stat_id).first()
    if not stat:
        raise HTTPException(status_code=404, detail="Stats not found")

    # Players can only see their own stats
    if current_user.role == models.UserRole.player:
        if stat.player_id != current_user.player_id:
            raise HTTPException(status_code=403, detail="Access denied")

    return stat


@app.post("/api/stats", response_model=schemas.PlayerStats)
def create_stats(
    stats: schemas.PlayerStatsCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    # Verify player and match exist
    player = db.query(models.Player).filter(models.Player.id == stats.player_id).first()
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")

    match = db.query(models.Match).filter(models.Match.id == stats.match_id).first()
    if not match:
        raise HTTPException(status_code=404, detail="Match not found")

    # Check if stats already exist for this player/match combo
    existing = db.query(models.PlayerStats).filter(
        models.PlayerStats.player_id == stats.player_id,
        models.PlayerStats.match_id == stats.match_id
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Stats already exist for this player and match")

    db_stats = models.PlayerStats(**stats.model_dump())
    db.add(db_stats)
    db.commit()
    db.refresh(db_stats)
    return db_stats


@app.put("/api/stats/{stat_id}", response_model=schemas.PlayerStats)
def update_stats(
    stat_id: int,
    stats: schemas.PlayerStatsUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    db_stats = db.query(models.PlayerStats).filter(models.PlayerStats.id == stat_id).first()
    if not db_stats:
        raise HTTPException(status_code=404, detail="Stats not found")

    update_data = stats.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(db_stats, field, value)

    db.commit()
    db.refresh(db_stats)
    return db_stats


@app.delete("/api/stats/{stat_id}")
def delete_stats(
    stat_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    db_stats = db.query(models.PlayerStats).filter(models.PlayerStats.id == stat_id).first()
    if not db_stats:
        raise HTTPException(status_code=404, detail="Stats not found")
    db.delete(db_stats)
    db.commit()
    return {"message": "Stats deleted"}


# ============== POSITIONS (for heat maps) ==============

@app.get("/api/positions", response_model=List[schemas.Position])
def get_positions(
    player_id: Optional[int] = None,
    match_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    query = db.query(models.Position)

    # Players can only see their own positions
    if current_user.role == models.UserRole.player:
        if current_user.player_id:
            query = query.filter(models.Position.player_id == current_user.player_id)
        else:
            return []

    if player_id:
        if current_user.role == models.UserRole.player and player_id != current_user.player_id:
            raise HTTPException(status_code=403, detail="Access denied")
        query = query.filter(models.Position.player_id == player_id)
    if match_id:
        query = query.filter(models.Position.match_id == match_id)

    return query.all()


@app.post("/api/positions", response_model=schemas.Position)
def create_position(
    position: schemas.PositionCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    db_position = models.Position(**position.model_dump())
    db.add(db_position)
    db.commit()
    db.refresh(db_position)
    return db_position


@app.post("/api/positions/bulk", response_model=List[schemas.Position])
def create_positions_bulk(
    data: schemas.PositionBulkCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    db_positions = [models.Position(**p.model_dump()) for p in data.positions]
    db.add_all(db_positions)
    db.commit()
    for p in db_positions:
        db.refresh(p)
    return db_positions


@app.delete("/api/positions")
def delete_positions(
    player_id: Optional[int] = None,
    match_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin"]))
):
    query = db.query(models.Position)
    if player_id:
        query = query.filter(models.Position.player_id == player_id)
    if match_id:
        query = query.filter(models.Position.match_id == match_id)

    count = query.delete()
    db.commit()
    return {"message": f"Deleted {count} positions"}


# ============== AGGREGATED STATS ==============

@app.get("/api/players/{player_id}/season-stats", response_model=schemas.PlayerSeasonStats)
def get_player_season_stats(
    player_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    # Players can only see their own stats
    if current_user.role == models.UserRole.player:
        if current_user.player_id != player_id:
            raise HTTPException(status_code=403, detail="Access denied")

    player = db.query(models.Player).filter(models.Player.id == player_id).first()
    if not player:
        raise HTTPException(status_code=404, detail="Player not found")

    stats = db.query(
        func.count(models.PlayerStats.id).label('matches_played'),
        func.sum(models.PlayerStats.minutes_played).label('total_minutes'),
        func.sum(models.PlayerStats.goals).label('total_goals'),
        func.sum(models.PlayerStats.assists).label('total_assists'),
        func.sum(models.PlayerStats.shots).label('total_shots'),
        func.sum(models.PlayerStats.passes_completed).label('total_passes_completed'),
        func.sum(models.PlayerStats.passes_attempted).label('total_passes_attempted'),
        func.sum(models.PlayerStats.distance_covered).label('total_distance'),
    ).filter(models.PlayerStats.player_id == player_id).first()

    matches_played = stats.matches_played or 0
    total_passes_completed = stats.total_passes_completed or 0
    total_passes_attempted = stats.total_passes_attempted or 0
    total_distance = stats.total_distance or 0.0

    pass_accuracy = (total_passes_completed / total_passes_attempted * 100) if total_passes_attempted > 0 else 0.0
    avg_distance = total_distance / matches_played if matches_played > 0 else 0.0

    return schemas.PlayerSeasonStats(
        player_id=player_id,
        player_name=player.name,
        matches_played=matches_played,
        total_minutes=stats.total_minutes or 0,
        total_goals=stats.total_goals or 0,
        total_assists=stats.total_assists or 0,
        total_shots=stats.total_shots or 0,
        total_passes_completed=total_passes_completed,
        total_passes_attempted=total_passes_attempted,
        pass_accuracy=round(pass_accuracy, 1),
        total_distance=round(total_distance, 2),
        avg_distance_per_match=round(avg_distance, 2)
    )


@app.get("/api/team/season-stats")
def get_team_season_stats(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get aggregated stats for all players"""
    # Get team filter for coaches
    team_filter_ids = None
    if current_user.role == models.UserRole.coach:
        team_names = get_user_team_names(current_user, db)
        if team_names:
            # Get match IDs for these teams
            team_matches = db.query(models.Match.id).filter(models.Match.team.in_(team_names)).all()
            team_filter_ids = [m.id for m in team_matches]
            if not team_filter_ids:
                return []  # No matches for these teams
        else:
            return []  # No team membership

    players = db.query(models.Player).all()
    team_stats = []

    for player in players:
        query = db.query(
            func.count(models.PlayerStats.id).label('matches'),
            func.sum(models.PlayerStats.goals).label('goals'),
            func.sum(models.PlayerStats.assists).label('assists'),
            func.sum(models.PlayerStats.minutes_played).label('minutes'),
        ).filter(models.PlayerStats.player_id == player.id)

        # Apply team filter for coaches
        if team_filter_ids is not None:
            query = query.filter(models.PlayerStats.match_id.in_(team_filter_ids))

        stats = query.first()

        team_stats.append({
            "player_id": player.id,
            "name": player.name,
            "position": player.position,
            "number": player.number,
            "matches": stats.matches or 0,
            "goals": stats.goals or 0,
            "assists": stats.assists or 0,
            "minutes": stats.minutes or 0,
        })

    return team_stats


# ============== COACH AI ==============

@app.post("/api/coach-ai", response_model=schemas.CoachAIResponse)
async def coach_ai_chat(
    request: schemas.CoachAIRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get AI coaching feedback based on player stats"""

    # Players can only ask about their own stats
    if current_user.role == models.UserRole.player:
        if request.player_id and request.player_id != current_user.player_id:
            raise HTTPException(status_code=403, detail="Access denied")
        # Force player_id to be their own
        request.player_id = current_user.player_id

    stats_context = None
    context_text = ""

    if request.include_stats and request.player_id:
        # Get player info
        player = db.query(models.Player).filter(models.Player.id == request.player_id).first()
        if player:
            # Get recent stats
            recent_stats = db.query(models.PlayerStats).filter(
                models.PlayerStats.player_id == request.player_id
            ).order_by(models.PlayerStats.created_at.desc()).limit(5).all()

            stats_context = {
                "player_name": player.name,
                "position": player.position,
                "recent_matches": len(recent_stats),
                "total_goals": sum(s.goals for s in recent_stats),
                "total_assists": sum(s.assists for s in recent_stats),
                "avg_pass_accuracy": round(
                    sum(s.passes_completed for s in recent_stats) /
                    max(sum(s.passes_attempted for s in recent_stats), 1) * 100, 1
                ),
                "avg_distance": round(
                    sum(s.distance_covered for s in recent_stats) / max(len(recent_stats), 1), 2
                ),
            }

            context_text = f"""
Player: {player.name}
Position: {player.position}
Recent {len(recent_stats)} matches stats:
- Goals: {stats_context['total_goals']}
- Assists: {stats_context['total_assists']}
- Pass Accuracy: {stats_context['avg_pass_accuracy']}%
- Avg Distance per match: {stats_context['avg_distance']} km
"""

    # Check for API key
    api_key = os.environ.get("ANTHROPIC_API_KEY")

    if not api_key:
        # Return a helpful mock response if no API key
        return schemas.CoachAIResponse(
            response=f"""Based on the stats provided, here are my coaching recommendations:

{context_text if context_text else "No player stats available."}

**Training Focus Areas:**
1. Continue working on passing accuracy drills
2. Incorporate more high-intensity interval training for endurance
3. Practice finishing exercises if goals are below target

**Note:** For personalized AI coaching, please set the ANTHROPIC_API_KEY environment variable.""",
            stats_context=stats_context
        )

    # Use Claude API for real response
    try:
        import anthropic
        client = anthropic.Anthropic(api_key=api_key)

        system_prompt = """You are an experienced fitness and conditioning coach AI assistant for youth soccer players.
        Your focus is on PERSONAL FITNESS support - NOT tactical or game strategy advice (that's the team coach's role).

        Areas you specialize in:
        - Strength and conditioning programs
        - Speed and agility training
        - Injury prevention exercises
        - Recovery protocols and rest optimization
        - Nutrition guidance for athletes
        - Flexibility and mobility work
        - Building endurance and stamina
        - Gym workout recommendations
        - Managing training load and fatigue

        Provide helpful, encouraging, and actionable fitness advice appropriate for youth players.
        Keep responses concise but specific. Always prioritize player safety and proper form."""

        user_message = f"""
{context_text}

Coach question: {request.question}

Please provide specific, actionable coaching advice."""

        response = client.messages.create(
            model="claude-3-haiku-20240307",
            max_tokens=500,
            system=system_prompt,
            messages=[{"role": "user", "content": user_message}]
        )

        return schemas.CoachAIResponse(
            response=response.content[0].text,
            stats_context=stats_context
        )
    except Exception as e:
        return schemas.CoachAIResponse(
            response=f"Error connecting to AI service: {str(e)}. Please check your API key.",
            stats_context=stats_context
        )


# ============== HEALTH CHECK ==============

@app.get("/api/health")
def health_check():
    return {"status": "healthy", "version": "1.0.0"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
