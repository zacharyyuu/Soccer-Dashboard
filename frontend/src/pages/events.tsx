import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/router';
import { Upload, Filter, Trash2, MapPin, Play, Video, Link as LinkIcon, MessageCircle, X, Check, Square, CheckSquare, Share2, Film, Scissors } from 'lucide-react';
import { matchesAPI, chatAPI, videosAPI, clipsAPI, Match, ConversationResponse, ParticipantInfo, MatchVideo } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

// WhatsApp icon component
function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" fill="currentColor">
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
    </svg>
  );
}

const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

function getAuthHeaders(): HeadersInit {
  const token = typeof window !== 'undefined' ? localStorage.getItem('auth_token') : null;
  return {
    'Content-Type': 'application/json',
    ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
  };
}

interface Event {
  id: number;
  match_id: number | null;
  team: string;
  player: string;
  event_type: string;
  mins: number;
  secs: number;
  x: number;
  y: number;
  x2: number | null;
  y2: number | null;
}

export default function EventsPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [events, setEvents] = useState<Event[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [filters, setFilters] = useState({ team: '', player: '', event_types: [] as string[], match_id: '' });
  const [showEventTypeDropdown, setShowEventTypeDropdown] = useState(false);
  const [players, setPlayers] = useState<string[]>([]);
  const [eventTypes, setEventTypes] = useState<string[]>([]);
  const [videoSource, setVideoSource] = useState<string>('');
  const [showVideoInput, setShowVideoInput] = useState(false);
  const [videoInputUrl, setVideoInputUrl] = useState('');
  const [selectedEvent, setSelectedEvent] = useState<Event | null>(null);

  // Multi-select state
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedEvents, setSelectedEvents] = useState<Set<number>>(new Set());

  // Share to chat state
  const [showShareModal, setShowShareModal] = useState(false);
  const [shareEvents, setShareEvents] = useState<Event[]>([]);
  const [conversations, setConversations] = useState<ConversationResponse[]>([]);
  const [chatUsers, setChatUsers] = useState<ParticipantInfo[]>([]);
  const [shareMessage, setShareMessage] = useState('');
  const [sharing, setSharing] = useState(false);
  const [selectedConversationId, setSelectedConversationId] = useState<number | null>(null);
  const [showNewChatOption, setShowNewChatOption] = useState(false);
  const [selectedNewChatUser, setSelectedNewChatUser] = useState<number | null>(null);
  const [shareTarget, setShareTarget] = useState<'app' | 'whatsapp'>('app');

  // Create clips state
  const [showCreateClipsModal, setShowCreateClipsModal] = useState(false);
  const [videos, setVideos] = useState<MatchVideo[]>([]);
  const [selectedVideoId, setSelectedVideoId] = useState<number | null>(null);
  const [creatingClips, setCreatingClips] = useState(false);
  const [clipPadding, setClipPadding] = useState({ before: 5, after: 10 });

  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const eventTypeDropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetchData();
  }, []);

  useEffect(() => {
    fetchEvents();
  }, [filters]);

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

  async function fetchData() {
    try {
      const headers = getAuthHeaders();
      const [eventsRes, playersRes, typesRes, matchesData, videosData] = await Promise.all([
        fetch(`${API_BASE}/api/events`, { headers }),
        fetch(`${API_BASE}/api/events/players`, { headers }),
        fetch(`${API_BASE}/api/events/types`, { headers }),
        matchesAPI.getAll(),
        videosAPI.getAll(),
      ]);

      const eventsData = await eventsRes.json();
      const playersData = await playersRes.json();
      const typesData = await typesRes.json();

      setEvents(Array.isArray(eventsData) ? eventsData : []);
      setPlayers(Array.isArray(playersData) ? playersData : []);
      setEventTypes(Array.isArray(typesData) ? typesData : []);
      setMatches(matchesData);
      setVideos(videosData);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }

  async function fetchEvents() {
    const params = new URLSearchParams();
    if (filters.team) params.append('team', filters.team);
    if (filters.player) params.append('player', filters.player);
    if (filters.match_id) params.append('match_id', filters.match_id);

    try {
      const res = await fetch(`${API_BASE}/api/events?${params}`, { headers: getAuthHeaders() });
      let data = await res.json();

      // Ensure data is an array
      if (!Array.isArray(data)) data = [];

      // Filter by event types client-side if any are selected
      if (filters.event_types.length > 0) {
        data = data.filter((e: Event) => filters.event_types.includes(e.event_type));
      }

      setEvents(data);
    } catch (error) {
      console.error('Failed to fetch events:', error);
    }
  }

  function toggleEventType(eventType: string) {
    setFilters(prev => ({
      ...prev,
      event_types: prev.event_types.includes(eventType)
        ? prev.event_types.filter(t => t !== eventType)
        : [...prev.event_types, eventType]
    }));
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    const formData = new FormData();
    formData.append('file', file);

    if (filters.match_id) {
      formData.append('match_id', filters.match_id);
    }

    try {
      const token = localStorage.getItem('auth_token');
      const res = await fetch(`${API_BASE}/api/events/import-csv`, {
        method: 'POST',
        headers: token ? { 'Authorization': `Bearer ${token}` } : {},
        body: formData,
      });
      const result = await res.json();
      alert(`Imported ${result.imported} events`);
      fetchData();
    } catch (error) {
      console.error('Failed to upload:', error);
      alert('Failed to upload CSV');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  function handleVideoFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const url = URL.createObjectURL(file);
    setVideoSource(url);
  }

  function handleVideoUrlSubmit() {
    if (videoInputUrl.trim()) {
      setVideoSource(videoInputUrl.trim());
      setShowVideoInput(false);
      setVideoInputUrl('');
    }
  }

  async function handleDeleteAll() {
    if (!confirm('Delete all events? This cannot be undone.')) return;

    try {
      await fetch(`${API_BASE}/api/events`, { method: 'DELETE', headers: getAuthHeaders() });
      fetchData();
    } catch (error) {
      console.error('Failed to delete:', error);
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
      'Tackle': 'bg-yellow-500/20 text-yellow-400',
      'Foul': 'bg-orange-500/20 text-orange-400',
      'Cross': 'bg-purple-500/20 text-purple-400',
      'Interception': 'bg-teal-500/20 text-teal-400',
      'Dribble': 'bg-indigo-500/20 text-indigo-400',
    };
    return colors[eventType] || 'bg-blaze-surface-light text-blaze-text-secondary';
  }

  function seekToEvent(event: Event) {
    setSelectedEvent(event);
    if (videoRef.current) {
      const totalSeconds = event.mins * 60 + event.secs;
      videoRef.current.currentTime = totalSeconds;
      videoRef.current.play();
    }
  }

  // Multi-select functions
  function toggleEventSelection(eventId: number) {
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
          chatAPI.getConversations(),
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
      const match = matches.find(m => m.id === event.match_id);
      message += `${index + 1}. ${event.event_type} by ${event.player} (${event.mins}')\n`;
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

  // Send events to video editor
  function sendToVideoEditor(eventsToSend: Event[]) {
    if (eventsToSend.length === 0 || videos.length === 0) return;

    // Store events in localStorage for the video editor to read
    const eventData = eventsToSend.map(e => ({
      id: e.id,
      player: e.player,
      event_type: e.event_type,
      mins: e.mins,
      secs: e.secs,
      team: e.team,
      match_id: e.match_id,
    }));
    localStorage.setItem('eventsForVideoEditor', JSON.stringify(eventData));

    // Find the best matching video (same match_id or first available)
    const matchIds = [...new Set(eventsToSend.map(e => e.match_id).filter(Boolean))];
    let targetVideo = videos[0];
    if (matchIds.length === 1) {
      const matchVideo = videos.find(v => v.match_id === matchIds[0]);
      if (matchVideo) targetVideo = matchVideo;
    }

    // Navigate to video editor
    router.push(`/videos/${targetVideo.id}?events=imported`);
  }

  // Open create clips modal
  function openCreateClipsModal() {
    const selected = getSelectedEventsArray();
    if (selected.length === 0) return;

    // Pre-select video if events have a common match_id
    const matchIds = [...new Set(selected.map(e => e.match_id).filter(Boolean))];
    if (matchIds.length === 1) {
      const matchVideo = videos.find(v => v.match_id === matchIds[0]);
      if (matchVideo) {
        setSelectedVideoId(matchVideo.id);
      }
    }

    setShowCreateClipsModal(true);
  }

  // Create clips from selected events
  async function handleCreateClips() {
    if (!selectedVideoId || selectedEvents.size === 0) return;

    const selected = getSelectedEventsArray();
    setCreatingClips(true);

    try {
      let created = 0;
      for (const event of selected) {
        try {
          await clipsAPI.createFromEvent({
            video_id: selectedVideoId,
            event_id: event.id,
            event_type: event.event_type,
            event_minute: event.mins,
            player_name: event.player,
            title: `${event.event_type} - ${event.player} (${event.mins}')`,
            padding_before: clipPadding.before,
            padding_after: clipPadding.after,
          });
          created++;
        } catch (error) {
          console.error(`Failed to create clip for event ${event.id}:`, error);
        }
      }

      setShowCreateClipsModal(false);
      exitSelectionMode();

      if (created > 0) {
        // Navigate to clips page filtered by the video
        router.push(`/clips?video_id=${selectedVideoId}`);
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
        const newConv = await chatAPI.createConversation({
          participant_ids: [selectedNewChatUser],
        });
        conversationId = newConv.id;
      }

      if (!conversationId) return;

      // Send messages for each event
      for (const event of shareEvents) {
        const isFirst = event === shareEvents[0];
        const content = isFirst && shareMessage
          ? shareMessage
          : `${event.event_type} by ${event.player} at ${event.mins}'`;

        await chatAPI.sendMessage(conversationId, {
          content,
          event_id: event.id,
          event_type: event.event_type,
          event_player: event.player,
          event_minute: event.mins,
          match_id: event.match_id || undefined,
        });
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
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-blaze-text">Events</h1>
          <p className="text-blaze-text-secondary">Match video with tagged events</p>
        </div>
        <div className="flex space-x-3">
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv"
            onChange={handleFileUpload}
            className="hidden"
          />
          <input
            ref={videoFileInputRef}
            type="file"
            accept="video/*"
            onChange={handleVideoFileUpload}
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
            onClick={() => fileInputRef.current?.click()}
            disabled={uploading}
            className="flex items-center px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light disabled:bg-gray-400"
          >
            <Upload className="w-5 h-5 mr-2" />
            {uploading ? 'Uploading...' : 'Import CSV'}
          </button>
          {events.length > 0 && !selectionMode && (
            <button
              onClick={handleDeleteAll}
              className="flex items-center px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700"
            >
              <Trash2 className="w-5 h-5 mr-2" />
              Clear All
            </button>
          )}
        </div>
      </div>

      {/* Video Player Section */}
      <div className="bg-gray-900 rounded-xl overflow-hidden mb-6">
        {videoSource ? (
          <div className="relative">
            <video
              ref={videoRef}
              src={videoSource}
              controls
              className="w-full aspect-video"
            />
            <button
              onClick={() => setVideoSource('')}
              className="absolute top-4 right-4 px-3 py-1 bg-black bg-opacity-50 text-white rounded-lg text-sm hover:bg-opacity-70"
            >
              Change Video
            </button>
          </div>
        ) : (
          <div className="aspect-video flex flex-col items-center justify-center text-blaze-text-muted">
            <Video className="w-16 h-16 mb-4" />
            <p className="text-lg mb-4">Load a match video to get started</p>
            <div className="flex space-x-3">
              <button
                onClick={() => videoFileInputRef.current?.click()}
                className="flex items-center px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light"
              >
                <Upload className="w-5 h-5 mr-2" />
                Upload Video
              </button>
              <button
                onClick={() => setShowVideoInput(true)}
                className="flex items-center px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                <LinkIcon className="w-5 h-5 mr-2" />
                Paste URL
              </button>
            </div>
            {showVideoInput && (
              <div className="mt-4 flex space-x-2">
                <input
                  type="url"
                  value={videoInputUrl}
                  onChange={(e) => setVideoInputUrl(e.target.value)}
                  placeholder="https://example.com/video.mp4"
                  className="px-3 py-2 rounded-lg bg-gray-800 text-white border border-gray-700 w-80"
                  onKeyDown={(e) => e.key === 'Enter' && handleVideoUrlSubmit()}
                />
                <button
                  onClick={handleVideoUrlSubmit}
                  className="px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light"
                >
                  Load
                </button>
                <button
                  onClick={() => {
                    setShowVideoInput(false);
                    setVideoInputUrl('');
                  }}
                  className="px-4 py-2 bg-gray-700 text-white rounded-lg hover:bg-gray-600"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Filters */}
      <div className="bg-blaze-surface rounded-xl shadow-sm p-4 mb-6">
        <div className="flex flex-wrap items-center gap-3">
          <Filter className="w-5 h-5 text-blaze-text-muted" />
          <select
            value={filters.match_id}
            onChange={(e) => setFilters({ ...filters, match_id: e.target.value })}
            className="px-3 py-2 border border-blaze-border rounded-lg text-sm"
          >
            <option value="">All Matches</option>
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                vs {m.opponent} ({new Date(m.date).toLocaleDateString()})
              </option>
            ))}
          </select>
          <select
            value={filters.team}
            onChange={(e) => setFilters({ ...filters, team: e.target.value })}
            className="px-3 py-2 border border-blaze-border rounded-lg text-sm"
          >
            <option value="">All Teams</option>
            <option value="Home">Home</option>
            <option value="Away">Away</option>
          </select>
          <select
            value={filters.player}
            onChange={(e) => setFilters({ ...filters, player: e.target.value })}
            className="px-3 py-2 border border-blaze-border rounded-lg text-sm"
          >
            <option value="">All Players</option>
            {players.map((p) => (
              <option key={p} value={p}>{p}</option>
            ))}
          </select>
          <div className="relative" ref={eventTypeDropdownRef}>
            <button
              onClick={() => setShowEventTypeDropdown(!showEventTypeDropdown)}
              className="px-3 py-2 border border-blaze-border rounded-lg text-sm bg-blaze-surface min-w-[140px] text-left flex items-center justify-between"
            >
              <span>
                {filters.event_types.length === 0
                  ? 'All Event Types'
                  : `${filters.event_types.length} selected`}
              </span>
              <svg className="w-4 h-4 ml-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </button>
            {showEventTypeDropdown && (
              <div className="absolute top-full left-0 mt-1 bg-blaze-surface border border-blaze-border rounded-lg shadow-lg z-10 min-w-[180px]">
                <div className="p-2 border-b">
                  <button
                    onClick={() => setFilters({ ...filters, event_types: [] })}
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
                        checked={filters.event_types.includes(t)}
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
          {(filters.team || filters.player || filters.event_types.length > 0 || filters.match_id) && (
            <>
              <button
                onClick={() => setFilters({ team: '', player: '', event_types: [], match_id: '' })}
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
                    <span className={`px-2 py-1 rounded text-xs font-medium mr-3 ${
                      event.team === 'Home' ? 'bg-blaze-blue/20 text-blaze-blue' : 'bg-blaze-surface-light text-blaze-text-secondary'
                    }`}>
                      {event.team}
                    </span>
                    <span className="font-medium text-blaze-text flex-1">{event.player}</span>
                    <span className={`px-2 py-1 rounded text-xs font-medium ${getEventColor(event.event_type)}`}>
                      {event.event_type}
                    </span>
                  </button>
                  {!selectionMode && (
                    <button
                      onClick={() => openShareModal([event], 'app')}
                      className="ml-3 p-2 text-blaze-text-muted hover:text-blaze-green hover:bg-blaze-green/10 rounded-lg transition-colors"
                      title="Share to chat"
                    >
                      <MessageCircle className="w-4 h-4" />
                    </button>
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
                {selectedEvent.event_type} by {selectedEvent.player}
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
                  const match = matches.find(m => m.id === event.match_id);
                  return (
                    <div key={event.id} className="flex items-center gap-2 text-sm">
                      <span className="text-blaze-text-muted w-5">{index + 1}.</span>
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${getEventColor(event.event_type)}`}>
                        {event.event_type}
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
                              {conv.participants.map(p => p.name).join(', ')}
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
                          key={chatUser.user_id}
                          onClick={() => {
                            setSelectedNewChatUser(chatUser.user_id);
                            setSelectedConversationId(null);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg border transition-colors ${
                            selectedNewChatUser === chatUser.user_id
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
                    <span className={`px-2 py-0.5 rounded text-xs font-medium ${getEventColor(event.event_type)}`}>
                      {event.event_type}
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
                    const match = matches.find(m => m.id === video.match_id);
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
    </div>
  );
}
