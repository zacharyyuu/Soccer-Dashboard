"""
YouTube video downloader using the yt-dlp Python library.

Downloads a YouTube video to a local directory, returning the file path and
duration.  Requires the ``yt-dlp`` pip package and ``ffmpeg`` on PATH
(ffmpeg is only needed when yt-dlp must merge separate video+audio streams).
"""

import asyncio
import glob
import logging
from pathlib import Path
from typing import Optional, Tuple

logger = logging.getLogger(__name__)


_QUALITY_FORMATS = {
    "low": "bestvideo[height<=480][ext=mp4]+bestaudio[ext=m4a]/best[height<=480]/best",
    "medium": "bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720]/best",
    "high": "bestvideo[height<=1080][ext=mp4]+bestaudio[ext=m4a]/best[height<=1080]/best",
}


def _do_download(youtube_url: str, output_dir: Path, quality: str = "medium") -> Tuple[str, Optional[float]]:
    """Synchronous download — runs inside an executor so the event-loop isn't blocked."""
    import yt_dlp

    output_dir.mkdir(parents=True, exist_ok=True)
    outtmpl = str(output_dir / "%(id)s.%(ext)s")

    fmt = _QUALITY_FORMATS.get(quality, _QUALITY_FORMATS["medium"])

    ydl_opts = {
        "format": fmt,
        "merge_output_format": "mp4",
        "outtmpl": outtmpl,
        "noplaylist": True,
        "quiet": True,
        "no_warnings": True,
    }

    logger.info("Starting yt-dlp download: %s", youtube_url)

    with yt_dlp.YoutubeDL(ydl_opts) as ydl:
        info = ydl.extract_info(youtube_url, download=True)

    if info is None:
        raise RuntimeError("yt-dlp returned no info for the URL")

    # Determine the final filepath — yt-dlp may have merged streams
    filepath = ydl.prepare_filename(info)
    # The prepared filename uses the original ext template; after merge the
    # actual file will be .mp4.  Try the prepared name first, fall back to
    # globbing the output directory.
    if not Path(filepath).exists():
        # After merge the extension may differ from the template
        base = Path(filepath).with_suffix("")
        candidates = glob.glob(f"{base}.*")
        if candidates:
            filepath = candidates[0]
        else:
            # Last resort: pick the first mp4 in the directory
            mp4s = list(output_dir.glob("*.mp4"))
            if mp4s:
                filepath = str(mp4s[0])
            else:
                raise RuntimeError(
                    f"Download appeared to succeed but no output file found in {output_dir}"
                )

    duration: Optional[float] = None
    if info.get("duration"):
        duration = float(info["duration"])

    logger.info("Downloaded to %s (duration=%s)", filepath, duration)
    return str(filepath), duration


async def download_youtube_video(
    youtube_url: str,
    output_dir: Path,
    quality: str = "medium",
) -> Tuple[str, Optional[float]]:
    """Download a YouTube video via yt-dlp (async wrapper).

    The actual download runs in a thread-pool executor so it doesn't block
    the FastAPI event loop.

    Args:
        quality: "low" (480p), "medium" (720p), or "high" (1080p)

    Returns:
        (filepath, duration_seconds) — *duration* may be ``None``.

    Raises:
        RuntimeError: If the download fails.
    """
    loop = asyncio.get_running_loop()
    return await loop.run_in_executor(None, _do_download, youtube_url, output_dir, quality)
