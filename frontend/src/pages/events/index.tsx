import { useEffect, useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/router';
import { Upload, Filter, Trash2, MapPin, Play, Video, MessageCircle, X, Check, Square, CheckSquare, Share2, Film, Scissors, AlertTriangle, FileText, Loader2, Database, BarChart3, Plus, ChevronDown, ChevronUp, Star, Eye, Pencil, Link as LinkIcon } from 'lucide-react';
import { matchesAPI, chatAPI, videosAPI, clipsAPI, highlightsAPI, unifiedEventsAPI, pipelineAPI, videoProcessingAPI, videoUploadAPI, statsAPI, playersAPI, Match, MatchCreate, UnifiedEvent, UnifiedEventCreate, Conversation, ParticipantInfo, MatchVideo, VideoClip, Highlight, ImportResult, SourceFormat, isProgressiveAction, Player, PlayerStatsCreate, UploadProgress } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { resolvePlayer, normalizePlayerName, isJunkName } from '@/lib/playerUtils';
import { extractYouTubeVideoId, isYouTubeUrl } from '@/lib/youtubeUtils';
import YouTubePlayer, { type YouTubePlayerRef } from '@/components/YouTubePlayer';

// WhatsApp icon component
function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
  );
}


interface Event {
  id: string;
  matchId: string;
  team: string;
  player: string;
  eventType: string;
  mins: number;
  secs: number;
  outcome: string | null;
  x: number;
  y: number;
  x2: number | null;
  y2: number | null;
}

function fromUnified(e: UnifiedEvent): Event {
  return {
    id: e.id,
    matchId: e.matchId,
    team: e.team,
    player: e.playerName || 'Unknown',
    eventType: e.eventType,
    mins: Math.floor(e.timestamp / 60),
    secs: Math.floor(e.timestamp % 60),
    outcome: e.outcome || null,
    x: e.x,
    y: e.y,
    x2: e.endX ?? null,
    y2: e.endY ?? null,
  };
}

export default function EventsPage() {
  const router = useRouter();
  const { user, authMode, isLoading, isAuthenticated } = useAuth();
  const [allEvents, setAllEvents] = useState<Event[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({ team: '', player: '', eventTypes: [] as string[], matchId: '' });
  const [showEventTypeDropdown, setShowEventTypeDropdown] = useState(false);
  const [players, setPlayers] = useState<string[]>([]);
  const [eventTypes, setEventTypes] = useState<string[]>([]);
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);
  const [showLoadModal, setShowLoadModal] = useState(false);

  // Multi-select state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedEvents, setSelectedEvents] = useState<Set<string>>(new Set());

  // Share to chat state
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareEvents, setShareEvents] = useState<Event[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [chatUsers, setChatUsers] = useState<ParticipantInfo[]>([]);
  const [shareMessage, setShareMessage] = useState('');
  const [sharing, setSharing] = useState(false);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [showNewChatOption, setShowNewChatOption] = useState(false);
  const [selectedNewChatUser, setSelectedNewChatUser] = useState<string | null>(null);
  const [shareTarget, setShareTarget] = useState<'app' | 'whatsapp'>('app');

  // Create clips state
  const [showCreateClipsModal, setShowCreateClipsModal] = useState(false);
  const [videos, setVideos] = useState<MatchVideo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<string | null>(null);
  const [creatingClips, setCreatingClips] = useState(false);
  const [clipPadding, setClipPadding] = useState({ before: 5, after: 10 });

  // Match Video panel state
  const [matchVideo, setMatchVideo] = useState<MatchVideo | null>(null);
  const [videoStreamUrl, setVideoStreamUrl] = useState<string | null>(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState<UploadProgress | null>(null);
  const [videoPanelOpen, setVideoPanelOpen] = useState(true);
  const [videoQuality, setVideoQuality] = useState<'high' | 'medium' | 'low'>('medium');
  const videoPlayerRef = useRef<HTMLVideoElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const [youtubeUrlInput, setYoutubeUrlInput] = useState('');
  const youtubePlayerRef = useRef<YouTubePlayerRef>(null);
  const [youtubeDownloading, setYoutubeDownloading] = useState(false);

  // Clip Action modal state (shown after clip creation)
  const [showClipActionModal, setShowClipActionModal] = useState(false);
  const [createdClipIds, setCreatedClipIds] = useState<string[]>([]);
  const [createdClipVideoId, setCreatedClipVideoId] = useState<string | null>(null);

  // Inline edit state
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState<{ player: string; team: string; eventType: string; outcome: string }>({ player: '', team: '', eventType: '', outcome: '' });

  const taggerFileInputRef = useRef<HTMLInputElement>(null);
  const [taggerImporting, setTaggerImporting] = useState(false);
  const [generatingStats, setGeneratingStats] = useState(false);
  const [lastMinutesData, setLastMinutesData] = useState<Map<string, number> | null>(null);
  const [showNewMatch, setShowNewMatch] = useState(false);
  const [newMatch, setNewMatch] = useState({ opponent: '', team: '', date: new Date().toISOString().split('T')[0], venue: '', matchId: '' });
  const eventTypeDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isLoading && isAuthenticated) fetchData();
  }, [isLoading, isAuthenticated]);

  // Auto-detect match video when matchId or videos change
  useEffect(() => {
    if (filters.matchId && videos.length > 0) {
      const found = videos.find(v => v.matchId === filters.matchId);
      if (found) {
        setMatchVideo(found);
        // YouTube-only videos (not yet downloaded) don't have a stream URL — use embed instead
        if (found.youtubeVideoId && !found.storagePath && !found.backendStreamUrl) {
          setVideoStreamUrl(null);
        } else {
          videosAPI.getStreamUrl(found.id).then(url => {
            setVideoStreamUrl(url);
          }).catch(() => setVideoStreamUrl(null));
        }
      } else {
        setMatchVideo(null);
        setVideoStreamUrl(null);
      }
    } else {
      setMatchVideo(null);
      setVideoStreamUrl(null);
    }
  }, [filters.matchId, videos]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (eventTypeDropdownRef.current && !eventTypeDropdownRef.current.contains(event.target as Node)) {
        setShowEventTypeDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const [fetchError, setFetchError] = useState<string | null>(null);

  async function fetchData() {
    try {
      setFetchError(null);
      // Use allSettled so one failure doesn't prevent other data from loading
      const [eventsResult, matchesResult, videosResult] = await Promise.allSettled([
        unifiedEventsAPI.getAllFlat(),
        matchesAPI.getAll(),
        videosAPI.getAll(),
      ]);

      const errors: string[] = [];

      if (eventsResult.status === 'fulfilled') {
        const converted = eventsResult.value.map(fromUnified);
        setAllEvents(converted);
        // Build set of opponent team names so we exclude them from player dropdown
        const opponentTeams = new Set<string>();
        if (matchesResult.status === 'fulfilled') {
          matchesResult.value.forEach(m => {
            if (m.opponent) opponentTeams.add(m.opponent.toLowerCase().trim());
          });
        }
        // Deduplicate players case-insensitively, keeping first-seen casing
        const playerMap = new Map<string, string>();
        converted
          .filter(e => !e.team || !opponentTeams.has(e.team.toLowerCase().trim()))
          .forEach(e => {
            if (e.player === 'Unknown' || isJunkName(e.player)) return;
            const key = e.player.toLowerCase();
            if (!playerMap.has(key)) playerMap.set(key, e.player);
          });
        const typeSet = new Set(converted.map(e => e.eventType));
        setPlayers(Array.from(playerMap.values()).sort());
        setEventTypes(Array.from(typeSet).sort());
      } else {
        errors.push(`Events: ${eventsResult.reason}`);
        console.error('Failed to fetch events:', eventsResult.reason);
      }

      if (matchesResult.status === 'fulfilled') {
        setMatches(matchesResult.value);
      } else {
        errors.push(`Matches: ${matchesResult.reason}`);
        console.error('Failed to fetch matches:', matchesResult.reason);
      }

      if (videosResult.status === 'fulfilled') {
        setVideos(videosResult.value);
      } else {
        errors.push(`Videos: ${videosResult.reason}`);
        console.error('Failed to fetch videos:', videosResult.reason);
      }

      if (errors.length > 0) {
        setFetchError(errors.join(' | '));
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
      setFetchError(String(error));
    } finally {
      setLoading(false);
    }
  }

  // Client-side filtering — avoids Firestore composite index requirements
  const events = allEvents.filter(e => {
    if (filters.matchId && e.matchId !== filters.matchId) return false;
    if (filters.team && e.team !== filters.team) return false;
    if (filters.player && e.player.toLowerCase() !== filters.player.toLowerCase()) return false;
    if (filters.eventTypes.length > 0 && !filters.eventTypes.includes(e.eventType)) return false;
    return true;
  });

  function toggleEventType(eventType: string) {
    setFilters(prev => ({
      ...prev,
      eventTypes: prev.eventTypes.includes(eventType)
        ? prev.eventTypes.filter(t => t !== eventType)
        : [...prev.eventTypes, eventType]
    }));
  }

  async function handleTaggerCSVImport(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setTaggerImporting(true);
    try {
      const text = await file.text();
      const lines = text.trim().split('\n');
      if (lines.length < 2) { alert('CSV file is empty'); return; }

      const headers = lines[0].split(',').map(h => h.trim());

      // Pre-scan for # match_info and # player_minutes sections
      let matchInfoData: { homeTeam: string; awayTeam: string; date: string } | null = null;
      const minutesData = new Map<string, number>();

      let currentSection: string | null = null;
      let sectionHeaders: string[] = [];
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        if (line === '# match_info') {
          currentSection = 'match_info';
          sectionHeaders = [];
          continue;
        }
        if (line === '# player_minutes') {
          currentSection = 'player_minutes';
          sectionHeaders = [];
          continue;
        }
        if (line === '' || line.startsWith('#')) {
          if (line.startsWith('#')) { currentSection = null; sectionHeaders = []; }
          continue;
        }
        if (currentSection && sectionHeaders.length === 0) {
          sectionHeaders = line.split(',').map(h => h.trim());
          continue;
        }
        if (currentSection === 'match_info' && sectionHeaders.length > 0) {
          const vals = line.split(',').map(v => v.trim());
          const row: Record<string, string> = {};
          sectionHeaders.forEach((h, idx) => { row[h] = vals[idx] || ''; });
          matchInfoData = {
            homeTeam: row['home_team'] || '',
            awayTeam: row['away_team'] || '',
            date: row['date'] || '',
          };
        }
        if (currentSection === 'player_minutes' && sectionHeaders.length > 0) {
          const vals = line.split(',').map(v => v.trim());
          const row: Record<string, string> = {};
          sectionHeaders.forEach((h, idx) => { row[h] = vals[idx] || ''; });
          const name = row['player_name'] || '';
          const mins = parseInt(row['minutes_played']) || 0;
          if (name) minutesData.set(name, mins);
        }
      }

      // Auto-detect match_id from CSV (tagger includes it per row)
      // CSV match_id takes priority over the filter dropdown to prevent
      // accidentally importing into the wrong match
      const matchIdColIdx = headers.indexOf('match_id');
      let matchId = '';
      if (matchIdColIdx >= 0) {
        const firstRow = lines[1].split(',').map(v => v.trim());
        matchId = firstRow[matchIdColIdx] || '';
      }
      if (!matchId) matchId = filters.matchId || '';

      // If we have a match ID from CSV, ensure the match doc exists in Firestore
      if (matchId && matchIdColIdx >= 0) {
        const exists = await matchesAPI.exists(matchId);
        if (!exists) {
          // Use match_info section data if available, fall back to first row team column
          const team = matchInfoData?.homeTeam || (() => {
            const firstRow = lines[1].split(',').map(v => v.trim());
            const teamIdx = headers.indexOf('team');
            return teamIdx >= 0 ? firstRow[teamIdx] : '';
          })();
          const opponent = matchInfoData?.awayTeam || 'Unknown Opponent';
          const date = matchInfoData?.date || new Date().toISOString().split('T')[0];
          await matchesAPI.createWithId(matchId, {
            opponent,
            team,
            date,
          });
          // Refresh matches list
          const updatedMatches = await matchesAPI.getAll();
          setMatches(updatedMatches);
          setFilters(prev => ({ ...prev, matchId }));
        } else {
          // Match exists — update with CSV match_info if available
          if (matchInfoData) {
            const updates: Record<string, string> = {};
            if (matchInfoData.homeTeam) updates.team = matchInfoData.homeTeam;
            if (matchInfoData.awayTeam) updates.opponent = matchInfoData.awayTeam;
            if (matchInfoData.date) updates.date = matchInfoData.date;
            if (Object.keys(updates).length > 0) {
              await matchesAPI.update(matchId, updates);
              const updatedMatches = await matchesAPI.getAll();
              setMatches(updatedMatches);
            }
          }
          if (!filters.matchId) {
            setFilters(prev => ({ ...prev, matchId }));
          }
        }
      }

      // Map tagger event types to dashboard unified event types
      const TYPE_MAP: Record<string, { eventType: string; mapOutcome: (o: string) => { outcome: string | null; subType: string | null; eventType?: string } }> = {
        PASS: { eventType: 'Pass', mapOutcome: (o) => ({ outcome: o === 'Complete' || o === 'Key Pass' ? 'Success' : o === 'Incomplete' ? 'Failure' : null, subType: o === 'Key Pass' ? 'Key Pass' : null }) },
        DRB: { eventType: 'Dribble', mapOutcome: (o) => ({ outcome: o === 'Success' ? 'Success' : o === 'Unsuccessful' ? 'Failure' : null, subType: null }) },
        SHOT: { eventType: 'Shot', mapOutcome: (o) => {
          if (o === 'Goal') return { outcome: 'Goal', subType: null, eventType: 'Goal' };
          const map: Record<string, string> = { 'On Target': 'On Target', 'Off Target': 'Off Target', 'Blocked': 'Blocked', 'Saved': 'Saved' };
          return { outcome: map[o] || null, subType: null };
        }},
        DUEL: { eventType: 'Ground Duel', mapOutcome: (o) => ({ outcome: o === 'Won' ? 'Won' : 'Lost', subType: null }) },
        TKL: { eventType: 'Tackle', mapOutcome: (o) => ({ outcome: o === 'Won' ? 'Won' : 'Lost', subType: null }) },
        INT: { eventType: 'Interception', mapOutcome: () => ({ outcome: 'Success', subType: null }) },
        CLR: { eventType: 'Clearance', mapOutcome: () => ({ outcome: 'Success', subType: null }) },
        OFS: { eventType: 'Offside', mapOutcome: () => ({ outcome: null, subType: null }) },
        CROSS: { eventType: 'Cross', mapOutcome: (o) => ({ outcome: o === 'Complete' ? 'Success' : o === 'Incomplete' ? 'Failure' : o === 'Blocked' ? 'Blocked' : null, subType: null }) },
        FOUL: { eventType: 'Foul Committed', mapOutcome: (o) => ({ outcome: null, subType: null, eventType: o === 'Won' ? 'Foul Won' : 'Foul Committed' }) },
        GOAL: { eventType: 'Goal', mapOutcome: (o) => ({ outcome: 'Goal', subType: o || null }) },
        ASSIST: { eventType: 'Pass', mapOutcome: (o) => ({ outcome: 'Success', subType: o || null }) },
        YC: { eventType: 'Yellow Card', mapOutcome: (o) => ({ outcome: null, subType: o || null }) },
        RC: { eventType: 'Red Card', mapOutcome: (o) => ({ outcome: null, subType: o || null }) },
        SUB: { eventType: 'Substitution', mapOutcome: (o) => ({ outcome: null, subType: o || null }) },
        SET: { eventType: 'Free Kick', mapOutcome: (o) => {
          const isSuccess = o?.includes('✓') || o?.includes('Success');
          const outcome = isSuccess ? 'Success' : 'Failure';
          if (o?.startsWith('Throw In')) return { outcome, subType: null, eventType: 'Throw In' };
          if (o?.startsWith('Corner')) return { outcome, subType: null, eventType: 'Corner' };
          return { outcome, subType: null, eventType: 'Free Kick' };
        }},
      };

      // Detect CSV format: unified/pipeline schema (event_type) vs legacy tagger (type)
      const isUnifiedFormat = headers.includes('event_type');

      // Determine opponent team name for attributing opponent events
      // (events where player_name is junk/empty are opponent actions)
      let opponentTeamName = matchInfoData?.awayTeam || '';
      if (!opponentTeamName && matchId) {
        const existingMatch = matches.find(m => m.id === matchId) || await matchesAPI.getOne(matchId).catch(() => null);
        if (existingMatch?.opponent) opponentTeamName = existingMatch.opponent;
      }

      // Load existing players for name/number resolution
      const allPlayersForResolve = await playersAPI.getAll();
      // Resolve raw name/number → canonical player name
      const resolveRawName = (raw: string | null): string | null => {
        if (!raw) return null;
        const trimmed = raw.trim();
        if (!trimmed) return null;
        const matched = resolvePlayer(trimmed, allPlayersForResolve);
        if (matched) return matched.name;
        if (isJunkName(trimmed)) return trimmed; // keep junk as-is, filtered later in stats gen
        return normalizePlayerName(trimmed);
      };

      const events: UnifiedEventCreate[] = [];
      for (let i = 1; i < lines.length; i++) {
        const line = lines[i].trim();
        // Stop at section markers (# player_minutes, # match_info, etc.)
        if (line === '' || line.startsWith('#')) break;

        const values = line.split(',').map(v => v.trim());
        const row: Record<string, string> = {};
        headers.forEach((h, idx) => { row[h] = values[idx] || ''; });

        // Detect opponent event: junk/empty player name OR team column matches opponent
        const rawPlayerName = (row['player_name'] || '').trim();
        const csvTeam = (row['team'] || '').trim();
        const teamMatchesOpponent = opponentTeamName && csvTeam && csvTeam.toLowerCase() === opponentTeamName.toLowerCase();
        const isOpponentEvent = teamMatchesOpponent || (opponentTeamName && (!rawPlayerName || isJunkName(rawPlayerName)));
        const eventTeam = isOpponentEvent ? opponentTeamName : (csvTeam || '');

        if (isUnifiedFormat) {
          // Unified/pipeline schema format (aligned tagger or CV pipeline CSV)
          const eventType = row['event_type'] || '';
          if (!eventType) continue;

          const x = parseFloat(row['x']) || 0;
          const y = parseFloat(row['y']) || 0;
          const endXRaw = row['end_x']?.trim();
          const endYRaw = row['end_y']?.trim();
          const endX = endXRaw ? parseFloat(endXRaw) : null;
          const endY = endYRaw ? parseFloat(endYRaw) : null;
          const xgRaw = row['xg']?.trim();
          const confRaw = row['confidence']?.trim();

          events.push({
            matchId: matchId,
            timestamp: parseFloat(row['timestamp']) || 0,
            period: parseInt(row['period']) || 1,
            team: eventTeam,
            eventType: eventType as any,
            x,
            y,
            source: (row['source'] as any) || 'manual',
            playerName: isOpponentEvent ? null : resolveRawName(row['player_name']),
            playerId: isOpponentEvent ? null : (row['player_id'] || null),
            endX: endX != null && !isNaN(endX) ? endX : null,
            endY: endY != null && !isNaN(endY) ? endY : null,
            outcome: (row['outcome'] as any) || null,
            bodyPart: (row['body_part'] as any) || null,
            subType: row['sub_type'] || null,
            xg: xgRaw ? parseFloat(xgRaw) : null,
            isProgressive: row['is_progressive'] === 'true' ||
              (endX != null && endY != null && !isNaN(endX) && !isNaN(endY) ? isProgressiveAction(x, y, endX, endY) : false),
            confidence: confRaw ? parseFloat(confRaw) : null,
          });
        } else {
          // Legacy tagger format with TYPE_MAP
          const taggerType = row['type'] || '';
          const taggerOutcome = row['outcome'] || '';
          const mapping = TYPE_MAP[taggerType];
          if (!mapping) continue;

          const mapped = mapping.mapOutcome(taggerOutcome);
          const finalEventType = mapped.eventType || mapping.eventType;
          // Tagger now exports in StatsBomb convention (attacking toward x=120)
          const xRaw = parseFloat(row['start_x']);
          const yRaw = parseFloat(row['start_y']);
          const x = isNaN(xRaw) ? 0 : xRaw;
          const y = isNaN(yRaw) ? 0 : yRaw;
          const endXRaw = parseFloat(row['end_x']);
          const endYRaw = parseFloat(row['end_y']);
          const endX = isNaN(endXRaw) ? null : endXRaw;
          const endY = isNaN(endYRaw) ? null : endYRaw;
          const minute = parseInt(row['minute']) || 0;
          const second = parseInt(row['second']) || 0;

          events.push({
            matchId: matchId,
            timestamp: minute * 60 + second,
            period: parseInt(row['half']) || 1,
            team: eventTeam,
            eventType: finalEventType as any,
            x,
            y,
            source: 'manual',
            playerName: isOpponentEvent ? null : resolveRawName(row['player_name']),
            endX,
            endY,
            outcome: (mapped.outcome as any) || null,
            subType: mapped.subType || null,
            isProgressive: endX != null && endY != null ? isProgressiveAction(x, y, endX, endY) : false,
            confidence: 1.0,
            xg: row['xg'] ? parseFloat(row['xg']) || null : null,
            bodyPart: (row['body_part'] as any) || null,
          });
        }
      }

      if (events.length === 0) { alert('No valid events found in CSV'); return; }

      // Check for existing events to prevent duplicates
      if (matchId) {
        const existing = await unifiedEventsAPI.getAllFlat({ matchId });
        if (existing.length > 0) {
          const replace = confirm(
            `This match already has ${existing.length} events. Importing will add ${events.length} more.\n\nClick OK to replace existing events first, or Cancel to append (may cause duplicates).`
          );
          if (replace) {
            await unifiedEventsAPI.deleteByMatch(matchId);
          }
        }
      }

      const result = await unifiedEventsAPI.createBulk(events);
      fetchData();

      // Persist minutes data so the standalone "Generate Stats" button can use it
      if (minutesData.size > 0) setLastMinutesData(minutesData);

      // Auto-update match scores from Goal events after import
      if (matchId && result.created > 0) {
        const importedGoals = events.filter(e => e.eventType === 'Goal');
        if (importedGoals.length > 0) {
          // Read fresh from Firestore (not stale React state)
          const freshMatch = await matchesAPI.getOne(matchId);
          if (freshMatch) {
            const allMatchEvents = await unifiedEventsAPI.getAllFlat({ matchId });
            const allGoals = allMatchEvents.filter(e => e.eventType === 'Goal');
            const opponent = freshMatch.opponent?.toLowerCase() || '';
            // A goal is an opponent goal if playerName OR team matches the opponent team name
            const awayGoals = allGoals.filter(e => {
              if (opponent) {
                if (e.playerName && e.playerName.toLowerCase().includes(opponent)) return true;
                if (e.team && e.team.toLowerCase().includes(opponent)) return true;
              }
              return false;
            }).length;
            const homeGoals = allGoals.length - awayGoals;
            await matchesAPI.update(matchId, { homeScore: homeGoals, awayScore: awayGoals });
            const updatedMatches = await matchesAPI.getAll();
            setMatches(updatedMatches);
          }
        }
      }

      if (matchId && result.created > 0) {
        const generateNow = confirm(
          `Imported ${result.created} events from tagger CSV.${result.errors.length > 0 ? ` ${result.errors.length} batch errors.` : ''}${minutesData.size > 0 ? ` (${minutesData.size} players with minutes data)` : ''}\n\nGenerate player stats for Team Stats and Personal Stats pages?`
        );
        if (generateNow) {
          await generateStatsFromEvents(matchId, minutesData.size > 0 ? minutesData : undefined);
        }
      } else {
        alert(`Imported ${result.created} events from tagger CSV.${result.errors.length > 0 ? ` ${result.errors.length} batch errors.` : ''}${!matchId ? '\n\nTip: Select a match in filters first, then use "Generate Stats" to create player stats.' : ''}`);
      }
    } catch (error) {
      console.error('Tagger CSV import failed:', error);
      alert('Failed to import tagger CSV: ' + (error as Error).message);
    } finally {
      setTaggerImporting(false);
      if (taggerFileInputRef.current) taggerFileInputRef.current.value = '';
    }
  }

  async function generateStatsFromEvents(matchId: string, minutesData?: Map<string, number>) {
    setGeneratingStats(true);
    try {
      // 1. Fetch all events for this match
      const allEvents = await unifiedEventsAPI.getAllFlat({ matchId });
      if (allEvents.length === 0) { alert('No events found for this match.'); return; }

      // 2. Look up match to identify our team vs opponent
      const match = matches.find(m => m.id === matchId);
      const matchTeam = match?.team || '';
      const matchOpponent = match?.opponent || '';

      // 3. Load all players for name matching
      const allPlayers = await playersAPI.getAll();
      const playerNameMap = new Map<string, Player>();
      allPlayers.forEach(p => playerNameMap.set(p.name.toLowerCase().trim(), p));

      // Build case-insensitive minutesData lookup
      const minutesLower = new Map<string, number>();
      if (minutesData) {
        minutesData.forEach((v, k) => minutesLower.set(k.toLowerCase().trim(), v));
      }

      // 4. Group events by playerName (case-insensitive) — skip opponent team events and junk names
      const playerEventsMap = new Map<string, { canonName: string; events: UnifiedEvent[] }>();
      allEvents.forEach(e => {
        const name = (e.playerName || '').trim();
        if (!name || isJunkName(name)) return;
        // Skip opponent team events so they don't create stats/player records
        if (matchTeam && e.team && e.team !== matchTeam) return;
        const key = name.toLowerCase();
        if (!playerEventsMap.has(key)) {
          // Use resolved name or normalized name as canonical display name
          const resolved = resolvePlayer(name, allPlayers);
          const canonName = resolved ? resolved.name : normalizePlayerName(name);
          playerEventsMap.set(key, { canonName, events: [] });
        }
        playerEventsMap.get(key)!.events.push(e);
      });

      if (playerEventsMap.size === 0) { alert('No events with player names found.'); return; }

      // 5. Check for existing stats and ask to replace
      const existingStats = await statsAPI.getAll({ matchId });
      if (existingStats.length > 0) {
        if (!confirm(`${existingStats.length} player stats already exist for this match. Replace them?`)) return;
        for (const s of existingStats) await statsAPI.delete(s.id);
      }

      // 6. For each player, resolve ID and aggregate stats
      const ASSIST_SUBTYPES = ['Through Ball', 'Cross', 'Set Piece', 'Other'];
      let created = 0;
      const newPlayers: string[] = [];
      const entries = Array.from(playerEventsMap.entries());

      for (const [key, { canonName, events: pEvents }] of entries) {
        // Find or create player (opponent events already filtered out above)
        let player = playerNameMap.get(key);
        if (!player) {
          player = await playersAPI.create({
            name: canonName,
            team: matchTeam || undefined,
          });
          playerNameMap.set(key, player);
          newPlayers.push(canonName);
        }

        // Generate stats for full match (half: null) and each half
        const periods: (number | null)[] = [null, 1, 2];
        for (const period of periods) {
          const filtered: UnifiedEvent[] = period === null ? pEvents : pEvents.filter((e: UnifiedEvent) => e.period === period);
          if (filtered.length === 0) continue;

          const passes = filtered.filter((e: UnifiedEvent) => e.eventType === 'Pass');
          const crosses = filtered.filter((e: UnifiedEvent) => e.eventType === 'Cross');
          const shots = filtered.filter((e: UnifiedEvent) => e.eventType === 'Shot');
          const goals = filtered.filter((e: UnifiedEvent) => e.eventType === 'Goal');
          const dribbles = filtered.filter((e: UnifiedEvent) => e.eventType === 'Dribble');
          const duels = filtered.filter((e: UnifiedEvent) => e.eventType === 'Ground Duel');
          const tackles = filtered.filter((e: UnifiedEvent) => e.eventType === 'Tackle');
          const interceptions = filtered.filter((e: UnifiedEvent) => e.eventType === 'Interception');
          const clearances = filtered.filter((e: UnifiedEvent) => e.eventType === 'Clearance');
          const foulsCommitted = filtered.filter((e: UnifiedEvent) => e.eventType === 'Foul Committed');
          const foulsWon = filtered.filter((e: UnifiedEvent) => e.eventType === 'Foul Won');
          const yellowCards = filtered.filter((e: UnifiedEvent) => e.eventType === 'Yellow Card');
          const redCards = filtered.filter((e: UnifiedEvent) => e.eventType === 'Red Card');

          // Long passes: distance > 25 in StatsBomb coords (~30m)
          const longPasses = passes.filter((e: UnifiedEvent) => {
            if (e.endX == null || e.endY == null) return false;
            const dx = e.endX - e.x;
            const dy = e.endY - e.y;
            return Math.sqrt(dx * dx + dy * dy) > 25;
          });

          // Final third passes: endX >= 80 (last 1/3 of 120)
          const finalThirdPasses = passes.filter((e: UnifiedEvent) => e.endX != null && e.endX >= 80);

          await statsAPI.create({
            playerId: player.id,
            matchId,
            half: period,
            minutesPlayed: period === null && minutesData ? (minutesLower.get(key) || 0) : 0,
            goals: goals.length,
            assists: passes.filter((e: UnifiedEvent) => e.subType != null && ASSIST_SUBTYPES.includes(e.subType)).length,
            shots: shots.length + goals.length,
            shotsOnTarget: shots.filter((e: UnifiedEvent) => e.outcome === 'On Target' || e.outcome === 'Saved').length + goals.length,
            passesCompleted: passes.filter((e: UnifiedEvent) => e.outcome === 'Success').length,
            passesAttempted: passes.length,
            longPassesCompleted: longPasses.filter((e: UnifiedEvent) => e.outcome === 'Success').length,
            longPassesAttempted: longPasses.length,
            crossesCompleted: crosses.filter((e: UnifiedEvent) => e.outcome === 'Success').length,
            crossesAttempted: crosses.length,
            passesFinalThirdCompleted: finalThirdPasses.filter((e: UnifiedEvent) => e.outcome === 'Success').length,
            passesFinalThirdAttempted: finalThirdPasses.length,
            dribblesCompleted: dribbles.filter((e: UnifiedEvent) => e.outcome === 'Success').length,
            dribblesAttempted: dribbles.length,
            duelsWon: duels.filter((e: UnifiedEvent) => e.outcome === 'Won').length,
            duelsTotal: duels.length,
            interceptions: interceptions.length,
            clearances: clearances.length,
            tackles: tackles.length,
            tacklesWon: tackles.filter((e: UnifiedEvent) => e.outcome === 'Won').length,
            fouls: foulsCommitted.length,
            foulsSuffered: foulsWon.length,
            yellowCards: yellowCards.length,
            redCards: redCards.length,
          });
          created++;
        }
      }

      // Update match scores from Goal events
      // Read fresh from Firestore (not stale React state)
      const freshMatch = await matchesAPI.getOne(matchId);
      if (freshMatch) {
        const goalEvents = allEvents.filter(e => e.eventType === 'Goal');
        const opponent = freshMatch.opponent?.toLowerCase() || '';
        // A goal is an opponent goal if playerName OR team matches the opponent team name
        const awayGoals = goalEvents.filter(e => {
          if (opponent) {
            if (e.playerName && e.playerName.toLowerCase().includes(opponent)) return true;
            if (e.team && e.team.toLowerCase().includes(opponent)) return true;
          }
          return false;
        }).length;
        const homeGoals = goalEvents.length - awayGoals;
        await matchesAPI.update(matchId, { homeScore: homeGoals, awayScore: awayGoals });
        const updatedMatches = await matchesAPI.getAll();
        setMatches(updatedMatches);
      }

      const msg = [`Generated ${created} stat records for ${playerEventsMap.size} players.`];
      if (newPlayers.length > 0) {
        msg.push(`Created ${newPlayers.length} new player(s): ${newPlayers.join(', ')}`);
      }
      msg.push('View results on Team Stats and Personal Stats pages.');
      alert(msg.join('\n'));
    } catch (error) {
      console.error('Failed to generate stats:', error);
      alert('Failed to generate stats: ' + (error as Error).message);
    } finally {
      setGeneratingStats(false);
    }
  }

  async function handleCreateMatch() {
    if (!newMatch.opponent.trim()) { alert('Opponent is required'); return; }
    try {
      const matchData = {
        opponent: newMatch.opponent.trim(),
        team: newMatch.team.trim(),
        date: newMatch.date,
        venue: newMatch.venue.trim() || undefined,
      };
      let created: Match;
      if (newMatch.matchId.trim()) {
        // Use the specific match ID (e.g. from tagger)
        const id = newMatch.matchId.trim();
        const exists = await matchesAPI.exists(id);
        if (exists) {
          alert('A match with this ID already exists. Select it from the dropdown instead.');
          return;
        }
        created = await matchesAPI.createWithId(id, matchData);
      } else {
        created = await matchesAPI.create(matchData);
      }
      setMatches(prev => [created, ...prev]);
      setFilters(prev => ({ ...prev, matchId: created.id }));
      setShowNewMatch(false);
      setNewMatch({ opponent: '', team: '', date: new Date().toISOString().split('T')[0], venue: '', matchId: '' });
    } catch (error) {
      alert('Failed to create match: ' + (error as Error).message);
    }
  }

  async function handleDeleteEvents() {
    if (filters.matchId) {
      const match = matches.find(m => m.id === filters.matchId);
      const label = match ? `vs ${match.opponent}` : filters.matchId;
      if (!confirm(`Delete all ${events.length} events for match "${label}"?\n\nThis will also remove the associated player stats. This cannot be undone.`)) return;
      try {
        const [evtResult, statResult] = await Promise.all([
          unifiedEventsAPI.deleteByMatch(filters.matchId),
          statsAPI.deleteByMatch(filters.matchId),
        ]);
        // Reset match score to 0-0
        await matchesAPI.update(filters.matchId, { homeScore: 0, awayScore: 0 });
        const updatedMatches = await matchesAPI.getAll();
        setMatches(updatedMatches);
        alert(`Deleted ${evtResult.deleted} events and ${statResult.deleted} stat records.`);
        fetchData();
      } catch (error) {
        alert('Failed to delete events: ' + (error as Error).message);
      }
    } else {
      if (!confirm(`Delete ALL ${events.length} events across all matches?\n\nThis will also remove all player stats. This cannot be undone.`)) return;
      try {
        const [evtResult, statResult] = await Promise.all([
          unifiedEventsAPI.deleteAll(),
          statsAPI.deleteAll(),
        ]);
        // Reset all match scores
        for (const m of matches) {
          await matchesAPI.update(m.id, { homeScore: 0, awayScore: 0 });
        }
        const updatedMatches = await matchesAPI.getAll();
        setMatches(updatedMatches);
        alert(`Deleted ${evtResult.deleted} events and ${statResult.deleted} stat records.`);
        fetchData();
      } catch (error) {
        alert('Failed to delete events: ' + (error as Error).message);
      }
    }
  }

  function formatTime(mins: number, secs: number) {
    return `${mins}:${secs.toString().padStart(2, '0')}`;
  }

  function getEventColor(eventType: string) {
    const colors: Record<string, string> = {
      'Shot': 'bg-red-500/20 text-red-400',
      'Goal': 'bg-blaze-green/20 text-blaze-green',
      'Pass': 'bg-blaze-blue/20 text-blaze-blue',
      'Carry': 'bg-blue-400/20 text-blue-400',
      'Ball Receipt': 'bg-sky-500/20 text-sky-400',
      'Tackle': 'bg-yellow-500/20 text-yellow-400',
      'Foul Committed': 'bg-orange-500/20 text-orange-400',
      'Foul Won': 'bg-amber-500/20 text-amber-400',
      'Cross': 'bg-purple-500/20 text-purple-400',
      'Interception': 'bg-teal-500/20 text-teal-400',
      'Dribble': 'bg-indigo-500/20 text-indigo-400',
      'Clearance': 'bg-emerald-500/20 text-emerald-400',
      'Block': 'bg-cyan-500/20 text-cyan-400',
      'Ball Recovery': 'bg-lime-500/20 text-lime-400',
      'Pressure': 'bg-violet-500/20 text-violet-400',
      'Goalkeeper Save': 'bg-pink-500/20 text-pink-400',
      'Miscontrol': 'bg-rose-500/20 text-rose-400',
      'Dispossessed': 'bg-rose-500/20 text-rose-400',
      'Ground Duel': 'bg-yellow-600/20 text-yellow-500',
    };
    return colors[eventType] || 'bg-blaze-surface-light text-blaze-text-secondary';
  }

  function formatFileSize(bytes: number): string {
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(0) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
    return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB';
  }

  async function handleVideoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !filters.matchId) return;

    const CHUNK_SIZE = 5 * 1024 * 1024; // 5 MB
    const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
    const match = matches.find(m => m.id === filters.matchId);
    const title = match ? `vs ${match.opponent}` : file.name;

    setVideoUploading(true);
    setVideoUploadProgress({ phase: 'initializing', progress: 0, message: `Preparing upload (${formatFileSize(file.size)})...` });

    try {
      // 1. Initialize upload session on backend
      const { upload_id } = await videoUploadAPI.initUpload({
        filename: file.name,
        file_size: file.size,
        match_id: filters.matchId,
        title,
        quality: videoQuality,
        total_chunks: totalChunks,
      });

      // 2. Upload chunks
      for (let i = 0; i < totalChunks; i++) {
        const start = i * CHUNK_SIZE;
        const end = Math.min(start + CHUNK_SIZE, file.size);
        const chunk = file.slice(start, end);

        await videoUploadAPI.uploadChunk(upload_id, i, chunk);

        const pct = Math.round(((i + 1) / totalChunks) * 100);
        setVideoUploadProgress({
          phase: 'uploading',
          progress: pct * 0.7, // 0–70% for upload
          message: `Uploading... ${pct}% (${formatFileSize(end)} / ${formatFileSize(file.size)})`,
        });
      }

      // 3. Complete — server compresses + uploads to Firebase Storage
      setVideoUploadProgress({ phase: 'compressing', progress: 75, message: 'Server compressing video...' });
      const result = await videoUploadAPI.completeUpload(upload_id);

      // Build a MatchVideo-like object from the response
      const uploaded: MatchVideo = {
        id: result.id,
        matchId: result.matchId,
        title: result.title,
        filename: result.filename,
        storagePath: result.storagePath,
        duration: result.duration,
        thumbnailPath: result.thumbnailPath,
        uploadedBy: user?.id || 'unknown',
        status: 'ready' as const,
        youtubeUrl: null,
        youtubeVideoId: null,
        createdAt: new Date().toISOString(),
      };

      setVideoUploadProgress({ phase: 'complete', progress: 100, message: 'Upload complete!' });

      // Update UI
      setVideos(prev => [uploaded, ...prev]);
      setMatchVideo(uploaded);
      const url = await videosAPI.getStreamUrl(uploaded.id);
      setVideoStreamUrl(url);

      if (result.compression?.compression_ratio) {
        alert(`Video uploaded and compressed by ${result.compression.compression_ratio}%`);
      }
    } catch (error) {
      console.error('Video upload failed:', error);
      alert('Failed to upload video: ' + (error as Error).message);
    } finally {
      setVideoUploading(false);
      setVideoUploadProgress(null);
      if (videoFileInputRef.current) videoFileInputRef.current.value = '';
    }
  }

  async function handleLinkYouTube() {
    if (!youtubeUrlInput || !filters.matchId) return;
    const videoId = extractYouTubeVideoId(youtubeUrlInput);
    if (!videoId) {
      alert('Invalid YouTube URL');
      return;
    }
    try {
      const match = matches.find(m => m.id === filters.matchId);
      const title = match ? `vs ${match.opponent} (YouTube)` : 'YouTube Video';
      const linked = await videosAPI.linkYouTube(
        youtubeUrlInput, videoId, title, filters.matchId, user?.id || 'unknown',
      );
      setVideos(prev => [linked, ...prev]);
      setMatchVideo(linked);
      setVideoStreamUrl(null); // YouTube embed, no stream URL
      setYoutubeUrlInput('');
    } catch (error) {
      console.error('Failed to link YouTube video:', error);
      alert('Failed to link YouTube video');
    }
  }

  /** Download YouTube video to backend so clips can be created. */
  async function downloadYouTubeVideo(): Promise<boolean> {
    if (!matchVideo?.youtubeUrl || !matchVideo.id) return false;
    setYoutubeDownloading(true);
    setVideoUploadProgress({ phase: 'processing', progress: 5, message: 'Downloading from YouTube...' });
    try {
      // 1. Backend downloads + compresses → stores permanently, returns stream URL
      const result = await videoUploadAPI.downloadYouTube({
        youtube_url: matchVideo.youtubeUrl,
        video_doc_id: matchVideo.id,
        quality: videoQuality,
      });
      console.log('[YT Download] Done: duration=', result.duration, 'size=', result.file_size, 'stream=', result.stream_url);

      // 2. Update Firestore doc with backend stream URL and duration
      setVideoUploadProgress({ phase: 'processing', progress: 90, message: 'Saving video info...' });
      const { updateDoc: _updateDoc, doc: _doc } = await import('firebase/firestore');
      const { getDb } = await import('@/lib/firebase');
      await _updateDoc(_doc(getDb(), 'match_videos', matchVideo.id), {
        backendStreamUrl: result.stream_url,
        duration: result.duration,
        status: 'ready',
      });

      // 3. Update local state
      const updated = {
        ...matchVideo,
        backendStreamUrl: result.stream_url,
        duration: result.duration,
        status: 'ready' as const,
      };
      setVideoUploadProgress({ phase: 'complete', progress: 100, message: 'Download complete!' });
      setMatchVideo(updated);
      setVideos(prev => prev.map(v => v.id === updated.id ? updated : v));

      // Set stream URL for the native video player
      const streamUrl = await videosAPI.getStreamUrl(updated.id);
      setVideoStreamUrl(streamUrl);

      setTimeout(() => setVideoUploadProgress(null), 2000);
      return true;
    } catch (error: unknown) {
      console.error('[YT Download] Failed:', error);
      const msg = error instanceof Error ? error.message : String(error);
      setVideoUploadProgress(null);
      alert('Failed to download YouTube video: ' + msg);
      return false;
    } finally {
      setYoutubeDownloading(false);
    }
  }

  function seekToEvent(event: Event) {
    setSelectedEvent(event);
    const time = event.mins * 60 + event.secs;
    // Seek YouTube embed or native video player
    if (matchVideo?.youtubeVideoId && youtubePlayerRef.current) {
      youtubePlayerRef.current.seekTo(time);
    } else if (videoPlayerRef.current && videoStreamUrl) {
      videoPlayerRef.current.currentTime = time;
    }
  }

  // Inline edit functions
  function startEditEvent(event: Event) {
    setEditingEventId(event.id);
    setEditForm({ player: event.player, team: event.team, eventType: event.eventType, outcome: event.outcome || '' });
  }

  async function saveEditEvent() {
    if (!editingEventId) return;
    try {
      await unifiedEventsAPI.update(editingEventId, {
        playerName: editForm.player,
        team: editForm.team,
        eventType: editForm.eventType as any,
        outcome: (editForm.outcome || null) as any,
      });
      // Update local state
      setAllEvents(prev => prev.map(e =>
        e.id === editingEventId
          ? { ...e, player: editForm.player, team: editForm.team, eventType: editForm.eventType, outcome: editForm.outcome || null }
          : e
      ));
      setEditingEventId(null);
    } catch (err) {
      alert('Failed to save: ' + (err as Error).message);
    }
  }

  function cancelEditEvent() {
    setEditingEventId(null);
  }

  // Multi-select functions
  function toggleEventSelection(eventId: string) {
    const newSelected = new Set(selectedEvents);
    if (newSelected.has(eventId)) {
      newSelected.delete(eventId);
    } else {
      newSelected.add(eventId);
    }
    setSelectedEvents(newSelected);

    // Exit selection mode if nothing selected
    if (newSelected.size === 0) {
      setSelectionMode(false);
    }
  }

  function toggleSelectAll() {
    if (selectedEvents.size === events.length) {
      setSelectedEvents(new Set());
      setSelectionMode(false);
    } else {
      setSelectedEvents(new Set(events.map(e => e.id)));
    }
  }

  function exitSelectionMode() {
    setSelectionMode(false);
    setSelectedEvents(new Set());
  }

  // Get selected events as array
  function getSelectedEventsArray(): Event[] {
    return events.filter(e => selectedEvents.has(e.id))
      .sort((a, b) => (a.mins * 60 + a.secs) - (b.mins * 60 + b.secs));
  }

  // Share to chat functions
  async function openShareModal(eventsToShare: Event[], target: 'app' | 'whatsapp' = 'app') {
    setShareEvents(eventsToShare);
    setShareMessage('');
    setSelectedConversationId(null);
    setShowNewChatOption(false);
    setSelectedNewChatUser(null);
    setShareTarget(target);
    setShowShareModal(true);

    // Fetch conversations and users for app sharing
    if (target === 'app') {
      try {
        const [convos, users] = await Promise.all([
          chatAPI.getConversations(user?.id || ''),
          chatAPI.getChatUsers(),
        ]);
        setConversations(convos);
        setChatUsers(users);
      } catch (error) {
        console.error('Failed to fetch chat data:', error);
      }
    }
  }

  // Generate WhatsApp message text
  function generateWhatsAppMessage(): string {
    let message = shareMessage ? `${shareMessage}\n\n` : '';
    message += `🎬 Match Clips (${shareEvents.length}):\n\n`;

    shareEvents.forEach((event, index) => {
      const match = matches.find(m => String(m.id) === event.matchId);
      message += `${index + 1}. ${event.eventType} by ${event.player} (${event.mins}')\n`;
      if (match) {
        message += `   📅 vs ${match.opponent}\n`;
      }
    });

    message += '\n⚽ Sent from Soccer Analytics';
    return message;
  }

  // Share to WhatsApp
  function shareToWhatsApp() {
    const message = generateWhatsAppMessage();
    const encodedMessage = encodeURIComponent(message);
    const whatsappUrl = `https://wa.me/?text=${encodedMessage}`;
    window.open(whatsappUrl, '_blank');
    setShowShareModal(false);
    exitSelectionMode();
  }

  // Send events to video editor (auto-download YouTube first if needed)
  async function sendToVideoEditor(eventsToSend: Event[]) {
    if (eventsToSend.length === 0 || videos.length === 0) return;

    // If current video is YouTube-only, download it first
    if (matchVideo?.youtubeVideoId && !matchVideo.storagePath && !matchVideo.backendStreamUrl) {
      const ok = await downloadYouTubeVideo();
      if (!ok) return;
    }

    // Store events in localStorage for the video editor to read
    const eventData = eventsToSend.map(e => ({
      id: e.id,
      player: e.player,
      eventType: e.eventType,
      mins: e.mins,
      secs: e.secs,
      team: e.team,
      matchId: e.matchId,
    }));
    localStorage.setItem('eventsForVideoEditor', JSON.stringify(eventData));

    // Find the best matching video (same matchId or first available)
    const matchIds = Array.from(new Set(eventsToSend.map(e => e.matchId).filter(Boolean)));
    let targetVideo = videos[0];
    if (matchIds.length === 1) {
      const mv = videos.find(v => String(v.matchId) === matchIds[0]);
      if (mv) targetVideo = mv;
    }

    // Navigate to video editor
    router.push(`/videos/${targetVideo.id}?events=imported`);
  }

  // Open create clips modal — auto-select matchVideo if present
  // If video is YouTube-only, trigger download first
  async function openCreateClipsModal() {
    const selected = getSelectedEventsArray();
    if (selected.length === 0) return;

    // Auto-select match video if available
    if (matchVideo) {
      setSelectedVideoId(matchVideo.id);
      // If YouTube-only, download first so clips can be extracted
      if (matchVideo.youtubeVideoId && !matchVideo.storagePath && !matchVideo.backendStreamUrl) {
        const ok = await downloadYouTubeVideo();
        if (!ok) return;
      }
    } else {
      // Pre-select video if events have a common matchId
      const matchIds = Array.from(new Set(selected.map(e => e.matchId).filter(Boolean)));
      if (matchIds.length === 1) {
        const mv = videos.find(v => v.matchId === matchIds[0]);
        if (mv) setSelectedVideoId(mv.id);
      }
    }

    setShowCreateClipsModal(true);
  }

  // Create clips from selected events using clipsAPI.create() (no FFmpeg needed)
  async function handleCreateClips() {
    if (!selectedVideoId || selectedEvents.size === 0) return;

    const selected = getSelectedEventsArray();
    setCreatingClips(true);

    try {
      const createdClips: { id: string; startTime: number; endTime: number }[] = [];
      for (const event of selected) {
        try {
          const startTime = Math.max(0, (event.mins * 60 + event.secs) - clipPadding.before);
          const endTime = (event.mins * 60 + event.secs) + clipPadding.after;

          const clip = await clipsAPI.create({
            videoId: selectedVideoId,
            title: `${event.eventType} - ${event.player} (${event.mins}')`,
            startTime,
            endTime,
            eventId: event.id,
            playerName: event.player,
            eventType: event.eventType,
          });
          createdClips.push({ id: clip.id, startTime, endTime });
        } catch (error) {
          console.error(`Failed to create clip for event ${event.id}:`, error);
        }
      }

      setShowCreateClipsModal(false);

      if (createdClips.length > 0) {
        // Show clip action modal immediately (clips show as "processing")
        setCreatedClipIds(createdClips.map(c => c.id));
        setCreatedClipVideoId(selectedVideoId);
        setShowClipActionModal(true);

        // Trigger FFmpeg extraction on the backend for each clip (fire and forget)
        // Get the source video URL for the backend (fallback for non-YouTube videos)
        const sourceUrl = await videosAPI.getStreamUrl(selectedVideoId).catch(() => null);
        if (sourceUrl || selectedVideoId) {
          for (const clip of createdClips) {
            (async () => {
              try {
                const result = await videoUploadAPI.extractClipFirebase({
                  video_doc_id: selectedVideoId,
                  source_url: sourceUrl || undefined,
                  start_time: clip.startTime,
                  end_time: clip.endTime,
                });
                const blob = await videoUploadAPI.fetchTempFile(result.temp_id);
                await clipsAPI.uploadProcessedClip(clip.id, selectedVideoId, blob);
                videoUploadAPI.cleanupTempFile(result.temp_id).catch(() => {});
              } catch (err) {
                console.error(`Clip extraction failed for ${clip.id}:`, err);
              }
            })();
          }
        }
      } else {
        alert('Failed to create clips');
      }
    } catch (error) {
      console.error('Error creating clips:', error);
      alert('Failed to create clips');
    } finally {
      setCreatingClips(false);
    }
  }

  async function handleShare() {
    if (shareEvents.length === 0) return;

    if (shareTarget === 'whatsapp') {
      shareToWhatsApp();
      return;
    }

    if (!selectedConversationId && !selectedNewChatUser) return;

    setSharing(true);
    try {
      let conversationId = selectedConversationId;

      // Create new conversation if needed
      if (!conversationId && selectedNewChatUser) {
        const newConv = await chatAPI.createConversation(
          { participantIds: [selectedNewChatUser] },
          user?.id || '',
          user?.name || user?.email || 'Unknown',
        );
        conversationId = newConv.id;
      }

      if (!conversationId) return;

      // Send messages for each event
      for (const event of shareEvents) {
        const isFirst = event === shareEvents[0];
        const content = isFirst && shareMessage
          ? shareMessage
          : `${event.eventType} by ${event.player} at ${event.mins}'`;

        await chatAPI.sendMessage(
          conversationId,
          {
            content,
            eventRef: '',  // Unified events use UUID strings
            eventType: event.eventType,
            eventPlayer: event.player,
            eventMinute: event.mins,
            matchId: event.matchId || undefined,
          },
          user?.id || '',
          user?.name || user?.email || 'Unknown',
        );
      }

      setShowShareModal(false);
      exitSelectionMode();

      // Optionally navigate to messages
      if (confirm(`${shareEvents.length} clip(s) shared! Go to Messages?`)) {
        router.push('/messages');
      }
    } catch (error) {
      console.error('Failed to share events:', error);
      alert('Failed to share events');
    } finally {
      setSharing(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blaze-blue"></div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto">
      {fetchError && (
        <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-sm text-red-400">
          <strong>Data load error:</strong> {fetchError}
        </div>
      )}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-blaze-text">Events</h1>
          <p className="text-blaze-text-secondary">Match video with tagged events</p>
        </div>
        <div className="flex space-x-3">
          <input
            ref={taggerFileInputRef}
            type="file"
            accept=".csv"
            onChange={handleTaggerCSVImport}
            className="hidden"
          />
          {events.length > 0 && !selectionMode && (
            <button
              onClick={() => setSelectionMode(true)}
              className="flex items-center px-4 py-2 border border-blaze-border text-blaze-text-secondary rounded-lg hover:bg-blaze-surface-light"
            >
              <CheckSquare className="w-5 h-5 mr-2" />
              Select Clips
            </button>
          )}
          <button
            onClick={() => setShowLoadModal(true)}
            className="flex items-center px-4 py-2 bg-blaze-green text-white rounded-lg hover:bg-blaze-green/90"
          >
            <Database className="w-5 h-5 mr-2" />
            Load Match Data
          </button>
          <button
            onClick={() => taggerFileInputRef.current?.click()}
            disabled={taggerImporting}
            className="flex items-center px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:bg-gray-400"
          >
            <Upload className="w-5 h-5 mr-2" />
            {taggerImporting ? 'Importing...' : 'Import Tagger CSV'}
          </button>
          {filters.matchId && events.length > 0 && (
            <button
              onClick={() => generateStatsFromEvents(filters.matchId, lastMinutesData || undefined)}
              disabled={generatingStats}
              className="flex items-center px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 disabled:bg-gray-400"
              title="Aggregate events into player stats for Team Stats and Personal Stats pages"
            >
              <BarChart3 className="w-5 h-5 mr-2" />
              {generatingStats ? 'Generating...' : 'Generate Stats'}
            </button>
          )}
          {events.length > 0 && !selectionMode && (
            <button
              onClick={handleDeleteEvents}
              className="flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              <Trash2 className="w-5 h-5 mr-2" />
              {filters.matchId ? 'Clear Match Events' : 'Clear All Events'}
            </button>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="bg-blaze-surface rounded-xl shadow-sm p-4 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <Filter className="w-5 h-5 text-blaze-text-muted" />
          <select
            value={filters.matchId}
            onChange={(e) => setFilters({ ...filters, matchId: e.target.value })}
            className="px-3 py-2 border border-blaze-border rounded-lg text-sm"
          >
            <option value="">{matches.length === 0 ? 'No matches — create one first' : 'All Matches'}</option>
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                vs {m.opponent} ({new Date(m.date).toLocaleDateString()})
              </option>
            ))}
          </select>
          <button
            onClick={() => setShowNewMatch(true)}
            className="flex items-center px-2 py-2 border border-blaze-border rounded-lg text-sm text-blaze-text-secondary hover:bg-blaze-surface-light hover:text-blaze-text"
            title="Create a new match"
          >
            <Plus className="w-4 h-4" />
          </button>
          <select
            value={filters.team}
            onChange={(e) => setFilters({ ...filters, team: e.target.value, player: '' })}
            className="px-3 py-2 border border-blaze-border rounded-lg text-sm"
          >
            <option value="">All Teams</option>
            {Array.from(new Set(events.map(e => e.team))).sort().map(t => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
          <select
            value={filters.player}
            onChange={(e) => setFilters({ ...filters, player: e.target.value })}
            className="px-3 py-2 border border-blaze-border rounded-lg text-sm"
          >
            <option value="">All Players</option>
            {(filters.team
              ? Array.from(
                  events
                    .filter(e => e.team === filters.team)
                    .reduce((map, e) => {
                      if (e.player !== 'Unknown' && !isJunkName(e.player)) {
                        const key = e.player.toLowerCase();
                        if (!map.has(key)) map.set(key, e.player);
                      }
                      return map;
                    }, new Map<string, string>())
                    .values()
                ).sort()
              : players
            ).map((p: string) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <div className="relative" ref={eventTypeDropdownRef}>
            <button
              onClick={() => setShowEventTypeDropdown(!showEventTypeDropdown)}
              className="px-3 py-2 border border-blaze-border rounded-lg text-sm bg-blaze-surface min-w-[140px] text-left flex items-center justify-between"
            >
              <span>
                {filters.eventTypes.length === 0
                  ? 'All Event Types'
                  : `${filters.eventTypes.length} selected`}
              </span>
              <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {showEventTypeDropdown && (
              <div className="absolute top-full left-0 mt-1 bg-blaze-surface border border-blaze-border rounded-lg shadow-lg z-10 min-w-[180px]">
                <div className="p-2 border-b">
                  <button
                    onClick={() => setFilters({ ...filters, eventTypes: [] })}
                    className="text-xs text-blue-600 hover:text-blue-800"
                  >
                    Clear selection
                  </button>
                </div>
                <div className="max-h-60 overflow-y-auto">
                  {eventTypes.map((t) => (
                    <label
                      key={t}
                      className="flex items-center px-3 py-2 hover:bg-blaze-surface-light cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={filters.eventTypes.includes(t)}
                        onChange={() => toggleEventType(t)}
                        className="w-4 h-4 mr-2 rounded border-blaze-border text-blaze-green focus:ring-blaze-blue"
                      />
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${getEventColor(t)}`}>
                        {t}
                      </span>
                    </label>
                  ))}
                </div>
                <div className="p-2 border-t">
                  <button
                    onClick={() => setShowEventTypeDropdown(false)}
                    className="w-full px-3 py-1 bg-blaze-surface-light text-blaze-text-secondary rounded text-sm hover:bg-blaze-surface"
                  >
                    Done
                  </button>
                </div>
              </div>
            )}
          </div>
          {(filters.team || filters.player || filters.eventTypes.length > 0 || filters.matchId) && (
            <>
              <button
                onClick={() => setFilters({ team: '', player: '', eventTypes: [], matchId: '' })}
                className="text-sm text-blaze-text-secondary hover:text-blaze-text"
              >
                Clear filters
              </button>
              <div className="h-4 border-l border-blaze-border mx-1"></div>
            </>
          )}
          {events.length > 0 && videos.length > 0 && (
            <button
              onClick={() => sendToVideoEditor(events)}
              className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-800"
              title="Send all filtered events to video editor"
            >
              <Film className="w-4 h-4" />
              Export {events.length} to Editor
            </button>
          )}
        </div>
      </div>

      {/* Match Video Panel */}
      {filters.matchId && (
        <div className="bg-blaze-surface rounded-xl shadow-sm mb-6 overflow-hidden">
          <button
            onClick={() => setVideoPanelOpen(!videoPanelOpen)}
            className="w-full px-4 py-3 flex items-center justify-between bg-blaze-surface-light hover:bg-blaze-surface transition-colors"
          >
            <div className="flex items-center gap-2">
              <Video className="w-5 h-5 text-blaze-text-secondary" />
              <h3 className="font-semibold text-blaze-text">Match Video</h3>
              {matchVideo && (
                <span className="text-xs text-blaze-text-muted">({matchVideo.title})</span>
              )}
            </div>
            {videoPanelOpen ? <ChevronUp className="w-4 h-4 text-blaze-text-muted" /> : <ChevronDown className="w-4 h-4 text-blaze-text-muted" />}
          </button>

          {videoPanelOpen && (
            <div className="p-4">
              {(videoUploading || youtubeDownloading) && videoUploadProgress ? (
                /* Upload or YouTube download in progress */
                <div className="text-center py-6">
                  <Loader2 className={`w-8 h-8 mx-auto animate-spin mb-3 ${youtubeDownloading ? 'text-red-500' : 'text-blaze-blue'}`} />
                  {videoUploadProgress.phase === 'uploading' && !youtubeDownloading && (
                    <p className="text-xs text-blaze-text-muted mb-1">Step 1 of 2: Uploading to server</p>
                  )}
                  {videoUploadProgress.phase === 'compressing' && !youtubeDownloading && (
                    <p className="text-xs text-blaze-text-muted mb-1">Step 2 of 2: Compressing &amp; saving</p>
                  )}
                  <p className="text-sm text-blaze-text-secondary mb-2">{videoUploadProgress.message}</p>
                  <div className="w-full max-w-xs mx-auto bg-blaze-surface-light rounded-full h-2">
                    <div
                      className={`h-2 rounded-full transition-all duration-300 ${youtubeDownloading ? 'bg-red-500' : 'bg-blaze-blue'}`}
                      style={{ width: `${videoUploadProgress.progress}%` }}
                    />
                  </div>
                  {youtubeDownloading && (
                    <p className="text-xs text-blaze-text-muted mt-2">This may take a few minutes for long videos.</p>
                  )}
                </div>
              ) : youtubeDownloading ? (
                /* YouTube download starting (no progress yet) */
                <div className="text-center py-6">
                  <Loader2 className="w-8 h-8 mx-auto text-red-500 animate-spin mb-3" />
                  <p className="text-sm text-blaze-text-secondary mb-1">Starting YouTube download...</p>
                  <p className="text-xs text-blaze-text-muted">This may take a few minutes for long videos.</p>
                </div>
              ) : matchVideo?.youtubeVideoId && !matchVideo.storagePath && !matchVideo.backendStreamUrl ? (
                /* YouTube embed player */
                <div>
                  <YouTubePlayer
                    ref={youtubePlayerRef}
                    videoId={matchVideo.youtubeVideoId}
                    className="w-full rounded-lg overflow-hidden"
                  />
                  <div className="flex items-center justify-between mt-2">
                    <p className="text-xs text-blaze-text-muted">Click an event to seek to its timestamp</p>
                    <button
                      onClick={downloadYouTubeVideo}
                      className="text-xs px-2 py-1 bg-red-100 text-red-700 hover:bg-red-200 rounded flex items-center gap-1"
                    >
                      <Loader2 className="w-3 h-3" />
                      Download for clips
                    </button>
                  </div>
                </div>
              ) : matchVideo && videoStreamUrl ? (
                /* Native video player */
                <div>
                  <video
                    ref={videoPlayerRef}
                    src={videoStreamUrl}
                    controls
                    className="w-full rounded-lg bg-black"
                    style={{ maxHeight: '200px' }}
                  />
                  <p className="text-xs text-blaze-text-muted mt-2">Click an event to seek to its timestamp</p>
                </div>
              ) : (
                /* Upload dropzone + YouTube URL input */
                <div>
                  <div
                    className="border-2 border-dashed border-blaze-border rounded-lg p-6 text-center hover:border-blaze-blue/50 transition-colors cursor-pointer"
                    onClick={() => videoFileInputRef.current?.click()}
                  >
                    <input
                      ref={videoFileInputRef}
                      type="file"
                      accept="video/*"
                      onChange={handleVideoUpload}
                      className="hidden"
                    />
                    <Upload className="w-8 h-8 mx-auto text-blaze-text-muted mb-2" />
                    <p className="text-sm font-medium text-blaze-text">Upload match video</p>
                    <p className="text-xs text-blaze-text-muted mt-1">
                      Video will be compressed on server before saving.
                    </p>
                  </div>
                  {/* Separator */}
                  <div className="flex items-center gap-3 my-3">
                    <div className="flex-1 border-t border-blaze-border" />
                    <span className="text-xs text-blaze-text-muted">or</span>
                    <div className="flex-1 border-t border-blaze-border" />
                  </div>
                  {/* YouTube URL input */}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={youtubeUrlInput}
                      onChange={(e) => setYoutubeUrlInput(e.target.value)}
                      placeholder="Paste YouTube URL..."
                      className="flex-1 border border-blaze-border rounded-lg px-3 py-2 text-sm"
                      onKeyDown={(e) => { if (e.key === 'Enter') handleLinkYouTube(); }}
                    />
                    <button
                      onClick={handleLinkYouTube}
                      disabled={!youtubeUrlInput || !isYouTubeUrl(youtubeUrlInput)}
                      className="px-3 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-1"
                    >
                      <LinkIcon className="w-4 h-4" />
                      Link
                    </button>
                  </div>
                  <div className="flex items-center justify-center gap-2 mt-2">
                    <span className="text-xs text-blaze-text-muted">Quality:</span>
                    {(['high', 'medium', 'low'] as const).map(q => (
                      <button
                        key={q}
                        onClick={() => setVideoQuality(q)}
                        className={`text-xs px-2 py-0.5 rounded ${
                          videoQuality === q
                            ? 'bg-blaze-blue text-white'
                            : 'bg-blaze-surface-light text-blaze-text-muted hover:bg-blaze-surface-lighter'
                        }`}
                      >
                        {q === 'high' ? 'High (1080p)' : q === 'medium' ? 'Medium (720p)' : 'Low (480p)'}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Event Tags */}
      {events.length === 0 ? (
        <div className="bg-blaze-surface rounded-xl shadow-sm p-12 text-center">
          <MapPin className="w-16 h-16 mx-auto text-gray-300 mb-4" />
          <h3 className="text-lg font-medium text-blaze-text mb-2">No events yet</h3>
          <p className="text-blaze-text-secondary mb-4">
            Import a CSV file with tagged events to get started
          </p>
          <div className="text-sm text-blaze-text-muted bg-blaze-surface-light p-4 rounded-lg inline-block text-left">
            <p className="font-medium mb-2">Expected CSV format:</p>
            <code>Team,Player,Event,Mins,Secs,X,Y,X2,Y2</code>
          </div>
        </div>
      ) : (
        <div className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden">
          <div className="px-4 py-3 border-b bg-blaze-surface-light flex justify-between items-center">
            <h2 className="font-semibold text-blaze-text">
              Event Tags
              <span className="ml-2 text-sm font-normal text-blaze-text-secondary">
                ({events.length} events){selectionMode ? ` • ${selectedEvents.size} selected` : ' - Click to jump to timestamp'}
              </span>
            </h2>
            {selectionMode && (
              <div className="flex items-center gap-2">
                <button
                  onClick={toggleSelectAll}
                  className="text-sm text-blue-600 hover:text-blue-800 flex items-center"
                >
                  {selectedEvents.size === events.length ? (
                    <>
                      <CheckSquare className="w-4 h-4 mr-1" />
                      Deselect All
                    </>
                  ) : (
                    <>
                      <Square className="w-4 h-4 mr-1" />
                      Select All
                    </>
                  )}
                </button>
                <button
                  onClick={exitSelectionMode}
                  className="text-sm text-blaze-text-secondary hover:text-blaze-text"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
          <div className="divide-y max-h-[400px] overflow-y-auto">
            {events
              .sort((a, b) => (a.mins * 60 + a.secs) - (b.mins * 60 + b.secs))
              .map((event) => (
                <div
                  key={event.id}
                  className={`flex items-center px-4 py-3 transition-all hover:bg-blaze-surface-light ${
                    selectedEvent?.id === event.id ? 'bg-blaze-green/10' : ''
                  } ${selectedEvents.has(event.id) ? 'bg-blaze-blue/10' : ''}`}
                >
                  {editingEventId === event.id ? (
                    /* Inline edit row */
                    <div className="flex items-center flex-1 gap-2">
                      <span className="font-mono text-sm w-16 flex-shrink-0">{formatTime(event.mins, event.secs)}</span>
                      <input
                        value={editForm.team}
                        onChange={e => setEditForm(f => ({ ...f, team: e.target.value }))}
                        className="w-24 px-2 py-1 bg-blaze-surface border border-blaze-border rounded text-xs text-blaze-text"
                        placeholder="Team"
                      />
                      <input
                        value={editForm.player}
                        onChange={e => setEditForm(f => ({ ...f, player: e.target.value }))}
                        className="flex-1 px-2 py-1 bg-blaze-surface border border-blaze-border rounded text-sm text-blaze-text"
                        placeholder="Player"
                      />
                      <input
                        value={editForm.eventType}
                        onChange={e => setEditForm(f => ({ ...f, eventType: e.target.value }))}
                        className="w-28 px-2 py-1 bg-blaze-surface border border-blaze-border rounded text-xs text-blaze-text"
                        placeholder="Type"
                      />
                      <input
                        value={editForm.outcome}
                        onChange={e => setEditForm(f => ({ ...f, outcome: e.target.value }))}
                        className="w-24 px-2 py-1 bg-blaze-surface border border-blaze-border rounded text-xs text-blaze-text"
                        placeholder="Outcome"
                      />
                      <button onClick={saveEditEvent} className="p-1.5 text-green-400 hover:bg-green-400/10 rounded" title="Save">
                        <Check className="w-4 h-4" />
                      </button>
                      <button onClick={cancelEditEvent} className="p-1.5 text-red-400 hover:bg-red-400/10 rounded" title="Cancel">
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    /* Normal display row */
                    <>
                      {selectionMode && (
                        <button
                          onClick={() => toggleEventSelection(event.id)}
                          className={`w-5 h-5 rounded border mr-3 flex items-center justify-center flex-shrink-0 ${
                            selectedEvents.has(event.id)
                              ? 'bg-blue-600 border-blue-600'
                              : 'border-blaze-border hover:border-blue-400'
                          }`}
                        >
                          {selectedEvents.has(event.id) && (
                            <Check className="w-3 h-3 text-white" />
                          )}
                        </button>
                      )}
                      <button
                        onClick={() => selectionMode ? toggleEventSelection(event.id) : seekToEvent(event)}
                        className="flex items-center flex-1 text-left"
                      >
                        {!selectionMode && (
                          <Play className={`w-4 h-4 mr-3 ${selectedEvent?.id === event.id ? 'text-blaze-green' : 'text-blaze-text-muted'}`} />
                        )}
                        <span className="font-mono text-sm w-16">{formatTime(event.mins, event.secs)}</span>
                        <span className="px-2 py-1 rounded text-xs font-medium mr-3 bg-blaze-blue/20 text-blaze-blue">
                          {event.team}
                        </span>
                        <span className="font-medium text-blaze-text flex-1">{event.player}</span>
                        <span className={`px-2 py-1 rounded text-xs font-medium ${getEventColor(event.eventType)}`}>
                          {event.eventType}
                        </span>
                        {event.outcome && (
                          <span className="text-xs text-blaze-text-muted ml-2">{event.outcome}</span>
                        )}
                      </button>
                      {!selectionMode && (
                        <>
                          <button
                            onClick={() => startEditEvent(event)}
                            className="ml-2 p-2 text-blaze-text-muted hover:text-yellow-400 hover:bg-yellow-400/10 rounded-lg transition-colors"
                            title="Edit event"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => openShareModal([event], 'app')}
                            className="p-2 text-blaze-text-muted hover:text-blaze-green hover:bg-blaze-green/10 rounded-lg transition-colors"
                            title="Share to chat"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                        </>
                      )}
                    </>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Currently Selected Event Info */}
      {selectedEvent && !selectionMode && (
        <div className="mt-4 bg-blaze-green/10 border border-blaze-green/30 rounded-xl p-4">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-blaze-green font-medium">Now Playing</p>
              <p className="text-lg font-semibold text-blaze-text">
                {selectedEvent.eventType} by {selectedEvent.player}
              </p>
              <p className="text-sm text-blaze-green">
                {formatTime(selectedEvent.mins, selectedEvent.secs)} • {selectedEvent.team} team
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => openShareModal([selectedEvent], 'app')}
                className="flex items-center gap-2 px-3 py-1.5 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light text-sm"
              >
                <MessageCircle className="w-4 h-4" />
                Share to Chat
              </button>
              <button
                onClick={() => openShareModal([selectedEvent], 'whatsapp')}
                className="flex items-center gap-2 px-3 py-1.5 bg-[#25D366] text-white rounded-lg hover:bg-[#1fb855] text-sm"
              >
                <WhatsAppIcon className="w-4 h-4" />
                WhatsApp
              </button>
              <button
                onClick={() => setSelectedEvent(null)}
                className="text-blaze-green hover:text-green-800 p-1.5"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Floating Action Bar for Multi-Select */}
      {selectionMode && selectedEvents.size > 0 && (
        <div className="fixed bottom-6 left-1/2 transform -translate-x-1/2 bg-blaze-surface rounded-2xl shadow-2xl border border-blaze-border p-4 z-40">
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2 pr-4 border-r border-blaze-border">
              <Video className="w-5 h-5 text-blue-600" />
              <span className="font-semibold text-blaze-text">{selectedEvents.size} event{selectedEvents.size > 1 ? 's' : ''}</span>
            </div>
            <button
              onClick={openCreateClipsModal}
              disabled={videos.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition-colors disabled:opacity-50"
              title={videos.length === 0 ? 'Upload a video first' : 'Create video clips from selected events'}
            >
              <Scissors className="w-5 h-5" />
              <span>Create Clips</span>
            </button>
            <button
              onClick={() => sendToVideoEditor(getSelectedEventsArray())}
              disabled={videos.length === 0}
              className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors disabled:opacity-50"
              title="Send timestamps to video editor for review"
            >
              <Film className="w-5 h-5" />
              <span>To Editor</span>
            </button>
            <button
              onClick={() => openShareModal(getSelectedEventsArray(), 'app')}
              className="flex items-center gap-2 px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-colors"
            >
              <MessageCircle className="w-5 h-5" />
              <span>Share</span>
            </button>
            <button
              onClick={() => openShareModal(getSelectedEventsArray(), 'whatsapp')}
              className="flex items-center gap-2 px-4 py-2 bg-[#25D366] text-white rounded-lg hover:bg-[#1fb855] transition-colors"
            >
              <WhatsAppIcon className="w-5 h-5" />
            </button>
            <button
              onClick={exitSelectionMode}
              className="p-2 text-blaze-text-muted hover:text-blaze-text-secondary hover:bg-blaze-surface-light rounded-lg transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}

      {/* Share Modal */}
      {showShareModal && shareEvents.length > 0 && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-blaze-surface rounded-xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                {shareTarget === 'whatsapp' ? (
                  <>
                    <WhatsAppIcon className="w-5 h-5 text-[#25D366]" />
                    Share to WhatsApp
                  </>
                ) : (
                  <>
                    <MessageCircle className="w-5 h-5 text-blaze-green" />
                    Share to Chat
                  </>
                )}
              </h3>
              <button
                onClick={() => setShowShareModal(false)}
                className="text-blaze-text-muted hover:text-blaze-text-secondary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Events Preview */}
            <div className="bg-blaze-surface-light rounded-lg p-4 mb-4">
              <div className="flex items-center gap-2 mb-3">
                <Video className="w-4 h-4 text-blaze-text-secondary" />
                <span className="text-sm font-medium text-blaze-text-secondary">
                  {shareEvents.length} Clip{shareEvents.length > 1 ? 's' : ''} Selected
                </span>
              </div>
              <div className="space-y-2 max-h-32 overflow-y-auto">
                {shareEvents.map((event, index) => {
                  const match = matches.find(m => String(m.id) === event.matchId);
                  return (
                    <div key={event.id} className="flex items-center gap-2 text-sm">
                      <span className="text-blaze-text-muted w-5">{index + 1}.</span>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${getEventColor(event.eventType)}`}>
                        {event.eventType}
                      </span>
                      <span className="font-medium text-blaze-text">{event.player}</span>
                      <span className="text-blaze-text-muted">{event.mins}&apos;</span>
                      {match && (
                        <span className="text-blaze-text-muted text-xs">• vs {match.opponent}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Message Input */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-blaze-text-secondary mb-1">
                Add a comment (optional)
              </label>
              <textarea
                value={shareMessage}
                onChange={(e) => setShareMessage(e.target.value)}
                placeholder={shareTarget === 'whatsapp'
                  ? "Add a message to send with the clips..."
                  : "What do you think about these plays?"
                }
                rows={2}
                className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:outline-none focus:border-green-500 resize-none"
              />
            </div>

            {/* WhatsApp Preview */}
            {shareTarget === 'whatsapp' && (
              <div className="mb-4 p-3 bg-[#25D366]/10 rounded-lg border border-[#25D366]/20">
                <p className="text-xs text-blaze-text-secondary mb-2 font-medium">Message Preview:</p>
                <pre className="text-xs text-blaze-text-secondary whitespace-pre-wrap font-sans">
                  {generateWhatsAppMessage().slice(0, 200)}
                  {generateWhatsAppMessage().length > 200 && '...'}
                </pre>
              </div>
            )}

            {/* Conversation/User Selection (only for app chat) */}
            {shareTarget === 'app' && (
              <div className="mb-4">
                <label className="block text-sm font-medium text-blaze-text-secondary mb-2">
                  Share to
                </label>

                {!showNewChatOption ? (
                  <>
                    {conversations.length > 0 ? (
                      <div className="space-y-2 max-h-40 overflow-y-auto mb-2">
                        {conversations.map((conv) => (
                          <button
                            key={conv.id}
                            onClick={() => {
                              setSelectedConversationId(conv.id);
                              setSelectedNewChatUser(null);
                            }}
                            className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                              selectedConversationId === conv.id
                                ? 'border-blaze-green bg-blaze-green/10'
                                : 'border-blaze-border hover:border-blaze-green/50'
                            }`}
                          >
                            <p className="font-medium text-blaze-text">{conv.title}</p>
                            <p className="text-xs text-blaze-text-secondary">
                              {conv.participantIds.map((pid: string) => chatUsers.find(u => u.userId === pid)?.name || pid).join(', ')}
                            </p>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p className="text-sm text-blaze-text-secondary mb-2">No existing conversations</p>
                    )}
                    <button
                      onClick={() => setShowNewChatOption(true)}
                      className="text-sm text-blaze-green hover:text-green-700"
                    >
                      + Start new conversation
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={() => {
                        setShowNewChatOption(false);
                        setSelectedNewChatUser(null);
                      }}
                      className="text-sm text-blaze-text-secondary hover:text-blaze-text mb-2 flex items-center"
                    >
                      ← Back to conversations
                    </button>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                      {chatUsers.map((chatUser) => (
                        <button
                          key={chatUser.userId}
                          onClick={() => {
                            setSelectedNewChatUser(chatUser.userId);
                            setSelectedConversationId(null);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                            selectedNewChatUser === chatUser.userId
                              ? 'border-blaze-green bg-blaze-green/10'
                              : 'border-blaze-border hover:border-blaze-green/50'
                          }`}
                        >
                          <p className="font-medium text-blaze-text">{chatUser.name}</p>
                          <span className="text-xs text-blaze-text-secondary">{chatUser.role}</span>
                        </button>
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* Actions */}
            <div className="flex justify-between items-center pt-2 border-t">
              {/* Switch share target */}
              <button
                onClick={() => setShareTarget(shareTarget === 'app' ? 'whatsapp' : 'app')}
                className="text-sm text-blaze-text-secondary hover:text-blaze-text flex items-center gap-1"
              >
                <Share2 className="w-4 h-4" />
                {shareTarget === 'app' ? 'Switch to WhatsApp' : 'Switch to App Chat'}
              </button>

              <div className="flex gap-3">
                <button
                  onClick={() => setShowShareModal(false)}
                  className="px-4 py-2 text-blaze-text-secondary hover:text-blaze-text"
                >
                  Cancel
                </button>
                <button
                  onClick={handleShare}
                  disabled={sharing || (shareTarget === 'app' && !selectedConversationId && !selectedNewChatUser)}
                  className={`px-4 py-2 text-white rounded-lg disabled:bg-gray-300 disabled:cursor-not-allowed flex items-center gap-2 ${
                    shareTarget === 'whatsapp'
                      ? 'bg-[#25D366] hover:bg-[#1fb855]'
                      : 'bg-blaze-blue hover:bg-blaze-blue-light'
                  }`}
                >
                  {sharing ? (
                    <>
                      <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></div>
                      Sharing...
                    </>
                  ) : shareTarget === 'whatsapp' ? (
                    <>
                      <WhatsAppIcon className="w-4 h-4" />
                      Open WhatsApp
                    </>
                  ) : (
                    <>
                      <MessageCircle className="w-4 h-4" />
                      Share {shareEvents.length > 1 ? `${shareEvents.length} Clips` : ''}
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Load Match Data Modal */}
      {showLoadModal && (
        <LoadMatchDataModal
          matches={matches}
          onClose={() => setShowLoadModal(false)}
          onImportComplete={() => {
            setShowLoadModal(false);
            fetchData();
          }}
        />
      )}

      {/* New Match Modal */}
      {showNewMatch && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-blaze-surface rounded-xl p-6 w-full max-w-sm">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold text-blaze-text">New Match</h3>
              <button onClick={() => setShowNewMatch(false)} className="text-blaze-text-muted hover:text-blaze-text">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Match ID</label>
                <input
                  type="text"
                  value={newMatch.matchId}
                  onChange={(e) => setNewMatch(prev => ({ ...prev, matchId: e.target.value }))}
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text text-sm font-mono"
                  placeholder="Paste from tagger (optional)"
                />
                <p className="text-xs text-blaze-text-muted mt-1">Leave blank to auto-generate</p>
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Opponent *</label>
                <input
                  type="text"
                  value={newMatch.opponent}
                  onChange={(e) => setNewMatch(prev => ({ ...prev, opponent: e.target.value }))}
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text text-sm"
                  placeholder="e.g. City FC"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Your Team</label>
                <input
                  type="text"
                  value={newMatch.team}
                  onChange={(e) => setNewMatch(prev => ({ ...prev, team: e.target.value }))}
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text text-sm"
                  placeholder="e.g. United"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Date</label>
                  <input
                    type="date"
                    value={newMatch.date}
                    onChange={(e) => setNewMatch(prev => ({ ...prev, date: e.target.value }))}
                    className="w-full px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text text-sm"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Venue</label>
                  <input
                    type="text"
                    value={newMatch.venue}
                    onChange={(e) => setNewMatch(prev => ({ ...prev, venue: e.target.value }))}
                    className="w-full px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text text-sm"
                    placeholder="Optional"
                  />
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-3 mt-5">
              <button onClick={() => setShowNewMatch(false)} className="px-4 py-2 text-sm text-blaze-text-secondary hover:text-blaze-text">
                Cancel
              </button>
              <button
                onClick={handleCreateMatch}
                disabled={!newMatch.opponent.trim()}
                className="px-4 py-2 text-sm bg-blaze-green text-white rounded-lg hover:bg-blaze-green/90 disabled:opacity-50"
              >
                Create &amp; Select
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create Clips Modal */}
      {showCreateClipsModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-blaze-surface rounded-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <Scissors className="w-5 h-5 text-green-600" />
                Create Clips from Events
              </h3>
              <button
                onClick={() => setShowCreateClipsModal(false)}
                className="text-blaze-text-muted hover:text-blaze-text-secondary"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Events Preview */}
            <div className="bg-blaze-surface-light rounded-lg p-4 mb-4">
              <p className="text-sm font-medium text-blaze-text-secondary mb-2">
                {selectedEvents.size} event{selectedEvents.size > 1 ? 's' : ''} selected
              </p>
              <div className="space-y-1 max-h-32 overflow-y-auto">
                {getSelectedEventsArray().slice(0, 5).map((event) => (
                  <div key={event.id} className="flex items-center gap-2 text-sm">
                    <span className="font-mono text-blaze-text-muted">{event.mins}'</span>
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${getEventColor(event.eventType)}`}>
                      {event.eventType}
                    </span>
                    <span className="text-blaze-text">{event.player}</span>
                  </div>
                ))}
                {selectedEvents.size > 5 && (
                  <p className="text-xs text-blaze-text-muted">...and {selectedEvents.size - 5} more</p>
                )}
              </div>
            </div>

            {/* Select Video */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-blaze-text-secondary mb-2">
                Select Video Source *
              </label>
              {videos.length === 0 ? (
                <div className="text-center py-4 bg-blaze-surface-light rounded-lg">
                  <p className="text-blaze-text-secondary mb-2">No videos uploaded yet</p>
                  <button
                    onClick={() => {
                      setShowCreateClipsModal(false);
                      router.push('/videos');
                    }}
                    className="text-green-600 hover:text-green-800 text-sm"
                  >
                    Upload a video first →
                  </button>
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {videos.map((video) => {
                    const match = matches.find(m => m.id === video.matchId);
                    return (
                      <button
                        key={video.id}
                        onClick={() => setSelectedVideoId(video.id)}
                        className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                          selectedVideoId === video.id
                            ? 'border-green-500 bg-green-50'
                            : 'border-blaze-border hover:border-green-300'
                        }`}
                      >
                        <p className="font-medium text-blaze-text">{video.title}</p>
                        <p className="text-xs text-blaze-text-secondary">
                          {match ? `vs ${match.opponent}` : 'No match linked'}
                          {video.duration && ` • ${Math.floor(video.duration / 60)}:${String(Math.floor(video.duration % 60)).padStart(2, '0')}`}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Clip Padding Options */}
            <div className="mb-4">
              <label className="block text-sm font-medium text-blaze-text-secondary mb-2">
                Clip Duration Settings
              </label>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs text-blaze-text-muted mb-1">Seconds before event</label>
                  <input
                    type="number"
                    value={clipPadding.before}
                    onChange={(e) => setClipPadding(p => ({ ...p, before: Number(e.target.value) }))}
                    min={0}
                    max={30}
                    className="w-full px-3 py-2 border border-blaze-border rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-xs text-blaze-text-muted mb-1">Seconds after event</label>
                  <input
                    type="number"
                    value={clipPadding.after}
                    onChange={(e) => setClipPadding(p => ({ ...p, after: Number(e.target.value) }))}
                    min={0}
                    max={30}
                    className="w-full px-3 py-2 border border-blaze-border rounded-lg"
                  />
                </div>
              </div>
              <p className="text-xs text-blaze-text-muted mt-1">
                Each clip will be ~{clipPadding.before + clipPadding.after} seconds long
              </p>
            </div>

            {/* Actions */}
            <div className="flex justify-end gap-3 pt-4 border-t">
              <button
                onClick={() => setShowCreateClipsModal(false)}
                className="px-4 py-2 text-blaze-text-secondary hover:text-blaze-text"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateClips}
                disabled={!selectedVideoId || creatingClips}
                className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 disabled:opacity-50"
              >
                {creatingClips ? (
                  <>
                    <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full"></div>
                    Creating...
                  </>
                ) : (
                  <>
                    <Scissors className="w-4 h-4" />
                    Create {selectedEvents.size} Clip{selectedEvents.size > 1 ? 's' : ''}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Clip Action Modal */}
      {showClipActionModal && createdClipIds.length > 0 && (
        <ClipActionModal
          clipIds={createdClipIds}
          videoId={createdClipVideoId}
          matchId={filters.matchId || null}
          matches={matches}
          user={user}
          onClose={() => {
            setShowClipActionModal(false);
            setCreatedClipIds([]);
            setCreatedClipVideoId(null);
            exitSelectionMode();
          }}
          onNavigate={(path) => {
            setShowClipActionModal(false);
            setCreatedClipIds([]);
            setCreatedClipVideoId(null);
            exitSelectionMode();
            router.push(path);
          }}
        />
      )}
    </div>
  );
}

// =============================================================================
// CLIP ACTION MODAL (post-creation)
// =============================================================================

function ClipActionModal({
  clipIds,
  videoId,
  matchId,
  matches,
  user,
  onClose,
  onNavigate,
}: {
  clipIds: string[];
  videoId: string | null;
  matchId: string | null;
  matches: Match[];
  user: { id: string; name: string; email: string } | null;
  onClose: () => void;
  onNavigate: (path: string) => void;
}) {
  const [action, setAction] = useState<'idle' | 'highlight' | 'chat'>('idle');
  const [processing, setProcessing] = useState(false);

  // Highlight state
  const [highlightTitle, setHighlightTitle] = useState('');
  const [existingHighlights, setExistingHighlights] = useState<Highlight[]>([]);
  const [selectedHighlightId, setSelectedHighlightId] = useState<string | null>(null);
  const [createNewHighlight, setCreateNewHighlight] = useState(true);

  // Chat state
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [chatUsers, setChatUsers] = useState<ParticipantInfo[]>([]);
  const [selectedConvId, setSelectedConvId] = useState<string | null>(null);
  const [selectedNewUserId, setSelectedNewUserId] = useState<string | null>(null);
  const [clipMessage, setClipMessage] = useState('');

  async function loadHighlights() {
    try {
      const all = await highlightsAPI.getAll();
      setExistingHighlights(all);
      const match = matches.find(m => m.id === matchId);
      setHighlightTitle(match ? `Highlights vs ${match.opponent}` : 'New Highlight');
    } catch (error) {
      console.error('Failed to load highlights:', error);
    }
  }

  async function loadChatData() {
    if (!user) return;
    try {
      const [convos, users] = await Promise.all([
        chatAPI.getConversations(user.id),
        chatAPI.getChatUsers(),
      ]);
      setConversations(convos);
      setChatUsers(users);
    } catch (error) {
      console.error('Failed to load chat data:', error);
    }
  }

  async function handleAddToHighlight() {
    setProcessing(true);
    try {
      if (createNewHighlight) {
        await highlightsAPI.create({
          title: highlightTitle || 'Untitled Highlight',
          highlightType: matchId ? 'match' : 'custom',
          matchId: matchId || undefined,
          clipIds,
        }, user?.id || '');
      } else if (selectedHighlightId) {
        await highlightsAPI.addClips(selectedHighlightId, clipIds);
      }
      alert(`${clipIds.length} clip(s) added to highlight!`);
      onClose();
    } catch (error) {
      console.error('Failed to add to highlight:', error);
      alert('Failed to add clips to highlight');
    } finally {
      setProcessing(false);
    }
  }

  async function handleSendToChat() {
    if (!user) return;
    if (!selectedConvId && !selectedNewUserId) return;

    setProcessing(true);
    try {
      let conversationId = selectedConvId;

      if (!conversationId && selectedNewUserId) {
        const conv = await chatAPI.createConversation(
          { participantIds: [selectedNewUserId] },
          user.id,
          user.name,
        );
        conversationId = conv.id;
      }

      if (!conversationId) return;

      // Send a message for each clip
      for (let i = 0; i < clipIds.length; i++) {
        const clipId = clipIds[i];
        try {
          const clip = await clipsAPI.getOne(clipId);
          await chatAPI.sendMessage(
            conversationId,
            {
              content: i === 0 && clipMessage ? clipMessage : `${clip.title}`,
              clipId: clip.id,
              clipTitle: clip.title,
              eventType: clip.eventType || undefined,
              eventPlayer: clip.playerName || undefined,
            },
            user.id,
            user.name,
          );
        } catch (error) {
          console.error(`Failed to send clip ${clipId}:`, error);
        }
      }

      alert(`${clipIds.length} clip(s) sent!`);
      onClose();
    } catch (error) {
      console.error('Failed to send clips:', error);
      alert('Failed to send clips');
    } finally {
      setProcessing(false);
    }
  }

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-blaze-surface rounded-xl p-6 w-full max-w-md max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-4">
          <h3 className="text-lg font-semibold text-blaze-text">
            {clipIds.length} Clip{clipIds.length > 1 ? 's' : ''} Created!
          </h3>
          <button onClick={onClose} className="text-blaze-text-muted hover:text-blaze-text">
            <X className="w-5 h-5" />
          </button>
        </div>

        <p className="text-sm text-blaze-text-secondary mb-4">What would you like to do next?</p>

        {action === 'idle' && (
          <div className="space-y-3">
            <button
              onClick={() => { setAction('highlight'); loadHighlights(); }}
              className="w-full flex items-center gap-3 p-4 rounded-lg border border-blaze-border hover:border-blaze-green hover:bg-blaze-green/5 transition-colors text-left"
            >
              <Star className="w-5 h-5 text-yellow-500" />
              <div>
                <p className="font-medium text-blaze-text">Add to Highlight</p>
                <p className="text-xs text-blaze-text-secondary">Create or add to a highlight reel</p>
              </div>
            </button>
            <button
              onClick={() => { setAction('chat'); loadChatData(); }}
              className="w-full flex items-center gap-3 p-4 rounded-lg border border-blaze-border hover:border-blaze-blue hover:bg-blaze-blue/5 transition-colors text-left"
            >
              <MessageCircle className="w-5 h-5 text-blaze-blue" />
              <div>
                <p className="font-medium text-blaze-text">Send to Chat</p>
                <p className="text-xs text-blaze-text-secondary">Share clips in a conversation</p>
              </div>
            </button>
            <button
              onClick={() => onNavigate(`/clips${videoId ? `?videoId=${videoId}` : ''}`)}
              className="w-full flex items-center gap-3 p-4 rounded-lg border border-blaze-border hover:border-purple-500 hover:bg-purple-500/5 transition-colors text-left"
            >
              <Eye className="w-5 h-5 text-purple-500" />
              <div>
                <p className="font-medium text-blaze-text">View Clips</p>
                <p className="text-xs text-blaze-text-secondary">Go to clips page</p>
              </div>
            </button>
            <button
              onClick={onClose}
              className="w-full text-center py-2 text-sm text-blaze-text-secondary hover:text-blaze-text"
            >
              Done
            </button>
          </div>
        )}

        {action === 'highlight' && (
          <div>
            <button
              onClick={() => setAction('idle')}
              className="text-sm text-blaze-text-secondary hover:text-blaze-text mb-3 flex items-center"
            >
              ← Back
            </button>

            <div className="space-y-3 mb-4">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="radio"
                  checked={createNewHighlight}
                  onChange={() => { setCreateNewHighlight(true); setSelectedHighlightId(null); }}
                  className="text-blaze-green focus:ring-blaze-green"
                />
                <span className="text-sm text-blaze-text">Create new highlight</span>
              </label>
              {createNewHighlight && (
                <input
                  type="text"
                  value={highlightTitle}
                  onChange={(e) => setHighlightTitle(e.target.value)}
                  placeholder="Highlight title"
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
                />
              )}

              {existingHighlights.length > 0 && (
                <>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input
                      type="radio"
                      checked={!createNewHighlight}
                      onChange={() => setCreateNewHighlight(false)}
                      className="text-blaze-green focus:ring-blaze-green"
                    />
                    <span className="text-sm text-blaze-text">Add to existing</span>
                  </label>
                  {!createNewHighlight && (
                    <div className="space-y-2 max-h-40 overflow-y-auto pl-6">
                      {existingHighlights.map((h) => (
                        <button
                          key={h.id}
                          onClick={() => setSelectedHighlightId(h.id)}
                          className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-colors ${
                            selectedHighlightId === h.id
                              ? 'border-blaze-green bg-blaze-green/10'
                              : 'border-blaze-border hover:border-blaze-green/50'
                          }`}
                        >
                          {h.title}
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <button
              onClick={handleAddToHighlight}
              disabled={processing || (!createNewHighlight && !selectedHighlightId)}
              className="w-full py-2 bg-blaze-green text-white rounded-lg hover:bg-blaze-green/90 disabled:opacity-50 font-medium flex items-center justify-center gap-2"
            >
              {processing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Adding...
                </>
              ) : (
                <>
                  <Star className="w-4 h-4" />
                  {createNewHighlight ? 'Create Highlight' : 'Add to Highlight'}
                </>
              )}
            </button>
          </div>
        )}

        {action === 'chat' && (
          <div>
            <button
              onClick={() => setAction('idle')}
              className="text-sm text-blaze-text-secondary hover:text-blaze-text mb-3 flex items-center"
            >
              ← Back
            </button>

            <div className="mb-3">
              <textarea
                value={clipMessage}
                onChange={(e) => setClipMessage(e.target.value)}
                placeholder="Add a comment (optional)"
                rows={2}
                className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm resize-none"
              />
            </div>

            <div className="mb-4">
              <label className="block text-sm font-medium text-blaze-text-secondary mb-2">Send to</label>
              <div className="space-y-2 max-h-48 overflow-y-auto">
                {conversations.map((conv) => (
                  <button
                    key={conv.id}
                    onClick={() => { setSelectedConvId(conv.id); setSelectedNewUserId(null); }}
                    className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-colors ${
                      selectedConvId === conv.id
                        ? 'border-blaze-blue bg-blaze-blue/10'
                        : 'border-blaze-border hover:border-blaze-blue/50'
                    }`}
                  >
                    <p className="font-medium text-blaze-text">{conv.title}</p>
                  </button>
                ))}
                <p className="text-xs text-blaze-text-muted pt-1">Or start new chat:</p>
                {chatUsers.map((u) => (
                  <button
                    key={u.userId}
                    onClick={() => { setSelectedNewUserId(u.userId); setSelectedConvId(null); }}
                    className={`w-full text-left px-3 py-2 rounded-lg border text-sm transition-colors ${
                      selectedNewUserId === u.userId
                        ? 'border-blaze-blue bg-blaze-blue/10'
                        : 'border-blaze-border hover:border-blaze-blue/50'
                    }`}
                  >
                    <span className="font-medium text-blaze-text">{u.name}</span>
                    <span className="text-xs text-blaze-text-muted ml-2">{u.role}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleSendToChat}
              disabled={processing || (!selectedConvId && !selectedNewUserId)}
              className="w-full py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light disabled:opacity-50 font-medium flex items-center justify-center gap-2"
            >
              {processing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <MessageCircle className="w-4 h-4" />
                  Send {clipIds.length} Clip{clipIds.length > 1 ? 's' : ''}
                </>
              )}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// =============================================================================
// LOAD MATCH DATA MODAL
// =============================================================================

const EXPECTED_HEADERS: Record<string, string[]> = {
  events: ['match_id', 'timestamp', 'team', 'event_type', 'x', 'y', 'source'],
  tracking: ['frame_id', 'timestamp', 'tracker_id', 'team', 'x', 'y'],
  summary: ['match_id', 'tracker_id', 'team', 'total_distance_m'],
};

type FileSlot = {
  file: File | null;
  status: 'empty' | 'selected' | 'valid' | 'invalid' | 'importing' | 'done' | 'error';
  headerError: string | null;
  result: ImportResult | null;
};

function validateCSVHeaders(firstLine: string, expectedKeys: string[]): string | null {
  const headers = firstLine.split(',').map(h => h.trim().toLowerCase());
  const missing = expectedKeys.filter(key => !headers.includes(key));
  if (missing.length > 0) {
    return `Missing columns: ${missing.join(', ')}`;
  }
  return null;
}

async function readFirstLine(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result as string;
      const firstLine = text.split('\n')[0] || '';
      resolve(firstLine);
    };
    reader.onerror = () => reject(new Error('Failed to read file'));
    reader.readAsText(file.slice(0, 4096));
  });
}

function LoadMatchDataModal({ matches, onClose, onImportComplete }: {
  matches: Match[];
  onClose: () => void;
  onImportComplete: () => void;
}) {
  const [selectedMatchId, setSelectedMatchId] = useState<string | null>(
    matches.length > 0 ? String(matches[0].id) : null
  );

  const [files, setFiles] = useState<{
    events: FileSlot;
    tracking: FileSlot;
    summary: FileSlot;
  }>({
    events: { file: null, status: 'empty', headerError: null, result: null },
    tracking: { file: null, status: 'empty', headerError: null, result: null },
    summary: { file: null, status: 'empty', headerError: null, result: null },
  });

  const [importing, setImporting] = useState(false);
  const [overallError, setOverallError] = useState<string | null>(null);

  const handleFileSelect = async (slot: 'events' | 'tracking' | 'summary', file: File | null) => {
    if (!file) {
      setFiles(prev => ({
        ...prev,
        [slot]: { file: null, status: 'empty', headerError: null, result: null },
      }));
      return;
    }

    if (!file.name.endsWith('.csv')) {
      setFiles(prev => ({
        ...prev,
        [slot]: { file, status: 'invalid', headerError: 'File must be a .csv', result: null },
      }));
      return;
    }

    try {
      const firstLine = await readFirstLine(file);
      const headerError = validateCSVHeaders(firstLine, EXPECTED_HEADERS[slot]);

      setFiles(prev => ({
        ...prev,
        [slot]: {
          file,
          status: headerError ? 'invalid' : 'valid',
          headerError,
          result: null,
        },
      }));
    } catch {
      setFiles(prev => ({
        ...prev,
        [slot]: { file, status: 'invalid', headerError: 'Could not read file', result: null },
      }));
    }
  };

  const hasValidFiles = Object.values(files).some(f => f.status === 'valid');
  const allDone = Object.values(files).every(f => f.status === 'done' || f.status === 'empty');

  const handleImport = async () => {
    if (!selectedMatchId) {
      setOverallError('Please select a match first');
      return;
    }

    setImporting(true);
    setOverallError(null);

    const importOrder: { slot: 'events' | 'tracking' | 'summary'; format: SourceFormat }[] = [
      { slot: 'events', format: 'cv_events' },
      { slot: 'tracking', format: 'cv_tracking' },
      { slot: 'summary', format: 'cv_summary' },
    ];

    for (const { slot, format } of importOrder) {
      const fileSlot = files[slot];
      if (fileSlot.status !== 'valid' || !fileSlot.file) continue;

      setFiles(prev => ({
        ...prev,
        [slot]: { ...prev[slot], status: 'importing' },
      }));

      try {
        const result = await pipelineAPI.importPipelineData(
          fileSlot.file,
          format,
          selectedMatchId ? Number(selectedMatchId) : undefined,
        );

        setFiles(prev => ({
          ...prev,
          [slot]: { ...prev[slot], status: 'done', result },
        }));
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Import failed';
        setFiles(prev => ({
          ...prev,
          [slot]: {
            ...prev[slot],
            status: 'error',
            headerError: message,
            result: null,
          },
        }));
      }
    }

    setImporting(false);
  };

  const fileSlots: { key: 'events' | 'tracking' | 'summary'; label: string; description: string; sizeNote: string }[] = [
    {
      key: 'events',
      label: 'Events CSV',
      description: 'Detected match events (passes, shots, etc.)',
      sizeNote: 'Typically < 1 MB',
    },
    {
      key: 'tracking',
      label: 'Tracking CSV',
      description: 'Per-frame player positions from video',
      sizeNote: 'Can be large (50-200 MB) — server will downsample',
    },
    {
      key: 'summary',
      label: 'Player Summary CSV',
      description: 'Per-player physical stats (distance, speed, sprints)',
      sizeNote: 'Typically < 10 KB',
    },
  ];

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center p-4 z-50">
      <div className="bg-blaze-surface rounded-lg shadow-xl w-full max-w-lg">
        {/* Header */}
        <div className="flex justify-between items-center p-6 border-b border-blaze-border">
          <div>
            <h2 className="text-xl font-bold text-blaze-text">Load Match Data</h2>
            <p className="text-sm text-blaze-text-secondary mt-1">
              Import CSV files from the CV pipeline
            </p>
          </div>
          <button onClick={onClose} className="text-blaze-text-secondary hover:text-blaze-text">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-5">
          {/* Match selector */}
          <div>
            <label className="block text-sm font-medium text-blaze-text mb-1">Match</label>
            <select
              value={selectedMatchId || ''}
              onChange={(e) => setSelectedMatchId(e.target.value || null)}
              className="w-full px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text"
              disabled={importing}
            >
              <option value="">Select a match...</option>
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  vs {m.opponent} ({new Date(m.date).toLocaleDateString()}) — {m.team}
                </option>
              ))}
            </select>
          </div>

          {/* File inputs */}
          {fileSlots.map(({ key, label, description, sizeNote }) => {
            const slot = files[key];
            return (
              <div key={key} className="space-y-1">
                <label className="block text-sm font-medium text-blaze-text">{label}</label>
                <p className="text-xs text-blaze-text-muted">{description}</p>

                <div className={`relative flex items-center gap-3 px-3 py-2.5 border rounded-lg transition-colors ${
                  slot.status === 'invalid' || slot.status === 'error'
                    ? 'border-red-400 bg-red-50/5'
                    : slot.status === 'valid'
                    ? 'border-green-400 bg-green-50/5'
                    : slot.status === 'done'
                    ? 'border-blaze-green bg-green-50/5'
                    : slot.status === 'importing'
                    ? 'border-blue-400 bg-blue-50/5'
                    : 'border-blaze-border bg-blaze-surface-light'
                }`}>
                  {/* Icon */}
                  {slot.status === 'empty' && <FileText className="w-4 h-4 text-blaze-text-muted flex-shrink-0" />}
                  {slot.status === 'selected' && <FileText className="w-4 h-4 text-blaze-text flex-shrink-0" />}
                  {slot.status === 'valid' && <Check className="w-4 h-4 text-green-500 flex-shrink-0" />}
                  {slot.status === 'invalid' && <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />}
                  {slot.status === 'error' && <AlertTriangle className="w-4 h-4 text-red-400 flex-shrink-0" />}
                  {slot.status === 'importing' && <Loader2 className="w-4 h-4 text-blue-400 animate-spin flex-shrink-0" />}
                  {slot.status === 'done' && <Check className="w-4 h-4 text-blaze-green flex-shrink-0" />}

                  {/* File info */}
                  <div className="flex-1 min-w-0">
                    {slot.file ? (
                      <span className="text-sm text-blaze-text truncate block">
                        {slot.file.name}
                        <span className="text-blaze-text-muted ml-2">
                          ({slot.file.size > 1024 * 1024
                            ? `${(slot.file.size / (1024 * 1024)).toFixed(1)} MB`
                            : `${(slot.file.size / 1024).toFixed(0)} KB`})
                        </span>
                      </span>
                    ) : (
                      <span className="text-sm text-blaze-text-muted">{sizeNote}</span>
                    )}
                  </div>

                  {/* File input */}
                  <label className={`px-3 py-1 text-xs font-medium rounded cursor-pointer transition-colors ${
                    importing
                      ? 'bg-blaze-border text-blaze-text-muted cursor-not-allowed'
                      : 'bg-blaze-surface text-blaze-text-secondary border border-blaze-border hover:bg-blaze-surface-light'
                  }`}>
                    {slot.file ? 'Change' : 'Choose'}
                    <input
                      type="file"
                      accept=".csv"
                      className="hidden"
                      disabled={importing}
                      onChange={(e) => handleFileSelect(key, e.target.files?.[0] || null)}
                    />
                  </label>
                </div>

                {/* Status messages */}
                {slot.status === 'invalid' && slot.headerError && (
                  <p className="text-xs text-red-400 mt-1">{slot.headerError}</p>
                )}
                {slot.status === 'error' && slot.headerError && (
                  <p className="text-xs text-red-400 mt-1">{slot.headerError}</p>
                )}
                {slot.status === 'importing' && (
                  <p className="text-xs text-blue-400 mt-1">Uploading and validating...</p>
                )}
                {slot.status === 'done' && slot.result && (
                  <ImportResultDetail result={slot.result} />
                )}
              </div>
            );
          })}

          {/* Overall error */}
          {overallError && (
            <div className="flex items-center gap-2 text-sm text-red-400">
              <AlertTriangle className="w-4 h-4" />
              {overallError}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex justify-end gap-3 p-6 border-t border-blaze-border">
          <button
            onClick={onClose}
            className="px-4 py-2 text-sm text-blaze-text-secondary hover:text-blaze-text"
            disabled={importing}
          >
            {allDone ? 'Close' : 'Cancel'}
          </button>
          {allDone ? (
            <button
              onClick={onImportComplete}
              className="flex items-center gap-2 px-4 py-2 text-sm bg-blaze-green text-white rounded-lg hover:bg-blaze-green/90"
            >
              <Check className="w-4 h-4" />
              Done — Refresh Events
            </button>
          ) : (
            <button
              onClick={handleImport}
              disabled={!hasValidFiles || importing || !selectedMatchId}
              className="flex items-center gap-2 px-4 py-2 text-sm bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue/90 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {importing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Importing...
                </>
              ) : (
                <>
                  <Upload className="w-4 h-4" />
                  Import Files
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function ImportResultDetail({ result }: { result: ImportResult }) {
  const [expanded, setExpanded] = useState(false);

  const totalErrors = result.validation_errors.length + result.db_errors.length;
  const hasErrors = totalErrors > 0;
  const imported = result.imported;

  if (imported > 0 && !hasErrors) {
    return (
      <p className="text-xs text-blaze-green mt-1">{result.message}</p>
    );
  }

  if (imported === 0 && hasErrors) {
    return (
      <div className="mt-1">
        <p className="text-xs text-red-400">
          No data imported — {totalErrors} validation {totalErrors === 1 ? 'error' : 'errors'}
        </p>
        <button
          onClick={() => setExpanded(!expanded)}
          className="text-xs text-blaze-text-muted hover:text-blaze-text-secondary mt-0.5 underline"
        >
          {expanded ? 'Hide details' : 'Show details'}
        </button>
        {expanded && (
          <ErrorList
            validationErrors={result.validation_errors || []}
            dbErrors={result.db_errors || []}
          />
        )}
      </div>
    );
  }

  return (
    <div className="mt-1">
      <p className="text-xs text-blaze-green">
        {result.message}
      </p>
      {hasErrors && (
        <>
          <button
            onClick={() => setExpanded(!expanded)}
            className="text-xs text-amber-400 hover:text-amber-300 mt-0.5 underline"
          >
            {totalErrors} {totalErrors === 1 ? 'warning' : 'warnings'} — {expanded ? 'hide' : 'show details'}
          </button>
          {expanded && (
            <ErrorList
              validationErrors={result.validation_errors || []}
              dbErrors={result.db_errors || []}
            />
          )}
        </>
      )}
    </div>
  );
}

function ErrorList({ validationErrors, dbErrors }: {
  validationErrors: string[];
  dbErrors: string[];
}) {
  const maxShow = 10;
  const allErrors = [...validationErrors, ...dbErrors];
  const shown = allErrors.slice(0, maxShow);
  const remaining = allErrors.length - maxShow;

  return (
    <div className="mt-1.5 p-2 rounded bg-blaze-surface-light border border-blaze-border max-h-32 overflow-y-auto">
      {shown.map((err, i) => (
        <p key={i} className="text-xs text-blaze-text-muted font-mono leading-relaxed">
          {err}
        </p>
      ))}
      {remaining > 0 && (
        <p className="text-xs text-blaze-text-muted mt-1">
          ...and {remaining} more
        </p>
      )}
    </div>
  );
}
