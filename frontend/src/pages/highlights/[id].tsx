import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/router';
import Layout from '@/components/Layout';
import { highlightsAPI, clipsAPI, videoProcessingAPI, Highlight, VideoClip, HighlightClipInfo } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import Link from 'next/link';

function formatDuration(startTime: number, endTime: number): string {
  const duration = endTime - startTime;
  const mins = Math.floor(duration / 60);
  const secs = Math.floor(duration % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function HighlightEditorPage() {
  const router = useRouter();
  const { id } = router.query;
  const { hasCapability } = usePermissions();

  const [highlight, setHighlight] = useState<Highlight | null>(null);
  const [availableClips, setAvailableClips] = useState<VideoClip[]>([]);
  const [loading, setLoading] = useState(true);
  const [rendering, setRendering] = useState(false);
  const [pollingStatus, setPollingStatus] = useState(false);
  const [streamUrl, setStreamUrl] = useState<string>('');
  const [clipThumbnailUrls, setClipThumbnailUrls] = useState<Record<string, string>>({});

  // Drag state
  const [draggedIndex, setDraggedIndex] = useState<number | null>(null);

  // Add clips modal
  const [showAddModal, setShowAddModal] = useState(false);
  const [selectedClipIds, setSelectedClipIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (id) {
      fetchData();
    }
  }, [id]);

  // Poll for status when rendering
  useEffect(() => {
    if (!pollingStatus || !highlight) return;

    const interval = setInterval(async () => {
      try {
        const status = await videoProcessingAPI.getHighlightStatus(Number(highlight.id));
        if (status.status === 'ready' || status.status === 'failed') {
          setPollingStatus(false);
          fetchData();
        }
      } catch (error) {
        console.error('Error polling status:', error);
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [pollingStatus, highlight]);

  async function fetchData() {
    try {
      setLoading(true);
      const [highlightData, clipsData] = await Promise.all([
        highlightsAPI.getOne(String(id)),
        clipsAPI.getAll({ status: 'ready' }),
      ]);
      setHighlight(highlightData);

      // Filter out clips already in highlight
      const existingClipIds = new Set(highlightData.clips?.map(c => c.clipId) || []);
      setAvailableClips(clipsData.filter(c => !existingClipIds.has(c.id)));
    } catch (error) {
      console.error('Error fetching highlight:', error);
      alert('Failed to load highlight');
      router.push('/highlights');
    } finally {
      setLoading(false);
    }
  }

  // Load stream URL when highlight is ready
  useEffect(() => {
    if (highlight?.status === 'ready') {
      highlightsAPI.getStreamUrl(highlight.id)
        .then(url => setStreamUrl(url))
        .catch(err => console.error('Error loading stream URL:', err));
    }
  }, [highlight?.id, highlight?.status]);

  // Load clip thumbnail URLs
  useEffect(() => {
    async function loadClipThumbnails() {
      const urls: Record<string, string> = {};
      const allClipIds = [
        ...(highlight?.clips?.map(c => c.clipId) || []),
        ...availableClips.map(c => c.id),
      ];
      await Promise.all(
        allClipIds.map(async (clipId) => {
          try {
            const url = await clipsAPI.getThumbnailUrl(clipId);
            if (url) urls[clipId] = url;
          } catch {
            // ignore
          }
        })
      );
      setClipThumbnailUrls(urls);
    }
    if ((highlight?.clips && highlight.clips.length > 0) || availableClips.length > 0) {
      loadClipThumbnails();
    }
  }, [highlight?.clips, availableClips]);

  const handleDragStart = (index: number) => {
    setDraggedIndex(index);
  };

  const handleDragOver = (e: React.DragEvent, index: number) => {
    e.preventDefault();
    if (draggedIndex === null || draggedIndex === index) return;

    // Reorder clips locally
    const clips = [...(highlight?.clips || [])];
    const [draggedClip] = clips.splice(draggedIndex, 1);
    clips.splice(index, 0, draggedClip);

    // Update order indices
    clips.forEach((clip, i) => {
      clip.orderIndex = i;
    });

    setHighlight(prev => prev ? { ...prev, clips } : null);
    setDraggedIndex(index);
  };

  const handleDragEnd = async () => {
    if (draggedIndex === null || !highlight) return;

    const clipOrder = highlight.clips?.map(c => c.clipId) || [];
    try {
      await highlightsAPI.reorderClips(highlight.id, clipOrder);
    } catch (error) {
      console.error('Error reordering clips:', error);
      // Refetch to restore original order
      fetchData();
    }

    setDraggedIndex(null);
  };

  async function handleRemoveClip(clipId: string) {
    if (!highlight) return;
    try {
      await highlightsAPI.removeClip(highlight.id, clipId);
      await fetchData();
    } catch (error) {
      console.error('Error removing clip:', error);
      alert('Failed to remove clip');
    }
  }

  async function handleAddClips() {
    if (!highlight || selectedClipIds.size === 0) return;
    try {
      await highlightsAPI.addClips(highlight.id, Array.from(selectedClipIds));
      setShowAddModal(false);
      setSelectedClipIds(new Set());
      await fetchData();
    } catch (error) {
      console.error('Error adding clips:', error);
      alert('Failed to add clips');
    }
  }

  async function handleRender() {
    if (!highlight) return;
    try {
      setRendering(true);
      await videoProcessingAPI.renderHighlight(Number(highlight.id));
      setPollingStatus(true);
      setHighlight(prev => prev ? { ...prev, status: 'processing' } : null);
    } catch (error) {
      console.error('Error starting render:', error);
      alert(error instanceof Error ? error.message : 'Failed to start render');
    } finally {
      setRendering(false);
    }
  }

  function toggleClipSelection(clipId: string) {
    const newSelection = new Set(selectedClipIds);
    if (newSelection.has(clipId)) {
      newSelection.delete(clipId);
    } else {
      newSelection.add(clipId);
    }
    setSelectedClipIds(newSelection);
  }

  const canManage = hasCapability('manageHighlights');
  const totalDuration = highlight?.clips?.reduce((total, c) => {
    if (c.clip) {
      return total + (c.clip.endTime - c.clip.startTime);
    }
    return total;
  }, 0) || 0;

  if (loading) {
    return (
      <Layout>
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
        </div>
      </Layout>
    );
  }

  if (!highlight) {
    return (
      <Layout>
        <div className="text-center py-12">
          <p className="text-gray-500">Highlight not found</p>
        </div>
      </Layout>
    );
  }

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <Link href="/highlights" className="text-gray-500 hover:text-gray-700">
              <svg className="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 19l-7-7 7-7" />
              </svg>
            </Link>
            <div>
              <h1 className="text-2xl font-bold text-gray-900">{highlight.title}</h1>
              <p className="text-gray-600">
                {highlight.clips?.length || 0} clips | {Math.floor(totalDuration / 60)}:{String(Math.floor(totalDuration % 60)).padStart(2, '0')} total
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className={`px-3 py-1 rounded text-sm ${
              highlight.status === 'ready' ? 'bg-green-100 text-green-800' :
              highlight.status === 'processing' ? 'bg-yellow-100 text-yellow-800' :
              highlight.status === 'failed' ? 'bg-red-100 text-red-800' :
              'bg-gray-100 text-gray-800'
            }`}>
              {highlight.status === 'processing' ? 'Rendering...' : highlight.status}
            </span>
            {highlight.status === 'ready' && streamUrl && (
              <a
                href={streamUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg"
              >
                Play
              </a>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Clips List */}
          <div className="lg:col-span-2 bg-white rounded-lg shadow p-4">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Clips in Highlight</h2>
              {canManage && (
                <button
                  onClick={() => setShowAddModal(true)}
                  className="text-green-600 hover:text-green-800 flex items-center gap-1"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
                  </svg>
                  Add Clips
                </button>
              )}
            </div>

            {!highlight.clips || highlight.clips.length === 0 ? (
              <div className="text-center py-8 text-gray-500">
                <p>No clips in this highlight yet.</p>
                <button
                  onClick={() => setShowAddModal(true)}
                  className="mt-2 text-green-600 hover:text-green-800"
                >
                  Add clips to get started
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                {highlight.clips.sort((a, b) => a.orderIndex - b.orderIndex).map((highlightClip, index) => (
                  <div
                    key={highlightClip.clipId}
                    draggable={canManage}
                    onDragStart={() => handleDragStart(index)}
                    onDragOver={(e) => handleDragOver(e, index)}
                    onDragEnd={handleDragEnd}
                    className={`flex items-center gap-4 p-3 border rounded-lg cursor-move hover:bg-gray-50 ${
                      draggedIndex === index ? 'opacity-50 border-green-500' : ''
                    }`}
                  >
                    {/* Drag handle */}
                    {canManage && (
                      <div className="text-gray-400">
                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                          <path d="M8 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM8 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM8 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM14 6a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM14 12a2 2 0 1 1-4 0 2 2 0 0 1 4 0zM14 18a2 2 0 1 1-4 0 2 2 0 0 1 4 0z"/>
                        </svg>
                      </div>
                    )}

                    {/* Order number */}
                    <div className="w-8 h-8 bg-gray-100 rounded-full flex items-center justify-center text-sm font-medium">
                      {index + 1}
                    </div>

                    {/* Thumbnail */}
                    <div className="w-24 h-14 bg-gray-900 rounded overflow-hidden flex-shrink-0">
                      {clipThumbnailUrls[highlightClip.clipId] ? (
                        <img
                          src={clipThumbnailUrls[highlightClip.clipId]}
                          alt={highlightClip.clip?.title}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex items-center justify-center">
                          <svg className="w-8 h-8 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                          </svg>
                        </div>
                      )}
                    </div>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium truncate">{highlightClip.clip?.title || `Clip ${highlightClip.clipId}`}</h3>
                      <div className="flex items-center gap-2 text-sm text-gray-500">
                        {highlightClip.clip && (
                          <span>{formatDuration(highlightClip.clip.startTime, highlightClip.clip.endTime)}</span>
                        )}
                        {highlightClip.clip?.playerName && (
                          <span>| {highlightClip.clip.playerName}</span>
                        )}
                        {highlightClip.clip?.eventType && (
                          <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded text-xs">
                            {highlightClip.clip.eventType}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Remove button */}
                    {canManage && (
                      <button
                        onClick={() => handleRemoveClip(highlightClip.clipId)}
                        className="text-red-600 hover:text-red-800 p-2"
                      >
                        <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                        </svg>
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Actions Panel */}
          <div className="space-y-4">
            {/* Render Card */}
            <div className="bg-white rounded-lg shadow p-4">
              <h2 className="text-lg font-semibold mb-4">Render Highlight</h2>
              <p className="text-sm text-gray-600 mb-4">
                Combine all clips into a single video file.
              </p>
              {highlight.status === 'processing' ? (
                <div className="flex items-center gap-2 text-yellow-600">
                  <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-yellow-600"></div>
                  Rendering in progress...
                </div>
              ) : (
                <button
                  onClick={handleRender}
                  disabled={rendering || !highlight.clips?.length}
                  className="w-full bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg disabled:opacity-50"
                >
                  {rendering ? 'Starting...' : 'Render Highlight'}
                </button>
              )}
              {highlight.status === 'failed' && (
                <p className="text-red-600 text-sm mt-2">
                  Render failed. Try again or check clip files.
                </p>
              )}
            </div>

            {/* Preview Card */}
            {highlight.status === 'ready' && streamUrl && (
              <div className="bg-white rounded-lg shadow p-4">
                <h2 className="text-lg font-semibold mb-4">Preview</h2>
                <video
                  src={streamUrl}
                  controls
                  className="w-full rounded"
                />
              </div>
            )}

            {/* Info Card */}
            <div className="bg-white rounded-lg shadow p-4">
              <h2 className="text-lg font-semibold mb-4">Details</h2>
              <dl className="space-y-2 text-sm">
                <div>
                  <dt className="text-gray-500">Type</dt>
                  <dd className="font-medium capitalize">{highlight.highlightType}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Clips</dt>
                  <dd className="font-medium">{highlight.clips?.length || 0}</dd>
                </div>
                <div>
                  <dt className="text-gray-500">Total Duration</dt>
                  <dd className="font-medium">{Math.floor(totalDuration / 60)}:{String(Math.floor(totalDuration % 60)).padStart(2, '0')}</dd>
                </div>
              </dl>
            </div>
          </div>
        </div>

        {/* Add Clips Modal */}
        {showAddModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 max-w-2xl w-full mx-4 max-h-[80vh] overflow-hidden flex flex-col">
              <h2 className="text-xl font-bold mb-4">Add Clips</h2>

              {availableClips.length === 0 ? (
                <p className="text-gray-500">No more clips available to add.</p>
              ) : (
                <div className="flex-1 overflow-y-auto space-y-2">
                  {availableClips.map(clip => (
                    <div
                      key={clip.id}
                      onClick={() => toggleClipSelection(clip.id)}
                      className={`flex items-center gap-4 p-3 border rounded-lg cursor-pointer hover:bg-gray-50 ${
                        selectedClipIds.has(clip.id) ? 'border-green-500 bg-green-50' : ''
                      }`}
                    >
                      {/* Checkbox */}
                      <div className={`w-5 h-5 rounded border-2 flex items-center justify-center ${
                        selectedClipIds.has(clip.id)
                          ? 'bg-green-500 border-green-500 text-white'
                          : 'border-gray-300'
                      }`}>
                        {selectedClipIds.has(clip.id) && (
                          <svg className="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                          </svg>
                        )}
                      </div>

                      {/* Thumbnail */}
                      <div className="w-20 h-12 bg-gray-900 rounded overflow-hidden flex-shrink-0">
                        {clipThumbnailUrls[clip.id] ? (
                          <img
                            src={clipThumbnailUrls[clip.id]}
                            alt={clip.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center">
                            <svg className="w-6 h-6 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                            </svg>
                          </div>
                        )}
                      </div>

                      {/* Info */}
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium truncate">{clip.title}</h3>
                        <div className="flex items-center gap-2 text-sm text-gray-500">
                          <span>{formatDuration(clip.startTime, clip.endTime)}</span>
                          {clip.playerName && <span>| {clip.playerName}</span>}
                          {clip.eventType && (
                            <span className="px-2 py-0.5 bg-blue-100 text-blue-800 rounded text-xs">
                              {clip.eventType}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex justify-end gap-3 pt-4 mt-4 border-t">
                <button
                  onClick={() => {
                    setShowAddModal(false);
                    setSelectedClipIds(new Set());
                  }}
                  className="px-4 py-2 text-gray-600 hover:text-gray-800"
                >
                  Cancel
                </button>
                <button
                  onClick={handleAddClips}
                  disabled={selectedClipIds.size === 0}
                  className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg disabled:opacity-50"
                >
                  Add {selectedClipIds.size > 0 ? `(${selectedClipIds.size})` : ''}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Layout>
  );
}
