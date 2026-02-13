from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import or_, and_, func
from datetime import datetime
from typing import List, Optional

from database import get_db
import models
import schemas
from auth import require_auth

router = APIRouter(prefix="/api/chat", tags=["chat"])


@router.get("/conversations", response_model=List[schemas.ConversationResponse])
def get_conversations(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get all conversations for the current user"""
    # Get conversation IDs where user is a participant
    participant_convos = db.query(models.ConversationParticipant.conversation_id).filter(
        models.ConversationParticipant.user_id == current_user.id
    ).subquery()

    conversations = db.query(models.Conversation).filter(
        models.Conversation.id.in_(participant_convos)
    ).order_by(models.Conversation.updated_at.desc()).all()

    result = []
    for conv in conversations:
        # Get participants info
        participants = []
        for p in conv.participants:
            user = db.query(models.User).filter(models.User.id == p.user_id).first()
            if user:
                participants.append(schemas.ParticipantInfo(
                    user_id=user.id,
                    name=user.name,
                    role=user.role.value
                ))

        # Get last message
        last_msg = db.query(models.Message).filter(
            models.Message.conversation_id == conv.id
        ).order_by(models.Message.created_at.desc()).first()

        last_message = None
        if last_msg:
            sender = db.query(models.User).filter(models.User.id == last_msg.sender_id).first()
            match_info = None
            if last_msg.match_id:
                match = db.query(models.Match).filter(models.Match.id == last_msg.match_id).first()
                if match:
                    match_info = f"vs {match.opponent}"

            last_message = schemas.MessageResponse(
                id=last_msg.id,
                conversation_id=last_msg.conversation_id,
                sender_id=last_msg.sender_id,
                sender_name=sender.name if sender else None,
                content=last_msg.content,
                event_id=last_msg.event_id,
                event_type=last_msg.event_type,
                event_player=last_msg.event_player,
                event_minute=last_msg.event_minute,
                match_id=last_msg.match_id,
                match_info=match_info,
                created_at=last_msg.created_at
            )

        # Get unread count
        user_participant = db.query(models.ConversationParticipant).filter(
            models.ConversationParticipant.conversation_id == conv.id,
            models.ConversationParticipant.user_id == current_user.id
        ).first()

        unread_count = 0
        if user_participant and user_participant.last_read_at:
            unread_count = db.query(models.Message).filter(
                models.Message.conversation_id == conv.id,
                models.Message.created_at > user_participant.last_read_at,
                models.Message.sender_id != current_user.id
            ).count()
        elif user_participant:
            unread_count = db.query(models.Message).filter(
                models.Message.conversation_id == conv.id,
                models.Message.sender_id != current_user.id
            ).count()

        # Build display title - use saved title or generate from participants
        saved_title = conv.title.strip() if conv.title and conv.title.strip() else None
        other_participants = [p for p in participants if p.user_id != current_user.id]
        participant_names = ", ".join([p.name for p in other_participants[:3]])
        if len(other_participants) > 3:
            participant_names += f" +{len(other_participants) - 3}"
        display_title = saved_title if saved_title else participant_names

        result.append(schemas.ConversationResponse(
            id=conv.id,
            title=display_title,
            participants=participants,
            last_message=last_message,
            unread_count=unread_count,
            created_at=conv.created_at,
            updated_at=conv.updated_at
        ))

    return result


@router.post("/conversations", response_model=schemas.ConversationResponse)
def create_conversation(
    data: schemas.ConversationCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Create a new conversation"""
    # Ensure current user is included in participants
    participant_ids = list(set(data.participant_ids + [current_user.id]))

    if len(participant_ids) < 2:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Conversation must have at least 2 participants"
        )

    # Only check for existing 1-on-1 DM if no title is provided (unnamed direct message)
    # If a title is provided, always create a new group chat
    if len(participant_ids) == 2 and not data.title:
        existing = find_existing_conversation(db, participant_ids)
        if existing:
            return get_conversation_response(db, existing, current_user)

    # Create conversation - store title properly
    title_to_save = data.title.strip() if data.title and data.title.strip() else None
    conversation = models.Conversation(title=title_to_save)
    db.add(conversation)
    db.flush()

    # Add participants
    for user_id in participant_ids:
        participant = models.ConversationParticipant(
            conversation_id=conversation.id,
            user_id=user_id
        )
        db.add(participant)

    # Add initial message if provided
    if data.initial_message:
        message = models.Message(
            conversation_id=conversation.id,
            sender_id=current_user.id,
            content=data.initial_message
        )
        db.add(message)

    db.commit()
    db.refresh(conversation)

    return get_conversation_response(db, conversation, current_user)


def find_existing_conversation(db: Session, participant_ids: List[int]) -> Optional[models.Conversation]:
    """Find an existing conversation with exactly these participants"""
    # For direct messages (2 participants)
    if len(participant_ids) == 2:
        conv_ids_1 = db.query(models.ConversationParticipant.conversation_id).filter(
            models.ConversationParticipant.user_id == participant_ids[0]
        )
        conv_ids_2 = db.query(models.ConversationParticipant.conversation_id).filter(
            models.ConversationParticipant.user_id == participant_ids[1]
        )

        # Find conversations that have exactly 2 participants and include both users
        for conv_id in conv_ids_1.intersect(conv_ids_2):
            conv = db.query(models.Conversation).filter(models.Conversation.id == conv_id[0]).first()
            if conv and len(conv.participants) == 2:
                return conv

    return None


def get_conversation_response(db: Session, conv: models.Conversation, current_user: models.User) -> schemas.ConversationResponse:
    """Helper to build conversation response"""
    participants = []
    for p in conv.participants:
        user = db.query(models.User).filter(models.User.id == p.user_id).first()
        if user:
            participants.append(schemas.ParticipantInfo(
                user_id=user.id,
                name=user.name,
                role=user.role.value
            ))

    last_msg = db.query(models.Message).filter(
        models.Message.conversation_id == conv.id
    ).order_by(models.Message.created_at.desc()).first()

    last_message = None
    if last_msg:
        sender = db.query(models.User).filter(models.User.id == last_msg.sender_id).first()
        last_message = schemas.MessageResponse(
            id=last_msg.id,
            conversation_id=last_msg.conversation_id,
            sender_id=last_msg.sender_id,
            sender_name=sender.name if sender else None,
            content=last_msg.content,
            event_id=last_msg.event_id,
            event_type=last_msg.event_type,
            event_player=last_msg.event_player,
            event_minute=last_msg.event_minute,
            match_id=last_msg.match_id,
            match_info=None,
            created_at=last_msg.created_at
        )

    # Build display title - use saved title or generate from participants
    saved_title = conv.title.strip() if conv.title and conv.title.strip() else None

    # Get other participant names for display
    other_participants = [p for p in participants if p.user_id != current_user.id]
    participant_names = ", ".join([p.name for p in other_participants[:3]])
    if len(other_participants) > 3:
        participant_names += f" +{len(other_participants) - 3}"

    # Use saved title if available, otherwise use participant names
    display_title = saved_title if saved_title else participant_names

    return schemas.ConversationResponse(
        id=conv.id,
        title=display_title,
        participants=participants,
        last_message=last_message,
        unread_count=0,
        created_at=conv.created_at,
        updated_at=conv.updated_at
    )


@router.get("/conversations/{conversation_id}", response_model=schemas.ConversationDetail)
def get_conversation(
    conversation_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get a conversation with all messages"""
    # Verify user is a participant
    participant = db.query(models.ConversationParticipant).filter(
        models.ConversationParticipant.conversation_id == conversation_id,
        models.ConversationParticipant.user_id == current_user.id
    ).first()

    if not participant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not a participant in this conversation"
        )

    conversation = db.query(models.Conversation).filter(
        models.Conversation.id == conversation_id
    ).first()

    if not conversation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found"
        )

    # Mark as read
    participant.last_read_at = datetime.utcnow()
    db.commit()

    # Build response
    participants = []
    for p in conversation.participants:
        user = db.query(models.User).filter(models.User.id == p.user_id).first()
        if user:
            participants.append(schemas.ParticipantInfo(
                user_id=user.id,
                name=user.name,
                role=user.role.value
            ))

    messages = []
    for msg in conversation.messages:
        sender = db.query(models.User).filter(models.User.id == msg.sender_id).first()
        match_info = None
        if msg.match_id:
            match = db.query(models.Match).filter(models.Match.id == msg.match_id).first()
            if match:
                match_info = f"vs {match.opponent} ({match.date.strftime('%Y-%m-%d')})"

        messages.append(schemas.MessageResponse(
            id=msg.id,
            conversation_id=msg.conversation_id,
            sender_id=msg.sender_id,
            sender_name=sender.name if sender else None,
            content=msg.content,
            event_id=msg.event_id,
            event_type=msg.event_type,
            event_player=msg.event_player,
            event_minute=msg.event_minute,
            match_id=msg.match_id,
            match_info=match_info,
            created_at=msg.created_at
        ))

    # Build display title - use saved title or generate from participants
    saved_title = conversation.title.strip() if conversation.title and conversation.title.strip() else None
    other_participants = [p for p in participants if p.user_id != current_user.id]
    participant_names = ", ".join([p.name for p in other_participants[:3]])
    if len(other_participants) > 3:
        participant_names += f" +{len(other_participants) - 3}"
    display_title = saved_title if saved_title else participant_names

    return schemas.ConversationDetail(
        id=conversation.id,
        title=display_title,
        participants=participants,
        messages=messages,
        unread_count=0,
        created_at=conversation.created_at,
        updated_at=conversation.updated_at
    )


@router.post("/conversations/{conversation_id}/messages", response_model=schemas.MessageResponse)
def send_message(
    conversation_id: int,
    data: schemas.MessageCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Send a message in a conversation"""
    # Verify user is a participant
    participant = db.query(models.ConversationParticipant).filter(
        models.ConversationParticipant.conversation_id == conversation_id,
        models.ConversationParticipant.user_id == current_user.id
    ).first()

    if not participant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not a participant in this conversation"
        )

    # Create message
    message = models.Message(
        conversation_id=conversation_id,
        sender_id=current_user.id,
        content=data.content,
        event_id=data.event_id,
        event_type=data.event_type,
        event_player=data.event_player,
        event_minute=data.event_minute,
        match_id=data.match_id
    )
    db.add(message)

    # Update conversation timestamp
    conversation = db.query(models.Conversation).filter(
        models.Conversation.id == conversation_id
    ).first()
    if conversation:
        conversation.updated_at = datetime.utcnow()

    # Update sender's last read
    participant.last_read_at = datetime.utcnow()

    db.commit()
    db.refresh(message)

    match_info = None
    if message.match_id:
        match = db.query(models.Match).filter(models.Match.id == message.match_id).first()
        if match:
            match_info = f"vs {match.opponent}"

    return schemas.MessageResponse(
        id=message.id,
        conversation_id=message.conversation_id,
        sender_id=message.sender_id,
        sender_name=current_user.name,
        content=message.content,
        event_id=message.event_id,
        event_type=message.event_type,
        event_player=message.event_player,
        event_minute=message.event_minute,
        match_id=message.match_id,
        match_info=match_info,
        created_at=message.created_at
    )


@router.put("/conversations/{conversation_id}", response_model=schemas.ConversationResponse)
def update_conversation(
    conversation_id: int,
    data: schemas.ConversationUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Update a conversation (e.g., rename group chat)"""
    # Verify user is a participant
    participant = db.query(models.ConversationParticipant).filter(
        models.ConversationParticipant.conversation_id == conversation_id,
        models.ConversationParticipant.user_id == current_user.id
    ).first()

    if not participant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not a participant in this conversation"
        )

    conversation = db.query(models.Conversation).filter(
        models.Conversation.id == conversation_id
    ).first()

    if not conversation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found"
        )

    # Update title if provided
    if data.title is not None:
        conversation.title = data.title
        conversation.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(conversation)

    return get_conversation_response(db, conversation, current_user)


@router.post("/conversations/{conversation_id}/participants", response_model=schemas.ConversationResponse)
def add_participants(
    conversation_id: int,
    data: schemas.AddParticipants,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Add participants to an existing conversation"""
    # Verify user is a participant
    participant = db.query(models.ConversationParticipant).filter(
        models.ConversationParticipant.conversation_id == conversation_id,
        models.ConversationParticipant.user_id == current_user.id
    ).first()

    if not participant:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Not a participant in this conversation"
        )

    conversation = db.query(models.Conversation).filter(
        models.Conversation.id == conversation_id
    ).first()

    if not conversation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found"
        )

    # Get existing participant IDs
    existing_ids = {p.user_id for p in conversation.participants}

    # Add new participants
    added_count = 0
    for user_id in data.user_ids:
        if user_id not in existing_ids:
            # Verify user exists and is approved
            user = db.query(models.User).filter(
                models.User.id == user_id,
                models.User.status == models.UserStatus.approved
            ).first()
            if user:
                new_participant = models.ConversationParticipant(
                    conversation_id=conversation_id,
                    user_id=user_id
                )
                db.add(new_participant)
                added_count += 1

    if added_count > 0:
        conversation.updated_at = datetime.utcnow()
        db.commit()
        db.refresh(conversation)

    return get_conversation_response(db, conversation, current_user)


@router.get("/users", response_model=List[schemas.ParticipantInfo])
def get_chat_users(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get list of users available for chat (same team members)"""
    # Get user's teams
    user_team_ids = db.query(models.TeamMember.team_id).filter(
        models.TeamMember.user_id == current_user.id
    ).all()
    team_ids = [t[0] for t in user_team_ids]

    if not team_ids:
        # If user has no teams, they can only chat with admins
        users = db.query(models.User).filter(
            models.User.status == models.UserStatus.approved,
            models.User.role == models.UserRole.admin,
            models.User.id != current_user.id
        ).all()
    else:
        # Get all users in the same teams
        team_user_ids = db.query(models.TeamMember.user_id).filter(
            models.TeamMember.team_id.in_(team_ids)
        ).all()
        user_ids = list(set([u[0] for u in team_user_ids]))

        users = db.query(models.User).filter(
            models.User.status == models.UserStatus.approved,
            models.User.id.in_(user_ids),
            models.User.id != current_user.id
        ).all()

    return [
        schemas.ParticipantInfo(
            user_id=u.id,
            name=u.name,
            role=u.role.value
        )
        for u in users
    ]
