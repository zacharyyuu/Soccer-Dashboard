import asyncio
import os
import subprocess
import logging
from pathlib import Path
from typing import Optional, List, Tuple

logger = logging.getLogger(__name__)

# Base media directory
MEDIA_DIR = Path(__file__).parent / "media"
VIDEOS_DIR = MEDIA_DIR / "videos"
HIGHLIGHTS_DIR = MEDIA_DIR / "highlights"


def ensure_directories():
    """Create media directories if they don't exist."""
    MEDIA_DIR.mkdir(exist_ok=True)
    VIDEOS_DIR.mkdir(exist_ok=True)
    HIGHLIGHTS_DIR.mkdir(exist_ok=True)


def get_video_dir(video_id: int) -> Path:
    """Get directory for a specific video."""
    video_dir = VIDEOS_DIR / str(video_id)
    video_dir.mkdir(parents=True, exist_ok=True)
    return video_dir


def get_clips_dir(video_id: int) -> Path:
    """Get clips directory for a specific video."""
    clips_dir = get_video_dir(video_id) / "clips"
    clips_dir.mkdir(parents=True, exist_ok=True)
    return clips_dir


def get_highlight_dir(highlight_id: int) -> Path:
    """Get directory for a specific highlight."""
    highlight_dir = HIGHLIGHTS_DIR / str(highlight_id)
    highlight_dir.mkdir(parents=True, exist_ok=True)
    return highlight_dir


async def run_ffmpeg(args: List[str]) -> Tuple[bool, str]:
    """Run FFmpeg command asynchronously."""
    try:
        cmd = ["ffmpeg", "-y"] + args  # -y to overwrite output files
        process = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
        stdout, stderr = await process.communicate()

        if process.returncode != 0:
            error_msg = stderr.decode() if stderr else "Unknown error"
            logger.error(f"FFmpeg error: {error_msg}")
            return False, error_msg

        return True, ""
    except FileNotFoundError:
        error_msg = "FFmpeg not found. Please install FFmpeg."
        logger.error(error_msg)
        return False, error_msg
    except Exception as e:
        logger.error(f"FFmpeg exception: {e}")
        return False, str(e)


async def get_video_duration(video_path: str) -> Optional[float]:
    """Get video duration in seconds using FFprobe."""
    try:
        cmd = [
            "ffprobe",
            "-v", "error",
            "-show_entries", "format=duration",
            "-of", "default=noprint_wrappers=1:nokey=1",
            video_path
        ]
        process = await asyncio.create_subprocess_exec(
            *cmd,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE
        )
        stdout, stderr = await process.communicate()

        if process.returncode == 0 and stdout:
            return float(stdout.decode().strip())
        return None
    except Exception as e:
        logger.error(f"Error getting video duration: {e}")
        return None


async def generate_thumbnail(
    video_path: str,
    output_path: str,
    timestamp: float = 1.0,
    width: int = 320
) -> bool:
    """Generate thumbnail from video at specified timestamp."""
    args = [
        "-ss", str(timestamp),
        "-i", video_path,
        "-vframes", "1",
        "-vf", f"scale={width}:-1",
        output_path
    ]
    success, _ = await run_ffmpeg(args)
    return success


async def extract_clip(
    video_path: str,
    output_path: str,
    start_time: float,
    end_time: float,
    reencode: bool = False
) -> bool:
    """
    Extract clip from video between start_time and end_time.

    Args:
        video_path: Path to source video
        output_path: Path for output clip
        start_time: Start time in seconds
        end_time: End time in seconds
        reencode: If True, re-encode the video (slower but more precise)
    """
    duration = end_time - start_time

    if reencode:
        # Re-encode for precise cuts (slower)
        args = [
            "-ss", str(start_time),
            "-i", video_path,
            "-t", str(duration),
            "-c:v", "libx264",
            "-c:a", "aac",
            "-preset", "fast",
            output_path
        ]
    else:
        # Stream copy for fast extraction (may have slight imprecision at keyframes)
        args = [
            "-ss", str(start_time),
            "-i", video_path,
            "-t", str(duration),
            "-c", "copy",
            "-avoid_negative_ts", "make_zero",
            output_path
        ]

    success, _ = await run_ffmpeg(args)
    return success


async def combine_clips(
    clip_paths: List[str],
    output_path: str,
    transition: bool = False
) -> bool:
    """
    Combine multiple clips into a single video.

    Args:
        clip_paths: List of paths to clips in order
        output_path: Path for combined output
        transition: If True, add simple crossfade transitions
    """
    if not clip_paths:
        return False

    # Create temporary file list for concat
    output_dir = Path(output_path).parent
    concat_file = output_dir / "concat_list.txt"

    try:
        # Write concat file
        with open(concat_file, "w") as f:
            for clip_path in clip_paths:
                # Escape single quotes in path
                escaped_path = clip_path.replace("'", "'\\''")
                f.write(f"file '{escaped_path}'\n")

        if transition:
            # With transitions - requires re-encoding
            # This is more complex, for now use simple concat
            pass

        # Simple concatenation (fast, no re-encoding)
        args = [
            "-f", "concat",
            "-safe", "0",
            "-i", str(concat_file),
            "-c", "copy",
            output_path
        ]

        success, error = await run_ffmpeg(args)

        if not success:
            # Try with re-encoding if concat fails (different codecs)
            args = [
                "-f", "concat",
                "-safe", "0",
                "-i", str(concat_file),
                "-c:v", "libx264",
                "-c:a", "aac",
                "-preset", "fast",
                output_path
            ]
            success, _ = await run_ffmpeg(args)

        return success
    finally:
        # Clean up concat file
        if concat_file.exists():
            concat_file.unlink()


async def compress_video(
    input_path: str,
    output_path: str,
    quality: str = 'medium',
) -> dict:
    """
    Compress video using FFmpeg with CRF-based quality presets.

    Args:
        input_path: Path to source video
        output_path: Path for compressed output
        quality: 'high' (1080p), 'medium' (720p), or 'low' (480p)

    Returns:
        Dict with original_size, compressed_size, compression_ratio
    """
    presets = {
        'high':   {'crf': '23', 'preset': 'medium', 'scale': 1080},
        'medium': {'crf': '28', 'preset': 'fast',   'scale': 720},
        'low':    {'crf': '33', 'preset': 'veryfast', 'scale': 480},
    }
    p = presets.get(quality, presets['medium'])

    args = [
        '-i', input_path,
        '-c:v', 'libx264',
        '-crf', p['crf'],
        '-preset', p['preset'],
        '-vf', f"scale='min({p['scale']},iw)':-2",
        '-c:a', 'aac', '-b:a', '128k',
        '-movflags', '+faststart',
        output_path
    ]

    success, error = await run_ffmpeg(args)
    if not success:
        raise RuntimeError(f"Video compression failed: {error}")

    original_size = os.path.getsize(input_path)
    compressed_size = os.path.getsize(output_path)
    return {
        'original_size': original_size,
        'compressed_size': compressed_size,
        'compression_ratio': round((1 - compressed_size / original_size) * 100),
    }


async def process_uploaded_video(video_id: int, source_path: str) -> Tuple[str, Optional[str], Optional[float]]:
    """
    Process an uploaded video: move to storage, generate thumbnail, get duration.

    Returns:
        Tuple of (storage_path, thumbnail_path, duration)
    """
    ensure_directories()
    video_dir = get_video_dir(video_id)

    # Target paths
    storage_path = str(video_dir / "original.mp4")
    thumbnail_path = str(video_dir / "thumbnail.jpg")

    # Move/copy video to storage
    import shutil
    try:
        if source_path != storage_path:
            shutil.move(source_path, storage_path)
    except Exception as e:
        logger.error(f"Error moving video: {e}")
        # Try copy if move fails
        shutil.copy2(source_path, storage_path)
        os.remove(source_path)

    # Get duration
    duration = await get_video_duration(storage_path)

    # Generate thumbnail
    thumb_timestamp = min(1.0, (duration or 10) / 10)
    thumb_success = await generate_thumbnail(storage_path, thumbnail_path, thumb_timestamp)

    return (
        storage_path,
        thumbnail_path if thumb_success else None,
        duration
    )


async def process_clip(
    video_id: int,
    clip_id: int,
    video_path: str,
    start_time: float,
    end_time: float
) -> Tuple[Optional[str], Optional[str]]:
    """
    Process a clip: extract from video and generate thumbnail.

    Returns:
        Tuple of (clip_path, thumbnail_path)
    """
    clips_dir = get_clips_dir(video_id)

    clip_path = str(clips_dir / f"clip_{clip_id}.mp4")
    thumbnail_path = str(clips_dir / f"clip_{clip_id}_thumb.jpg")

    # Extract clip
    success = await extract_clip(video_path, clip_path, start_time, end_time)
    if not success:
        return None, None

    # Generate thumbnail from middle of clip
    mid_point = (end_time - start_time) / 2
    thumb_success = await generate_thumbnail(clip_path, thumbnail_path, mid_point)

    return clip_path, thumbnail_path if thumb_success else None


async def process_highlight(
    highlight_id: int,
    clip_paths: List[str]
) -> Tuple[Optional[str], Optional[str]]:
    """
    Process a highlight: combine clips and generate thumbnail.

    Returns:
        Tuple of (highlight_path, thumbnail_path)
    """
    highlight_dir = get_highlight_dir(highlight_id)

    highlight_path = str(highlight_dir / "highlight.mp4")
    thumbnail_path = str(highlight_dir / "thumbnail.jpg")

    # Combine clips
    success = await combine_clips(clip_paths, highlight_path)
    if not success:
        return None, None

    # Generate thumbnail from beginning
    thumb_success = await generate_thumbnail(highlight_path, thumbnail_path, 1.0)

    return highlight_path, thumbnail_path if thumb_success else None


def delete_video_files(video_id: int):
    """Delete all files for a video."""
    import shutil
    video_dir = get_video_dir(video_id)
    if video_dir.exists():
        shutil.rmtree(video_dir)


def delete_clip_files(video_id: int, clip_id: int):
    """Delete files for a specific clip."""
    clips_dir = get_clips_dir(video_id)
    clip_path = clips_dir / f"clip_{clip_id}.mp4"
    thumb_path = clips_dir / f"clip_{clip_id}_thumb.jpg"

    if clip_path.exists():
        clip_path.unlink()
    if thumb_path.exists():
        thumb_path.unlink()


def delete_highlight_files(highlight_id: int):
    """Delete all files for a highlight."""
    import shutil
    highlight_dir = get_highlight_dir(highlight_id)
    if highlight_dir.exists():
        shutil.rmtree(highlight_dir)
