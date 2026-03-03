import { useState, useEffect, useRef } from 'react';
import Layout from '@/components/Layout';
import { videosAPI, videoUploadAPI, matchesAPI, MatchVideo, Match } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import Link from 'next/link';

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatDuration(seconds: number | null): string {
  if (!seconds) return '--:--';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export default function VideosPage() {
  const { user } = useAuth();
  const { hasCapability } = usePermissions();
  const [videos, setVideos] = useState<MatchVideo[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ progress: number; message: string; phase: string } | null>(null);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadMatchId, setUploadMatchId] = useState<string>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [videoQuality, setVideoQuality] = useState<string>('medium');
  const [filterMatchId, setFilterMatchId] = useState<string>('');
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({});
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    fetchData();
  }, [filterMatchId]);

  async function fetchData() {
    try {
      setLoading(true);
      const [videosData, matchesData] = await Promise.all([
        videosAPI.getAll(filterMatchId || undefined),
        matchesAPI.getAll(),
      ]) as [MatchVideo[], Match[]];
      setVideos(videosData);
      setMatches(matchesData);
    } catch (error) {
      console.error('Error fetching videos:', error);
    } finally {
      setLoading(false);
    }
  }

  // Load thumbnail URLs asynchronously
  useEffect(() => {
    async function loadThumbnails() {
      const urls: Record<string, string> = {};
      await Promise.all(
        videos
          .filter(v => v.thumbnailPath)
          .map(async (v) => {
            try {
              const url = await videosAPI.getThumbnailUrl(v.id);
              if (url) urls[v.id] = url;
            } catch {
              // ignore failed thumbnail loads
            }
          })
      );
      setThumbnailUrls(urls);
    }
    if (videos.length > 0) {
      loadThumbnails();
    }
  }, [videos]);

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile || !uploadTitle) return;

    const CHUNK_SIZE = 5 * 1024 * 1024; // 5 MB chunks
    const totalChunks = Math.ceil(selectedFile.size / CHUNK_SIZE);

    setUploading(true);
    setUploadProgress({ phase: 'initializing', progress: 0, message: `Preparing upload (${formatFileSize(selectedFile.size)})...` });

    try {
      // 1. Initialize chunked upload session on backend
      const { upload_id } = await videoUploadAPI.initUpload({
        filename: selectedFile.name,
        file_size: selectedFile.size,
        match_id: uploadMatchId || '',
        title: uploadTitle,
        quality: videoQuality,
        total_chunks: totalChunks,
      });

      // 2. Upload chunks with progress tracking
      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, selectedFile.size);
        const chunk = selectedFile.slice(start, end);

        await videoUploadAPI.uploadChunk(upload_id, i, chunk);

        const pct = Math.round(((i + 1) / totalChunks) * 100);
        setUploadProgress({
          phase: 'uploading',
          progress: Math.round(pct * 0.7), // 0-70% for upload
          message: `Uploading... ${pct}% (${formatFileSize(end)} / ${formatFileSize(selectedFile.size)})`,
        });
      }

      // 3. Server assembles, compresses with FFmpeg, and uploads to Firebase Storage
      setUploadProgress({ phase: 'compressing', progress: 75, message: 'Server compressing video...' });
      const result = await videoUploadAPI.completeUpload(upload_id);

      setUploadProgress({ phase: 'complete', progress: 100, message: 'Upload complete!' });

      // Reset modal
      setShowUploadModal(false);
      setUploadTitle('');
      setUploadMatchId('');
      setSelectedFile(null);
      setVideoQuality('medium');
      setUploadProgress(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await fetchData();

      if (result.compression?.compression_ratio) {
        alert(`Video uploaded and compressed by ${result.compression.compression_ratio}%`);
      }
    } catch (error) {
      console.error('Error uploading video:', error);
      setUploadProgress({
        phase: 'error',
        progress: 0,
        message: error instanceof Error ? error.message : 'Upload failed',
      });
    } finally {
      setUploading(false);
    }
  }

  function formatFileSize(bytes: number): string {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  async function handleDelete(id: string) {
    if (!confirm('Delete this video and all its clips?')) return;
    try {
      await videosAPI.delete(id);
      await fetchData();
    } catch (error) {
      console.error('Error deleting video:', error);
      alert('Failed to delete video');
    }
  }

  function getMatchLabel(matchId: string | null): string {
    if (!matchId) return 'No match linked';
    const match = matches.find(m => String(m.id) === matchId);
    if (!match) return 'Unknown match';
    return `vs ${match.opponent} (${formatDate(match.date)})`;
  }

  const canManage = hasCapability('manageVideos');

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-blaze-text">Video Library</h1>
            <p className="text-blaze-text-secondary">Upload and manage match videos</p>
          </div>
          {canManage && (
            <button
              onClick={() => setShowUploadModal(true)}
              className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12" />
              </svg>
              Upload Video
            </button>
          )}
        </div>

        {/* Filter */}
        <div className="bg-white rounded-lg shadow p-4">
          <label className="block text-sm font-medium text-blaze-text-secondary mb-2">Filter by Match</label>
          <select
            value={filterMatchId}
            onChange={(e) => setFilterMatchId(e.target.value)}
            className="w-full max-w-md border border-blaze-border rounded-lg px-3 py-2"
          >
            <option value="">All Videos</option>
            {matches.map(match => (
              <option key={match.id} value={match.id}>
                vs {match.opponent} ({formatDate(match.date)})
              </option>
            ))}
          </select>
        </div>

        {/* Video Grid */}
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
          </div>
        ) : videos.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-lg shadow">
            <svg className="mx-auto h-12 w-12 text-gray-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 10l4.553-2.276A1 1 0 0121 8.618v6.764a1 1 0 01-1.447.894L15 14M5 18h8a2 2 0 002-2V8a2 2 0 00-2-2H5a2 2 0 00-2 2v8a2 2 0 002 2z" />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-blaze-text">No videos</h3>
            <p className="mt-1 text-sm text-blaze-text-muted">Get started by uploading a match video.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {videos.map(video => (
              <div key={video.id} className="bg-white rounded-lg shadow overflow-hidden hover:shadow-lg transition-shadow">
                <Link href={`/videos/${video.id}`}>
                  <div className="relative aspect-video bg-gray-900 cursor-pointer">
                    {video.thumbnailPath && thumbnailUrls[video.id] ? (
                      <img
                        src={thumbnailUrls[video.id]}
                        alt={video.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <svg className="w-16 h-16 text-blaze-text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                        </svg>
                      </div>
                    )}
                    <div className="absolute bottom-2 right-2 bg-black bg-opacity-75 text-white text-sm px-2 py-1 rounded">
                      {formatDuration(video.duration)}
                    </div>
                  </div>
                </Link>
                <div className="p-4">
                  <Link href={`/videos/${video.id}`}>
                    <h3 className="font-semibold text-blaze-text hover:text-green-600 cursor-pointer">{video.title}</h3>
                  </Link>
                  <p className="text-sm text-blaze-text-muted mt-1">{getMatchLabel(video.matchId)}</p>
                  <div className="flex justify-between items-center mt-3">
                    <span className="text-xs text-gray-400">{formatDate(video.createdAt)}</span>
                    {canManage && (
                      <button
                        onClick={() => handleDelete(video.id)}
                        className="text-red-600 hover:text-red-800 text-sm"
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

        {/* Upload Modal */}
        {showUploadModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
              <h2 className="text-xl font-bold mb-4">Upload Video</h2>
              <form onSubmit={handleUpload} className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Title *</label>
                  <input
                    type="text"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    className="w-full border border-blaze-border rounded-lg px-3 py-2"
                    placeholder="e.g., Full Match vs Eagles"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Link to Match (optional)</label>
                  <select
                    value={uploadMatchId}
                    onChange={(e) => setUploadMatchId(e.target.value)}
                    className="w-full border border-blaze-border rounded-lg px-3 py-2"
                  >
                    <option value="">No match linked</option>
                    {matches.map(match => (
                      <option key={match.id} value={match.id}>
                        vs {match.opponent} ({formatDate(match.date)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Video File *</label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/mp4,video/quicktime,video/x-msvideo,video/webm"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="w-full border border-blaze-border rounded-lg px-3 py-2"
                    required
                    disabled={uploading}
                  />
                  {selectedFile && (
                    <p className="text-xs text-blaze-text-secondary mt-1">
                      {selectedFile.name} ({formatFileSize(selectedFile.size)})
                    </p>
                  )}
                  <p className="text-xs text-blaze-text-muted mt-1">Supported: MP4, MOV, AVI, WebM (up to 10GB)</p>
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Compression Quality</label>
                  <select
                    value={videoQuality}
                    onChange={(e) => setVideoQuality(e.target.value)}
                    className="w-full border border-blaze-border rounded-lg px-3 py-2"
                    disabled={uploading}
                  >
                    <option value="high">High (1080p) - Larger file</option>
                    <option value="medium">Medium (720p) - Recommended</option>
                    <option value="low">Low (480p) - Smallest file</option>
                  </select>
                  <p className="text-xs text-blaze-text-muted mt-1">Video is compressed on the server before storing</p>
                </div>

                {/* Upload Progress */}
                {uploadProgress && (
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className={uploadProgress.phase === 'error' ? 'text-red-600' : 'text-blaze-text-secondary'}>
                        {uploadProgress.message}
                      </span>
                      <span className="text-blaze-text-muted">{uploadProgress.progress}%</span>
                    </div>
                    <div className="w-full bg-blaze-surface-light rounded-full h-3 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          uploadProgress.phase === 'error' ? 'bg-red-500' :
                          uploadProgress.phase === 'complete' ? 'bg-green-500' :
                          'bg-blue-500'
                        }`}
                        style={{ width: `${uploadProgress.progress}%` }}
                      />
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      if (!uploading) {
                        setShowUploadModal(false);
                        setUploadTitle('');
                        setUploadMatchId('');
                        setSelectedFile(null);
                        setUploadProgress(null);
                      }
                    }}
                    className="px-4 py-2 text-blaze-text-secondary hover:text-gray-800 disabled:opacity-50"
                    disabled={uploading}
                  >
                    {uploading ? 'Please wait...' : 'Cancel'}
                  </button>
                  <button
                    type="submit"
                    className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg disabled:opacity-50"
                    disabled={uploading || !selectedFile || !uploadTitle}
                  >
                    {uploading ? 'Uploading...' : 'Upload'}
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
