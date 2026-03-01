import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import Layout from '@/components/Layout';
import { videosAPI, clipsAPI, playersAPI, videoUploadAPI, MatchVideo, VideoClip, Player } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import Link from 'next/link';
import YouTubePlayer, { type YouTubePlayerRef } from '@/components/YouTubePlayer';

const EVENT_TYPES = ['Goal', 'Shot', 'Assist', 'Pass', 'Tackle', 'Save', 'Foul', 'Other'];

interface ImportedEvent {
  id: string;
  player: string;
  eventType: string;
  mins: number;
  secs: number;
  team: string;
  matchId: string | null;
}

function formatTime(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function parseTime(timeStr: string): number {
  const [mins, secs] = timeStr.split(':').map(Number);
  return (mins || 0) * 60 + (secs || 0);
}

export default function VideoEditorPage() {
  const router = useRouter();
  const { id } = router.query;
  const { hasCapability } = usePermissions();

  const [video, setVideo] = useState<MatchVideo | null>(null);
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  // Video player state
  const videoRef = useRef<HTMLVideoElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);

  // Clip creation state
  const [showClipModal, setShowClipModal] = useState(false);
  const [clipTitle, setClipTitle] = useState('');
  const [clipStartTime, setClipStartTime] = useState('0:00');
  const [clipEndTime, setClipEndTime] = useState('0:10');
  const [clipPlayerName, setClipPlayerName] = useState('');
  const [clipEventType, setClipEventType] = useState('');

  // Selection state for timeline
  const [selectionStart, setSelectionStart] = useState<number | null>(null);
  const [selectionEnd, setSelectionEnd] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState<'start' | 'end' | null>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [playingClip, setPlayingClip] = useState<VideoClip | null>(null);
  const playingClipRef = useRef<VideoClip | null>(null); // Ref for immediate access in event handlers

  // YouTube player ref
  const youtubePlayerRef = useRef<YouTubePlayerRef>(null);
  const [youtubeDownloading, setYoutubeDownloading] = useState(false);

  // Stream URL loaded asynchronously
  const [streamUrl, setStreamUrl] = useState<string>('');

  // Imported events from Events page
  const [importedEvents, setImportedEvents] = useState<ImportedEvent[]>([]);
  const [showEventsTable, setShowEventsTable] = useState(false);

  useEffect(() => {
    if (id) {
      fetchData();
    }
  }, [id]);

  // Load stream URL when video is available (skip for YouTube-only)
  useEffect(() => {
    if (video) {
      if (video.youtubeVideoId && !video.storagePath && !video.backendStreamUrl) {
        setStreamUrl('');
      } else {
        videosAPI.getStreamUrl(video.id)
          .then(url => setStreamUrl(url))
          .catch(err => console.error('Error loading stream URL:', err));
      }
    }
  }, [video]);

  // Load imported events from localStorage
  useEffect(() => {
    if (router.isReady && router.query.events === 'imported') {
      const storedEvents = localStorage.getItem('eventsForVideoEditor');
      if (storedEvents) {
        try {
          const events = JSON.parse(storedEvents) as ImportedEvent[];
          setImportedEvents(events);
          setShowEventsTable(true);
          // Clear from localStorage after reading
          localStorage.removeItem('eventsForVideoEditor');
        } catch (e) {
          console.error('Failed to parse imported events:', e);
        }
      }
    }
  }, [router.isReady, router.query.events]);

  async function fetchData() {
    try {
      setLoading(true);
      const [videoData, clipsData, playersData] = await Promise.all([
        videosAPI.getOne(String(id)),
        clipsAPI.getAll({ videoId: String(id) }),
        playersAPI.getAll(),
      ]);
      setVideo(videoData);
      setClips(clipsData);
      setPlayers(playersData);
    } catch (error) {
      console.error('Error fetching video:', error);
      alert('Failed to load video');
      router.push('/videos');
    } finally {
      setLoading(false);
    }
  }

  function handleTimeUpdate() {
    if (videoRef.current) {
      const time = videoRef.current.currentTime;
      setCurrentTime(time);

      // Stop at clip end time when playing a clip (use ref for immediate access)
      const clip = playingClipRef.current;
      if (clip && time >= clip.endTime) {
        videoRef.current.pause();
        playingClipRef.current = null;
        setPlayingClip(null);
      }
    }
  }

  function handleLoadedMetadata() {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  }

  function handleSeek(time: number) {
    if (video?.youtubeVideoId && youtubePlayerRef.current) {
      youtubePlayerRef.current.seekTo(time);
      setCurrentTime(time);
    } else if (videoRef.current) {
      videoRef.current.currentTime = time;
      setCurrentTime(time);
    }
  }

  function getTimeFromMouseEvent(e: React.MouseEvent<HTMLDivElement>): number {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(e.clientX - rect.left, rect.width));
    const percentage = x / rect.width;
    return percentage * duration;
  }

  function handleTimelineClick(e: React.MouseEvent<HTMLDivElement>) {
    const time = getTimeFromMouseEvent(e);

    if (e.shiftKey) {
      // Shift+Click sets end point
      setSelectionEnd(time);
      setClipEndTime(formatTime(time));
    } else if (e.altKey || e.metaKey) {
      // Alt/Cmd+Click just seeks without setting markers
      handleSeek(time);
    } else {
      // Regular click sets start point
      setSelectionStart(time);
      setClipStartTime(formatTime(time));
      handleSeek(time);
    }
  }

  function handleTimelineMouseMove(e: React.MouseEvent<HTMLDivElement>) {
    const time = getTimeFromMouseEvent(e);
    setHoverTime(time);

    if (isDragging === 'start') {
      setSelectionStart(time);
      setClipStartTime(formatTime(time));
    } else if (isDragging === 'end') {
      setSelectionEnd(time);
      setClipEndTime(formatTime(time));
    }
  }

  function handleTimelineMouseLeave() {
    setHoverTime(null);
  }

  function handleMarkerMouseDown(marker: 'start' | 'end', e: React.MouseEvent) {
    e.stopPropagation();
    setIsDragging(marker);
  }

  function handleMouseUp() {
    setIsDragging(null);
  }

  useEffect(() => {
    if (isDragging) {
      window.addEventListener('mouseup', handleMouseUp);
      return () => window.removeEventListener('mouseup', handleMouseUp);
    }
  }, [isDragging]);

  function openClipModal() {
    if (selectionStart === null) {
      setSelectionStart(currentTime);
      setClipStartTime(formatTime(currentTime));
    }
    if (selectionEnd === null) {
      const end = Math.min(currentTime + 10, duration);
      setSelectionEnd(end);
      setClipEndTime(formatTime(end));
    }
    setClipTitle('');
    setClipPlayerName('');
    setClipEventType('');
    setShowClipModal(true);
  }

  function clearSelection() {
    setSelectionStart(null);
    setSelectionEnd(null);
    setClipStartTime('0:00');
    setClipEndTime('0:10');
  }

  /** Download YouTube video so clips can be extracted. */
  async function ensureVideoDownloaded(): Promise<boolean> {
    if (!video?.youtubeVideoId) return true;
    // Already has a file (Firebase Storage or backend)
    if (video.storagePath || video.backendStreamUrl) return true;
    if (!video.youtubeUrl) return false;
    setYoutubeDownloading(true);
    try {
      // Backend downloads + compresses → stores permanently
      const result = await videoUploadAPI.downloadYouTube({
        youtube_url: video.youtubeUrl,
        video_doc_id: video.id,
        quality: 'medium',
      });
      // Update Firestore doc with backend stream URL
      const { updateDoc: _updateDoc, doc: _doc } = await import('firebase/firestore');
      const { getDb } = await import('@/lib/firebase');
      await _updateDoc(_doc(getDb(), 'match_videos', video.id), {
        backendStreamUrl: result.stream_url,
        duration: result.duration,
        status: 'ready',
      });
      // Refresh
      await fetchData();
      return true;
    } catch (error) {
      console.error('YouTube download failed:', error);
      alert('Failed to download YouTube video: ' + (error as Error).message);
      return false;
    } finally {
      setYoutubeDownloading(false);
    }
  }

  async function handleCreateClip(e: React.FormEvent) {
    e.preventDefault();
    if (!video) return;

    // Download YouTube video first if needed
    if (video.youtubeVideoId && !video.storagePath && !video.backendStreamUrl) {
      const ok = await ensureVideoDownloaded();
      if (!ok) return;
    }

    const startSec = parseTime(clipStartTime);
    const endSec = parseTime(clipEndTime);

    if (startSec >= endSec) {
      alert('End time must be after start time');
      return;
    }

    try {
      setCreating(true);
      const clip = await clipsAPI.create({
        videoId: video.id,
        title: clipTitle,
        startTime: startSec,
        endTime: endSec,
        playerName: clipPlayerName || undefined,
        eventType: clipEventType || undefined,
      });
      // Trigger FFmpeg extraction on the backend (fire and forget)
      const sourceUrl = await videosAPI.getStreamUrl(video.id).catch(() => null);
      if (sourceUrl || video.id) {
        (async () => {
          try {
            const result = await videoUploadAPI.extractClipFirebase({
              video_doc_id: video.id,
              source_url: sourceUrl || undefined,
              start_time: startSec,
              end_time: endSec,
            });
            const blob = await videoUploadAPI.fetchTempFile(result.temp_id);
            await clipsAPI.uploadProcessedClip(clip.id, video.id, blob);
            videoUploadAPI.cleanupTempFile(result.temp_id).catch(() => {});
          } catch (err) {
            console.error(`Clip extraction failed for ${clip.id}:`, err);
          }
        })();
      }
      setShowClipModal(false);
      clearSelection();
      await fetchData();
    } catch (error) {
      console.error('Error creating clip:', error);
      alert('Failed to create clip');
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteClip(clipId: string) {
    if (!confirm('Delete this clip?')) return;
    try {
      await clipsAPI.delete(clipId);
      await fetchData();
    } catch (error) {
      console.error('Error deleting clip:', error);
      alert('Failed to delete clip');
    }
  }

  function playClip(clip: VideoClip) {
    if (videoRef.current) {
      const video = videoRef.current;

      // Set the clip we want to play (both ref and state)
      playingClipRef.current = clip;
      setPlayingClip(clip);

      // Seek to start time
      video.currentTime = clip.startTime;

      // Play the video
      video.play().catch((error) => {
        console.error('Play failed:', error);
        // Clear clip tracking if play fails
        playingClipRef.current = null;
        setPlayingClip(null);
      });
    }
  }

  function previewSelection() {
    if (videoRef.current && selectionStart !== null) {
      videoRef.current.currentTime = selectionStart;
      videoRef.current.play();
      setIsPlaying(true);
    }
  }

  // Set clip markers from an imported event
  function useEventForClip(event: ImportedEvent, padding = { before: 5, after: 10 }) {
    const eventTime = event.mins * 60 + event.secs;
    const startTime = Math.max(0, eventTime - padding.before);
    const endTime = duration > 0 ? Math.min(eventTime + padding.after, duration) : eventTime + padding.after;

    setSelectionStart(startTime);
    setSelectionEnd(endTime);
    setClipStartTime(formatTime(startTime));
    setClipEndTime(formatTime(endTime));
    setClipPlayerName(event.player);
    setClipEventType(event.eventType);
    setClipTitle(`${event.eventType} - ${event.player} (${event.mins}')`);

    // Seek to event time
    if (videoRef.current) {
      videoRef.current.currentTime = startTime;
    }
  }

  // Quick create clip from event
  async function quickCreateClipFromEvent(event: ImportedEvent) {
    if (!video) return;

    const eventTime = event.mins * 60 + event.secs;
    const startTime = Math.max(0, eventTime - 5);
    const endTime = duration > 0 ? Math.min(eventTime + 10, duration) : eventTime + 10;

    try {
      setCreating(true);
      const clip = await clipsAPI.create({
        videoId: video.id,
        title: `${event.eventType} - ${event.player} (${event.mins}')`,
        startTime: startTime,
        endTime: endTime,
        playerName: event.player,
        eventType: event.eventType,
      });
      // Trigger FFmpeg extraction on the backend (fire and forget)
      const sourceUrl = await videosAPI.getStreamUrl(video.id).catch(() => null);
      if (sourceUrl || video.id) {
        (async () => {
          try {
            const result = await videoUploadAPI.extractClipFirebase({
              video_doc_id: video.id,
              source_url: sourceUrl || undefined,
              start_time: startTime,
              end_time: endTime,
            });
            const blob = await videoUploadAPI.fetchTempFile(result.temp_id);
            await clipsAPI.uploadProcessedClip(clip.id, video.id, blob);
            videoUploadAPI.cleanupTempFile(result.temp_id).catch(() => {});
          } catch (err) {
            console.error(`Clip extraction failed for ${clip.id}:`, err);
          }
        })();
      }
      // Remove from imported list
      setImportedEvents(prev => prev.filter(e => e.id !== event.id));
      await fetchData();
    } catch (error) {
      console.error('Error creating clip:', error);
      alert('Failed to create clip');
    } finally {
      setCreating(false);
    }
  }

  const canManage = hasCapability('manageVideos');
  const hasSelection = selectionStart !== null && selectionEnd !== null;
  const selectionDuration = hasSelection ? Math.abs((selectionEnd ?? 0) - (selectionStart ?? 0)) : 0;

  if (loading) {
    return (
      <Layout>
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
        </div>
      </Layout>
    );
  }

  if (!video) {
    return (
      <Layout>
        <div className="text-center py-12">
          <p className="text-blaze-text-muted">Video not found</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Link href="/videos" className="text-blaze-text-muted hover:text-blaze-text-secondary">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-blaze-text">{video.title}</h1>
            <p className="text-blaze-text-secondary">Create clips from this video</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Video Player Section */}
          <div className="lg:col-span-2 space-y-4">
            {/* Video */}
            <div className="bg-black rounded-lg overflow-hidden">
              {youtubeDownloading ? (
                <div className="w-full aspect-video flex flex-col items-center justify-center text-white">
                  <svg className="w-8 h-8 animate-spin mb-3" fill="none" viewBox="0 0 24 24">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                  </svg>
                  <p className="text-sm">Downloading YouTube video...</p>
                  <p className="text-xs text-gray-400 mt-1">This may take a few minutes</p>
                </div>
              ) : video.youtubeVideoId && !streamUrl ? (
                <YouTubePlayer
                  ref={youtubePlayerRef}
                  videoId={video.youtubeVideoId}
                  className="w-full aspect-video"
                  onTimeUpdate={(time) => setCurrentTime(time)}
                  onReady={() => {
                    const dur = youtubePlayerRef.current?.getDuration();
                    if (dur) setDuration(dur);
                  }}
                />
              ) : (
                <video
                  ref={videoRef}
                  src={streamUrl || undefined}
                  className="w-full aspect-video"
                  onTimeUpdate={handleTimeUpdate}
                  onLoadedMetadata={handleLoadedMetadata}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                  onError={(e) => console.error('Video error:', e)}
                  onWaiting={() => console.log('Video buffering...')}
                  onCanPlay={() => console.log('Video can play')}
                  controls
                />
              )}
            </div>

            {/* Timeline with selection */}
            <div className="bg-white rounded-lg shadow p-4">
              {/* Instructions */}
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-4">
                  <span className="text-sm font-medium text-blaze-text-secondary">Timeline</span>
                  <span className="text-sm text-blaze-text-muted">
                    {formatTime(currentTime)} / {formatTime(duration)}
                  </span>
                </div>
                <div className="text-xs text-blaze-text-muted">
                  Click = Set Start | Shift+Click = Set End
                </div>
              </div>

              {/* Hover time indicator - fixed height to prevent layout shift */}
              <div className="text-xs text-blaze-text-muted mb-1 h-4">
                {hoverTime !== null ? `Hover: ${formatTime(hoverTime)}` : '\u00A0'}
              </div>

              {/* Timeline bar */}
              <div
                ref={timelineRef}
                className="relative h-12 bg-blaze-surface-light rounded cursor-crosshair select-none"
                onClick={handleTimelineClick}
                onMouseMove={handleTimelineMouseMove}
                onMouseLeave={handleTimelineMouseLeave}
              >
                {/* Time markers */}
                <div className="absolute inset-x-0 top-0 h-2 flex justify-between px-1">
                  {[0, 0.25, 0.5, 0.75, 1].map((pct) => (
                    <div key={pct} className="text-[10px] text-blaze-text-muted">
                      {formatTime(duration * pct)}
                    </div>
                  ))}
                </div>

                {/* Selection highlight */}
                {selectionStart !== null && selectionEnd !== null && (
                  <div
                    className="absolute h-full bg-green-300 opacity-60 top-0"
                    style={{
                      left: `${(Math.min(selectionStart, selectionEnd) / duration) * 100}%`,
                      width: `${(Math.abs(selectionEnd - selectionStart) / duration) * 100}%`,
                    }}
                  />
                )}

                {/* Existing clip markers */}
                {clips.map(clip => (
                  <div
                    key={clip.id}
                    className="absolute h-full bg-blue-400 opacity-40 cursor-pointer hover:opacity-60 top-0"
                    style={{
                      left: `${(clip.startTime / duration) * 100}%`,
                      width: `${((clip.endTime - clip.startTime) / duration) * 100}%`,
                    }}
                    title={`${clip.title} (${formatTime(clip.startTime)} - ${formatTime(clip.endTime)})`}
                    onClick={(e) => {
                      e.stopPropagation();
                      playClip(clip);
                    }}
                  />
                ))}

                {/* Start marker */}
                {selectionStart !== null && (
                  <div
                    className="absolute w-3 h-full bg-green-600 cursor-ew-resize top-0 -ml-1.5 hover:bg-green-700 z-10"
                    style={{ left: `${(selectionStart / duration) * 100}%` }}
                    onMouseDown={(e) => handleMarkerMouseDown('start', e)}
                    title={`Start: ${formatTime(selectionStart)}`}
                  >
                    <div className="absolute -top-5 left-1/2 -translate-x-1/2 bg-green-600 text-white text-[10px] px-1 rounded whitespace-nowrap">
                      IN {formatTime(selectionStart)}
                    </div>
                  </div>
                )}

                {/* End marker */}
                {selectionEnd !== null && (
                  <div
                    className="absolute w-3 h-full bg-red-500 cursor-ew-resize top-0 -ml-1.5 hover:bg-red-600 z-10"
                    style={{ left: `${(selectionEnd / duration) * 100}%` }}
                    onMouseDown={(e) => handleMarkerMouseDown('end', e)}
                    title={`End: ${formatTime(selectionEnd)}`}
                  >
                    <div className="absolute -top-5 left-1/2 -translate-x-1/2 bg-red-500 text-white text-[10px] px-1 rounded whitespace-nowrap">
                      OUT {formatTime(selectionEnd)}
                    </div>
                  </div>
                )}

                {/* Playhead */}
                <div
                  className="absolute w-0.5 h-full bg-red-600 top-0 pointer-events-none z-20"
                  style={{ left: `${(currentTime / duration) * 100}%` }}
                >
                  <div className="absolute -top-1 left-1/2 -translate-x-1/2 w-3 h-3 bg-red-600 rounded-full" />
                </div>

                {/* Hover indicator */}
                {hoverTime !== null && !isDragging && (
                  <div
                    className="absolute w-px h-full bg-blaze-border top-0 pointer-events-none opacity-50"
                    style={{ left: `${(hoverTime / duration) * 100}%` }}
                  />
                )}
              </div>

              {/* Selection info and controls */}
              {canManage && (
                <div className="flex items-center justify-between mt-4 pt-3 border-t">
                  <div className="flex items-center gap-4">
                    <div className="text-sm">
                      <span className="text-blaze-text-muted">Start:</span>{' '}
                      <span className="font-mono text-green-600">{formatTime(selectionStart ?? 0)}</span>
                    </div>
                    <div className="text-sm">
                      <span className="text-blaze-text-muted">End:</span>{' '}
                      <span className="font-mono text-red-500">{formatTime(selectionEnd ?? 0)}</span>
                    </div>
                    {hasSelection && (
                      <div className="text-sm">
                        <span className="text-blaze-text-muted">Duration:</span>{' '}
                        <span className="font-mono">{formatTime(selectionDuration)}</span>
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    {hasSelection && (
                      <>
                        <button
                          onClick={previewSelection}
                          className="px-3 py-1.5 text-sm bg-blaze-surface-light hover:bg-blaze-surface-light rounded"
                        >
                          Preview
                        </button>
                        <button
                          onClick={clearSelection}
                          className="px-3 py-1.5 text-sm text-red-600 hover:bg-red-50 rounded"
                        >
                          Clear
                        </button>
                      </>
                    )}
                    <button
                      onClick={openClipModal}
                      disabled={!hasSelection}
                      className="px-4 py-1.5 bg-green-600 hover:bg-green-700 text-white rounded text-sm disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                      Create Clip
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Quick help */}
            {importedEvents.length === 0 && (
              <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 text-sm text-blue-800">
                <strong>How to create a clip:</strong>
                <ol className="list-decimal ml-5 mt-1 space-y-1">
                  <li>Click on the timeline to set the <span className="text-green-600 font-medium">start point</span> (green marker)</li>
                  <li>Hold <kbd className="px-1 py-0.5 bg-blue-100 rounded text-xs">Shift</kbd> and click to set the <span className="text-red-500 font-medium">end point</span> (red marker)</li>
                  <li>Drag the markers to adjust, then click <strong>Create Clip</strong></li>
                </ol>
              </div>
            )}

            {/* Imported Events Reference Table */}
            {importedEvents.length > 0 && (
              <div className="bg-white rounded-lg shadow">
                <div className="flex items-center justify-between px-4 py-3 border-b bg-gradient-to-r from-blue-50 to-green-50">
                  <div className="flex items-center gap-2">
                    <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                    </svg>
                    <h3 className="font-semibold text-blaze-text">
                      Events to Clip ({importedEvents.length})
                    </h3>
                  </div>
                  <button
                    onClick={() => setImportedEvents([])}
                    className="text-sm text-blaze-text-muted hover:text-blaze-text-secondary"
                  >
                    Clear All
                  </button>
                </div>
                <div className="divide-y max-h-64 overflow-y-auto">
                  {importedEvents
                    .sort((a, b) => (a.mins * 60 + a.secs) - (b.mins * 60 + b.secs))
                    .map((event) => (
                      <div
                        key={event.id}
                        className="flex items-center px-4 py-2 hover:bg-blaze-surface-light group"
                      >
                        {/* Timestamp */}
                        <button
                          onClick={() => {
                            if (videoRef.current) {
                              videoRef.current.currentTime = event.mins * 60 + event.secs;
                            }
                          }}
                          className="font-mono text-sm text-blue-600 hover:text-blue-800 w-14"
                          title="Jump to timestamp"
                        >
                          {event.mins}:{String(event.secs).padStart(2, '0')}
                        </button>

                        {/* Player */}
                        <span className="font-medium text-blaze-text flex-1 truncate px-2">
                          {event.player}
                        </span>

                        {/* Event Type */}
                        <span className={`px-2 py-0.5 rounded text-xs font-medium mr-3 ${
                          event.eventType === 'Goal' ? 'bg-green-100 text-green-800' :
                          event.eventType === 'Shot' ? 'bg-red-100 text-red-800' :
                          event.eventType === 'Assist' ? 'bg-purple-100 text-purple-800' :
                          event.eventType === 'Pass' ? 'bg-blue-100 text-blue-800' :
                          'bg-blaze-surface-light text-blaze-text'
                        }`}>
                          {event.eventType}
                        </span>

                        {/* Actions */}
                        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                          <button
                            onClick={() => useEventForClip(event)}
                            className="px-2 py-1 text-xs bg-blue-100 text-blue-700 hover:bg-blue-200 rounded"
                            title="Set markers for this event"
                          >
                            Set Markers
                          </button>
                          <button
                            onClick={() => quickCreateClipFromEvent(event)}
                            disabled={creating}
                            className="px-2 py-1 text-xs bg-green-100 text-green-700 hover:bg-green-200 rounded disabled:opacity-50"
                            title="Quick create clip (±5/10 sec)"
                          >
                            Quick Clip
                          </button>
                          <button
                            onClick={() => setImportedEvents(prev => prev.filter(e => e.id !== event.id))}
                            className="p-1 text-blaze-text-muted hover:text-red-600"
                            title="Remove from list"
                          >
                            <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                          </button>
                        </div>
                      </div>
                    ))}
                </div>
                <div className="px-4 py-2 bg-blaze-surface-light border-t text-xs text-blaze-text-muted">
                  Click timestamp to jump | <strong>Set Markers</strong> to review | <strong>Quick Clip</strong> to create instantly
                </div>
              </div>
            )}
          </div>

          {/* Clips Panel */}
          <div className="bg-white rounded-lg shadow p-4">
            <h2 className="text-lg font-semibold mb-4">Clips ({clips.length})</h2>
            {clips.length === 0 ? (
              <p className="text-blaze-text-muted text-sm">No clips yet. Select a section on the timeline to create one.</p>
            ) : (
              <div className="space-y-3 max-h-[500px] overflow-y-auto">
                {clips.map(clip => (
                  <div
                    key={clip.id}
                    className={`border rounded-lg p-3 hover:bg-blaze-surface-light cursor-pointer ${
                      playingClip?.id === clip.id ? 'border-green-500 bg-green-50' : ''
                    }`}
                    onClick={() => playClip(clip)}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-medium text-sm">{clip.title}</h3>
                        <p className="text-xs text-blaze-text-muted">
                          {formatTime(clip.startTime)} - {formatTime(clip.endTime)}
                          <span className="ml-2 text-blaze-text-muted">
                            ({formatTime(clip.endTime - clip.startTime)})
                          </span>
                        </p>
                        {clip.playerName && (
                          <p className="text-xs text-blaze-text-muted">{clip.playerName}</p>
                        )}
                        {clip.eventType && (
                          <span className="inline-block mt-1 px-2 py-0.5 bg-blue-100 text-blue-800 text-xs rounded">
                            {clip.eventType}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        {playingClip?.id === clip.id ? (
                          <span className="text-xs px-2 py-0.5 rounded bg-green-500 text-white animate-pulse">
                            Playing
                          </span>
                        ) : (
                          <span className={`text-xs px-2 py-0.5 rounded ${
                            clip.status === 'ready' ? 'bg-green-100 text-green-800' :
                            clip.status === 'processing' ? 'bg-yellow-100 text-yellow-800' :
                            clip.status === 'failed' ? 'bg-red-100 text-red-800' :
                            'bg-blaze-surface-light text-blaze-text'
                          }`}>
                            {clip.status}
                          </span>
                        )}
                        {canManage && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteClip(clip.id);
                            }}
                            className="text-red-600 hover:text-red-800 text-xs"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-4 pt-4 border-t space-y-2">
              <Link href="/clips" className="block text-green-600 hover:text-green-800 text-sm">
                View all clips →
              </Link>
              {clips.filter(c => c.status === 'ready').length > 0 && (
                <Link
                  href={`/clips?videoId=${video.id}`}
                  className="block text-blue-600 hover:text-blue-800 text-sm"
                >
                  Create highlight from these clips →
                </Link>
              )}
            </div>
          </div>
        </div>

        {/* Create Clip Modal */}
        {showClipModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
              <h2 className="text-xl font-bold mb-4">Create Clip</h2>
              <form onSubmit={handleCreateClip} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Title *</label>
                  <input
                    type="text"
                    value={clipTitle}
                    onChange={(e) => setClipTitle(e.target.value)}
                    className="w-full border border-blaze-border rounded-lg px-3 py-2"
                    placeholder="e.g., Great goal by John"
                    required
                    autoFocus
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Start Time</label>
                    <input
                      type="text"
                      value={clipStartTime}
                      onChange={(e) => setClipStartTime(e.target.value)}
                      className="w-full border border-blaze-border rounded-lg px-3 py-2 font-mono bg-green-50"
                      placeholder="0:00"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">End Time</label>
                    <input
                      type="text"
                      value={clipEndTime}
                      onChange={(e) => setClipEndTime(e.target.value)}
                      className="w-full border border-blaze-border rounded-lg px-3 py-2 font-mono bg-red-50"
                      placeholder="0:30"
                    />
                  </div>
                </div>
                <div className="text-sm text-blaze-text-muted text-center">
                  Clip duration: {formatTime(Math.abs(parseTime(clipEndTime) - parseTime(clipStartTime)))}
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Player (optional)</label>
                  <select
                    value={clipPlayerName}
                    onChange={(e) => setClipPlayerName(e.target.value)}
                    className="w-full border border-blaze-border rounded-lg px-3 py-2"
                  >
                    <option value="">Select player</option>
                    {players.map(player => (
                      <option key={player.id} value={player.name}>
                        {player.name} ({player.number || '-'})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Event Type (optional)</label>
                  <select
                    value={clipEventType}
                    onChange={(e) => setClipEventType(e.target.value)}
                    className="w-full border border-blaze-border rounded-lg px-3 py-2"
                  >
                    <option value="">Select event type</option>
                    {EVENT_TYPES.map(type => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowClipModal(false)}
                    className="px-4 py-2 text-blaze-text-secondary hover:text-blaze-text"
                    disabled={creating}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg disabled:opacity-50"
                    disabled={creating || !clipTitle}
                  >
                    {creating ? 'Creating...' : 'Create Clip'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
