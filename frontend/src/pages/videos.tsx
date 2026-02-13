import { useState, useEffect, useRef } from 'react';
import Layout from '@/components/Layout';
import { videosAPI, matchesAPI, MatchVideo, Match } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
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
  const { isAdmin, isCoach } = useAuth();
  const [videos, setVideos] = useState<MatchVideo[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [uploadTitle, setUploadTitle] = useState('');
  const [uploadMatchId, setUploadMatchId] = useState<number | ''>('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [filterMatchId, setFilterMatchId] = useState<number | ''>('');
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
      ]);
      setVideos(videosData);
      setMatches(matchesData);
    } catch (error) {
      console.error('Error fetching videos:', error);
    } finally {
      setLoading(false);
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedFile || !uploadTitle) return;

    try {
      setUploading(true);
      await videosAPI.upload(selectedFile, uploadTitle, uploadMatchId || undefined);
      setShowUploadModal(false);
      setUploadTitle('');
      setUploadMatchId('');
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      await fetchData();
    } catch (error) {
      console.error('Error uploading video:', error);
      alert(error instanceof Error ? error.message : 'Upload failed');
    } finally {
      setUploading(false);
    }
  }

  async function handleDelete(id: number) {
    if (!confirm('Delete this video and all its clips?')) return;
    try {
      await videosAPI.delete(id);
      await fetchData();
    } catch (error) {
      console.error('Error deleting video:', error);
      alert('Failed to delete video');
    }
  }

  function getMatchLabel(matchId: number | null): string {
    if (!matchId) return 'No match linked';
    const match = matches.find(m => m.id === matchId);
    if (!match) return 'Unknown match';
    return `vs ${match.opponent} (${formatDate(match.date)})`;
  }

  const canManage = isAdmin || isCoach;

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Video Library</h1>
            <p className="text-gray-600">Upload and manage match videos</p>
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
          <label className="block text-sm font-medium text-gray-700 mb-2">Filter by Match</label>
          <select
            value={filterMatchId}
            onChange={(e) => setFilterMatchId(e.target.value ? Number(e.target.value) : '')}
            className="w-full max-w-md border border-gray-300 rounded-lg px-3 py-2"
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
            <h3 className="mt-2 text-sm font-medium text-gray-900">No videos</h3>
            <p className="mt-1 text-sm text-gray-500">Get started by uploading a match video.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {videos.map(video => (
              <div key={video.id} className="bg-white rounded-lg shadow overflow-hidden hover:shadow-lg transition-shadow">
                <Link href={`/videos/${video.id}`}>
                  <div className="relative aspect-video bg-gray-900 cursor-pointer">
                    {video.thumbnail_path ? (
                      <img
                        src={videosAPI.getThumbnailUrl(video.id)}
                        alt={video.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <svg className="w-16 h-16 text-gray-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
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
                    <h3 className="font-semibold text-gray-900 hover:text-green-600 cursor-pointer">{video.title}</h3>
                  </Link>
                  <p className="text-sm text-gray-500 mt-1">{getMatchLabel(video.match_id)}</p>
                  <div className="flex justify-between items-center mt-3">
                    <span className="text-xs text-gray-400">{formatDate(video.created_at)}</span>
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
                  <label className="block text-sm font-medium text-gray-700 mb-1">Title *</label>
                  <input
                    type="text"
                    value={uploadTitle}
                    onChange={(e) => setUploadTitle(e.target.value)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    placeholder="e.g., Full Match vs Eagles"
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Link to Match (optional)</label>
                  <select
                    value={uploadMatchId}
                    onChange={(e) => setUploadMatchId(e.target.value ? Number(e.target.value) : '')}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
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
                  <label className="block text-sm font-medium text-gray-700 mb-1">Video File *</label>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="video/mp4,video/quicktime,video/x-msvideo,video/webm"
                    onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                    className="w-full border border-gray-300 rounded-lg px-3 py-2"
                    required
                  />
                  <p className="text-xs text-gray-500 mt-1">Supported: MP4, MOV, AVI, WebM</p>
                </div>
                <div className="flex justify-end gap-3 pt-4">
                  <button
                    type="button"
                    onClick={() => {
                      setShowUploadModal(false);
                      setUploadTitle('');
                      setUploadMatchId('');
                      setSelectedFile(null);
                    }}
                    className="px-4 py-2 text-gray-600 hover:text-gray-800"
                    disabled={uploading}
                  >
                    Cancel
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
