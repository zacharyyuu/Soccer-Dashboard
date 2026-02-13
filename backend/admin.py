from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from datetime import datetime
from typing import List, Optional

from database import get_db
import models
import schemas
from auth import require_role, generate_access_code

router = APIRouter(prefix="/api/admin", tags=["admin"])


@router.get("/pending-registrations", response_model=List[schemas.UserResponse])
def get_pending_registrations(
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role(["admin"]))
):
    """Get all pending user registrations"""
    pending = db.query(models.User).filter(
        models.User.status == models.UserStatus.pending
    ).order_by(models.User.created_at.desc()).all()

    return pending


@router.post("/approve-registration/{user_id}", response_model=schemas.UserWithAccessCode)
def approve_registration(
    user_id: int,
    approval: schemas.ApproveRegistration,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role(["admin"]))
):
    """Approve a pending registration and generate access code"""
    user = db.query(models.User).filter(models.User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    if user.status != models.UserStatus.pending:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User is not in pending status"
        )

    # Generate unique access code
    access_code = generate_access_code()
    while db.query(models.User).filter(models.User.access_code == access_code).first():
        access_code = generate_access_code()

    # Update user
    user.status = models.UserStatus.approved
    user.role = models.UserRole(approval.role.value)
    user.access_code = access_code
    if approval.player_id:
        user.player_id = approval.player_id

    # Log the access code generation
    log = models.AccessCodeLog(
        user_id=user.id,
        access_code=access_code,
        generated_by=admin.id
    )
    db.add(log)

    # Auto-join teams based on team codes stored during registration
    if user.team:
        team_codes = [code.strip().upper() for code in user.team.split(',') if code.strip()]
        for code in team_codes:
            team = db.query(models.Team).filter(models.Team.team_code == code).first()
            if team:
                # Check if not already a member
                existing_member = db.query(models.TeamMember).filter(
                    models.TeamMember.team_id == team.id,
                    models.TeamMember.user_id == user.id
                ).first()
                if not existing_member:
                    membership = models.TeamMember(team_id=team.id, user_id=user.id)
                    db.add(membership)

    db.commit()
    db.refresh(user)

    return user


@router.post("/reject-registration/{user_id}")
def reject_registration(
    user_id: int,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role(["admin"]))
):
    """Reject a pending registration"""
    user = db.query(models.User).filter(models.User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    if user.status != models.UserStatus.pending:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User is not in pending status"
        )

    user.status = models.UserStatus.rejected
    db.commit()

    return {"message": "Registration rejected"}


@router.get("/users", response_model=List[schemas.UserWithAccessCode])
def get_all_users(
    status: Optional[str] = None,
    role: Optional[str] = None,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role(["admin"]))
):
    """Get all users with optional filters"""
    query = db.query(models.User)

    if status:
        query = query.filter(models.User.status == models.UserStatus(status))
    if role:
        query = query.filter(models.User.role == models.UserRole(role))

    users = query.order_by(models.User.created_at.desc()).all()
    return users


@router.get("/users/{user_id}", response_model=schemas.UserWithAccessCode)
def get_user(
    user_id: int,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role(["admin"]))
):
    """Get a specific user"""
    user = db.query(models.User).filter(models.User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    return user


@router.put("/users/{user_id}", response_model=schemas.UserWithAccessCode)
def update_user(
    user_id: int,
    user_data: schemas.UserUpdate,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role(["admin"]))
):
    """Update a user's information"""
    user = db.query(models.User).filter(models.User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    update_data = user_data.model_dump(exclude_unset=True)

    # Convert role enum if present
    if 'role' in update_data and update_data['role']:
        update_data['role'] = models.UserRole(update_data['role'].value)

    for field, value in update_data.items():
        setattr(user, field, value)

    db.commit()
    db.refresh(user)

    return user


@router.post("/users/{user_id}/regenerate-code", response_model=schemas.UserWithAccessCode)
def regenerate_access_code(
    user_id: int,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role(["admin"]))
):
    """Generate a new access code for a user"""
    user = db.query(models.User).filter(models.User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    if user.status != models.UserStatus.approved:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Can only regenerate code for approved users"
        )

    # Revoke old access code log
    old_log = db.query(models.AccessCodeLog).filter(
        models.AccessCodeLog.user_id == user.id,
        models.AccessCodeLog.revoked_at.is_(None)
    ).first()
    if old_log:
        old_log.revoked_at = datetime.utcnow()

    # Generate new access code
    access_code = generate_access_code()
    while db.query(models.User).filter(models.User.access_code == access_code).first():
        access_code = generate_access_code()

    user.access_code = access_code

    # Log the new access code
    log = models.AccessCodeLog(
        user_id=user.id,
        access_code=access_code,
        generated_by=admin.id
    )
    db.add(log)

    db.commit()
    db.refresh(user)

    return user


@router.delete("/users/{user_id}")
def delete_user(
    user_id: int,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role(["admin"]))
):
    """Delete a user"""
    user = db.query(models.User).filter(models.User.id == user_id).first()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found"
        )

    # Prevent deleting the last admin
    if user.role == models.UserRole.admin:
        admin_count = db.query(models.User).filter(
            models.User.role == models.UserRole.admin,
            models.User.status == models.UserStatus.approved
        ).count()
        if admin_count <= 1:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot delete the last admin"
            )

    # Delete access code logs first
    db.query(models.AccessCodeLog).filter(
        models.AccessCodeLog.user_id == user_id
    ).delete()

    db.delete(user)
    db.commit()

    return {"message": "User deleted"}


# Team Management
@router.get("/teams", response_model=List[schemas.Team])
def get_all_teams(
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role(["admin"]))
):
    """Get all teams"""
    teams = db.query(models.Team).order_by(models.Team.name).all()
    return teams


@router.post("/teams", response_model=schemas.Team)
def create_team(
    team_data: schemas.TeamCreate,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role(["admin"]))
):
    """Create a new team with generated team code"""
    # Check if team name already exists
    existing = db.query(models.Team).filter(models.Team.name == team_data.name).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Team name already exists"
        )

    # Generate unique team code
    team_code = generate_access_code()
    while db.query(models.Team).filter(models.Team.team_code == team_code).first():
        team_code = generate_access_code()

    team = models.Team(
        name=team_data.name,
        team_code=team_code
    )
    db.add(team)
    db.commit()
    db.refresh(team)

    return team


@router.delete("/teams/{team_id}")
def delete_team(
    team_id: int,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role(["admin"]))
):
    """Delete a team"""
    team = db.query(models.Team).filter(models.Team.id == team_id).first()
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team not found"
        )

    # Delete memberships first
    db.query(models.TeamMember).filter(models.TeamMember.team_id == team_id).delete()
    db.delete(team)
    db.commit()

    return {"message": "Team deleted"}


@router.get("/teams/{team_id}/members")
def get_team_members(
    team_id: int,
    db: Session = Depends(get_db),
    admin: models.User = Depends(require_role(["admin"]))
):
    """Get all members of a team"""
    team = db.query(models.Team).filter(models.Team.id == team_id).first()
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Team not found"
        )

    memberships = db.query(models.TeamMember).filter(models.TeamMember.team_id == team_id).all()
    user_ids = [m.user_id for m in memberships]
    users = db.query(models.User).filter(models.User.id.in_(user_ids)).all() if user_ids else []

    return {
        "team": team,
        "members": [{"id": u.id, "name": u.name, "email": u.email, "role": u.role.value} for u in users]
    }
