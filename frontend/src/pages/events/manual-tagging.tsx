import { useEffect, useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import {
  ArrowLeft, Upload, Video, Link as LinkIcon, Plus, Trash2, Download, Database,
  Edit2, Clock, X
} from 'lucide-react';
import {
  matchesAPI, unifiedEventsAPI, Match, UnifiedEventCreate, EventType, Outcome, BodyPart,
  EVENT_CATEGORIES, isProgressiveAction
} from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

// ─── Constants ────────────────────────────────────────────────────────────────

const FIELD = { WIDTH: 120, HEIGHT: 80, PADDING: 20 };

const ALL_EVENT_TYPES: EventType[] = Object.values(EVENT_CATEGORIES).flat() as EventType[];

const OUTCOMES: Outcome[] = ['Success', 'Failure', 'Blocked', 'Saved', 'Off Target', 'On Target', 'Goal', 'Won', 'Lost'];

const BODY_PARTS: BodyPart[] = ['Right Foot', 'Left Foot', 'Head', 'Chest', 'Other'];

// ─── Tagged Event (local state) ──────────────────────────────────────────────

interface TaggedEvent {
  id: string;
  match_id: number;
  team: string;
  player_name: string;
  event_type: EventType;
  period: number;
  minutes: number;
  seconds: number;
  x: number;
  y: number;
  end_x: number | null;
  end_y: number | null;
  outcome: Outcome | null;
  body_part: BodyPart | null;
  sub_type: string;
  xg: number | null;
}

function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// ─── Pitch helpers ───────────────────────────────────────────────────────────

function toCanvas(x: number, y: number, canvasWidth: number, canvasHeight: number) {
  const pitchW = canvasWidth - FIELD.PADDING * 2;
  const pitchH = canvasHeight - FIELD.PADDING * 2;
  return {
    x: (x / FIELD.WIDTH) * pitchW + FIELD.PADDING,
    y: (y / FIELD.HEIGHT) * pitchH + FIELD.PADDING,
  };
}

function fromCanvas(cx: number, cy: number, canvasWidth: number, canvasHeight: number) {
  const pitchW = canvasWidth - FIELD.PADDING * 2;
  const pitchH = canvasHeight - FIELD.PADDING * 2;
  const x = Math.round(((cx - FIELD.PADDING) / pitchW) * FIELD.WIDTH * 10) / 10;
  const y = Math.round(((cy - FIELD.PADDING) / pitchH) * FIELD.HEIGHT * 10) / 10;
  return {
    x: Math.max(0, Math.min(FIELD.WIDTH, x)),
    y: Math.max(0, Math.min(FIELD.HEIGHT, y)),
  };
}

// ─── Page Component ──────────────────────────────────────────────────────────

export default function ManualTaggingPage() {
  const router = useRouter();
  const { user } = useAuth();

  // Match data
  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedMatchId, setSelectedMatchId] = useState<number | ''>('');

  // Video
  const [videoSource, setVideoSource] = useState('');
  const [showVideoInput, setShowVideoInput] = useState(false);
  const [videoInputUrl, setVideoInputUrl] = useState('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const videoFileInputRef = useRef<HTMLInputElement>(null);

  // Canvas
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [clickPos, setClickPos] = useState<{ x: number; y: number } | null>(null);
  const [endPos, setEndPos] = useState<{ x: number; y: number } | null>(null);

  // Form
  const [form, setForm] = useState({
    team: '',
    player_name: '',
    event_type: '' as EventType | '',
    period: 1,
    minutes: 0,
    seconds: 0,
    x: 0,
    y: 0,
    end_x: '' as number | '',
    end_y: '' as number | '',
    outcome: '' as Outcome | '',
    body_part: '' as BodyPart | '',
    sub_type: '',
    xg: '' as number | '',
  });

  // Editing state
  const [editingId, setEditingId] = useState<string | null>(null);

  // Tagged events
  const [taggedEvents, setTaggedEvents] = useState<TaggedEvent[]>([]);
  const [importing, setImporting] = useState(false);

  // ─── Load matches ────────────────────────────────────────────────────

  useEffect(() => {
    matchesAPI.getAll().then(setMatches).catch(console.error);
  }, []);

  // ─── Video handlers ──────────────────────────────────────────────────

  function handleVideoFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setVideoSource(URL.createObjectURL(file));
  }

  function handleVideoUrlSubmit() {
    if (videoInputUrl.trim()) {
      setVideoSource(videoInputUrl.trim());
      setShowVideoInput(false);
      setVideoInputUrl('');
    }
  }

  function syncFromVideo() {
    if (!videoRef.current) return;
    const t = videoRef.current.currentTime;
    setForm(f => ({ ...f, minutes: Math.floor(t / 60), seconds: Math.floor(t % 60) }));
  }

  // ─── Pitch drawing ──────────────────────────────────────────────────

  const drawField = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    const pw = w - FIELD.PADDING * 2;
    const ph = h - FIELD.PADDING * 2;
    const px = FIELD.PADDING;
    const py = FIELD.PADDING;

    // Grass
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#3d8c40');
    grad.addColorStop(0.5, '#4a9f4d');
    grad.addColorStop(1, '#3d8c40');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Stripes
    ctx.fillStyle = 'rgba(255,255,255,0.03)';
    const sw = pw / 10;
    for (let i = 0; i < 10; i += 2) ctx.fillRect(px + i * sw, py, sw, ph);

    // Lines
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    ctx.strokeRect(px, py, pw, ph);

    // Halfway
    ctx.beginPath();
    ctx.moveTo(w / 2, py);
    ctx.lineTo(w / 2, py + ph);
    ctx.stroke();

    // Center circle
    const ccr = (9.15 / 68) * ph;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, ccr, 0, Math.PI * 2);
    ctx.stroke();

    // Center spot
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.fill();

    // Penalty areas
    const paW = (16.5 / 105) * pw;
    const paH = (40.3 / 68) * ph;
    ctx.strokeRect(px, (h - paH) / 2, paW, paH);
    ctx.strokeRect(px + pw - paW, (h - paH) / 2, paW, paH);

    // Goal areas
    const gaW = (5.5 / 105) * pw;
    const gaH = (18.3 / 68) * ph;
    ctx.strokeRect(px, (h - gaH) / 2, gaW, gaH);
    ctx.strokeRect(px + pw - gaW, (h - gaH) / 2, gaW, gaH);

    // Penalty spots
    const psd = (11 / 105) * pw;
    ctx.fillStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(px + psd, h / 2, 3, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px + pw - psd, h / 2, 3, 0, Math.PI * 2); ctx.fill();

    // Penalty arcs
    const par = ccr;
    const dist = paW - psd;
    if (par > dist) {
      const a = Math.acos(dist / par);
      ctx.strokeStyle = 'rgba(255,255,255,0.95)';
      ctx.beginPath(); ctx.arc(px + psd, h / 2, par, -a, a); ctx.stroke();
      ctx.beginPath(); ctx.arc(px + pw - psd, h / 2, par, Math.PI - a, Math.PI + a); ctx.stroke();
    }

    // Corner arcs
    const cr = (1 / 105) * pw;
    ctx.beginPath(); ctx.arc(px, py, cr, 0, Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(px + pw, py, cr, Math.PI / 2, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(px, py + ph, cr, -Math.PI / 2, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(px + pw, py + ph, cr, Math.PI, 3 * Math.PI / 2); ctx.stroke();

    // Goals
    const gw = (7.32 / 68) * ph;
    const gd = pw * 0.02;
    ctx.fillStyle = 'rgba(255,255,255,0.15)';
    ctx.strokeStyle = 'rgba(255,255,255,0.6)';
    ctx.lineWidth = 3;
    ctx.fillRect(px - gd, (h - gw) / 2, gd, gw);
    ctx.strokeRect(px - gd, (h - gw) / 2, gd, gw);
    ctx.fillRect(px + pw, (h - gw) / 2, gd, gw);
    ctx.strokeRect(px + pw, (h - gw) / 2, gd, gw);
    ctx.lineWidth = 2;
  }, []);

  const drawMarkers = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number) => {
    if (clickPos) {
      const c = toCanvas(clickPos.x, clickPos.y, w, h);
      ctx.fillStyle = '#ef4444';
      ctx.beginPath(); ctx.arc(c.x, c.y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(c.x, c.y, 3, 0, Math.PI * 2); ctx.fill();
    }
    if (endPos) {
      const c = toCanvas(endPos.x, endPos.y, w, h);
      ctx.fillStyle = '#3b82f6';
      ctx.beginPath(); ctx.arc(c.x, c.y, 8, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath(); ctx.arc(c.x, c.y, 3, 0, Math.PI * 2); ctx.fill();

      // Draw line from start to end
      if (clickPos) {
        const s = toCanvas(clickPos.x, clickPos.y, w, h);
        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(c.x, c.y); ctx.stroke();
        ctx.setLineDash([]);
      }
    }
  }, [clickPos, endPos]);

  // Redraw canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    drawField(ctx, w, h);
    drawMarkers(ctx, w, h);
  }, [drawField, drawMarkers]);

  // ─── Pitch click ─────────────────────────────────────────────────────

  function handlePitchClick(e: React.MouseEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const cx = (e.clientX - rect.left) * scaleX;
    const cy = (e.clientY - rect.top) * scaleY;
    const pos = fromCanvas(cx, cy, canvas.width, canvas.height);

    if (e.shiftKey) {
      setEndPos(pos);
      setForm(f => ({ ...f, end_x: pos.x, end_y: pos.y }));
    } else {
      setClickPos(pos);
      setEndPos(null);
      setForm(f => ({ ...f, x: pos.x, y: pos.y, end_x: '', end_y: '' }));
    }
  }

  // ─── Add / Edit event ────────────────────────────────────────────────

  function handleAddEvent() {
    if (!form.event_type || !selectedMatchId) return;

    const event: TaggedEvent = {
      id: editingId || generateId(),
      match_id: Number(selectedMatchId),
      team: form.team,
      player_name: form.player_name,
      event_type: form.event_type as EventType,
      period: form.period,
      minutes: form.minutes,
      seconds: form.seconds,
      x: form.x,
      y: form.y,
      end_x: form.end_x !== '' ? Number(form.end_x) : null,
      end_y: form.end_y !== '' ? Number(form.end_y) : null,
      outcome: (form.outcome as Outcome) || null,
      body_part: (form.body_part as BodyPart) || null,
      sub_type: form.sub_type,
      xg: form.xg !== '' ? Number(form.xg) : null,
    };

    if (editingId) {
      setTaggedEvents(prev => prev.map(ev => ev.id === editingId ? event : ev));
      setEditingId(null);
    } else {
      setTaggedEvents(prev => [...prev, event]);
    }

    // Reset form (keep team, match, period)
    setForm(f => ({
      ...f,
      player_name: '',
      event_type: '' as EventType | '',
      minutes: f.minutes,
      seconds: f.seconds,
      x: 0,
      y: 0,
      end_x: '',
      end_y: '',
      outcome: '' as Outcome | '',
      body_part: '' as BodyPart | '',
      sub_type: '',
      xg: '',
    }));
    setClickPos(null);
    setEndPos(null);
  }

  function handleEditEvent(ev: TaggedEvent) {
    setEditingId(ev.id);
    setSelectedMatchId(ev.match_id);
    setForm({
      team: ev.team,
      player_name: ev.player_name,
      event_type: ev.event_type,
      period: ev.period,
      minutes: ev.minutes,
      seconds: ev.seconds,
      x: ev.x,
      y: ev.y,
      end_x: ev.end_x ?? '',
      end_y: ev.end_y ?? '',
      outcome: ev.outcome || '' as Outcome | '',
      body_part: ev.body_part || '' as BodyPart | '',
      sub_type: ev.sub_type,
      xg: ev.xg ?? '',
    });
    setClickPos({ x: ev.x, y: ev.y });
    setEndPos(ev.end_x != null && ev.end_y != null ? { x: ev.end_x, y: ev.end_y } : null);
  }

  function handleDeleteEvent(id: string) {
    setTaggedEvents(prev => prev.filter(ev => ev.id !== id));
    if (editingId === id) {
      setEditingId(null);
    }
  }

  function cancelEdit() {
    setEditingId(null);
    setClickPos(null);
    setEndPos(null);
    setForm(f => ({
      ...f,
      player_name: '',
      event_type: '' as EventType | '',
      x: 0,
      y: 0,
      end_x: '',
      end_y: '',
      outcome: '' as Outcome | '',
      body_part: '' as BodyPart | '',
      sub_type: '',
      xg: '',
    }));
  }

  // ─── Export CSV ──────────────────────────────────────────────────────

  function exportCSV() {
    if (taggedEvents.length === 0) return;

    const headers = 'id,match_id,timestamp,period,team,player_name,event_type,x,y,end_x,end_y,outcome,body_part,sub_type,xg,is_progressive,confidence,source';
    const rows = taggedEvents.map(ev => {
      const timestamp = ev.minutes * 60 + ev.seconds;
      const prog = ev.end_x != null && ev.end_y != null
        ? isProgressiveAction(ev.x, ev.y, ev.end_x, ev.end_y)
        : false;
      return [
        ev.id,
        ev.match_id,
        timestamp,
        ev.period,
        `"${ev.team}"`,
        `"${ev.player_name}"`,
        `"${ev.event_type}"`,
        ev.x,
        ev.y,
        ev.end_x ?? '',
        ev.end_y ?? '',
        ev.outcome ? `"${ev.outcome}"` : '',
        ev.body_part ? `"${ev.body_part}"` : '',
        ev.sub_type ? `"${ev.sub_type}"` : '',
        ev.xg ?? '',
        prog,
        1.0,
        'manual',
      ].join(',');
    });

    const csv = [headers, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `manual-tagged-events-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ─── Import to DB ──────────────────────────────────────────────────

  async function importToDB() {
    if (taggedEvents.length === 0) return;
    setImporting(true);
    try {
      const events: UnifiedEventCreate[] = taggedEvents.map(ev => ({
        match_id: ev.match_id,
        timestamp: ev.minutes * 60 + ev.seconds,
        period: ev.period,
        team: ev.team,
        event_type: ev.event_type,
        x: ev.x,
        y: ev.y,
        source: 'manual' as const,
        player_name: ev.player_name || null,
        end_x: ev.end_x,
        end_y: ev.end_y,
        outcome: ev.outcome,
        body_part: ev.body_part,
        sub_type: ev.sub_type || null,
        xg: ev.xg,
        is_progressive: ev.end_x != null && ev.end_y != null
          ? isProgressiveAction(ev.x, ev.y, ev.end_x, ev.end_y)
          : false,
        confidence: 1.0,
      }));

      const result = await unifiedEventsAPI.createBulk(events);
      alert(`Imported ${result.created} events to database.${result.errors.length > 0 ? ` ${result.errors.length} errors.` : ''}`);

      if (result.created > 0) {
        setTaggedEvents([]);
      }
    } catch (error) {
      console.error('Import failed:', error);
      alert('Failed to import events to database');
    } finally {
      setImporting(false);
    }
  }

  // ─── Helpers ─────────────────────────────────────────────────────────

  const isXgVisible = ['Shot', 'Goal', 'Penalty'].includes(form.event_type);

  const selectedMatch = matches.find(m => m.id === selectedMatchId);

  function getTeamsForMatch(): string[] {
    if (!selectedMatch) return [];
    return [selectedMatch.team || 'Home', selectedMatch.opponent];
  }

  // ─── Render ──────────────────────────────────────────────────────────

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="flex items-center gap-4 mb-6">
        <Link
          href="/events"
          className="p-2 rounded-lg hover:bg-blaze-surface-light text-blaze-text-secondary hover:text-blaze-text transition-colors"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div>
          <h1 className="text-3xl font-bold text-blaze-text">Manual Tagging</h1>
          <p className="text-blaze-text-secondary">Click on the pitch to tag events with video sync</p>
        </div>
      </div>

      {/* Row 1: Match Selector + Video */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        {/* Match selector */}
        <div className="bg-blaze-surface rounded-xl p-4 border border-blaze-border">
          <label className="block text-sm font-medium text-blaze-text-secondary mb-2">Match</label>
          <select
            value={selectedMatchId}
            onChange={(e) => {
              setSelectedMatchId(e.target.value ? Number(e.target.value) : '');
              setForm(f => ({ ...f, team: '' }));
            }}
            className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
          >
            <option value="">Select a match...</option>
            {matches.map(m => (
              <option key={m.id} value={m.id}>
                {m.team || 'Home'} vs {m.opponent} ({new Date(m.date).toLocaleDateString()})
              </option>
            ))}
          </select>
        </div>

        {/* Video player (compact) */}
        <div className="bg-gray-900 rounded-xl overflow-hidden border border-blaze-border">
          <input
            ref={videoFileInputRef}
            type="file"
            accept="video/*"
            onChange={handleVideoFileUpload}
            className="hidden"
          />
          {videoSource ? (
            <div className="relative">
              <video
                ref={videoRef}
                src={videoSource}
                controls
                className="w-full aspect-video max-h-[240px] object-contain"
              />
              <button
                onClick={() => setVideoSource('')}
                className="absolute top-2 right-2 px-2 py-1 bg-black bg-opacity-50 text-white rounded text-xs hover:bg-opacity-70"
              >
                Change
              </button>
            </div>
          ) : (
            <div className="flex flex-col items-center justify-center py-8 text-blaze-text-muted">
              <Video className="w-10 h-10 mb-2" />
              <p className="text-sm mb-3">Load a video (optional)</p>
              <div className="flex gap-2">
                <button
                  onClick={() => videoFileInputRef.current?.click()}
                  className="flex items-center px-3 py-1.5 bg-blaze-blue text-white rounded-lg text-sm hover:bg-blaze-blue-light"
                >
                  <Upload className="w-4 h-4 mr-1" />
                  Upload
                </button>
                <button
                  onClick={() => setShowVideoInput(true)}
                  className="flex items-center px-3 py-1.5 bg-blue-600 text-white rounded-lg text-sm hover:bg-blue-700"
                >
                  <LinkIcon className="w-4 h-4 mr-1" />
                  URL
                </button>
              </div>
              {showVideoInput && (
                <div className="mt-3 flex gap-2">
                  <input
                    type="url"
                    value={videoInputUrl}
                    onChange={(e) => setVideoInputUrl(e.target.value)}
                    placeholder="https://example.com/video.mp4"
                    className="px-3 py-1.5 rounded-lg bg-gray-800 text-white border border-gray-700 w-64 text-sm"
                    onKeyDown={(e) => e.key === 'Enter' && handleVideoUrlSubmit()}
                  />
                  <button onClick={handleVideoUrlSubmit} className="px-3 py-1.5 bg-blaze-blue text-white rounded-lg text-sm">Load</button>
                  <button onClick={() => { setShowVideoInput(false); setVideoInputUrl(''); }} className="px-3 py-1.5 bg-gray-700 text-white rounded-lg text-sm">Cancel</button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Row 2: Pitch + Form */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
        {/* Interactive pitch */}
        <div className="bg-blaze-surface rounded-xl p-4 border border-blaze-border">
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-blaze-text-secondary">
              Click to set X/Y &middot; Shift+click for End X/Y
            </p>
            {clickPos && (
              <span className="text-xs text-blaze-text-muted">
                ({clickPos.x}, {clickPos.y})
                {endPos && ` → (${endPos.x}, ${endPos.y})`}
              </span>
            )}
          </div>
          <canvas
            ref={canvasRef}
            width={720}
            height={480}
            onClick={handlePitchClick}
            className="w-full rounded-lg cursor-crosshair border border-blaze-border"
            style={{ aspectRatio: '3/2' }}
          />
        </div>

        {/* Event form */}
        <div className="bg-blaze-surface rounded-xl p-4 border border-blaze-border">
          <div className="flex items-center justify-between mb-3">
            <h3 className="font-semibold text-blaze-text">
              {editingId ? 'Edit Event' : 'Tag Event'}
            </h3>
            {editingId && (
              <button onClick={cancelEdit} className="text-sm text-blaze-text-secondary hover:text-blaze-text">
                Cancel Edit
              </button>
            )}
          </div>

          <div className="space-y-3">
            {/* Team */}
            <div>
              <label className="block text-xs text-blaze-text-muted mb-1">Team</label>
              {getTeamsForMatch().length > 0 ? (
                <select
                  value={form.team}
                  onChange={(e) => setForm(f => ({ ...f, team: e.target.value }))}
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
                >
                  <option value="">Select team...</option>
                  {getTeamsForMatch().map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  value={form.team}
                  onChange={(e) => setForm(f => ({ ...f, team: e.target.value }))}
                  placeholder="Team name"
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
                />
              )}
            </div>

            {/* Player */}
            <div>
              <label className="block text-xs text-blaze-text-muted mb-1">Player</label>
              <input
                type="text"
                value={form.player_name}
                onChange={(e) => setForm(f => ({ ...f, player_name: e.target.value }))}
                placeholder="Player name"
                className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
              />
            </div>

            {/* Event Type (grouped) */}
            <div>
              <label className="block text-xs text-blaze-text-muted mb-1">Event Type *</label>
              <select
                value={form.event_type}
                onChange={(e) => setForm(f => ({ ...f, event_type: e.target.value as EventType | '' }))}
                className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
              >
                <option value="">Select event type...</option>
                {Object.entries(EVENT_CATEGORIES).map(([cat, types]) => (
                  <optgroup key={cat} label={cat.replace('_', ' ').replace(/\b\w/g, c => c.toUpperCase())}>
                    {types.map(t => (
                      <option key={t} value={t}>{t}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            {/* Period + Time */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs text-blaze-text-muted mb-1">Period</label>
                <select
                  value={form.period}
                  onChange={(e) => setForm(f => ({ ...f, period: Number(e.target.value) }))}
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
                >
                  <option value={1}>1st Half</option>
                  <option value={2}>2nd Half</option>
                </select>
              </div>
              <div>
                <label className="block text-xs text-blaze-text-muted mb-1">Minutes</label>
                <input
                  type="number"
                  value={form.minutes}
                  onChange={(e) => setForm(f => ({ ...f, minutes: Number(e.target.value) }))}
                  min={0}
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-blaze-text-muted mb-1">Seconds</label>
                <input
                  type="number"
                  value={form.seconds}
                  onChange={(e) => setForm(f => ({ ...f, seconds: Number(e.target.value) }))}
                  min={0}
                  max={59}
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
                />
              </div>
            </div>

            {/* Sync from Video */}
            {videoSource && (
              <button
                onClick={syncFromVideo}
                className="flex items-center gap-1 text-sm text-blaze-blue hover:text-blaze-blue-light"
              >
                <Clock className="w-4 h-4" />
                Sync from Video
              </button>
            )}

            {/* Coordinates */}
            <div className="grid grid-cols-4 gap-2">
              <div>
                <label className="block text-xs text-blaze-text-muted mb-1">X</label>
                <input
                  type="number"
                  value={form.x}
                  onChange={(e) => setForm(f => ({ ...f, x: Number(e.target.value) }))}
                  min={0}
                  max={120}
                  step={0.1}
                  className="w-full px-2 py-2 border border-blaze-border rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-blaze-text-muted mb-1">Y</label>
                <input
                  type="number"
                  value={form.y}
                  onChange={(e) => setForm(f => ({ ...f, y: Number(e.target.value) }))}
                  min={0}
                  max={80}
                  step={0.1}
                  className="w-full px-2 py-2 border border-blaze-border rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-blaze-text-muted mb-1">End X</label>
                <input
                  type="number"
                  value={form.end_x}
                  onChange={(e) => setForm(f => ({ ...f, end_x: e.target.value ? Number(e.target.value) : '' }))}
                  min={0}
                  max={120}
                  step={0.1}
                  className="w-full px-2 py-2 border border-blaze-border rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-blaze-text-muted mb-1">End Y</label>
                <input
                  type="number"
                  value={form.end_y}
                  onChange={(e) => setForm(f => ({ ...f, end_y: e.target.value ? Number(e.target.value) : '' }))}
                  min={0}
                  max={80}
                  step={0.1}
                  className="w-full px-2 py-2 border border-blaze-border rounded-lg text-sm"
                />
              </div>
            </div>

            {/* Outcome + Body Part */}
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="block text-xs text-blaze-text-muted mb-1">Outcome</label>
                <select
                  value={form.outcome}
                  onChange={(e) => setForm(f => ({ ...f, outcome: e.target.value as Outcome | '' }))}
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
                >
                  <option value="">-</option>
                  {OUTCOMES.map(o => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs text-blaze-text-muted mb-1">Body Part</label>
                <select
                  value={form.body_part}
                  onChange={(e) => setForm(f => ({ ...f, body_part: e.target.value as BodyPart | '' }))}
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
                >
                  <option value="">-</option>
                  {BODY_PARTS.map(b => <option key={b} value={b}>{b}</option>)}
                </select>
              </div>
            </div>

            {/* Sub-type */}
            <div>
              <label className="block text-xs text-blaze-text-muted mb-1">Sub-type</label>
              <input
                type="text"
                value={form.sub_type}
                onChange={(e) => setForm(f => ({ ...f, sub_type: e.target.value }))}
                placeholder="e.g. Ground Pass, Volley"
                className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
              />
            </div>

            {/* xG (conditional) */}
            {isXgVisible && (
              <div>
                <label className="block text-xs text-blaze-text-muted mb-1">xG (0-1)</label>
                <input
                  type="number"
                  value={form.xg}
                  onChange={(e) => setForm(f => ({ ...f, xg: e.target.value ? Number(e.target.value) : '' }))}
                  min={0}
                  max={1}
                  step={0.01}
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg text-sm"
                />
              </div>
            )}

            {/* Add button */}
            <button
              onClick={handleAddEvent}
              disabled={!form.event_type || !selectedMatchId}
              className="w-full flex items-center justify-center gap-2 px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light disabled:bg-gray-500 disabled:cursor-not-allowed text-sm font-medium"
            >
              {editingId ? (
                <>
                  <Edit2 className="w-4 h-4" />
                  Update Event
                </>
              ) : (
                <>
                  <Plus className="w-4 h-4" />
                  Add Event
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {/* Row 3: Tagged Events Table */}
      <div className="bg-blaze-surface rounded-xl border border-blaze-border overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b bg-blaze-surface-light">
          <h3 className="font-semibold text-blaze-text">
            Tagged Events
            <span className="ml-2 text-sm font-normal text-blaze-text-secondary">
              ({taggedEvents.length} events)
            </span>
          </h3>
          {taggedEvents.length > 0 && (
            <div className="flex gap-2">
              <button
                onClick={exportCSV}
                className="flex items-center gap-1 px-3 py-1.5 bg-green-600 text-white rounded-lg text-sm hover:bg-green-700"
              >
                <Download className="w-4 h-4" />
                Export CSV
              </button>
              <button
                onClick={importToDB}
                disabled={importing}
                className="flex items-center gap-1 px-3 py-1.5 bg-blaze-blue text-white rounded-lg text-sm hover:bg-blaze-blue-light disabled:opacity-50"
              >
                {importing ? (
                  <>
                    <div className="animate-spin w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
                    Importing...
                  </>
                ) : (
                  <>
                    <Database className="w-4 h-4" />
                    Import to DB
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {taggedEvents.length === 0 ? (
          <div className="p-8 text-center text-blaze-text-muted">
            <p>No events tagged yet. Click on the pitch and fill the form to start tagging.</p>
          </div>
        ) : (
          <div className="overflow-x-auto max-h-[400px] overflow-y-auto">
            <table className="w-full text-sm">
              <thead className="bg-blaze-surface-light sticky top-0">
                <tr className="text-left text-blaze-text-secondary">
                  <th className="px-3 py-2">Time</th>
                  <th className="px-3 py-2">Team</th>
                  <th className="px-3 py-2">Player</th>
                  <th className="px-3 py-2">Event</th>
                  <th className="px-3 py-2">Pos</th>
                  <th className="px-3 py-2">Outcome</th>
                  <th className="px-3 py-2 w-20">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-blaze-border">
                {taggedEvents
                  .sort((a, b) => (a.minutes * 60 + a.seconds) - (b.minutes * 60 + b.seconds))
                  .map((ev) => (
                    <tr
                      key={ev.id}
                      className={`hover:bg-blaze-surface-light ${editingId === ev.id ? 'bg-blaze-blue/10' : ''}`}
                    >
                      <td className="px-3 py-2 font-mono text-blaze-text-muted">
                        {ev.period === 2 ? '2H ' : ''}{ev.minutes}:{String(ev.seconds).padStart(2, '0')}
                      </td>
                      <td className="px-3 py-2 text-blaze-text">{ev.team}</td>
                      <td className="px-3 py-2 text-blaze-text">{ev.player_name}</td>
                      <td className="px-3 py-2">
                        <span className="px-2 py-0.5 rounded text-xs font-medium bg-blaze-blue/20 text-blaze-blue">
                          {ev.event_type}
                        </span>
                      </td>
                      <td className="px-3 py-2 text-blaze-text-muted text-xs">
                        ({ev.x}, {ev.y})
                        {ev.end_x != null && <> → ({ev.end_x}, {ev.end_y})</>}
                      </td>
                      <td className="px-3 py-2 text-blaze-text-muted">{ev.outcome || '-'}</td>
                      <td className="px-3 py-2">
                        <div className="flex gap-1">
                          <button
                            onClick={() => handleEditEvent(ev)}
                            className="p-1 text-blaze-text-muted hover:text-blaze-blue rounded"
                            title="Edit"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDeleteEvent(ev.id)}
                            className="p-1 text-blaze-text-muted hover:text-red-500 rounded"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
