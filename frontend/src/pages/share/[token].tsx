import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { shareAPI, SharedClip, SharedHighlight } from '@/lib/api';
import Head from 'next/head';

export default function SharePage() {
  const router = useRouter();
  const { token, type } = router.query;

  const [clip, setClip] = useState<SharedClip | null>(null);
  const [highlight, setHighlight] = useState<SharedHighlight | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;

    async function fetchContent() {
      try {
        setLoading(true);
        setError(null);

        // Determine type from URL path
        const path = router.asPath;
        if (path.includes('/share/clip/') || type === 'clip') {
          const clipData = await shareAPI.getClip(token as string);
          setClip(clipData);
        } else if (path.includes('/share/highlight/') || type === 'highlight') {
          const highlightData = await shareAPI.getHighlight(token as string);
          setHighlight(highlightData);
        } else {
          // Try clip first, then highlight
          try {
            const clipData = await shareAPI.getClip(token as string);
            setClip(clipData);
          } catch {
            const highlightData = await shareAPI.getHighlight(token as string);
            setHighlight(highlightData);
          }
        }
      } catch (err) {
        setError('Content not found or link expired');
      } finally {
        setLoading(false);
      }
    }

    fetchContent();
  }, [token, type, router.asPath]);

  function shareToWhatsApp() {
    const url = window.location.href;
    const title = clip?.title || highlight?.title || 'Check out this video';
    window.open(`https://wa.me/?text=${encodeURIComponent(title + ': ' + url)}`, '_blank');
  }

  function copyLink() {
    navigator.clipboard.writeText(window.location.href);
    alert('Link copied to clipboard!');
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-white"></div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <svg className="mx-auto h-16 w-16 text-gray-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
          <h1 className="mt-4 text-xl text-white">{error}</h1>
          <p className="mt-2 text-gray-400">The content you're looking for is not available.</p>
        </div>
      </div>
    );
  }

  const title = clip?.title || highlight?.title || 'Shared Video';
  const streamUrl = clip
    ? shareAPI.getClipStreamUrl(token as string)
    : shareAPI.getHighlightStreamUrl(token as string);

  return (
    <>
      <Head>
        <title>{title} | Soccer Dashboard</title>
        <meta name="description" content={`Watch ${title}`} />
        <meta property="og:title" content={title} />
        <meta property="og:type" content="video.other" />
      </Head>

      <div className="min-h-screen bg-gray-900 flex flex-col">
        {/* Header */}
        <header className="bg-gray-800 border-b border-gray-700 px-4 py-3">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 bg-green-600 rounded-lg flex items-center justify-center">
                <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z" />
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                </svg>
              </div>
              <span className="text-white font-semibold">Soccer Dashboard</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={copyLink}
                className="p-2 text-gray-400 hover:text-white rounded-lg hover:bg-gray-700"
                title="Copy link"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                </svg>
              </button>
              <button
                onClick={shareToWhatsApp}
                className="p-2 text-gray-400 hover:text-green-400 rounded-lg hover:bg-gray-700"
                title="Share on WhatsApp"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
              </button>
            </div>
          </div>
        </header>

        {/* Main content */}
        <main className="flex-1 flex flex-col items-center justify-center p-4">
          <div className="w-full max-w-4xl">
            {/* Video player */}
            <div className="bg-black rounded-lg overflow-hidden shadow-2xl">
              <video
                src={streamUrl}
                controls
                autoPlay
                className="w-full aspect-video"
              />
            </div>

            {/* Info */}
            <div className="mt-4 text-center">
              <h1 className="text-2xl font-bold text-white">{title}</h1>
              {clip && (
                <div className="mt-2 flex items-center justify-center gap-4 text-gray-400">
                  {clip.player_name && <span>{clip.player_name}</span>}
                  {clip.event_type && (
                    <span className="px-2 py-1 bg-gray-700 rounded text-sm">
                      {clip.event_type}
                    </span>
                  )}
                  <span>{Math.floor(clip.duration / 60)}:{String(Math.floor(clip.duration % 60)).padStart(2, '0')}</span>
                </div>
              )}
              {highlight && (
                <div className="mt-2 flex items-center justify-center gap-4 text-gray-400">
                  <span className="px-2 py-1 bg-gray-700 rounded text-sm capitalize">
                    {highlight.highlight_type} Highlight
                  </span>
                  {highlight.duration && (
                    <span>{Math.floor(highlight.duration / 60)}:{String(Math.floor(highlight.duration % 60)).padStart(2, '0')}</span>
                  )}
                </div>
              )}
            </div>

            {/* Share buttons */}
            <div className="mt-6 flex justify-center gap-4">
              <button
                onClick={copyLink}
                className="flex items-center gap-2 px-4 py-2 bg-gray-700 hover:bg-gray-600 text-white rounded-lg"
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 5H6a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2v-1M8 5a2 2 0 002 2h2a2 2 0 002-2M8 5a2 2 0 012-2h2a2 2 0 012 2m0 0h2a2 2 0 012 2v3m2 4H10m0 0l3-3m-3 3l3 3" />
                </svg>
                Copy Link
              </button>
              <button
                onClick={shareToWhatsApp}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 hover:bg-green-500 text-white rounded-lg"
              >
                <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
                  <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
                </svg>
                Share on WhatsApp
              </button>
            </div>
          </div>
        </main>

        {/* Footer */}
        <footer className="py-4 text-center text-gray-500 text-sm">
          Powered by Soccer Dashboard
        </footer>
      </div>
    </>
  );
}
