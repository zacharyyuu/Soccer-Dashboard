from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy.orm import Session
from typing import Optional, List
import secrets
import os
import aiofiles
from pathlib import Path

from database import get_db
from auth import require_auth, require_role
import models
import schemas
import video_processing

router = APIRouter(prefix="/api", tags=["videos"])

# Temp upload directory
TEMP_UPLOAD_DIR = Path(__file__).parent / "temp_uploads"
TEMP_UPLOAD_DIR.mkdir(exist_ok=True)


def generate_share_token() -> str:
    """Generate a secure share token."""
    return secrets.token_urlsafe(32)


# ============== VIDEO ENDPOINTS ==============

@router.post("/videos/upload", response_model=schemas.MatchVideo)
async def upload_video(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    title: str = Form(...),
    match_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Upload a new video."""
    # Validate file type
    allowed_types = ["video/mp4", "video/quicktime", "video/x-msvideo", "video/webm"]
    if file.content_type not in allowed_types:
        raise HTTPException(status_code=400, detail="Invalid video format. Allowed: MP4, MOV, AVI, WebM")

    # Validate match exists if provided
    if match_id:
        match = db.query(models.Match).filter(models.Match.id == match_id).first()
        if not match:
            raise HTTPException(status_code=404, detail="Match not found")

    # Save to temp location first
    temp_path = TEMP_UPLOAD_DIR / f"{secrets.token_hex(16)}_{file.filename}"
    try:
        async with aiofiles.open(temp_path, "wb") as f:
            content = await file.read()
            await f.write(content)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save upload: {str(e)}")

    # Create database record
    video = models.MatchVideo(
        title=title,
        filename=file.filename,
        match_id=match_id,
        storage_path=str(temp_path),  # Temporary, will be updated
        uploaded_by=current_user.id
    )
    db.add(video)
    db.commit()
    db.refresh(video)

    # Process video in background
    async def process_video():
        try:
            storage_path, thumbnail_path, duration = await video_processing.process_uploaded_video(
                video.id, str(temp_path)
            )
            video.storage_path = storage_path
            video.thumbnail_path = thumbnail_path
            video.duration = duration
            db.commit()
        except Exception as e:
            print(f"Error processing video: {e}")

    background_tasks.add_task(process_video)

    return video


@router.get("/videos", response_model=List[schemas.MatchVideo])
async def list_videos(
    match_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """List all videos, optionally filtered by match."""
    query = db.query(models.MatchVideo)
    if match_id:
        query = query.filter(models.MatchVideo.match_id == match_id)
    return query.order_by(models.MatchVideo.created_at.desc()).all()


@router.get("/videos/{video_id}", response_model=schemas.MatchVideoWithMatch)
async def get_video(
    video_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get video details."""
    video = db.query(models.MatchVideo).filter(models.MatchVideo.id == video_id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")
    return video


@router.get("/videos/{video_id}/stream")
async def stream_video(
    video_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Stream video with range support."""
    video = db.query(models.MatchVideo).filter(models.MatchVideo.id == video_id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")

    if not os.path.exists(video.storage_path):
        raise HTTPException(status_code=404, detail="Video file not found")

    return FileResponse(
        video.storage_path,
        media_type="video/mp4",
        filename=video.filename
    )


@router.get("/videos/{video_id}/thumbnail")
async def get_video_thumbnail(
    video_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get video thumbnail."""
    video = db.query(models.MatchVideo).filter(models.MatchVideo.id == video_id).first()
    if not video or not video.thumbnail_path:
        raise HTTPException(status_code=404, detail="Thumbnail not found")

    if not os.path.exists(video.thumbnail_path):
        raise HTTPException(status_code=404, detail="Thumbnail file not found")

    return FileResponse(video.thumbnail_path, media_type="image/jpeg")


@router.delete("/videos/{video_id}")
async def delete_video(
    video_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Delete video and all associated clips."""
    video = db.query(models.MatchVideo).filter(models.MatchVideo.id == video_id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")

    # Delete files
    video_processing.delete_video_files(video_id)

    # Delete from database (cascades to clips)
    db.delete(video)
    db.commit()

    return {"message": "Video deleted"}


# ============== CLIP ENDPOINTS ==============

@router.post("/clips", response_model=schemas.VideoClip)
async def create_clip(
    clip_data: schemas.VideoClipCreate,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Create a new clip from a video."""
    # Validate video exists
    video = db.query(models.MatchVideo).filter(models.MatchVideo.id == clip_data.video_id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")

    # Validate timestamps
    if clip_data.start_time >= clip_data.end_time:
        raise HTTPException(status_code=400, detail="Start time must be before end time")
    if video.duration and clip_data.end_time > video.duration:
        raise HTTPException(status_code=400, detail="End time exceeds video duration")

    # Create clip record
    clip = models.VideoClip(
        video_id=clip_data.video_id,
        title=clip_data.title,
        start_time=clip_data.start_time,
        end_time=clip_data.end_time,
        event_id=clip_data.event_id,
        player_name=clip_data.player_name,
        event_type=clip_data.event_type,
        status=models.VideoStatus.pending
    )
    db.add(clip)
    db.commit()
    db.refresh(clip)

    # Process clip in background
    async def process_clip():
        try:
            clip.status = models.VideoStatus.processing
            db.commit()

            clip_path, thumbnail_path = await video_processing.process_clip(
                video.id, clip.id, video.storage_path,
                clip_data.start_time, clip_data.end_time
            )

            if clip_path:
                clip.storage_path = clip_path
                clip.thumbnail_path = thumbnail_path
                clip.status = models.VideoStatus.ready
            else:
                clip.status = models.VideoStatus.failed

            db.commit()
        except Exception as e:
            print(f"Error processing clip: {e}")
            clip.status = models.VideoStatus.failed
            db.commit()

    background_tasks.add_task(process_clip)

    return clip


@router.post("/clips/from-event", response_model=schemas.VideoClip)
async def create_clip_from_event(
    event_data: schemas.VideoClipFromEvent,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Create a clip from an existing event (uses event minute to calculate timestamps)."""
    video = db.query(models.MatchVideo).filter(models.MatchVideo.id == event_data.video_id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")

    # Convert event minute to seconds and add padding
    event_second = event_data.event_minute * 60
    start_time = max(0, event_second - event_data.padding_before)
    end_time = event_second + event_data.padding_after
    if video.duration:
        end_time = min(end_time, video.duration)

    title = event_data.title or f"{event_data.event_type} - {event_data.player_name or 'Unknown'}"

    clip_data = schemas.VideoClipCreate(
        video_id=event_data.video_id,
        title=title,
        start_time=start_time,
        end_time=end_time,
        event_id=event_data.event_id,
        player_name=event_data.player_name,
        event_type=event_data.event_type
    )

    return await create_clip(clip_data, background_tasks, db, current_user)


@router.get("/clips", response_model=List[schemas.VideoClip])
async def list_clips(
    video_id: Optional[int] = None,
    player_name: Optional[str] = None,
    event_type: Optional[str] = None,
    status: Optional[str] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """List clips with optional filters."""
    query = db.query(models.VideoClip)

    if video_id:
        query = query.filter(models.VideoClip.video_id == video_id)
    if player_name:
        query = query.filter(models.VideoClip.player_name.ilike(f"%{player_name}%"))
    if event_type:
        query = query.filter(models.VideoClip.event_type == event_type)
    if status:
        query = query.filter(models.VideoClip.status == status)

    return query.order_by(models.VideoClip.created_at.desc()).all()


@router.get("/clips/{clip_id}", response_model=schemas.VideoClipWithVideo)
async def get_clip(
    clip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get clip details."""
    clip = db.query(models.VideoClip).filter(models.VideoClip.id == clip_id).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")
    return clip


@router.get("/clips/{clip_id}/stream")
async def stream_clip(
    clip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Stream clip."""
    clip = db.query(models.VideoClip).filter(models.VideoClip.id == clip_id).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")
    if clip.status != models.VideoStatus.ready or not clip.storage_path:
        raise HTTPException(status_code=400, detail="Clip not ready")

    return FileResponse(clip.storage_path, media_type="video/mp4")


@router.get("/clips/{clip_id}/thumbnail")
async def get_clip_thumbnail(
    clip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get clip thumbnail."""
    clip = db.query(models.VideoClip).filter(models.VideoClip.id == clip_id).first()
    if not clip or not clip.thumbnail_path:
        raise HTTPException(status_code=404, detail="Thumbnail not found")

    return FileResponse(clip.thumbnail_path, media_type="image/jpeg")


@router.post("/clips/{clip_id}/share", response_model=schemas.ShareResponse)
async def share_clip(
    clip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Generate share link for clip."""
    clip = db.query(models.VideoClip).filter(models.VideoClip.id == clip_id).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")

    if not clip.share_token:
        clip.share_token = generate_share_token()
        db.commit()

    return schemas.ShareResponse(
        share_token=clip.share_token,
        share_url=f"/share/clip/{clip.share_token}"
    )


@router.delete("/clips/{clip_id}")
async def delete_clip(
    clip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Delete a clip."""
    clip = db.query(models.VideoClip).filter(models.VideoClip.id == clip_id).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")

    # Delete files
    video_processing.delete_clip_files(clip.video_id, clip_id)

    # Delete from database
    db.delete(clip)
    db.commit()

    return {"message": "Clip deleted"}


# ============== HIGHLIGHT ENDPOINTS ==============

@router.post("/highlights", response_model=schemas.Highlight)
async def create_highlight(
    highlight_data: schemas.HighlightCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Create a new highlight."""
    # Validate match/player if specified
    if highlight_data.match_id:
        match = db.query(models.Match).filter(models.Match.id == highlight_data.match_id).first()
        if not match:
            raise HTTPException(status_code=404, detail="Match not found")

    if highlight_data.player_id:
        player = db.query(models.Player).filter(models.Player.id == highlight_data.player_id).first()
        if not player:
            raise HTTPException(status_code=404, detail="Player not found")

    # Create highlight
    highlight = models.Highlight(
        title=highlight_data.title,
        highlight_type=models.HighlightType(highlight_data.highlight_type.value),
        match_id=highlight_data.match_id,
        player_id=highlight_data.player_id,
        created_by=current_user.id,
        status=models.VideoStatus.pending
    )
    db.add(highlight)
    db.commit()
    db.refresh(highlight)

    # Add initial clips if provided
    if highlight_data.clip_ids:
        for idx, clip_id in enumerate(highlight_data.clip_ids):
            clip = db.query(models.VideoClip).filter(models.VideoClip.id == clip_id).first()
            if clip:
                highlight_clip = models.HighlightClip(
                    highlight_id=highlight.id,
                    clip_id=clip_id,
                    order_index=idx
                )
                db.add(highlight_clip)
        db.commit()

    return highlight


@router.get("/highlights", response_model=List[schemas.Highlight])
async def list_highlights(
    highlight_type: Optional[str] = None,
    match_id: Optional[int] = None,
    player_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """List highlights with optional filters."""
    query = db.query(models.Highlight)

    if highlight_type:
        query = query.filter(models.Highlight.highlight_type == highlight_type)
    if match_id:
        query = query.filter(models.Highlight.match_id == match_id)
    if player_id:
        query = query.filter(models.Highlight.player_id == player_id)

    return query.order_by(models.Highlight.created_at.desc()).all()


@router.get("/highlights/{highlight_id}", response_model=schemas.HighlightWithClips)
async def get_highlight(
    highlight_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get highlight details with clips."""
    highlight = db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
    if not highlight:
        raise HTTPException(status_code=404, detail="Highlight not found")

    # Build response with clips
    clips = []
    for hc in sorted(highlight.highlight_clips, key=lambda x: x.order_index):
        clips.append(schemas.HighlightClipInfo(
            clip_id=hc.clip_id,
            order_index=hc.order_index,
            clip=hc.clip
        ))

    return schemas.HighlightWithClips(
        id=highlight.id,
        title=highlight.title,
        highlight_type=schemas.HighlightType(highlight.highlight_type.value),
        match_id=highlight.match_id,
        player_id=highlight.player_id,
        storage_path=highlight.storage_path,
        thumbnail_path=highlight.thumbnail_path,
        status=schemas.VideoStatus(highlight.status.value),
        share_token=highlight.share_token,
        created_by=highlight.created_by,
        created_at=highlight.created_at,
        clips=clips,
        match=highlight.match,
        player=highlight.player
    )


@router.post("/highlights/{highlight_id}/clips")
async def add_clips_to_highlight(
    highlight_id: int,
    data: schemas.AddClipsToHighlight,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Add clips to a highlight."""
    highlight = db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
    if not highlight:
        raise HTTPException(status_code=404, detail="Highlight not found")

    # Get current max order
    max_order = db.query(models.HighlightClip).filter(
        models.HighlightClip.highlight_id == highlight_id
    ).count()

    # Add new clips
    for idx, clip_id in enumerate(data.clip_ids):
        # Check clip exists and isn't already in highlight
        clip = db.query(models.VideoClip).filter(models.VideoClip.id == clip_id).first()
        if not clip:
            continue

        existing = db.query(models.HighlightClip).filter(
            models.HighlightClip.highlight_id == highlight_id,
            models.HighlightClip.clip_id == clip_id
        ).first()
        if existing:
            continue

        highlight_clip = models.HighlightClip(
            highlight_id=highlight_id,
            clip_id=clip_id,
            order_index=max_order + idx
        )
        db.add(highlight_clip)

    # Reset highlight status since clips changed
    highlight.status = models.VideoStatus.pending
    highlight.storage_path = None
    db.commit()

    return {"message": "Clips added"}


@router.put("/highlights/{highlight_id}/clips/reorder")
async def reorder_clips(
    highlight_id: int,
    data: schemas.ReorderClips,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Reorder clips in a highlight."""
    highlight = db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
    if not highlight:
        raise HTTPException(status_code=404, detail="Highlight not found")

    # Update order indices
    for idx, clip_id in enumerate(data.clip_order):
        highlight_clip = db.query(models.HighlightClip).filter(
            models.HighlightClip.highlight_id == highlight_id,
            models.HighlightClip.clip_id == clip_id
        ).first()
        if highlight_clip:
            highlight_clip.order_index = idx

    # Reset highlight status since order changed
    highlight.status = models.VideoStatus.pending
    highlight.storage_path = None
    db.commit()

    return {"message": "Clips reordered"}


@router.delete("/highlights/{highlight_id}/clips/{clip_id}")
async def remove_clip_from_highlight(
    highlight_id: int,
    clip_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Remove a clip from a highlight."""
    highlight_clip = db.query(models.HighlightClip).filter(
        models.HighlightClip.highlight_id == highlight_id,
        models.HighlightClip.clip_id == clip_id
    ).first()

    if not highlight_clip:
        raise HTTPException(status_code=404, detail="Clip not in highlight")

    db.delete(highlight_clip)

    # Reorder remaining clips
    remaining = db.query(models.HighlightClip).filter(
        models.HighlightClip.highlight_id == highlight_id
    ).order_by(models.HighlightClip.order_index).all()

    for idx, hc in enumerate(remaining):
        hc.order_index = idx

    # Reset highlight status
    highlight = db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
    if highlight:
        highlight.status = models.VideoStatus.pending
        highlight.storage_path = None

    db.commit()

    return {"message": "Clip removed"}


@router.post("/highlights/{highlight_id}/render")
async def render_highlight(
    highlight_id: int,
    background_tasks: BackgroundTasks,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Start rendering the highlight (combining clips)."""
    highlight = db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
    if not highlight:
        raise HTTPException(status_code=404, detail="Highlight not found")

    # Get clips in order
    highlight_clips = db.query(models.HighlightClip).filter(
        models.HighlightClip.highlight_id == highlight_id
    ).order_by(models.HighlightClip.order_index).all()

    if not highlight_clips:
        raise HTTPException(status_code=400, detail="No clips in highlight")

    # Check all clips are ready
    clip_paths = []
    for hc in highlight_clips:
        clip = db.query(models.VideoClip).filter(models.VideoClip.id == hc.clip_id).first()
        if not clip or clip.status != models.VideoStatus.ready or not clip.storage_path:
            raise HTTPException(status_code=400, detail=f"Clip {hc.clip_id} is not ready")
        clip_paths.append(clip.storage_path)

    # Process in background
    async def process_highlight():
        try:
            highlight.status = models.VideoStatus.processing
            db.commit()

            highlight_path, thumbnail_path = await video_processing.process_highlight(
                highlight.id, clip_paths
            )

            if highlight_path:
                highlight.storage_path = highlight_path
                highlight.thumbnail_path = thumbnail_path
                highlight.status = models.VideoStatus.ready
            else:
                highlight.status = models.VideoStatus.failed

            db.commit()
        except Exception as e:
            print(f"Error rendering highlight: {e}")
            highlight.status = models.VideoStatus.failed
            db.commit()

    background_tasks.add_task(process_highlight)

    return {"message": "Rendering started", "status": "processing"}


@router.get("/highlights/{highlight_id}/status")
async def get_highlight_status(
    highlight_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Get highlight processing status."""
    highlight = db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
    if not highlight:
        raise HTTPException(status_code=404, detail="Highlight not found")

    return {
        "status": highlight.status.value,
        "storage_path": highlight.storage_path,
        "thumbnail_path": highlight.thumbnail_path
    }


@router.get("/highlights/{highlight_id}/stream")
async def stream_highlight(
    highlight_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_auth)
):
    """Stream highlight."""
    highlight = db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
    if not highlight:
        raise HTTPException(status_code=404, detail="Highlight not found")
    if highlight.status != models.VideoStatus.ready or not highlight.storage_path:
        raise HTTPException(status_code=400, detail="Highlight not ready")

    return FileResponse(highlight.storage_path, media_type="video/mp4")


@router.post("/highlights/{highlight_id}/share", response_model=schemas.ShareResponse)
async def share_highlight(
    highlight_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Generate share link for highlight."""
    highlight = db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
    if not highlight:
        raise HTTPException(status_code=404, detail="Highlight not found")

    if not highlight.share_token:
        highlight.share_token = generate_share_token()
        db.commit()

    return schemas.ShareResponse(
        share_token=highlight.share_token,
        share_url=f"/share/highlight/{highlight.share_token}"
    )


@router.delete("/highlights/{highlight_id}")
async def delete_highlight(
    highlight_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Delete a highlight."""
    highlight = db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
    if not highlight:
        raise HTTPException(status_code=404, detail="Highlight not found")

    # Delete files
    video_processing.delete_highlight_files(highlight_id)

    # Delete from database (cascades to highlight_clips)
    db.delete(highlight)
    db.commit()

    return {"message": "Highlight deleted"}


# ============== PUBLIC SHARE ENDPOINTS ==============

@router.get("/share/clip/{token}")
async def get_shared_clip(
    token: str,
    db: Session = Depends(get_db)
):
    """Get shared clip (no auth required)."""
    clip = db.query(models.VideoClip).filter(models.VideoClip.share_token == token).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found or link expired")

    if clip.status != models.VideoStatus.ready:
        raise HTTPException(status_code=400, detail="Clip not ready")

    return schemas.SharedClip(
        id=clip.id,
        title=clip.title,
        player_name=clip.player_name,
        event_type=clip.event_type,
        duration=clip.end_time - clip.start_time,
        thumbnail_url=f"/api/share/clip/{token}/thumbnail" if clip.thumbnail_path else None,
        stream_url=f"/api/share/clip/{token}/stream"
    )


@router.get("/share/clip/{token}/stream")
async def stream_shared_clip(
    token: str,
    db: Session = Depends(get_db)
):
    """Stream shared clip (no auth required)."""
    clip = db.query(models.VideoClip).filter(models.VideoClip.share_token == token).first()
    if not clip or clip.status != models.VideoStatus.ready:
        raise HTTPException(status_code=404, detail="Clip not found")

    return FileResponse(clip.storage_path, media_type="video/mp4")


@router.get("/share/clip/{token}/thumbnail")
async def get_shared_clip_thumbnail(
    token: str,
    db: Session = Depends(get_db)
):
    """Get shared clip thumbnail (no auth required)."""
    clip = db.query(models.VideoClip).filter(models.VideoClip.share_token == token).first()
    if not clip or not clip.thumbnail_path:
        raise HTTPException(status_code=404, detail="Thumbnail not found")

    return FileResponse(clip.thumbnail_path, media_type="image/jpeg")


@router.get("/share/highlight/{token}")
async def get_shared_highlight(
    token: str,
    db: Session = Depends(get_db)
):
    """Get shared highlight (no auth required)."""
    highlight = db.query(models.Highlight).filter(models.Highlight.share_token == token).first()
    if not highlight:
        raise HTTPException(status_code=404, detail="Highlight not found or link expired")

    if highlight.status != models.VideoStatus.ready:
        raise HTTPException(status_code=400, detail="Highlight not ready")

    # Get duration from file if possible
    duration = None
    if highlight.storage_path:
        import asyncio
        duration = asyncio.get_event_loop().run_until_complete(
            video_processing.get_video_duration(highlight.storage_path)
        )

    return schemas.SharedHighlight(
        id=highlight.id,
        title=highlight.title,
        highlight_type=schemas.HighlightType(highlight.highlight_type.value),
        duration=duration,
        thumbnail_url=f"/api/share/highlight/{token}/thumbnail" if highlight.thumbnail_path else None,
        stream_url=f"/api/share/highlight/{token}/stream"
    )


@router.get("/share/highlight/{token}/stream")
async def stream_shared_highlight(
    token: str,
    db: Session = Depends(get_db)
):
    """Stream shared highlight (no auth required)."""
    highlight = db.query(models.Highlight).filter(models.Highlight.share_token == token).first()
    if not highlight or highlight.status != models.VideoStatus.ready:
        raise HTTPException(status_code=404, detail="Highlight not found")

    return FileResponse(highlight.storage_path, media_type="video/mp4")


@router.get("/share/highlight/{token}/thumbnail")
async def get_shared_highlight_thumbnail(
    token: str,
    db: Session = Depends(get_db)
):
    """Get shared highlight thumbnail (no auth required)."""
    highlight = db.query(models.Highlight).filter(models.Highlight.share_token == token).first()
    if not highlight or not highlight.thumbnail_path:
        raise HTTPException(status_code=404, detail="Thumbnail not found")

    return FileResponse(highlight.thumbnail_path, media_type="image/jpeg")
