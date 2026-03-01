from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from sqlalchemy.orm import Session
from datetime import datetime
from typing import Optional
import secrets
import os

from database import get_db
import models
import schemas

router = APIRouter(prefix="/api/auth", tags=["auth"])
security = HTTPBearer(auto_error=False)

# Legacy: Simple token storage (in production, use Redis or database)
# Maps token -> user_id
active_tokens: dict[str, int] = {}

# Firebase Admin SDK (initialized lazily)
_firebase_app = None


def _init_firebase():
    """Lazily initialize Firebase Admin SDK"""
    global _firebase_app
    if _firebase_app is not None:
        return

    try:
        import firebase_admin
        from firebase_admin import credentials

        cred_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS")
        project_id = os.environ.get("FIREBASE_PROJECT_ID")

        if cred_path:
            cred = credentials.Certificate(cred_path)
            _firebase_app = firebase_admin.initialize_app(cred)
        elif project_id:
            _firebase_app = firebase_admin.initialize_app(options={"projectId": project_id})
        else:
            # No Firebase config — legacy-only mode
            _firebase_app = False  # Sentinel: tried but no config
    except Exception as e:
        print(f"Firebase Admin init skipped: {e}")
        _firebase_app = False


def _verify_firebase_jwt_manually(token: str) -> Optional[dict]:
    """Verify a Firebase ID token using Google's public keys (no service account needed)."""
    try:
        import jwt
        import requests as _requests

        project_id = os.environ.get("FIREBASE_PROJECT_ID")
        if not project_id:
            print("[AUTH DEBUG] Manual JWT: no FIREBASE_PROJECT_ID")
            return None

        # Fetch Google's public keys for Firebase
        certs_url = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com"
        certs_resp = _requests.get(certs_url, timeout=10)
        certs = certs_resp.json()

        # Decode the header to get the key ID
        header = jwt.get_unverified_header(token)
        kid = header.get("kid")
        print(f"[AUTH DEBUG] Manual JWT: kid={kid}, available_kids={list(certs.keys())}")
        if not kid or kid not in certs:
            print(f"[AUTH DEBUG] Manual JWT: kid not found in certs")
            return None

        # Extract RSA public key from X.509 certificate
        from cryptography.x509 import load_pem_x509_certificate
        cert_obj = load_pem_x509_certificate(certs[kid].encode())
        public_key = cert_obj.public_key()

        decoded = jwt.decode(
            token,
            public_key,
            algorithms=["RS256"],
            audience=project_id,
            issuer=f"https://securetoken.google.com/{project_id}",
        )
        print(f"[AUTH DEBUG] Manual JWT verified OK: uid={decoded.get('user_id')}")
        return decoded
    except Exception as e:
        print(f"[AUTH DEBUG] Manual JWT failed: {type(e).__name__}: {e}")
        return None


def verify_firebase_token(token: str) -> Optional[dict]:
    """Verify a Firebase ID token and return the decoded claims, or None."""
    _init_firebase()
    if _firebase_app is False:
        print(f"[AUTH DEBUG] _firebase_app is False, trying manual JWT")
        return _verify_firebase_jwt_manually(token)

    try:
        from firebase_admin import auth as firebase_auth
        decoded = firebase_auth.verify_id_token(token)
        print(f"[AUTH DEBUG] Admin SDK verified OK: uid={decoded.get('uid')}")
        return decoded
    except Exception as e:
        print(f"[AUTH DEBUG] Admin SDK failed: {type(e).__name__}: {e}")
        result = _verify_firebase_jwt_manually(token)
        print(f"[AUTH DEBUG] Manual JWT result: {result is not None}")
        return result


def generate_access_code() -> str:
    """Generate a 6-character alphanumeric access code"""
    chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
    return ''.join(secrets.choice(chars) for _ in range(6))


def generate_token() -> str:
    """Generate a session token"""
    return secrets.token_urlsafe(32)


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security),
    db: Session = Depends(get_db)
) -> Optional[models.User]:
    """Get current user from token (supports both Firebase and legacy tokens)"""
    if not credentials:
        return None

    token = credentials.credentials

    # Try Firebase ID token first
    firebase_claims = verify_firebase_token(token)
    if firebase_claims:
        uid = firebase_claims.get("uid")
        # Look up user by email (Firebase UID isn't stored in legacy DB)
        email = firebase_claims.get("email")
        if email:
            user = db.query(models.User).filter(models.User.email == email).first()
            return user
        return None

    # Fall back to legacy token
    user_id = active_tokens.get(token)
    if not user_id:
        return None

    user = db.query(models.User).filter(models.User.id == user_id).first()
    return user


def require_auth(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: Session = Depends(get_db)
) -> models.User:
    """Require authentication (supports both Firebase and legacy tokens)"""
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Not authenticated",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials

    # Try Firebase ID token first
    firebase_claims = verify_firebase_token(token)
    if firebase_claims:
        email = firebase_claims.get("email")
        if email:
            user = db.query(models.User).filter(models.User.email == email).first()
            if user:
                return user
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Firebase user not found in database",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Fall back to legacy token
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


# ============== LEGACY AUTH ENDPOINTS (kept for access code fallback) ==============

@router.post("/register", response_model=schemas.UserResponse)
def register(user_data: schemas.UserRegister, db: Session = Depends(get_db)):
    """Register a new player (pending approval) — legacy access code flow"""
    existing = db.query(models.User).filter(models.User.email == user_data.email).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )

    valid_teams = []
    if user_data.team_codes:
        for code in user_data.team_codes:
            team = db.query(models.Team).filter(models.Team.team_code == code.upper().strip()).first()
            if team:
                valid_teams.append(team)

    requested_role = models.UserRole.player
    if user_data.requested_role == 'coach':
        if not valid_teams:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Coaches must provide at least one valid team code"
            )
        requested_role = models.UserRole.coach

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
    """Login with access code — legacy fallback"""
    access_code = login_data.access_code.upper().strip()

    user = db.query(models.User).filter(
        models.User.access_code == access_code,
        models.User.status == models.UserStatus.approved
    ).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid access code"
        )

    user.last_login = datetime.utcnow()
    db.commit()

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
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Invalid team code")

    existing = db.query(models.TeamMember).filter(
        models.TeamMember.team_id == team.id,
        models.TeamMember.user_id == user.id
    ).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Already a member of this team")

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
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Not a member of this team")

    db.delete(membership)
    db.commit()
    return {"message": "Left team successfully"}
