import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import Layout from '@/components/Layout';
import { clipsAPI, highlightsAPI, videosAPI, VideoClip, Highlight, MatchVideo } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import Link from 'next/link';

const EVENT_TYPES = ['Goal', 'Shot', 'Assist', 'Pass', 'Tackle', 'Save', 'Foul', 'Other'];

function formatDuration(startTime: number, endTime: number): string {
  const duration = endTime - startTime;
  const mins = Math.floor(duration / 60);
  const secs = Math.floor(duration % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export default function ClipsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { hasCapability } = usePermissions();
  const [clips, setClips] = useState<VideoClip[]>([]);
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [videos, setVideos] = useState<MatchVideo[]>([]);
  const [loading, setLoading] = useState(true);
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({});
  const [streamUrls, setStreamUrls] = useState<Record<string, string>>({});

  // Filters
  const [filterVideoId, setFilterVideoId] = useState<string>('');
  const [filterPlayer, setFilterPlayer] = useState('');
  const [filterEventType, setFilterEventType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Read URL params on mount
  useEffect(() => {
    if (router.isReady) {
      if (router.query.videoId) {
        setFilterVideoId(String(router.query.videoId));
      }
      if (router.query.player) {
        setFilterPlayer(router.query.player as string);
      }
      if (router.query.eventType) {
        setFilterEventType(router.query.eventType as string);
      }
    }
  }, [router.isReady, router.query]);

  // Selection for highlight creation
  const [selectedClips, setSelectedClips] = useState<Set<string>>(new Set());
  const [showHighlightModal, setShowHighlightModal] = useState(false);
  const [highlightTitle, setHighlightTitle] = useState('');
  const [creating, setCreating] = useState(false);

  // Share modal
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareUrl, setShareUrl] = useState('');

  useEffect(() => {
    if (router.isReady) {
      fetchData();
    }
  }, [router.isReady, filterVideoId, filterPlayer, filterEventType, filterStatus]);

  async function fetchData() {
    try {
      setLoading(true);
      const [clipsData, highlightsData, videosData] = await Promise.all([
        clipsAPI.getAll({
          videoId: filterVideoId || undefined,
          playerName: filterPlayer || undefined,
          eventType: filterEventType || undefined,
          status: filterStatus || undefined,
        }),
        highlightsAPI.getAll(),
        videosAPI.getAll(),
      ]);
      setClips(clipsData);
      setHighlights(highlightsData);
      setVideos(videosData);
    } catch (error) {
      console.error('Error fetching clips:', error);
    } finally {
      setLoading(false);
    }
  }

  // Load thumbnail and stream URLs asynchronously
  useEffect(() => {
    async function loadUrls() {
      const thumbs: Record<string, string> = {};
      const streams: Record<string, string> = {};
      await Promise.all(
        clips.map(async (clip) => {
          try {
            if (clip.thumbnailPath) {
              const url = await clipsAPI.getThumbnailUrl(clip.id);
              if (url) thumbs[clip.id] = url;
            }
            if (clip.status === 'ready') {
              const url = await clipsAPI.getStreamUrl(clip.id);
              streams[clip.id] = url;
            }
          } catch {
            // ignore failed URL loads
          }
        })
      );
      setThumbnailUrls(thumbs);
      setStreamUrls(streams);
    }
    if (clips.length > 0) {
      loadUrls();
    }
  }, [clips]);

  function toggleClipSelection(clipId: string) {
    const newSelection = new Set(selectedClips);
    if (newSelection.has(clipId)) {
      newSelection.delete(clipId);
    } else {
      newSelection.add(clipId);
    }
    setSelectedClips(newSelection);
  }

  function selectAllReady() {
    const readyClips = clips.filter(c => c.status === 'ready');
    setSelectedClips(new Set(readyClips.map(c => c.id)));
  }

  function clearSelection() {
    setSelectedClips(new Set());
  }

  async function handleCreateHighlight(e: React.FormEvent) {
    e.preventDefault();
    if (selectedClips.size === 0) {
      alert('Select at least one clip');
      return;
    }

    try {
      setCreating(true);
      const highlight = await highlightsAPI.create({
        title: highlightTitle,
        clipIds: Array.from(selectedClips),
      }, user?.id || '');
      setShowHighlightModal(false);
      setHighlightTitle('');
      setSelectedClips(new Set());
      // Navigate to highlight editor
      window.location.href = `/highlights/${highlight.id}`;
    } catch (error) {
      console.error('Error creating highlight:', error);
      alert('Failed to create highlight');
    } finally {
      setCreating(false);
    }
  }

  async function handleShareClip(clipId: string) {
    try {
      const response = await clipsAPI.share(clipId);
      const fullUrl = `${window.location.origin}${response.shareUrl}`;
      setShareUrl(fullUrl);
      setShowShareModal(true);
    } catch (error) {
      console.error('Error sharing clip:', error);
      alert('Failed to generate share link');
    }
  }

  async function handleDeleteClip(clipId: string) {
    if (!confirm('Delete this clip?')) return;
    try {
      await clipsAPI.delete(clipId);
      const newSelection = new Set(selectedClips);
      newSelection.delete(clipId);
      setSelectedClips(newSelection);
      await fetchData();
    } catch (error) {
      console.error('Error deleting clip:', error);
      alert('Failed to delete clip');
    }
  }

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    alert('Link copied to clipboard!');
  }

  function shareToWhatsApp(url: string) {
    window.open(`https://wa.me/?text=${encodeURIComponent('Check out this clip: ' + url)}`, '_blank');
  }

  // Quick player highlight creation
  async function createPlayerHighlight(playerName: string) {
    const playerClips = clips.filter(c => c.playerName === playerName && c.status === 'ready');
    if (playerClips.length === 0) {
      alert('No ready clips for this player');
      return;
    }

    const title = `${playerName} Highlights`;
    try {
      setCreating(true);
      const highlight = await highlightsAPI.create({
        title,
        clipIds: playerClips.map(c => c.id),
      }, user?.id || '');
      window.location.href = `/highlights/${highlight.id}`;
    } catch (error) {
      console.error('Error creating highlight:', error);
      alert('Failed to create highlight');
    } finally {
      setCreating(false);
    }
  }

  function getVideoTitle(videoId: string): string {
    const video = videos.find(v => v.id === videoId);
    return video?.title || `Video ${videoId}`;
  }

  const canManage = hasCapability('manageClips');
  const uniquePlayers = Array.from(new Set(clips.map(c => c.playerName).filter((name): name is string => Boolean(name))));
  const filteredVideoTitle = filterVideoId ? getVideoTitle(filterVideoId) : null;

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-blaze-text">Clips Library</h1>
            <p className="text-blaze-text-secondary">Browse and manage video clips</p>
          </div>
          {canManage && selectedClips.size > 0 && (
            <button
              onClick={() => setShowHighlightModal(true)}
              className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
              </svg>
              Create Highlight ({selectedClips.size})
            </button>
          )}
        </div>

        {/* Filter context banner */}
        {(filteredVideoTitle || filterPlayer) && (
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <svg className="w-5 h-5 text-blue-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z" />
              </svg>
              <span className="text-blue-800">
                Showing clips
                {filteredVideoTitle && <> from <strong>{filteredVideoTitle}</strong></>}
                {filterPlayer && <> for <strong>{filterPlayer}</strong></>}
              </span>
            </div>
            <button
              onClick={() => {
                setFilterVideoId('');
                setFilterPlayer('');
                setFilterEventType('');
                setFilterStatus('');
                router.push('/clips', undefined, { shallow: true });
              }}
              className="text-blue-600 hover:text-blue-800 text-sm"
            >
              Clear all filters
            </button>
          </div>
        )}

        {/* Filters */}
        <div className="bg-white rounded-lg shadow p-4">
          <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
            <div>
              <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Video</label>
              <select
                value={filterVideoId}
                onChange={(e) => setFilterVideoId(e.target.value)}
                className="w-full border border-blaze-border rounded-lg px-3 py-2"
              >
                <option value="">All Videos</option>
                {videos.map(video => (
                  <option key={video.id} value={video.id}>{video.title}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Player</label>
              <select
                value={filterPlayer}
                onChange={(e) => setFilterPlayer(e.target.value)}
                className="w-full border border-blaze-border rounded-lg px-3 py-2"
              >
                <option value="">All Players</option>
                {uniquePlayers.map(player => (
                  <option key={player} value={player}>{player}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Event Type</label>
              <select
                value={filterEventType}
                onChange={(e) => setFilterEventType(e.target.value)}
                className="w-full border border-blaze-border rounded-lg px-3 py-2"
              >
                <option value="">All Types</option>
                {EVENT_TYPES.map(type => (
                  <option key={type} value={type}>{type}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Status</label>
              <select
                value={filterStatus}
                onChange={(e) => setFilterStatus(e.target.value)}
                className="w-full border border-blaze-border rounded-lg px-3 py-2"
              >
                <option value="">All Statuses</option>
                <option value="ready">Ready</option>
                <option value="processing">Processing</option>
                <option value="pending">Pending</option>
                <option value="failed">Failed</option>
              </select>
            </div>
            {canManage && (
              <div className="flex items-end gap-2">
                <button
                  onClick={selectAllReady}
                  className="px-3 py-2 text-sm bg-blaze-surface-light hover:bg-blaze-surface rounded-lg"
                >
                  Select All Ready
                </button>
                {selectedClips.size > 0 && (
                  <button
                    onClick={clearSelection}
                    className="px-3 py-2 text-sm text-red-600 hover:text-red-800"
                  >
                    Clear
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Quick Player Highlight Actions */}
          {canManage && uniquePlayers.length > 0 && (
            <div className="mt-4 pt-4 border-t">
              <p className="text-sm font-medium text-blaze-text-secondary mb-2">Quick Player Highlights:</p>
              <div className="flex flex-wrap gap-2">
                {uniquePlayers.map(player => {
                  const playerClipCount = clips.filter(c => c.playerName === player && c.status === 'ready').length;
                  if (playerClipCount === 0) return null;
                  return (
                    <button
                      key={player}
                      onClick={() => createPlayerHighlight(player as string)}
                      disabled={creating}
                      className="px-3 py-1.5 text-sm bg-green-50 text-green-700 hover:bg-green-100 rounded-lg border border-green-200 disabled:opacity-50"
                    >
                      {player} ({playerClipCount})
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Clips Grid */}
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
          </div>
        ) : clips.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-lg shadow">
            <svg className="mx-auto h-12 w-12 text-blaze-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 4v16M17 4v16M3 8h4m10 0h4M3 12h18M3 16h4m10 0h4M4 20h16a1 1 0 001-1V5a1 1 0 00-1-1H4a1 1 0 00-1 1v14a1 1 0 001 1z" />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-blaze-text">No clips</h3>
            <p className="mt-1 text-sm text-blaze-text-muted">Create clips from videos in the video editor.</p>
            <Link href="/videos" className="mt-4 inline-block text-green-600 hover:text-green-800">
              Go to Videos →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {clips.map(clip => (
              <div
                key={clip.id}
                className={`bg-white rounded-lg shadow overflow-hidden hover:shadow-lg transition-shadow ${
                  selectedClips.has(clip.id) ? 'ring-2 ring-green-500' : ''
                }`}
              >
                {/* Thumbnail */}
                <div className="relative aspect-video bg-gray-900">
                  {clip.thumbnailPath && thumbnailUrls[clip.id] ? (
                    <img
                      src={thumbnailUrls[clip.id]}
                      alt={clip.title}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center">
                      <svg className="w-12 h-12 text-blaze-text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                      </svg>
                    </div>
                  )}
                  <div className="absolute bottom-2 right-2 bg-black bg-opacity-75 text-white text-xs px-2 py-1 rounded">
                    {formatDuration(clip.startTime, clip.endTime)}
                  </div>
                  <div className={`absolute top-2 right-2 text-xs px-2 py-1 rounded ${
                    clip.status === 'ready' ? 'bg-green-500 text-white' :
                    clip.status === 'processing' ? 'bg-yellow-500 text-white' :
                    clip.status === 'failed' ? 'bg-red-500 text-white' :
                    'bg-blaze-surface-light0 text-white'
                  }`}>
                    {clip.status}
                  </div>
                  {canManage && clip.status === 'ready' && (
                    <button
                      onClick={() => toggleClipSelection(clip.id)}
                      className={`absolute top-2 left-2 w-6 h-6 rounded border-2 flex items-center justify-center ${
                        selectedClips.has(clip.id)
                          ? 'bg-green-500 border-green-500 text-white'
                          : 'bg-white border-blaze-border'
                      }`}
                    >
                      {selectedClips.has(clip.id) && (
                        <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                      )}
                    </button>
                  )}
                </div>

                {/* Info */}
                <div className="p-3">
                  <h3 className="font-medium text-sm truncate">{clip.title}</h3>
                  <p className="text-xs text-blaze-text-muted truncate">{getVideoTitle(clip.videoId)}</p>
                  <div className="flex items-center gap-2 mt-1">
                    {clip.playerName && (
                      <span className="text-xs text-blaze-text-muted">{clip.playerName}</span>
                    )}
                    {clip.eventType && (
                      <span className="text-xs px-2 py-0.5 bg-blue-100 text-blue-800 rounded">
                        {clip.eventType}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-blaze-text-muted mt-1">{formatDate(clip.createdAt)}</p>

                  {/* Actions */}
                  {canManage && (
                    <div className="flex gap-2 mt-2 pt-2 border-t">
                      {clip.status === 'ready' && (
                        <>
                          <a
                            href={streamUrls[clip.id] || '#'}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-xs text-green-600 hover:text-green-800"
                          >
                            Play
                          </a>
                          <button
                            onClick={() => handleShareClip(clip.id)}
                            className="text-xs text-blue-600 hover:text-blue-800"
                          >
                            Share
                          </button>
                        </>
                      )}
                      <button
                        onClick={() => handleDeleteClip(clip.id)}
                        className="text-xs text-red-600 hover:text-red-800 ml-auto"
                      >
                        Delete
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Create Highlight Modal */}
        {showHighlightModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
              <h2 className="text-xl font-bold mb-4">Create Highlight</h2>
              <p className="text-blaze-text-secondary mb-4">
                Creating highlight with {selectedClips.size} clip{selectedClips.size !== 1 ? 's' : ''}
              </p>
              <form onSubmit={handleCreateHighlight} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Title *</label>
                  <input
                    type="text"
                    value={highlightTitle}
                    onChange={(e) => setHighlightTitle(e.target.value)}
                    className="w-full border border-blaze-border rounded-lg px-3 py-2"
                    placeholder="e.g., Best Goals of the Season"
                    required
                  />
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => setShowHighlightModal(false)}
                    className="px-4 py-2 text-blaze-text-secondary hover:text-blaze-text"
                    disabled={creating}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg disabled:opacity-50"
                    disabled={creating || !highlightTitle}
                  >
                    {creating ? 'Creating...' : 'Create'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Share Modal */}
        {showShareModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
              <h2 className="text-xl font-bold mb-4">Share Clip</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Share Link</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={shareUrl}
                      readOnly
                      className="flex-1 border border-blaze-border rounded-lg px-3 py-2 bg-blaze-surface-light"
                    />
                    <button
                      onClick={() => copyToClipboard(shareUrl)}
                      className="px-4 py-2 bg-blaze-surface-light hover:bg-blaze-surface rounded-lg"
                    >
                      Copy
                    </button>
                  </div>
                </div>
                <div className="flex gap-3">
                  <button
                    onClick={() => shareToWhatsApp(shareUrl)}
                    className="flex-1 bg-green-500 hover:bg-green-600 text-white px-4 py-2 rounded-lg flex items-center justify-center gap-2"
                  >
                    <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                    </svg>
                    WhatsApp
                  </button>
                </div>
                <button
                  onClick={() => setShowShareModal(false)}
                  className="w-full px-4 py-2 text-blaze-text-secondary hover:text-blaze-text"
                >
                  Close
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
