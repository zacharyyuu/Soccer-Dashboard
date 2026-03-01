from fastapi import FastAPI, Depends, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session
from typing import Optional
import os
from pathlib import Path

# Auto-load Firebase env vars from frontend .env.local if not already set
_frontend_env = Path(__file__).resolve().parent.parent / "frontend" / ".env.local"
if _frontend_env.exists():
    for line in _frontend_env.read_text().splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, _, value = line.partition("=")
        key = key.strip()
        value = value.strip()
        # Map frontend Firebase vars to backend equivalents
        if key == "NEXT_PUBLIC_FIREBASE_PROJECT_ID" and not os.environ.get("FIREBASE_PROJECT_ID"):
            os.environ["FIREBASE_PROJECT_ID"] = value
        elif key == "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET" and not os.environ.get("FIREBASE_STORAGE_BUCKET"):
            os.environ["FIREBASE_STORAGE_BUCKET"] = value

from database import engine, get_db, Base
import models
import schemas
from events import router as events_router, Event
from league import router as league_router
from auth import router as auth_router, require_auth, require_role
from admin import router as admin_router
from chat import router as chat_router
from videos import router as videos_router

# Create tables (kept for legacy compatibility during migration)
Base.metadata.create_all(bind=engine)
Event.__table__.create(bind=engine, checkfirst=True)
models.LeagueTable.__table__.create(bind=engine, checkfirst=True)
models.LeagueStanding.__table__.create(bind=engine, checkfirst=True)
models.User.__table__.create(bind=engine, checkfirst=True)
models.AccessCodeLog.__table__.create(bind=engine, checkfirst=True)
models.Team.__table__.create(bind=engine, checkfirst=True)
models.TeamMember.__table__.create(bind=engine, checkfirst=True)
models.Conversation.__table__.create(bind=engine, checkfirst=True)
models.ConversationParticipant.__table__.create(bind=engine, checkfirst=True)
models.Message.__table__.create(bind=engine, checkfirst=True)
models.MatchVideo.__table__.create(bind=engine, checkfirst=True)
models.VideoClip.__table__.create(bind=engine, checkfirst=True)
models.Highlight.__table__.create(bind=engine, checkfirst=True)
models.HighlightClip.__table__.create(bind=engine, checkfirst=True)

app = FastAPI(
    title="Soccer Analytics Dashboard API (Slimmed)",
    description="Server-only endpoints: Coach AI, CV pipeline, web scraping, video processing. CRUD now handled by Firebase/Firestore.",
    version="2.0.0"
)

# CORS middleware for frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers — server-only functionality
app.include_router(auth_router)       # Legacy access code auth fallback
app.include_router(admin_router)      # Admin operations (legacy fallback)
app.include_router(events_router)     # CV pipeline import, CSV import
app.include_router(league_router)     # Web scraping for standings
app.include_router(chat_router)       # Chat (legacy fallback)
app.include_router(videos_router)     # Video upload, FFmpeg clip extraction, streaming


# Create default admin and team on startup (for legacy access code flow)
@app.on_event("startup")
def create_default_admin():
    db = next(get_db())
    try:
        admin = db.query(models.User).filter(
            models.User.role == models.UserRole.admin,
            models.User.status == models.UserStatus.approved
        ).first()

        if not admin:
            default_admin = models.User(
                name="Administrator",
                email="admin@soccer-analytics.local",
                access_code="ADMIN1",
                role=models.UserRole.admin,
                status=models.UserStatus.approved
            )
            db.add(default_admin)
            db.commit()

            log = models.AccessCodeLog(
                user_id=default_admin.id,
                access_code="ADMIN1",
                generated_by=None
            )
            db.add(log)
            db.commit()
            print("Default admin created with access code: ADMIN1")

        team = db.query(models.Team).first()
        if not team:
            default_team = models.Team(name="School Varsity", team_code="TEAM01")
            db.add(default_team)
            db.commit()
            print("Default team created: 'School Varsity' with team code: TEAM01")
    finally:
        db.close()


# ============== COACH AI (server-only — requires Anthropic API key) ==============

@app.post("/api/coach-ai", response_model=schemas.CoachAIResponse)
async def coach_ai_chat(
    request: schemas.CoachAIRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get AI coaching feedback based on player stats"""
    if current_user.role == models.UserRole.player:
        if request.player_id and request.player_id != current_user.player_id:
            raise HTTPException(status_code=403, detail="Access denied")
        request.player_id = current_user.player_id

    stats_context = None
    context_text = ""

    if request.include_stats and request.player_id:
        player = db.query(models.Player).filter(models.Player.id == request.player_id).first()
        if player:
            from sqlalchemy import func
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

    api_key = os.environ.get("ANTHROPIC_API_KEY")

    if not api_key:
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
    return {"status": "healthy", "version": "2.0.0", "mode": "firebase+legacy"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
