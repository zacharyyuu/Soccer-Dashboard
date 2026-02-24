import { useState, useEffect } from 'react';
import Layout from '@/components/Layout';
import { highlightsAPI, Highlight } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import Link from 'next/link';

function formatDate(dateString: string): string {
  const date = new Date(dateString);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function getHighlightTypeLabel(type: string): string {
  switch (type) {
    case 'match': return 'Match Highlights';
    case 'player': return 'Player Highlights';
    case 'custom': return 'Custom Highlights';
    default: return type;
  }
}

function getHighlightTypeColor(type: string): string {
  switch (type) {
    case 'match': return 'bg-blue-100 text-blue-800';
    case 'player': return 'bg-purple-100 text-purple-800';
    case 'custom': return 'bg-blaze-surface-light text-blaze-text';
    default: return 'bg-blaze-surface-light text-blaze-text';
  }
}

export default function HighlightsPage() {
  const { hasCapability } = usePermissions();
  const [highlights, setHighlights] = useState<Highlight[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterType, setFilterType] = useState('');
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({});
  const [streamUrls, setStreamUrls] = useState<Record<string, string>>({});

  // Share modal
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareUrl, setShareUrl] = useState('');

  useEffect(() => {
    fetchData();
  }, [filterType]);

  async function fetchData() {
    try {
      setLoading(true);
      const data = await highlightsAPI.getAll({
        highlightType: filterType || undefined,
      });
      setHighlights(data);
    } catch (error) {
      console.error('Error fetching highlights:', error);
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
        highlights.map(async (h) => {
          try {
            if (h.thumbnailPath) {
              const url = await highlightsAPI.getThumbnailUrl(h.id);
              if (url) thumbs[h.id] = url;
            }
            if (h.status === 'ready') {
              const url = await highlightsAPI.getStreamUrl(h.id);
              streams[h.id] = url;
            }
          } catch {
            // ignore failed URL loads
          }
        })
      );
      setThumbnailUrls(thumbs);
      setStreamUrls(streams);
    }
    if (highlights.length > 0) {
      loadUrls();
    }
  }, [highlights]);

  async function handleShare(highlightId: string) {
    try {
      const response = await highlightsAPI.share(highlightId);
      const fullUrl = `${window.location.origin}${response.shareUrl}`;
      setShareUrl(fullUrl);
      setShowShareModal(true);
    } catch (error) {
      console.error('Error sharing highlight:', error);
      alert('Failed to generate share link');
    }
  }

  async function handleDelete(highlightId: string) {
    if (!confirm('Delete this highlight?')) return;
    try {
      await highlightsAPI.delete(highlightId);
      await fetchData();
    } catch (error) {
      console.error('Error deleting highlight:', error);
      alert('Failed to delete highlight');
    }
  }

  function copyToClipboard(text: string) {
    navigator.clipboard.writeText(text);
    alert('Link copied to clipboard!');
  }

  function shareToWhatsApp(url: string) {
    window.open(`https://wa.me/?text=${encodeURIComponent('Check out this highlight reel: ' + url)}`, '_blank');
  }

  const canManage = hasCapability('manageHighlights');

  return (
    <Layout>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-2xl font-bold text-blaze-text">Highlights</h1>
            <p className="text-blaze-text-secondary">View and manage highlight reels</p>
          </div>
          {canManage && (
            <Link
              href="/clips"
              className="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg flex items-center gap-2"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 4v16m8-8H4" />
              </svg>
              Create from Clips
            </Link>
          )}
        </div>

        {/* Filter */}
        <div className="bg-white rounded-lg shadow p-4">
          <label className="block text-sm font-medium text-blaze-text-secondary mb-2">Filter by Type</label>
          <select
            value={filterType}
            onChange={(e) => setFilterType(e.target.value)}
            className="w-full max-w-md border border-gray-300 rounded-lg px-3 py-2"
          >
            <option value="">All Types</option>
            <option value="match">Match Highlights</option>
            <option value="player">Player Highlights</option>
            <option value="custom">Custom Highlights</option>
          </select>
        </div>

        {/* Highlights Grid */}
        {loading ? (
          <div className="flex justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
          </div>
        ) : highlights.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-lg shadow">
            <svg className="mx-auto h-12 w-12 text-blaze-text-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
            </svg>
            <h3 className="mt-2 text-sm font-medium text-blaze-text">No highlights</h3>
            <p className="mt-1 text-sm text-blaze-text-muted">Create highlights by selecting clips.</p>
            <Link href="/clips" className="mt-4 inline-block text-green-600 hover:text-green-800">
              Go to Clips →
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {highlights.map(highlight => (
              <div key={highlight.id} className="bg-white rounded-lg shadow overflow-hidden hover:shadow-lg transition-shadow">
                {/* Thumbnail */}
                <Link href={`/highlights/${highlight.id}`}>
                  <div className="relative aspect-video bg-gray-900 cursor-pointer">
                    {highlight.thumbnailPath && thumbnailUrls[highlight.id] ? (
                      <img
                        src={thumbnailUrls[highlight.id]}
                        alt={highlight.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <svg className="w-16 h-16 text-blaze-text-secondary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 11H5m14 0a2 2 0 012 2v6a2 2 0 01-2 2H5a2 2 0 01-2-2v-6a2 2 0 012-2m14 0V9a2 2 0 00-2-2M5 11V9a2 2 0 012-2m0 0V5a2 2 0 012-2h6a2 2 0 012 2v2M7 7h10" />
                        </svg>
                      </div>
                    )}
                    <div className={`absolute top-2 right-2 text-xs px-2 py-1 rounded ${
                      highlight.status === 'ready' ? 'bg-green-500 text-white' :
                      highlight.status === 'processing' ? 'bg-yellow-500 text-white' :
                      highlight.status === 'failed' ? 'bg-red-500 text-white' :
                      'bg-gray-500 text-white'
                    }`}>
                      {highlight.status}
                    </div>
                  </div>
                </Link>

                {/* Info */}
                <div className="p-4">
                  <Link href={`/highlights/${highlight.id}`}>
                    <h3 className="font-semibold text-blaze-text hover:text-green-600 cursor-pointer">{highlight.title}</h3>
                  </Link>
                  <div className="flex items-center gap-2 mt-2">
                    <span className={`text-xs px-2 py-1 rounded ${getHighlightTypeColor(highlight.highlightType)}`}>
                      {getHighlightTypeLabel(highlight.highlightType)}
                    </span>
                  </div>
                  <p className="text-sm text-blaze-text-muted mt-2">{formatDate(highlight.createdAt)}</p>

                  {/* Actions */}
                  <div className="flex gap-3 mt-4 pt-4 border-t">
                    <Link
                      href={`/highlights/${highlight.id}`}
                      className="text-sm text-green-600 hover:text-green-800"
                    >
                      Edit
                    </Link>
                    {highlight.status === 'ready' && (
                      <>
                        <a
                          href={streamUrls[highlight.id] || '#'}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-blue-600 hover:text-blue-800"
                        >
                          Play
                        </a>
                        <button
                          onClick={() => handleShare(highlight.id)}
                          className="text-sm text-purple-600 hover:text-purple-800"
                        >
                          Share
                        </button>
                      </>
                    )}
                    {canManage && (
                      <button
                        onClick={() => handleDelete(highlight.id)}
                        className="text-sm text-red-600 hover:text-red-800 ml-auto"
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

        {/* Share Modal */}
        {showShareModal && (
          <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
            <div className="bg-white rounded-lg p-6 max-w-md w-full mx-4">
              <h2 className="text-xl font-bold mb-4">Share Highlight</h2>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Share Link</label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={shareUrl}
                      readOnly
                      className="flex-1 border border-gray-300 rounded-lg px-3 py-2 bg-gray-50"
                    />
                    <button
                      onClick={() => copyToClipboard(shareUrl)}
                      className="px-4 py-2 bg-blaze-surface-light hover:bg-gray-200 rounded-lg"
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
