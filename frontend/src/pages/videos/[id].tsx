import { useState, useEffect, useRef } from 'react';
import { useRouter } from 'next/router';
import Layout from '@/components/Layout';
import { videosAPI, clipsAPI, playersAPI, MatchVideo, VideoClip, Player } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import Link from 'next/link';

const EVENT_TYPES = ['Goal', 'Shot', 'Assist', 'Pass', 'Tackle', 'Save', 'Foul', 'Other'];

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
  const { isAdmin, isCoach } = useAuth();

  const [video, setVideo] = useState<MatchVideo | null>(null);
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);

  // Video player state
  const videoRef = useRef<HTMLVideoElement>(null);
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

  useEffect(() => {
    if (id) {
      fetchData();
    }
  }, [id]);

  async function fetchData() {
    try {
      setLoading(true);
      const [videoData, clipsData, playersData] = await Promise.all([
        videosAPI.getOne(Number(id)),
        clipsAPI.getAll({ video_id: Number(id) }),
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
      setCurrentTime(videoRef.current.currentTime);
    }
  }

  function handleLoadedMetadata() {
    if (videoRef.current) {
      setDuration(videoRef.current.duration);
    }
  }

  function handleSeek(time: number) {
    if (videoRef.current) {
      videoRef.current.currentTime = time;
      setCurrentTime(time);
    }
  }

  function handleTimelineClick(e: React.MouseEvent<HTMLDivElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const percentage = x / rect.width;
    const time = percentage * duration;
    handleSeek(time);
  }

  function setSelectionStartFromCurrent() {
    setSelectionStart(currentTime);
    setClipStartTime(formatTime(currentTime));
  }

  function setSelectionEndFromCurrent() {
    setSelectionEnd(currentTime);
    setClipEndTime(formatTime(currentTime));
  }

  function openClipModal() {
    const start = selectionStart ?? currentTime;
    const end = selectionEnd ?? Math.min(currentTime + 10, duration);
    setClipStartTime(formatTime(start));
    setClipEndTime(formatTime(end));
    setClipTitle('');
    setClipPlayerName('');
    setClipEventType('');
    setShowClipModal(true);
  }

  async function handleCreateClip(e: React.FormEvent) {
    e.preventDefault();
    if (!video) return;

    const startSec = parseTime(clipStartTime);
    const endSec = parseTime(clipEndTime);

    if (startSec >= endSec) {
      alert('End time must be after start time');
      return;
    }

    try {
      setCreating(true);
      await clipsAPI.create({
        video_id: video.id,
        title: clipTitle,
        start_time: startSec,
        end_time: endSec,
        player_name: clipPlayerName || undefined,
        event_type: clipEventType || undefined,
      });
      setShowClipModal(false);
      setSelectionStart(null);
      setSelectionEnd(null);
      await fetchData();
    } catch (error) {
      console.error('Error creating clip:', error);
      alert('Failed to create clip');
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteClip(clipId: number) {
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
      videoRef.current.currentTime = clip.start_time;
      videoRef.current.play();
      setIsPlaying(true);
    }
  }

  const canManage = isAdmin || isCoach;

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
          <p className="text-gray-500">Video not found</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center gap-4">
          <Link href="/videos" className="text-gray-500 hover:text-gray-700">
            <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
            </svg>
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-900">{video.title}</h1>
            <p className="text-gray-600">Create clips from this video</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Video Player Section */}
          <div className="lg:col-span-2 space-y-4">
            {/* Video */}
            <div className="bg-black rounded-lg overflow-hidden">
              <video
                ref={videoRef}
                src={videosAPI.getStreamUrl(video.id)}
                className="w-full aspect-video"
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                onPlay={() => setIsPlaying(true)}
                onPause={() => setIsPlaying(false)}
                controls
              />
            </div>

            {/* Timeline with selection */}
            <div className="bg-white rounded-lg shadow p-4">
              <div className="flex items-center gap-4 mb-2">
                <span className="text-sm font-medium text-gray-700">Timeline</span>
                <span className="text-sm text-gray-500">
                  {formatTime(currentTime)} / {formatTime(duration)}
                </span>
              </div>

              {/* Timeline bar */}
              <div
                className="relative h-8 bg-gray-200 rounded cursor-pointer"
                onClick={handleTimelineClick}
              >
                {/* Selection highlight */}
                {selectionStart !== null && selectionEnd !== null && (
                  <div
                    className="absolute h-full bg-green-200 opacity-75"
                    style={{
                      left: `${(Math.min(selectionStart, selectionEnd) / duration) * 100}%`,
                      width: `${(Math.abs(selectionEnd - selectionStart) / duration) * 100}%`,
                    }}
                  />
                )}

                {/* Clip markers */}
                {clips.map(clip => (
                  <div
                    key={clip.id}
                    className="absolute h-full bg-blue-400 opacity-50 cursor-pointer hover:opacity-75"
                    style={{
                      left: `${(clip.start_time / duration) * 100}%`,
                      width: `${((clip.end_time - clip.start_time) / duration) * 100}%`,
                    }}
                    title={clip.title}
                    onClick={(e) => {
                      e.stopPropagation();
                      playClip(clip);
                    }}
                  />
                ))}

                {/* Playhead */}
                <div
                  className="absolute w-1 h-full bg-red-500"
                  style={{ left: `${(currentTime / duration) * 100}%` }}
                />
              </div>

              {/* Selection controls */}
              {canManage && (
                <div className="flex items-center gap-4 mt-4">
                  <button
                    onClick={setSelectionStartFromCurrent}
                    className="px-3 py-1 bg-gray-100 hover:bg-gray-200 rounded text-sm"
                  >
                    Set Start [{formatTime(selectionStart ?? 0)}]
                  </button>
                  <button
                    onClick={setSelectionEndFromCurrent}
                    className="px-3 py-1 bg-gray-100 hover:bg-gray-200 rounded text-sm"
                  >
                    Set End [{formatTime(selectionEnd ?? 0)}]
                  </button>
                  <button
                    onClick={openClipModal}
                    className="px-4 py-1 bg-green-600 hover:bg-green-700 text-white rounded text-sm"
                  >
                    Create Clip
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Clips Panel */}
          <div className="bg-white rounded-lg shadow p-4">
            <h2 className="text-lg font-semibold mb-4">Clips ({clips.length})</h2>
            {clips.length === 0 ? (
              <p className="text-gray-500 text-sm">No clips yet. Select a section on the timeline to create one.</p>
            ) : (
              <div className="space-y-3 max-h-[500px] overflow-y-auto">
                {clips.map(clip => (
                  <div
                    key={clip.id}
                    className="border rounded-lg p-3 hover:bg-gray-50 cursor-pointer"
                    onClick={() => playClip(clip)}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <h3 className="font-medium text-sm">{clip.title}</h3>
                        <p className="text-xs text-gray-500">
                          {formatTime(clip.start_time)} - {formatTime(clip.end_time)}
                        </p>
                        {clip.player_name && (
                          <p className="text-xs text-gray-500">{clip.player_name}</p>
                        )}
                        {clip.event_type && (
                          <span className="inline-block mt-1 px-2 py-0.5 bg-blue-100 text-blue-800 text-xs rounded">
                            {clip.event_type}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className={`text-xs px-2 py-0.5 rounded ${
                          clip.status === 'ready' ? 'bg-green-100 text-green-800' :
                          clip.status === 'processing' ? 'bg-yellow-100 text-yellow-800' :
                          clip.status === 'failed' ? 'bg-red-100 text-red-800' :
                          'bg-gray-100 text-gray-800'
                        }`}>
                          {clip.status}
                        </span>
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

            <div className="mt-4 pt-4 border-t">
              <Link href="/clips" className="text-green-600 hover:text-green-800 text-sm">
                View all clips →
              </Link>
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
                  <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                  <input
                    type="text"
                    value={clipTitle}
                    onChange={(e) => setClipTitle(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    placeholder="e.g., Great goal by John"
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">Start Time *</label>
                    <input
                      type="text"
                      value={clipStartTime}
                      onChange={(e) => setClipStartTime(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2"
                      placeholder="0:00"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">End Time *</label>
                    <input
                      type="text"
                      value={clipEndTime}
                      onChange={(e) => setClipEndTime(e.target.value)}
                      className="w-full border border-gray-300 rounded-lg px-3 py-2"
                      placeholder="0:30"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Player (optional)</label>
                  <select
                    value={clipPlayerName}
                    onChange={(e) => setClipPlayerName(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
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
                  <label className="block text-sm font-medium text-gray-700 mb-1">Event Type (optional)</label>
                  <select
                    value={clipEventType}
                    onChange={(e) => setClipEventType(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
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
                    className="px-4 py-2 text-gray-600 hover:text-gray-800"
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
