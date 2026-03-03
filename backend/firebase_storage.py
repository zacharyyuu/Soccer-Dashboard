"""
Firebase Storage & Firestore helpers for the video upload pipeline.

Uploads compressed videos to Firebase Storage and creates matching
Firestore documents so the Next.js frontend can stream them.
"""

import os
import logging
from datetime import datetime, timezone
from typing import Optional

logger = logging.getLogger(__name__)

# Lazy-init handles
_bucket = None
_firestore_client = None


def _ensure_firebase():
    """Make sure Firebase Admin SDK is initialised (reuses auth.py init)."""
    import firebase_admin
    if not firebase_admin._apps:
        from firebase_admin import credentials
        cred_path = os.environ.get("GOOGLE_APPLICATION_CREDENTIALS")
        project_id = os.environ.get("FIREBASE_PROJECT_ID")
        bucket_name = os.environ.get("FIREBASE_STORAGE_BUCKET")

        options = {}
        if bucket_name:
            options["storageBucket"] = bucket_name

        if cred_path:
            cred = credentials.Certificate(cred_path)
            firebase_admin.initialize_app(cred, options)
        elif project_id:
            options["projectId"] = project_id
            firebase_admin.initialize_app(options=options)
        else:
            raise RuntimeError(
                "Firebase not configured. Set GOOGLE_APPLICATION_CREDENTIALS "
                "or FIREBASE_PROJECT_ID env var."
            )


def _get_bucket():
    global _bucket
    if _bucket is None:
        _ensure_firebase()
        from firebase_admin import storage
        bucket_name = os.environ.get("FIREBASE_STORAGE_BUCKET")
        _bucket = storage.bucket(bucket_name)
    return _bucket


def _get_firestore():
    global _firestore_client
    if _firestore_client is None:
        _ensure_firebase()
        from firebase_admin import firestore
        _firestore_client = firestore.client()
    return _firestore_client


def upload_to_storage(local_path: str, storage_path: str, content_type: str = "video/mp4") -> str:
    """Upload a local file to Firebase Storage.

    Returns the storage path (not a download URL — the frontend
    uses ``getDownloadURL()`` from the client SDK to stream).
    """
    bucket = _get_bucket()
    blob = bucket.blob(storage_path)
    blob.upload_from_filename(local_path, content_type=content_type)
    logger.info("Uploaded %s → gs://%s/%s", local_path, bucket.name, storage_path)
    return storage_path


def create_video_document(
    match_id: str,
    title: str,
    filename: str,
    storage_path: str,
    duration: Optional[float],
    thumbnail_path: Optional[str],
    uploaded_by: str,
    youtube_url: Optional[str] = None,
    youtube_video_id: Optional[str] = None,
    backend_stream_url: Optional[str] = None,
) -> dict:
    """Create a Firestore document in the ``match_videos`` collection.

    Field names use camelCase to match the frontend convention.
    Returns the document data including the generated ``id``.
    """
    db = _get_firestore()
    now = datetime.now(timezone.utc).isoformat()

    doc_data = {
        "matchId": match_id,
        "title": title,
        "filename": filename,
        "storagePath": storage_path,
        "duration": duration,
        "thumbnailPath": thumbnail_path,
        "uploadedBy": uploaded_by,
        "status": "ready",
        "youtubeUrl": youtube_url,
        "youtubeVideoId": youtube_video_id,
        "backendStreamUrl": backend_stream_url,
        "createdAt": now,
    }

    doc_ref = db.collection("match_videos").document()
    doc_ref.set(doc_data)

    result = {"id": doc_ref.id, **doc_data}
    logger.info("Created Firestore video doc %s for match %s", doc_ref.id, match_id)
    return result


def download_from_storage(storage_path: str, local_path: str) -> str:
    """Download a file from Firebase Storage to a local path.

    Returns the local path.
    """
    bucket = _get_bucket()
    blob = bucket.blob(storage_path)
    blob.download_to_filename(local_path)
    logger.info("Downloaded gs://%s/%s → %s", bucket.name, storage_path, local_path)
    return local_path
