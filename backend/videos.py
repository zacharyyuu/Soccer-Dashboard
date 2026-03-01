from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks, Request
from fastapi.responses import FileResponse, StreamingResponse, Response, JSONResponse
from sqlalchemy.orm import Session
from typing import Optional, List
import secrets
import json
import os
import aiofiles
from pathlib import Path
import mimetypes
import logging

logger = logging.getLogger(__name__)

from database import get_db, SessionLocal
from auth import require_auth, require_role, verify_firebase_token
import models
import schemas
import video_processing

router = APIRouter(prefix="/api", tags=["videos"])

# Temp upload directory
TEMP_UPLOAD_DIR = Path(__file__).parent / "temp_uploads"
TEMP_UPLOAD_DIR.mkdir(exist_ok=True)

# Chunked upload directory
CHUNKS_DIR = TEMP_UPLOAD_DIR / "chunks"
CHUNKS_DIR.mkdir(exist_ok=True)


def generate_share_token() -> str:
    """Generate a secure share token."""
    return secrets.token_urlsafe(32)


def get_range_header(range_header: str, file_size: int):
    """Parse Range header and return start, end bytes."""
    if not range_header:
        return 0, file_size - 1

    range_spec = range_header.replace("bytes=", "")
    parts = range_spec.split("-")

    start = int(parts[0]) if parts[0] else 0
    end = int(parts[1]) if parts[1] else file_size - 1

    # Ensure valid range
    start = max(0, min(start, file_size - 1))
    end = max(start, min(end, file_size - 1))

    return start, end


async def stream_file_range(file_path: str, start: int, end: int, chunk_size: int = 1024 * 1024):
    """Stream file bytes from start to end position."""
    async with aiofiles.open(file_path, "rb") as f:
        await f.seek(start)
        remaining = end - start + 1
        while remaining > 0:
            read_size = min(chunk_size, remaining)
            data = await f.read(read_size)
            if not data:
                break
            remaining -= len(data)
            yield data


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

    # Process video in background (use own session)
    video_id = video.id
    temp_path_str = str(temp_path)

    async def process_video():
        bg_db = SessionLocal()
        try:
            storage_path, thumbnail_path, duration = await video_processing.process_uploaded_video(
                video_id, temp_path_str
            )
            bg_video = bg_db.query(models.MatchVideo).filter(models.MatchVideo.id == video_id).first()
            if bg_video:
                bg_video.storage_path = storage_path
                bg_video.thumbnail_path = thumbnail_path
                bg_video.duration = duration
                bg_db.commit()
        except Exception as e:
            print(f"Error processing video: {e}")
        finally:
            bg_db.close()

    background_tasks.add_task(process_video)

    return video


# ============== CHUNKED UPLOAD ENDPOINTS ==============

@router.post("/videos/upload/init")
async def init_chunked_upload(
    filename: str = Form(...),
    filesize: int = Form(...),
    total_chunks: int = Form(...),
    title: str = Form(...),
    match_id: Optional[int] = Form(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Initialize a chunked upload session."""
    # Generate unique upload ID
    upload_id = secrets.token_hex(16)

    # Create directory for this upload's chunks
    upload_dir = CHUNKS_DIR / upload_id
    upload_dir.mkdir(exist_ok=True)

    # Store upload metadata
    metadata = {
        "upload_id": upload_id,
        "filename": filename,
        "filesize": filesize,
        "total_chunks": total_chunks,
        "title": title,
        "match_id": match_id,
        "user_id": current_user.id,
        "chunks_received": 0,
    }

    # Save metadata
    import json
    with open(upload_dir / "metadata.json", "w") as f:
        json.dump(metadata, f)

    return {"upload_id": upload_id, "message": "Upload initialized"}


@router.post("/videos/upload/chunk")
async def upload_chunk(
    upload_id: str = Form(...),
    chunk_index: int = Form(...),
    chunk: UploadFile = File(...),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Upload a single chunk of the video file."""
    import json

    upload_dir = CHUNKS_DIR / upload_id
    if not upload_dir.exists():
        raise HTTPException(status_code=404, detail="Upload session not found")

    # Read metadata
    metadata_path = upload_dir / "metadata.json"
    with open(metadata_path, "r") as f:
        metadata = json.load(f)

    # Save chunk
    chunk_path = upload_dir / f"chunk_{chunk_index:05d}"
    try:
        async with aiofiles.open(chunk_path, "wb") as f:
            content = await chunk.read()
            await f.write(content)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save chunk: {str(e)}")

    # Update metadata
    metadata["chunks_received"] = len(list(upload_dir.glob("chunk_*")))
    with open(metadata_path, "w") as f:
        json.dump(metadata, f)

    return {
        "message": f"Chunk {chunk_index + 1}/{metadata['total_chunks']} received",
        "chunks_received": metadata["chunks_received"],
        "total_chunks": metadata["total_chunks"]
    }


@router.post("/videos/upload/complete", response_model=schemas.MatchVideo)
async def complete_chunked_upload(
    upload_id: str = Form(...),
    background_tasks: BackgroundTasks = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Complete the chunked upload by assembling all chunks."""
    import json

    upload_dir = CHUNKS_DIR / upload_id
    if not upload_dir.exists():
        raise HTTPException(status_code=404, detail="Upload session not found")

    # Read metadata
    metadata_path = upload_dir / "metadata.json"
    with open(metadata_path, "r") as f:
        metadata = json.load(f)

    # Verify all chunks received
    chunk_files = sorted(upload_dir.glob("chunk_*"))
    if len(chunk_files) != metadata["total_chunks"]:
        raise HTTPException(
            status_code=400,
            detail=f"Missing chunks: received {len(chunk_files)}/{metadata['total_chunks']}"
        )

    # Assemble chunks into final file
    final_path = TEMP_UPLOAD_DIR / f"{upload_id}_{metadata['filename']}"
    try:
        with open(final_path, "wb") as outfile:
            for chunk_file in chunk_files:
                with open(chunk_file, "rb") as infile:
                    outfile.write(infile.read())
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to assemble file: {str(e)}")

    # Clean up chunks
    import shutil
    shutil.rmtree(upload_dir)

    # Create database record
    video = models.MatchVideo(
        title=metadata["title"],
        filename=metadata["filename"],
        match_id=metadata["match_id"],
        storage_path=str(final_path),
        uploaded_by=metadata["user_id"]
    )
    db.add(video)
    db.commit()
    db.refresh(video)

    # Process video in background
    video_id = video.id
    final_path_str = str(final_path)

    async def process_video():
        bg_db = SessionLocal()
        try:
            storage_path, thumbnail_path, duration = await video_processing.process_uploaded_video(
                video_id, final_path_str
            )
            bg_video = bg_db.query(models.MatchVideo).filter(models.MatchVideo.id == video_id).first()
            if bg_video:
                bg_video.storage_path = storage_path
                bg_video.thumbnail_path = thumbnail_path
                bg_video.duration = duration
                bg_db.commit()
        except Exception as e:
            print(f"Error processing video: {e}")
        finally:
            bg_db.close()

    if background_tasks:
        background_tasks.add_task(process_video)

    return video


@router.delete("/videos/upload/{upload_id}")
async def cancel_chunked_upload(
    upload_id: str,
    current_user: models.User = Depends(require_role(["admin", "coach"]))
):
    """Cancel and clean up a chunked upload session."""
    import shutil

    upload_dir = CHUNKS_DIR / upload_id
    if upload_dir.exists():
        shutil.rmtree(upload_dir)

    return {"message": "Upload cancelled"}


# ============== FIREBASE VIDEO UPLOAD (compress → Firebase Storage) ==============

def _verify_firebase_request(request: Request) -> str:
    """Extract and verify auth token from request (Firebase or legacy). Returns user identifier."""
    auth_header = request.headers.get("authorization", "")
    if not auth_header.startswith("Bearer "):
        logger.warning("_verify_firebase_request: no Bearer token in header")
        raise HTTPException(status_code=401, detail="Missing auth token")
    token = auth_header[7:]
    logger.info("_verify_firebase_request: token length=%d, starts=%s", len(token), token[:20])

    # Try Firebase ID token first
    claims = verify_firebase_token(token)
    if claims:
        uid = claims.get("uid", claims.get("user_id", "unknown"))
        logger.info("_verify_firebase_request: Firebase token verified, uid=%s", uid)
        return uid

    # Fall back to legacy token
    from auth import active_tokens
    logger.info("_verify_firebase_request: Firebase verify failed, trying legacy. active_tokens=%d", len(active_tokens))
    user_id = active_tokens.get(token)
    if user_id:
        logger.info("_verify_firebase_request: legacy token matched user_id=%s", user_id)
        return str(user_id)

    logger.warning("_verify_firebase_request: all verification failed")
    raise HTTPException(status_code=401, detail="Invalid or expired token")


@router.post("/videos/firebase/upload/init")
async def firebase_init_upload(request: Request):
    """Initialize a chunked upload for Firebase-backed video storage."""
    user_uid = _verify_firebase_request(request)

    body = await request.json()
    filename = body.get("filename", "video.mp4")
    file_size = body.get("file_size", 0)
    match_id = body.get("match_id", "")
    title = body.get("title", filename)
    quality = body.get("quality", "medium")
    total_chunks = body.get("total_chunks", 1)

    upload_id = secrets.token_hex(16)
    upload_dir = CHUNKS_DIR / upload_id
    upload_dir.mkdir(exist_ok=True)

    metadata = {
        "upload_id": upload_id,
        "filename": filename,
        "file_size": file_size,
        "total_chunks": total_chunks,
        "title": title,
        "match_id": match_id,
        "quality": quality,
        "user_uid": user_uid,
        "chunks_received": 0,
    }

    with open(upload_dir / "metadata.json", "w") as f:
        json.dump(metadata, f)

    return {"upload_id": upload_id, "message": "Upload initialized"}


@router.post("/videos/firebase/upload/chunk")
async def firebase_upload_chunk(
    request: Request,
    upload_id: str = Form(...),
    chunk_index: int = Form(...),
    chunk: UploadFile = File(...),
):
    """Upload a single chunk (no auth check on individual chunks for speed)."""
    upload_dir = CHUNKS_DIR / upload_id
    if not upload_dir.exists():
        raise HTTPException(status_code=404, detail="Upload session not found")

    chunk_path = upload_dir / f"chunk_{chunk_index:05d}"
    try:
        async with aiofiles.open(chunk_path, "wb") as f:
            content = await chunk.read()
            await f.write(content)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to save chunk: {str(e)}")

    # Update metadata
    metadata_path = upload_dir / "metadata.json"
    with open(metadata_path, "r") as f:
        metadata = json.load(f)
    metadata["chunks_received"] = len(list(upload_dir.glob("chunk_*")))
    with open(metadata_path, "w") as f:
        json.dump(metadata, f)

    return {
        "message": f"Chunk {chunk_index + 1}/{metadata['total_chunks']} received",
        "chunks_received": metadata["chunks_received"],
        "total_chunks": metadata["total_chunks"],
    }


@router.post("/videos/firebase/upload/complete")
async def firebase_complete_upload(request: Request):
    """Assemble chunks, compress with FFmpeg, upload to Firebase Storage, create Firestore doc."""
    user_uid = _verify_firebase_request(request)

    body = await request.json()
    upload_id = body.get("upload_id", "")

    upload_dir = CHUNKS_DIR / upload_id
    if not upload_dir.exists():
        raise HTTPException(status_code=404, detail="Upload session not found")

    # Read metadata
    with open(upload_dir / "metadata.json", "r") as f:
        metadata = json.load(f)

    # Verify all chunks
    chunk_files = sorted(upload_dir.glob("chunk_*"))
    if len(chunk_files) != metadata["total_chunks"]:
        raise HTTPException(
            status_code=400,
            detail=f"Missing chunks: received {len(chunk_files)}/{metadata['total_chunks']}",
        )

    # Assemble chunks
    assembled_path = TEMP_UPLOAD_DIR / f"{upload_id}_assembled{Path(metadata['filename']).suffix}"
    try:
        with open(assembled_path, "wb") as outfile:
            for chunk_file in chunk_files:
                with open(chunk_file, "rb") as infile:
                    outfile.write(infile.read())
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to assemble file: {str(e)}")

    # Clean up chunks dir
    import shutil
    shutil.rmtree(upload_dir)

    match_id = metadata.get("match_id", "")
    quality = metadata.get("quality", "medium")
    title = metadata.get("title", metadata["filename"])

    # Compress
    compressed_path = TEMP_UPLOAD_DIR / f"{upload_id}_compressed.mp4"
    compression_info = {}
    try:
        compression_info = await video_processing.compress_video(
            str(assembled_path), str(compressed_path), quality
        )
    except Exception as e:
        # Compression failed — fall back to original file
        compressed_path = assembled_path
        compression_info = {"error": str(e), "compression_ratio": 0}

    # Get duration
    duration = await video_processing.get_video_duration(str(compressed_path))

    # Generate thumbnail
    thumbnail_local = TEMP_UPLOAD_DIR / f"{upload_id}_thumb.jpg"
    thumb_timestamp = min(1.0, (duration or 10) / 10)
    thumb_ok = await video_processing.generate_thumbnail(
        str(compressed_path), str(thumbnail_local), thumb_timestamp
    )

    # Upload to Firebase Storage
    import firebase_storage as fb_storage

    storage_video_path = f"videos/{match_id or 'unlinked'}/{upload_id}/{metadata['filename'].rsplit('.', 1)[0]}.mp4"
    fb_storage.upload_to_storage(str(compressed_path), storage_video_path, "video/mp4")

    storage_thumb_path = None
    if thumb_ok and thumbnail_local.exists():
        storage_thumb_path = f"videos/{match_id or 'unlinked'}/{upload_id}/thumbnail.jpg"
        fb_storage.upload_to_storage(str(thumbnail_local), storage_thumb_path, "image/jpeg")

    # Create Firestore document
    video_doc = fb_storage.create_video_document(
        match_id=match_id,
        title=title,
        filename=metadata["filename"],
        storage_path=storage_video_path,
        duration=duration,
        thumbnail_path=storage_thumb_path,
        uploaded_by=user_uid,
    )

    # Clean up temp files
    for p in [assembled_path, compressed_path, thumbnail_local]:
        try:
            if p.exists():
                p.unlink()
        except Exception:
            pass

    return JSONResponse(content={
        **video_doc,
        "compression": compression_info,
    })


@router.delete("/videos/firebase/upload/{upload_id}")
async def firebase_cancel_upload(upload_id: str, request: Request):
    """Cancel a Firebase-backed chunked upload."""
    import shutil
    upload_dir = CHUNKS_DIR / upload_id
    if upload_dir.exists():
        shutil.rmtree(upload_dir)
    # Also clean up any assembled/compressed temp files
    for suffix in ["_assembled.*", "_compressed.mp4", "_thumb.jpg"]:
        for p in TEMP_UPLOAD_DIR.glob(f"{upload_id}{suffix}"):
            p.unlink(missing_ok=True)
    return {"message": "Upload cancelled"}


# ============== YOUTUBE DOWNLOAD + COMPRESS (no Firebase credentials needed) ==============

# Persistent directory for downloaded+compressed YouTube videos
PROCESSED_VIDEOS_DIR = Path(__file__).parent / "processed_videos"
PROCESSED_VIDEOS_DIR.mkdir(exist_ok=True)

# Track temp files (for clip extraction results)
_temp_downloads: dict[str, Path] = {}

@router.post("/videos/firebase/youtube-download")
async def firebase_youtube_download(request: Request):
    """Download a YouTube video via yt-dlp, compress, and store permanently on backend.

    Returns a stream URL so the frontend doesn't need to upload to Firebase Storage.
    """
    user_uid = _verify_firebase_request(request)

    body = await request.json()
    youtube_url = body.get("youtube_url", "")
    quality = body.get("quality", "medium")
    video_doc_id = body.get("video_doc_id", "")

    if not youtube_url:
        raise HTTPException(status_code=400, detail="youtube_url is required")
    if not video_doc_id:
        raise HTTPException(status_code=400, detail="video_doc_id is required")

    try:
        import yt_dlp  # noqa: F401
    except ImportError:
        raise HTTPException(
            status_code=500,
            detail="yt-dlp is not installed on the server. Run: pip install yt-dlp",
        )

    import youtube_download

    download_dir = TEMP_UPLOAD_DIR / f"yt_{secrets.token_hex(8)}"
    try:
        # 1. Download via yt-dlp
        logger.info("Downloading YouTube video: %s (quality=%s)", youtube_url, quality)
        downloaded_path, raw_duration = await youtube_download.download_youtube_video(
            youtube_url, download_dir, quality
        )

        # 2. Compress to permanent location
        final_path = PROCESSED_VIDEOS_DIR / f"{video_doc_id}.mp4"
        compression_info: dict = {}
        try:
            compression_info = await video_processing.compress_video(
                downloaded_path, str(final_path), quality
            )
        except Exception as e:
            # Compression failed — move raw file instead
            import shutil
            shutil.move(downloaded_path, str(final_path))
            compression_info = {"error": str(e), "compression_ratio": 0}

        # 3. Duration
        duration = raw_duration or await video_processing.get_video_duration(str(final_path))

        # Clean up the download dir
        import shutil
        if download_dir.exists():
            shutil.rmtree(download_dir, ignore_errors=True)

        file_size = final_path.stat().st_size
        logger.info("YouTube video processed: %s (size=%d, duration=%s)", final_path, file_size, duration)

        return JSONResponse(content={
            "video_doc_id": video_doc_id,
            "duration": duration,
            "compression": compression_info,
            "file_size": file_size,
            "stream_url": f"/api/videos/firebase/stream/{video_doc_id}",
        })

    except Exception as e:
        # Clean up on error
        import shutil
        if download_dir.exists():
            shutil.rmtree(download_dir, ignore_errors=True)
        final_path = PROCESSED_VIDEOS_DIR / f"{video_doc_id}.mp4"
        if final_path.exists():
            final_path.unlink(missing_ok=True)
        logger.error("YouTube download failed: %s", e)
        raise HTTPException(status_code=500, detail=str(e))


@router.get("/videos/firebase/stream/{video_doc_id}")
async def stream_processed_video(video_doc_id: str, request: Request):
    """Stream a processed YouTube video stored on the backend."""
    # No auth check — stream URLs are meant to be usable directly (e.g. in <video src>)
    file_path = PROCESSED_VIDEOS_DIR / f"{video_doc_id}.mp4"
    if not file_path.exists():
        raise HTTPException(status_code=404, detail="Video file not found")

    file_size = file_path.stat().st_size
    range_header = request.headers.get("range")

    if not range_header:
        return FileResponse(
            str(file_path),
            media_type="video/mp4",
            filename="video.mp4",
            headers={"Accept-Ranges": "bytes", "Content-Length": str(file_size)},
        )

    # Handle range request for seeking
    start, end = get_range_header(range_header, file_size)
    content_length = end - start + 1

    headers = {
        "Content-Range": f"bytes {start}-{end}/{file_size}",
        "Accept-Ranges": "bytes",
        "Content-Length": str(content_length),
        "Content-Type": "video/mp4",
    }

    return StreamingResponse(
        stream_file_range(str(file_path), start, end),
        status_code=206,
        headers=headers,
        media_type="video/mp4",
    )


@router.get("/videos/firebase/temp-download/{temp_id}")
async def download_temp_file(temp_id: str, request: Request):
    """Serve a temp file (e.g. extracted clip) for frontend upload to Firebase Storage."""
    _verify_firebase_request(request)

    file_path = _temp_downloads.get(temp_id)
    if not file_path or not file_path.exists():
        raise HTTPException(status_code=404, detail="Temp file not found or expired")

    return FileResponse(
        str(file_path),
        media_type="video/mp4",
        filename="clip.mp4",
    )


@router.delete("/videos/firebase/temp-download/{temp_id}")
async def cleanup_temp_file(temp_id: str, request: Request):
    """Clean up a temp file after the frontend finishes uploading."""
    _verify_firebase_request(request)

    file_path = _temp_downloads.pop(temp_id, None)
    if file_path and file_path.exists():
        try:
            file_path.unlink()
        except Exception:
            pass
    return {"message": "Cleaned up"}


# ============== CLIP EXTRACTION (no Firebase credentials needed) ==============

@router.post("/videos/firebase/extract-clip")
async def firebase_extract_clip(request: Request):
    """Extract a clip from a video via FFmpeg.

    Expects JSON body:
      - video_doc_id: Firestore video doc ID (checks local processed_videos first)
      - source_url: Fallback download URL (Firebase Storage) if no local file
      - start_time: float seconds
      - end_time: float seconds
    """
    user_uid = _verify_firebase_request(request)

    body = await request.json()
    video_doc_id = body.get("video_doc_id", "")
    source_url = body.get("source_url", "")
    start_time = body.get("start_time", 0)
    end_time = body.get("end_time", 0)

    if end_time <= start_time:
        raise HTTPException(status_code=400, detail="end_time must be greater than start_time")

    # Try local processed file first (YouTube-downloaded videos)
    local_source = PROCESSED_VIDEOS_DIR / f"{video_doc_id}.mp4"
    source_local: Path | None = None
    clip_local: Path | None = None

    try:
        if local_source.exists():
            # Use local file directly — no download needed
            logger.info("Using local processed video: %s", local_source)
            source_path = str(local_source)
        elif source_url:
            # Download from Firebase Storage URL
            import httpx
            source_local = TEMP_UPLOAD_DIR / f"clip_src_{secrets.token_hex(8)}.mp4"
            logger.info("Downloading source video from URL for clip extraction...")
            async with httpx.AsyncClient(timeout=120) as client:
                resp = await client.get(source_url)
                resp.raise_for_status()
                source_local.write_bytes(resp.content)
            source_path = str(source_local)
        else:
            raise HTTPException(status_code=400, detail="video_doc_id or source_url required")

        # Extract clip via FFmpeg
        clip_local = TEMP_UPLOAD_DIR / f"clip_{secrets.token_hex(8)}.mp4"
        success = await video_processing.extract_clip(
            source_path, str(clip_local), start_time, end_time
        )
        if not success:
            raise RuntimeError("FFmpeg clip extraction failed")

        # Store temp file reference for download
        temp_id = secrets.token_hex(16)
        _temp_downloads[temp_id] = clip_local

        # Clean up downloaded source (not local processed video)
        if source_local is not None:
            source_local.unlink(missing_ok=True)
            source_local = None

        return JSONResponse(content={
            "temp_id": temp_id,
            "file_size": clip_local.stat().st_size,
        })

    except HTTPException:
        raise
    except Exception as e:
        logger.error("Clip extraction failed: %s", e)
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        if source_local is not None:
            try:
                source_local.unlink(missing_ok=True)
            except Exception:
                pass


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
    request: Request,
    db: Session = Depends(get_db)
):
    """Stream video with range request support for large files."""
    video = db.query(models.MatchVideo).filter(models.MatchVideo.id == video_id).first()
    if not video:
        raise HTTPException(status_code=404, detail="Video not found")

    if not os.path.exists(video.storage_path):
        raise HTTPException(status_code=404, detail="Video file not found")

    file_path = video.storage_path
    file_size = os.path.getsize(file_path)
    range_header = request.headers.get("range")

    # If no range header, return full file for small files or first chunk for large
    if not range_header:
        # For files under 10MB, just return the whole file
        if file_size < 10 * 1024 * 1024:
            return FileResponse(file_path, media_type="video/mp4", filename=video.filename)
        # For larger files, return with accept-ranges header
        return FileResponse(
            file_path,
            media_type="video/mp4",
            filename=video.filename,
            headers={"Accept-Ranges": "bytes", "Content-Length": str(file_size)}
        )

    # Handle range request
    start, end = get_range_header(range_header, file_size)
    content_length = end - start + 1

    headers = {
        "Content-Range": f"bytes {start}-{end}/{file_size}",
        "Accept-Ranges": "bytes",
        "Content-Length": str(content_length),
        "Content-Type": "video/mp4",
    }

    return StreamingResponse(
        stream_file_range(file_path, start, end),
        status_code=206,
        headers=headers,
        media_type="video/mp4"
    )


@router.get("/videos/{video_id}/thumbnail")
async def get_video_thumbnail(
    video_id: int,
    db: Session = Depends(get_db)
):
    """Get video thumbnail (no auth required for HTML img element compatibility)."""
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

    # Process clip in background (use own session)
    clip_id = clip.id
    video_id = video.id
    video_storage_path = video.storage_path
    start_time = clip_data.start_time
    end_time = clip_data.end_time

    async def process_clip_task():
        bg_db = SessionLocal()
        try:
            bg_clip = bg_db.query(models.VideoClip).filter(models.VideoClip.id == clip_id).first()
            if not bg_clip:
                return

            bg_clip.status = models.VideoStatus.processing
            bg_db.commit()

            clip_path, thumbnail_path = await video_processing.process_clip(
                video_id, clip_id, video_storage_path,
                start_time, end_time
            )

            if clip_path:
                bg_clip.storage_path = clip_path
                bg_clip.thumbnail_path = thumbnail_path
                bg_clip.status = models.VideoStatus.ready
            else:
                bg_clip.status = models.VideoStatus.failed

            bg_db.commit()
        except Exception as e:
            print(f"Error processing clip: {e}")
            bg_clip = bg_db.query(models.VideoClip).filter(models.VideoClip.id == clip_id).first()
            if bg_clip:
                bg_clip.status = models.VideoStatus.failed
                bg_db.commit()
        finally:
            bg_db.close()

    background_tasks.add_task(process_clip_task)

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
    request: Request,
    db: Session = Depends(get_db)
):
    """Stream clip with range request support."""
    clip = db.query(models.VideoClip).filter(models.VideoClip.id == clip_id).first()
    if not clip:
        raise HTTPException(status_code=404, detail="Clip not found")
    if clip.status != models.VideoStatus.ready or not clip.storage_path:
        raise HTTPException(status_code=400, detail="Clip not ready")

    file_path = clip.storage_path
    file_size = os.path.getsize(file_path)
    range_header = request.headers.get("range")

    if not range_header:
        return FileResponse(
            file_path,
            media_type="video/mp4",
            headers={"Accept-Ranges": "bytes", "Content-Length": str(file_size)}
        )

    start, end = get_range_header(range_header, file_size)
    content_length = end - start + 1

    headers = {
        "Content-Range": f"bytes {start}-{end}/{file_size}",
        "Accept-Ranges": "bytes",
        "Content-Length": str(content_length),
        "Content-Type": "video/mp4",
    }

    return StreamingResponse(
        stream_file_range(file_path, start, end),
        status_code=206,
        headers=headers,
        media_type="video/mp4"
    )


@router.get("/clips/{clip_id}/thumbnail")
async def get_clip_thumbnail(
    clip_id: int,
    db: Session = Depends(get_db)
):
    """Get clip thumbnail (no auth required for HTML img element compatibility)."""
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

    # Process in background (use own session)
    highlight_id = highlight.id
    clip_paths_copy = clip_paths.copy()

    async def process_highlight_task():
        bg_db = SessionLocal()
        try:
            bg_highlight = bg_db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
            if not bg_highlight:
                return

            bg_highlight.status = models.VideoStatus.processing
            bg_db.commit()

            highlight_path, thumbnail_path = await video_processing.process_highlight(
                highlight_id, clip_paths_copy
            )

            if highlight_path:
                bg_highlight.storage_path = highlight_path
                bg_highlight.thumbnail_path = thumbnail_path
                bg_highlight.status = models.VideoStatus.ready
            else:
                bg_highlight.status = models.VideoStatus.failed

            bg_db.commit()
        except Exception as e:
            print(f"Error rendering highlight: {e}")
            bg_highlight = bg_db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
            if bg_highlight:
                bg_highlight.status = models.VideoStatus.failed
                bg_db.commit()
        finally:
            bg_db.close()

    background_tasks.add_task(process_highlight_task)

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
    request: Request,
    db: Session = Depends(get_db)
):
    """Stream highlight with range request support."""
    highlight = db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
    if not highlight:
        raise HTTPException(status_code=404, detail="Highlight not found")
    if highlight.status != models.VideoStatus.ready or not highlight.storage_path:
        raise HTTPException(status_code=400, detail="Highlight not ready")

    file_path = highlight.storage_path
    file_size = os.path.getsize(file_path)
    range_header = request.headers.get("range")

    if not range_header:
        return FileResponse(
            file_path,
            media_type="video/mp4",
            headers={"Accept-Ranges": "bytes", "Content-Length": str(file_size)}
        )

    start, end = get_range_header(range_header, file_size)
    content_length = end - start + 1

    headers = {
        "Content-Range": f"bytes {start}-{end}/{file_size}",
        "Accept-Ranges": "bytes",
        "Content-Length": str(content_length),
        "Content-Type": "video/mp4",
    }

    return StreamingResponse(
        stream_file_range(file_path, start, end),
        status_code=206,
        headers=headers,
        media_type="video/mp4"
    )


@router.get("/highlights/{highlight_id}/thumbnail")
async def get_highlight_thumbnail(
    highlight_id: int,
    db: Session = Depends(get_db)
):
    """Get highlight thumbnail (no auth required for HTML img element compatibility)."""
    highlight = db.query(models.Highlight).filter(models.Highlight.id == highlight_id).first()
    if not highlight or not highlight.thumbnail_path:
        raise HTTPException(status_code=404, detail="Thumbnail not found")

    if not os.path.exists(highlight.thumbnail_path):
        raise HTTPException(status_code=404, detail="Thumbnail file not found")

    return FileResponse(highlight.thumbnail_path, media_type="image/jpeg")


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
