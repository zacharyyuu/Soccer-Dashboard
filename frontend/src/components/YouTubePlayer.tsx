import { forwardRef, useImperativeHandle, useEffect, useRef, useCallback, useState } from 'react';

export interface YouTubePlayerRef {
  seekTo(seconds: number): void;
  getCurrentTime(): number;
  getDuration(): number;
}

interface YouTubePlayerProps {
  videoId: string;
  className?: string;
  onTimeUpdate?: (currentTime: number) => void;
  onReady?: () => void;
}

/** Load the YouTube IFrame API script once. */
function loadYouTubeAPI(): Promise<void> {
  return new Promise((resolve) => {
    if (window.YT?.Player) {
      resolve();
      return;
    }

    // If the script tag already exists, wait for onReady
    if (document.querySelector('script[src*="youtube.com/iframe_api"]')) {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve();
      };
      return;
    }

    window.onYouTubeIframeAPIReady = () => resolve();
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    document.head.appendChild(tag);
  });
}

const YouTubePlayer = forwardRef<YouTubePlayerRef, YouTubePlayerProps>(
  ({ videoId, className, onTimeUpdate, onReady }, ref) => {
    const [isMounted, setIsMounted] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);
    const playerRef = useRef<YT.Player | null>(null);
    const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

    // Keep callbacks in refs so the interval always sees the latest version
    const onTimeUpdateRef = useRef(onTimeUpdate);
    onTimeUpdateRef.current = onTimeUpdate;

    useImperativeHandle(ref, () => ({
      seekTo(seconds: number) {
        playerRef.current?.seekTo(seconds, true);
      },
      getCurrentTime() {
        return playerRef.current?.getCurrentTime() ?? 0;
      },
      getDuration() {
        return playerRef.current?.getDuration() ?? 0;
      },
    }));

    const startPolling = useCallback(() => {
      if (intervalRef.current) return;
      intervalRef.current = setInterval(() => {
        if (playerRef.current && onTimeUpdateRef.current) {
          try {
            onTimeUpdateRef.current(playerRef.current.getCurrentTime());
          } catch {
            // Player may be destroyed
          }
        }
      }, 250);
    }, []);

    // SSR guard — only render on the client
    useEffect(() => { setIsMounted(true); }, []);

    useEffect(() => {
      if (!isMounted) return;
      let cancelled = false;

      async function init() {
        await loadYouTubeAPI();
        if (cancelled || !containerRef.current) return;

        // Destroy previous player if videoId changed
        if (playerRef.current) {
          playerRef.current.destroy();
          playerRef.current = null;
        }

        // Create a fresh div for the player (YT.Player replaces the element)
        const el = document.createElement('div');
        containerRef.current.innerHTML = '';
        containerRef.current.appendChild(el);

        playerRef.current = new YT.Player(el, {
          videoId,
          playerVars: {
            autoplay: 0,
            rel: 0,
            modestbranding: 1,
          },
          events: {
            onReady: () => {
              if (!cancelled) {
                startPolling();
                onReady?.();
              }
            },
          },
        });
      }

      init();

      return () => {
        cancelled = true;
        if (intervalRef.current) {
          clearInterval(intervalRef.current);
          intervalRef.current = null;
        }
        if (playerRef.current) {
          try {
            playerRef.current.destroy();
          } catch {
            // Already destroyed
          }
          playerRef.current = null;
        }
      };
    }, [videoId, startPolling, onReady, isMounted]);

    if (!isMounted) return <div className={className} />;
    return <div ref={containerRef} className={className} />;
  },
);

YouTubePlayer.displayName = 'YouTubePlayer';

export default YouTubePlayer;
