from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from datetime import datetime, timedelta
from typing import Optional
import secrets
import hashlib

from database import get_db
import models
import schemas

router = APIRouter(prefix="/api/auth", tags=["auth"])
security = HTTPBearer(auto_error=False)

# Simple token storage (in production, use Redis or database)
# Maps token -> user_id
active_tokens: dict[str, int] = {}


def generate_access_code() -> str:
    """Generate a 6-character alphanumeric access code"""
    chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"  # Exclude confusing chars like 0, O, 1, I
    return ''.join(secrets.choice(chars) for _ in range(6))


def generate_token() -> str:
    """Generate a session token"""
    return secrets.token_urlsafe(32)


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db)
) -> Optional[models.User]:
    """Get current user from token, returns None if not authenticated"""
    if not credentials:
        return None

    token = credentials.credentials
    user_id = active_tokens.get(token)

    if not user_id:
        return None

    user = db.query(models.User).filter(models.User.id == user_id).first()
    return user


def require_auth(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
) -> models.User:
    """Require authentication, raises 401 if not authenticated"""
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials
    user_id = active_tokens.get(token)

    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"},
        )

    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return user


def require_role(allowed_roles: list[str]):
    """Dependency factory to require specific roles"""
    def role_checker(user: models.User = Depends(require_auth)) -> models.User:
        if user.role.value not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Access denied. Required roles: {allowed_roles}"
            )
        return user
    return role_checker


@router.post("/register", response_model=schemas.UserResponse)
def register(user_data: schemas.UserRegister, db: Session = Depends(get_db)):
    """Register a new player (pending approval)"""
    # Check if email already exists
    existing = db.query(models.User).filter(models.User.email == user_data.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    # Validate team codes if provided
    valid_teams = []
    if user_data.team_codes:
        for code in user_data.team_codes:
            team = db.query(models.Team).filter(models.Team.team_code == code.upper().strip()).first()
            if team:
                valid_teams.append(team)

    # Determine role based on request
    requested_role = models.UserRole.player
    if user_data.requested_role == 'coach':
        # Coaches must have at least one valid team code
        if not valid_teams:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Coaches must provide at least one valid team code"
            )
        requested_role = models.UserRole.coach

    # Create user with pending status
    # Store team codes in the team field temporarily (comma-separated)
    team_codes_str = ','.join(user_data.team_codes) if user_data.team_codes else user_data.team
    db_user = models.User(
        name=user_data.name,
        email=user_data.email,
        team=team_codes_str,
        role=requested_role,
        status=models.UserStatus.pending
    )

    db.add(db_user)
    db.commit()
    db.refresh(db_user)

    return db_user


@router.post("/login", response_model=schemas.Token)
def login(login_data: schemas.UserLogin, db: Session = Depends(get_db)):
    """Login with access code"""
    # Normalize access code (uppercase)
    access_code = login_data.access_code.upper().strip()

    # Find user with this access code
    user = db.query(models.User).filter(
        models.User.access_code == access_code,
        models.User.status == models.UserStatus.approved
    ).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access code"
        )

    # Update last login
    user.last_login = datetime.utcnow()
    db.commit()

    # Generate session token
    token = generate_token()
    active_tokens[token] = user.id

    return schemas.Token(
        access_token=token,
        user=schemas.UserResponse.model_validate(user)
    )


@router.post("/logout")
def logout(credentials: HTTPAuthorizationCredentials = Depends(security)):
    """Logout and invalidate token"""
    if credentials:
        token = credentials.credentials
        active_tokens.pop(token, None)

    return {"message": "Logged out successfully"}


@router.get("/me", response_model=schemas.UserResponse)
def get_me(user: models.User = Depends(require_auth)):
    """Get current user info"""
    return user


@router.get("/my-teams", response_model=list[schemas.Team])
def get_my_teams(user: models.User = Depends(require_auth), db: Session = Depends(get_db)):
    """Get teams the current user is a member of"""
    memberships = db.query(models.TeamMember).filter(models.TeamMember.user_id == user.id).all()
    team_ids = [m.team_id for m in memberships]
    teams = db.query(models.Team).filter(models.Team.id.in_(team_ids)).all() if team_ids else []
    return teams


@router.post("/join-team", response_model=schemas.Team)
def join_team(request: schemas.JoinTeamRequest, user: models.User = Depends(require_auth), db: Session = Depends(get_db)):
    """Join a team using team code"""
    team = db.query(models.Team).filter(models.Team.team_code == request.team_code.upper().strip()).first()
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Invalid team code"
        )

    # Check if already a member
    existing = db.query(models.TeamMember).filter(
        models.TeamMember.team_id == team.id,
        models.TeamMember.user_id == user.id
    ).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Already a member of this team"
        )

    # Add membership
    membership = models.TeamMember(team_id=team.id, user_id=user.id)
    db.add(membership)
    db.commit()

    return team


@router.delete("/leave-team/{team_id}")
def leave_team(team_id: int, user: models.User = Depends(require_auth), db: Session = Depends(get_db)):
    """Leave a team"""
    membership = db.query(models.TeamMember).filter(
        models.TeamMember.team_id == team_id,
        models.TeamMember.user_id == user.id
    ).first()
    if not membership:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Not a member of this team"
        )

    db.delete(membership)
    db.commit()
    return {"message": "Left team successfully"}
