import { useEffect, useState, useRef, useCallback } from 'react';
import { Map, Target, GitBranch, PieChart, Grid, X, Plus, Check, TrendingUp, Database, Swords } from 'lucide-react';
import {
  positionsAPI,
  playersAPI,
  matchesAPI,
  unifiedEventsAPI,
  toStatsBombCoords,
  fromStatsBombCoords,
} from '@/lib/api';
import type {
  Position,
  Player,
  Match,
  UnifiedEvent,
  UnifiedEventStats,
} from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';

type VisualType = 'overview' | 'heatmap' | 'shots' | 'passing' | 'distribution' | 'progressive' | 'duels';

// =============================================================================
// COORDINATE SYSTEM - StatsBomb 120x80
// =============================================================================

const FIELD = {
  WIDTH: 120,
  HEIGHT: 80,
  PADDING: 20,
};

/**
 * Convert StatsBomb coordinates (120x80) to canvas pixels
 */
function toCanvas(x: number, y: number, canvasWidth: number, canvasHeight: number) {
  const pitchWidth = canvasWidth - FIELD.PADDING * 2;
  const pitchHeight = canvasHeight - FIELD.PADDING * 2;
  return {
    x: (x / FIELD.WIDTH) * pitchWidth + FIELD.PADDING,
    y: (y / FIELD.HEIGHT) * pitchHeight + FIELD.PADDING,
  };
}

/**
 * Convert StatsBomb coordinates to vertical canvas pixels
 * Attack = top, Defense = bottom. StatsBomb Y maps to canvas X.
 */
function toCanvasVertical(x: number, y: number, canvasWidth: number, canvasHeight: number) {
  const pitchWidth = canvasWidth - FIELD.PADDING * 2;
  const pitchHeight = canvasHeight - FIELD.PADDING * 2;
  return {
    x: (y / FIELD.HEIGHT) * pitchWidth + FIELD.PADDING,
    y: ((FIELD.WIDTH - x) / FIELD.WIDTH) * pitchHeight + FIELD.PADDING,
  };
}

type CoordMapper = (x: number, y: number, w: number, h: number) => { x: number; y: number };

interface DrawOptions {
  coordMapper?: CoordMapper;
  fieldDrawer?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
  periodFilter?: number;
}

function getEventsByPeriod(events: UnifiedEvent[], period?: number) {
  if (period == null) return events;
  return events.filter(e => e.period === period);
}

/**
 * Convert legacy 0-100 coordinates to StatsBomb 120x80
 */
function legacyToStatsBomb(x: number, y: number) {
  return toStatsBombCoords(x, y);
}

export default function VisualsPage() {
  const { user } = useAuth();
  const { hasCapability } = usePermissions();
  const heatmapCanvasRef = useRef<HTMLCanvasElement>(null);
  const shotsCanvasRef = useRef<HTMLCanvasElement>(null);
  const passingCanvasRef = useRef<HTMLCanvasElement>(null);
  const distributionCanvasRef = useRef<HTMLCanvasElement>(null);
  const progressiveCanvasRef = useRef<HTMLCanvasElement>(null);
  const duelsCanvasRef = useRef<HTMLCanvasElement>(null);
  const detailCanvas1stHalfRef = useRef<HTMLCanvasElement>(null);
  const detailCanvas2ndHalfRef = useRef<HTMLCanvasElement>(null);

  const [activeVisual, setActiveVisual] = useState<VisualType>('overview');
  const [positions, setPositions] = useState<Position[]>([]);
  const [unifiedEvents, setUnifiedEvents] = useState<UnifiedEvent[]>([]);
  const [eventStats, setEventStats] = useState<UnifiedEventStats | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<string>('');
  const [selectedPlayers, setSelectedPlayers] = useState<string[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<string | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [showPlayerDropdown, setShowPlayerDropdown] = useState(false);
  const [hoveredEvent, setHoveredEvent] = useState<UnifiedEvent | null>(null);
  const playerDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (playerDropdownRef.current && !playerDropdownRef.current.contains(event.target as Node)) {
        setShowPlayerDropdown(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const canSelectPlayer = hasCapability('selectAnyPlayer');

  // Resolve the current player's name for locking visuals to own data
  const ownPlayerName = (!canSelectPlayer && user?.playerId)
    ? players.find(p => p.id === user.playerId)?.name || ''
    : '';

  // Lock player filter to own player when user cannot select others
  useEffect(() => {
    if (!canSelectPlayer && ownPlayerName) {
      setSelectedPlayer(ownPlayerName);
    }
  }, [canSelectPlayer, ownPlayerName]);

  // Get unique teams and players from unified events
  const availableTeams = Array.from(new Set(unifiedEvents.map(e => e.team)));
  const availablePlayers = Array.from(new Set(
    (selectedTeam
      ? unifiedEvents.filter(e => e.team === selectedTeam)
      : unifiedEvents
    ).map(e => e.playerName).filter(Boolean)
  )) as string[];

  // Filter matches by selected team
  const filteredMatches = selectedTeam
    ? matches.filter(m => m.team === selectedTeam || m.opponent === selectedTeam)
    : matches;

  // Initial load: fetch reference data + events
  useEffect(() => {
    fetchData();
  }, []);

  // Refetch events when match filter changes (server-side filter avoids truncation)
  useEffect(() => {
    if (!loading) {
      fetchEvents();
    }
  }, [selectedMatch]);

  async function fetchData() {
    try {
      setFetchError(null);
      // Use allSettled so one failure doesn't prevent other data from loading
      const [posResult, playersResult, matchesResult, eventsResult, statsResult] = await Promise.allSettled([
        positionsAPI.getAll(),
        playersAPI.getAll(),
        matchesAPI.getAll(),
        unifiedEventsAPI.getAllFlat(),
        unifiedEventsAPI.getStats(),
      ]);
      const errors: string[] = [];
      if (posResult.status === 'fulfilled') setPositions(posResult.value);
      else errors.push(`Positions: ${posResult.reason}`);
      if (playersResult.status === 'fulfilled') setPlayers(playersResult.value);
      else errors.push(`Players: ${playersResult.reason}`);
      if (matchesResult.status === 'fulfilled') setMatches(matchesResult.value);
      else errors.push(`Matches: ${matchesResult.reason}`);
      if (eventsResult.status === 'fulfilled') setUnifiedEvents(eventsResult.value);
      else errors.push(`Events: ${eventsResult.reason}`);
      if (statsResult.status === 'fulfilled') setEventStats(statsResult.value);
      else errors.push(`Stats: ${statsResult.reason}`);
      if (errors.length > 0) {
        setFetchError(errors.join(' | '));
        errors.forEach(e => console.error('Fetch error:', e));
      }
    } catch (error) {
      console.error('Failed to fetch data:', error);
      setFetchError(String(error));
    } finally {
      setLoading(false);
    }
  }

  async function fetchEvents() {
    try {
      const filters: { matchId?: string } = {};
      if (selectedMatch) filters.matchId = selectedMatch;
      const statsFilters = selectedMatch ? { matchId: selectedMatch } : undefined;
      const [eventsResult, statsResult] = await Promise.allSettled([
        unifiedEventsAPI.getAllFlat(filters),
        unifiedEventsAPI.getStats(statsFilters),
      ]);
      if (eventsResult.status === 'fulfilled') setUnifiedEvents(eventsResult.value);
      else console.error('Failed to fetch events:', eventsResult.reason);
      if (statsResult.status === 'fulfilled') setEventStats(statsResult.value);
      else console.error('Failed to fetch stats:', statsResult.reason);
    } catch (error) {
      console.error('Failed to fetch events:', error);
    }
  }

  // Filter events based on selections
  const filteredEvents = useCallback(() => {
    let events = unifiedEvents;

    if (selectedTeam) {
      events = events.filter(e => e.team === selectedTeam);
    }
    if (selectedMatch) {
      events = events.filter(e => e.matchId === selectedMatch);
    }
    if (selectedPlayer) {
      events = events.filter(e => e.playerName === selectedPlayer);
    }
    if (selectedPlayers.length > 0) {
      events = events.filter(e => e.playerName && selectedPlayers.includes(e.playerName));
    }

    return events;
  }, [unifiedEvents, selectedTeam, selectedMatch, selectedPlayer, selectedPlayers]);

  const drawField = useCallback((ctx: CanvasRenderingContext2D, width: number, height: number) => {
    const pitchWidth = width - FIELD.PADDING * 2;
    const pitchHeight = height - FIELD.PADDING * 2;
    const pitchX = FIELD.PADDING;
    const pitchY = FIELD.PADDING;

    // Draw grass background
    const grassGradient = ctx.createLinearGradient(0, 0, 0, height);
    grassGradient.addColorStop(0, '#3d8c40');
    grassGradient.addColorStop(0.5, '#4a9f4d');
    grassGradient.addColorStop(1, '#3d8c40');
    ctx.fillStyle = grassGradient;
    ctx.fillRect(0, 0, width, height);

    // Grass stripes
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    const stripeWidth = pitchWidth / 10;
    for (let i = 0; i < 10; i += 2) {
      ctx.fillRect(pitchX + i * stripeWidth, pitchY, stripeWidth, pitchHeight);
    }

    // Line settings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Pitch outline
    ctx.strokeRect(pitchX, pitchY, pitchWidth, pitchHeight);

    // Halfway line
    ctx.beginPath();
    ctx.moveTo(width / 2, pitchY);
    ctx.lineTo(width / 2, pitchY + pitchHeight);
    ctx.stroke();

    // Center circle (9.15m radius = 9.15/105 * pitchWidth)
    const centerCircleRadius = (9.15 / 68) * pitchHeight;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, centerCircleRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Center spot
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fill();

    // Penalty areas (16.5m from goal = 16.5/105 * width, 40.3m wide = 40.3/68 * height)
    const penaltyAreaWidth = (16.5 / 105) * pitchWidth;
    const penaltyAreaHeight = (40.3 / 68) * pitchHeight;

    // Left penalty area
    ctx.strokeRect(pitchX, (height - penaltyAreaHeight) / 2, penaltyAreaWidth, penaltyAreaHeight);
    // Right penalty area
    ctx.strokeRect(pitchX + pitchWidth - penaltyAreaWidth, (height - penaltyAreaHeight) / 2, penaltyAreaWidth, penaltyAreaHeight);

    // Goal areas (5.5m from goal, 18.3m wide)
    const goalAreaWidth = (5.5 / 105) * pitchWidth;
    const goalAreaHeight = (18.3 / 68) * pitchHeight;

    ctx.strokeRect(pitchX, (height - goalAreaHeight) / 2, goalAreaWidth, goalAreaHeight);
    ctx.strokeRect(pitchX + pitchWidth - goalAreaWidth, (height - goalAreaHeight) / 2, goalAreaWidth, goalAreaHeight);

    // Penalty spots (11m from goal)
    const penaltySpotDistance = (11 / 105) * pitchWidth;
    ctx.beginPath();
    ctx.arc(pitchX + penaltySpotDistance, height / 2, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(pitchX + pitchWidth - penaltySpotDistance, height / 2, 3, 0, Math.PI * 2);
    ctx.fill();

    // Penalty arcs
    const penaltyArcRadius = centerCircleRadius;
    const distFromSpotToPenaltyEdge = penaltyAreaWidth - penaltySpotDistance;

    if (penaltyArcRadius > distFromSpotToPenaltyEdge) {
      const arcAngle = Math.acos(distFromSpotToPenaltyEdge / penaltyArcRadius);
      ctx.beginPath();
      ctx.arc(pitchX + penaltySpotDistance, height / 2, penaltyArcRadius, -arcAngle, arcAngle);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(pitchX + pitchWidth - penaltySpotDistance, height / 2, penaltyArcRadius, Math.PI - arcAngle, Math.PI + arcAngle);
      ctx.stroke();
    }

    // Corner arcs
    const cornerRadius = (1 / 105) * pitchWidth;
    ctx.beginPath(); ctx.arc(pitchX, pitchY, cornerRadius, 0, Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(pitchX + pitchWidth, pitchY, cornerRadius, Math.PI / 2, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(pitchX, pitchY + pitchHeight, cornerRadius, -Math.PI / 2, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(pitchX + pitchWidth, pitchY + pitchHeight, cornerRadius, Math.PI, 3 * Math.PI / 2); ctx.stroke();

    // Goals
    const goalWidth = (7.32 / 68) * pitchHeight;
    const goalDepth = pitchWidth * 0.02;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 3;
    ctx.fillRect(pitchX - goalDepth, (height - goalWidth) / 2, goalDepth, goalWidth);
    ctx.strokeRect(pitchX - goalDepth, (height - goalWidth) / 2, goalDepth, goalWidth);
    ctx.fillRect(pitchX + pitchWidth, (height - goalWidth) / 2, goalDepth, goalWidth);
    ctx.strokeRect(pitchX + pitchWidth, (height - goalWidth) / 2, goalDepth, goalWidth);
    ctx.lineWidth = 2;
  }, []);

  const drawFieldVertical = useCallback((ctx: CanvasRenderingContext2D, width: number, height: number) => {
    const pitchWidth = width - FIELD.PADDING * 2;
    const pitchHeight = height - FIELD.PADDING * 2;
    const pitchX = FIELD.PADDING;
    const pitchY = FIELD.PADDING;

    // Draw grass background
    const grassGradient = ctx.createLinearGradient(0, 0, width, 0);
    grassGradient.addColorStop(0, '#3d8c40');
    grassGradient.addColorStop(0.5, '#4a9f4d');
    grassGradient.addColorStop(1, '#3d8c40');
    ctx.fillStyle = grassGradient;
    ctx.fillRect(0, 0, width, height);

    // Grass stripes (horizontal rows)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.03)';
    const stripeHeight = pitchHeight / 10;
    for (let i = 0; i < 10; i += 2) {
      ctx.fillRect(pitchX, pitchY + i * stripeHeight, pitchWidth, stripeHeight);
    }

    // Line settings
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // Pitch outline
    ctx.strokeRect(pitchX, pitchY, pitchWidth, pitchHeight);

    // Halfway line (horizontal)
    ctx.beginPath();
    ctx.moveTo(pitchX, height / 2);
    ctx.lineTo(pitchX + pitchWidth, height / 2);
    ctx.stroke();

    // Center circle (9.15m radius)
    const centerCircleRadius = (9.15 / 68) * pitchWidth;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, centerCircleRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Center spot
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fill();

    // Penalty areas (top = attacking, bottom = defending)
    const penaltyAreaDepth = (16.5 / 105) * pitchHeight;
    const penaltyAreaWidth = (40.3 / 68) * pitchWidth;

    // Top penalty area (attacking goal)
    ctx.strokeRect((width - penaltyAreaWidth) / 2, pitchY, penaltyAreaWidth, penaltyAreaDepth);
    // Bottom penalty area (defending goal)
    ctx.strokeRect((width - penaltyAreaWidth) / 2, pitchY + pitchHeight - penaltyAreaDepth, penaltyAreaWidth, penaltyAreaDepth);

    // Goal areas
    const goalAreaDepth = (5.5 / 105) * pitchHeight;
    const goalAreaWidth = (18.3 / 68) * pitchWidth;

    ctx.strokeRect((width - goalAreaWidth) / 2, pitchY, goalAreaWidth, goalAreaDepth);
    ctx.strokeRect((width - goalAreaWidth) / 2, pitchY + pitchHeight - goalAreaDepth, goalAreaWidth, goalAreaDepth);

    // Penalty spots
    const penaltySpotDistance = (11 / 105) * pitchHeight;
    ctx.beginPath();
    ctx.arc(width / 2, pitchY + penaltySpotDistance, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(width / 2, pitchY + pitchHeight - penaltySpotDistance, 3, 0, Math.PI * 2);
    ctx.fill();

    // Penalty arcs
    const penaltyArcRadius = centerCircleRadius;
    const distFromSpotToPenaltyEdge = penaltyAreaDepth - penaltySpotDistance;

    if (penaltyArcRadius > distFromSpotToPenaltyEdge) {
      const arcAngle = Math.acos(distFromSpotToPenaltyEdge / penaltyArcRadius);
      // Top penalty arc (faces downward from attacking goal)
      ctx.beginPath();
      ctx.arc(width / 2, pitchY + penaltySpotDistance, penaltyArcRadius, Math.PI / 2 - arcAngle, Math.PI / 2 + arcAngle);
      ctx.stroke();
      // Bottom penalty arc (faces upward from defending goal)
      ctx.beginPath();
      ctx.arc(width / 2, pitchY + pitchHeight - penaltySpotDistance, penaltyArcRadius, -Math.PI / 2 - arcAngle, -Math.PI / 2 + arcAngle);
      ctx.stroke();
    }

    // Corner arcs
    const cornerRadius = (1 / 105) * pitchHeight;
    ctx.beginPath(); ctx.arc(pitchX, pitchY, cornerRadius, 0, Math.PI / 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(pitchX + pitchWidth, pitchY, cornerRadius, Math.PI / 2, Math.PI); ctx.stroke();
    ctx.beginPath(); ctx.arc(pitchX, pitchY + pitchHeight, cornerRadius, -Math.PI / 2, 0); ctx.stroke();
    ctx.beginPath(); ctx.arc(pitchX + pitchWidth, pitchY + pitchHeight, cornerRadius, Math.PI, 3 * Math.PI / 2); ctx.stroke();

    // Goals (at top and bottom edges)
    const goalWidth = (7.32 / 68) * pitchWidth;
    const goalDepth = pitchHeight * 0.02;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 3;
    // Top goal (attacking)
    ctx.fillRect((width - goalWidth) / 2, pitchY - goalDepth, goalWidth, goalDepth);
    ctx.strokeRect((width - goalWidth) / 2, pitchY - goalDepth, goalWidth, goalDepth);
    // Bottom goal (defending)
    ctx.fillRect((width - goalWidth) / 2, pitchY + pitchHeight, goalWidth, goalDepth);
    ctx.strokeRect((width - goalWidth) / 2, pitchY + pitchHeight, goalWidth, goalDepth);
    ctx.lineWidth = 2;
  }, []);

  const drawHeatMap = useCallback((canvas: HTMLCanvasElement | null, options?: DrawOptions) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const fieldDraw = options?.fieldDrawer || drawField;
    const mapper = options?.coordMapper || toCanvas;
    fieldDraw(ctx, width, height);

    const events = getEventsByPeriod(filteredEvents(), options?.periodFilter);
    if (events.length === 0) return;

    const gridSize = 20;
    const cols = Math.ceil(width / gridSize);
    const rows = Math.ceil(height / gridSize);
    const density: number[][] = Array(rows).fill(null).map(() => Array(cols).fill(0));

    events.forEach(event => {
      if (event.x == null || event.y == null) return;
      const { x: canvasX, y: canvasY } = mapper(event.x, event.y, width, height);
      const col = Math.floor(canvasX / gridSize);
      const row = Math.floor(canvasY / gridSize);

      for (let r = -2; r <= 2; r++) {
        for (let c = -2; c <= 2; c++) {
          const newRow = row + r;
          const newCol = col + c;
          if (newRow >= 0 && newRow < rows && newCol >= 0 && newCol < cols) {
            const distance = Math.sqrt(r * r + c * c);
            const weight = Math.exp(-distance * distance / 2);
            density[newRow][newCol] += weight;
          }
        }
      }
    });

    let maxDensity = 0;
    density.forEach(row => row.forEach(val => { if (val > maxDensity) maxDensity = val; }));

    if (maxDensity > 0) {
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const val = density[row][col] / maxDensity;
          if (val > 0.05) {
            const hue = (1 - val) * 60;
            ctx.fillStyle = `hsla(${hue}, 100%, 50%, ${val * 0.6})`;
            ctx.fillRect(col * gridSize, row * gridSize, gridSize, gridSize);
          }
        }
      }
    }
  }, [filteredEvents, drawField]);

  const drawShotsMap = useCallback((canvas: HTMLCanvasElement | null, options?: DrawOptions) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const fieldDraw = options?.fieldDrawer || drawField;
    const mapper = options?.coordMapper || toCanvas;
    fieldDraw(ctx, width, height);

    const shots = getEventsByPeriod(filteredEvents(), options?.periodFilter).filter(e =>
      e.eventType === 'Shot' || e.eventType === 'Goal'
    );

    shots.forEach(shot => {
      const { x: canvasX, y: canvasY } = mapper(shot.x, shot.y, width, height);

      // Size based on xG (larger = higher xG)
      const baseSize = shot.eventType === 'Goal' ? 12 : 8;
      const xgSize = shot.xg ? baseSize + shot.xg * 10 : baseSize;

      ctx.beginPath();
      ctx.arc(canvasX, canvasY, xgSize, 0, Math.PI * 2);

      if (shot.eventType === 'Goal') {
        ctx.fillStyle = '#22c55e';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else if (shot.outcome === 'Saved') {
        ctx.fillStyle = 'rgba(234, 179, 8, 0.8)';
        ctx.fill();
      } else if (shot.outcome === 'Blocked') {
        ctx.fillStyle = 'rgba(168, 85, 247, 0.7)';
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.7)';
        ctx.fill();
      }

      // Draw xG label for larger view
      if (shot.xg && canvas.width > 300) {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(shot.xg.toFixed(2), canvasX, canvasY + 4);
      }
    });
  }, [filteredEvents, drawField]);

  const drawPassingMap = useCallback((canvas: HTMLCanvasElement | null, options?: DrawOptions) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const fieldDraw = options?.fieldDrawer || drawField;
    const mapper = options?.coordMapper || toCanvas;
    fieldDraw(ctx, width, height);

    const passes = getEventsByPeriod(filteredEvents(), options?.periodFilter).filter(e =>
      e.eventType === 'Pass' && e.endX != null && e.endY != null
    );

    // Limit passes for performance
    const passesToDraw = passes.slice(0, 500);

    passesToDraw.forEach(pass => {
      const start = mapper(pass.x, pass.y, width, height);
      const end = mapper(pass.endX!, pass.endY!, width, height);

      // Color by outcome (null outcome = completed pass in StatsBomb data)
      let color: string;
      if (pass.outcome === 'Failure') {
        color = 'rgba(239, 68, 68, 0.5)'; // red
      } else {
        // Success, null, or any other outcome = completed pass
        color = pass.isProgressive ? 'rgba(34, 197, 94, 0.7)' : 'rgba(59, 130, 246, 0.5)';
      }

      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = pass.isProgressive ? 3 : 2;
      ctx.stroke();

      // Arrow head
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(end.x - 8 * Math.cos(angle - Math.PI / 6), end.y - 8 * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(end.x - 8 * Math.cos(angle + Math.PI / 6), end.y - 8 * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fillStyle = color.replace('0.5', '0.8').replace('0.7', '1');
      ctx.fill();
    });
  }, [filteredEvents, drawField]);

  const drawProgressiveMap = useCallback((canvas: HTMLCanvasElement | null, options?: DrawOptions) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const fieldDraw = options?.fieldDrawer || drawField;
    const mapper = options?.coordMapper || toCanvas;
    fieldDraw(ctx, width, height);

    const progressiveActions = getEventsByPeriod(filteredEvents(), options?.periodFilter).filter(e =>
      e.isProgressive && e.endX != null && e.endY != null
    );

    progressiveActions.forEach(action => {
      const start = mapper(action.x, action.y, width, height);
      const end = mapper(action.endX!, action.endY!, width, height);

      // Color by type
      const isPass = action.eventType === 'Pass';
      const isCarry = action.eventType === 'Carry' || action.eventType === 'Dribble';
      let color = '#22c55e';
      if (isCarry) color = '#f59e0b';

      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.stroke();

      // Arrow head
      const angle = Math.atan2(end.y - start.y, end.x - start.x);
      ctx.beginPath();
      ctx.moveTo(end.x, end.y);
      ctx.lineTo(end.x - 10 * Math.cos(angle - Math.PI / 6), end.y - 10 * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(end.x - 10 * Math.cos(angle + Math.PI / 6), end.y - 10 * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.fill();

      // Start point
      ctx.beginPath();
      ctx.arc(start.x, start.y, 4, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
  }, [filteredEvents, drawField]);

  const drawDistribution = useCallback((canvas: HTMLCanvasElement | null, options?: DrawOptions) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const fieldDraw = options?.fieldDrawer || drawField;
    const mapper = options?.coordMapper || toCanvas;
    fieldDraw(ctx, width, height);

    // 6 zones using StatsBomb coordinates
    const zones = [
      { name: 'Def Third\nLeft', xMin: 0, xMax: 40, yMin: 0, yMax: 40 },
      { name: 'Def Third\nRight', xMin: 0, xMax: 40, yMin: 40, yMax: 80 },
      { name: 'Mid Third\nLeft', xMin: 40, xMax: 80, yMin: 0, yMax: 40 },
      { name: 'Mid Third\nRight', xMin: 40, xMax: 80, yMin: 40, yMax: 80 },
      { name: 'Att Third\nLeft', xMin: 80, xMax: 120, yMin: 0, yMax: 40 },
      { name: 'Att Third\nRight', xMin: 80, xMax: 120, yMin: 40, yMax: 80 },
    ];

    const passes = getEventsByPeriod(filteredEvents(), options?.periodFilter).filter(e => e.eventType === 'Pass');
    const zoneCounts: Record<string, number> = {};

    passes.forEach(pass => {
      zones.forEach(zone => {
        if (pass.x >= zone.xMin && pass.x < zone.xMax &&
            pass.y >= zone.yMin && pass.y < zone.yMax) {
          zoneCounts[zone.name] = (zoneCounts[zone.name] || 0) + 1;
        }
      });
    });

    const maxCount = Math.max(...Object.values(zoneCounts), 1);

    zones.forEach(zone => {
      const count = zoneCounts[zone.name] || 0;
      const intensity = count / maxCount;

      const p1 = mapper(zone.xMin, zone.yMin, width, height);
      const p2 = mapper(zone.xMax, zone.yMax, width, height);
      const rx = Math.min(p1.x, p2.x);
      const ry = Math.min(p1.y, p2.y);
      const rw = Math.abs(p2.x - p1.x);
      const rh = Math.abs(p2.y - p1.y);

      ctx.fillStyle = `rgba(59, 130, 246, ${intensity * 0.5})`;
      ctx.fillRect(rx, ry, rw, rh);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.strokeRect(rx, ry, rw, rh);

      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${count}`, rx + rw / 2, ry + rh / 2);

      ctx.font = '10px sans-serif';
      const lines = zone.name.split('\n');
      lines.forEach((line, i) => {
        ctx.fillText(line, rx + rw / 2, ry + rh / 2 + 16 + i * 12);
      });
    });

    ctx.textAlign = 'left';
  }, [filteredEvents, drawField]);

  const drawDuelsMap = useCallback((canvas: HTMLCanvasElement | null, options?: DrawOptions) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    const fieldDraw = options?.fieldDrawer || drawField;
    const mapper = options?.coordMapper || toCanvas;
    fieldDraw(ctx, width, height);

    const duels = getEventsByPeriod(filteredEvents(), options?.periodFilter).filter(e =>
      e.eventType === 'Ground Duel'
    );

    duels.forEach(duel => {
      if (duel.x == null || duel.y == null) return;
      const { x: canvasX, y: canvasY } = mapper(duel.x, duel.y, width, height);

      if (duel.outcome === 'Won') {
        // Green circle for duels won
        ctx.beginPath();
        ctx.arc(canvasX, canvasY, 7, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(34, 197, 94, 0.8)';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      } else {
        // Red X for duels lost
        const size = 6;
        ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(canvasX - size, canvasY - size);
        ctx.lineTo(canvasX + size, canvasY + size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(canvasX + size, canvasY - size);
        ctx.lineTo(canvasX - size, canvasY + size);
        ctx.stroke();
      }
    });
  }, [filteredEvents, drawField]);

  // Redraw on filter changes
  useEffect(() => {
    if (!loading && activeVisual === 'overview') {
      drawHeatMap(heatmapCanvasRef.current);
      drawShotsMap(shotsCanvasRef.current);
      drawPassingMap(passingCanvasRef.current);
      drawDistribution(distributionCanvasRef.current);
      drawProgressiveMap(progressiveCanvasRef.current);
      drawDuelsMap(duelsCanvasRef.current);
    }
  }, [loading, activeVisual, selectedTeam, selectedMatch, selectedPlayers, drawHeatMap, drawShotsMap, drawPassingMap, drawDistribution, drawProgressiveMap, drawDuelsMap]);

  useEffect(() => {
    if (!loading && activeVisual !== 'overview') {
      const drawFns: Record<string, (canvas: HTMLCanvasElement | null, options?: DrawOptions) => void> = {
        heatmap: drawHeatMap,
        shots: drawShotsMap,
        passing: drawPassingMap,
        distribution: drawDistribution,
        progressive: drawProgressiveMap,
        duels: drawDuelsMap,
      };
      const drawFn = drawFns[activeVisual];
      if (drawFn) {
        const verticalOptions = (period: number): DrawOptions => ({
          coordMapper: toCanvasVertical,
          fieldDrawer: drawFieldVertical,
          periodFilter: period,
        });
        drawFn(detailCanvas1stHalfRef.current, verticalOptions(1));
        drawFn(detailCanvas2ndHalfRef.current, verticalOptions(2));
      }
    }
  }, [loading, activeVisual, selectedTeam, selectedMatch, selectedPlayer, drawHeatMap, drawShotsMap, drawPassingMap, drawDistribution, drawProgressiveMap, drawDuelsMap, drawFieldVertical]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blaze-blue"></div>
      </div>
    );
  }

  const currentEvents = filteredEvents();
  const shots = currentEvents.filter(e => e.eventType === 'Shot' || e.eventType === 'Goal');
  const goals = currentEvents.filter(e => e.eventType === 'Goal');
  const passes = currentEvents.filter(e => e.eventType === 'Pass');
  const progressive = currentEvents.filter(e => e.isProgressive);
  const duels = currentEvents.filter(e => e.eventType === 'Ground Duel');
  const duelsWon = duels.filter(e => e.outcome === 'Won');
  const totalXg = shots.reduce((sum, s) => sum + (s.xg || 0), 0);

  return (
    <div className="max-w-6xl mx-auto">
      {fetchError && (
        <div className="mb-4 p-3 bg-red-500/10 border border-red-500/30 rounded-lg text-sm text-red-400">
          <strong>Data load error:</strong> {fetchError}
        </div>
      )}
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-blaze-text">Visuals</h1>
          <p className="text-blaze-text-secondary">
            {unifiedEvents.length > 0
              ? `${unifiedEvents.length.toLocaleString()} events from ${availableTeams.join(' vs ')}`
              : 'Match visualizations and analysis'}
          </p>
        </div>
      </div>

      {/* Visual Type Tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        <VisualTab active={activeVisual === 'overview'} onClick={() => setActiveVisual('overview')} icon={Grid} label="Overview" />
        <VisualTab active={activeVisual === 'heatmap'} onClick={() => setActiveVisual('heatmap')} icon={Map} label="Heat Map" />
        <VisualTab active={activeVisual === 'shots'} onClick={() => setActiveVisual('shots')} icon={Target} label="Shots Map" />
        <VisualTab active={activeVisual === 'passing'} onClick={() => setActiveVisual('passing')} icon={GitBranch} label="Passing" />
        <VisualTab active={activeVisual === 'progressive'} onClick={() => setActiveVisual('progressive')} icon={TrendingUp} label="Progressive" />
        <VisualTab active={activeVisual === 'duels'} onClick={() => setActiveVisual('duels')} icon={Swords} label="Duels" />
        <VisualTab active={activeVisual === 'distribution'} onClick={() => setActiveVisual('distribution')} icon={PieChart} label="Distribution" />
      </div>

      {/* Filters */}
      <div className="bg-blaze-surface rounded-xl shadow-sm p-4 mb-6">
        <div className="flex flex-wrap items-center gap-4">
          {/* Team Filter */}
          <div>
            <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Team</label>
            <select
              value={selectedTeam}
              onChange={(e) => { setSelectedTeam(e.target.value); setSelectedPlayer(''); setSelectedPlayers([]); }}
              className="px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text min-w-[150px]"
            >
              <option value="">All Teams</option>
              {availableTeams.map((team) => (
                <option key={team} value={team}>{team}</option>
              ))}
            </select>
          </div>

          {/* Match Filter */}
          <div>
            <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Match</label>
            <select
              value={selectedMatch || ''}
              onChange={(e) => setSelectedMatch(e.target.value || null)}
              className="px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text min-w-[200px]"
            >
              <option value="">All Matches</option>
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  vs {m.opponent} ({new Date(m.date).toLocaleDateString()})
                </option>
              ))}
            </select>
          </div>

          {/* Player Filter for detail view */}
          {activeVisual !== 'overview' && canSelectPlayer && (
            <div>
              <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Player</label>
              <select
                value={selectedPlayer}
                onChange={(e) => setSelectedPlayer(e.target.value)}
                className="px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text min-w-[200px]"
              >
                <option value="">All Players</option>
                {availablePlayers.map((name) => (
                  <option key={name} value={name}>{name}</option>
                ))}
              </select>
            </div>
          )}

          {/* Locked player badge for players without selectAnyPlayer */}
          {!canSelectPlayer && ownPlayerName && (
            <div className="mt-6">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm bg-blaze-blue/15 text-blaze-blue border border-blaze-blue/20">
                Viewing: {ownPlayerName}
              </span>
            </div>
          )}

          {/* Player multi-select for overview */}
          {activeVisual === 'overview' && canSelectPlayer && (
            <div className="relative" ref={playerDropdownRef}>
              <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Players</label>
              <button
                onClick={() => setShowPlayerDropdown(!showPlayerDropdown)}
                className="flex items-center gap-2 px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text min-w-[200px]"
              >
                <Plus className="w-4 h-4" />
                {selectedPlayers.length === 0 ? 'Select Players' : `${selectedPlayers.length} selected`}
              </button>
              {showPlayerDropdown && (
                <div className="absolute z-10 mt-1 w-72 bg-blaze-surface border border-blaze-border rounded-lg shadow-lg max-h-64 overflow-y-auto">
                  <div className="p-2 border-b border-blaze-border">
                    <button onClick={() => setSelectedPlayers([])} className="text-xs text-blaze-blue hover:underline">
                      Clear all
                    </button>
                  </div>
                  {availablePlayers.map((name) => (
                    <button
                      key={name}
                      onClick={() => {
                        if (selectedPlayers.includes(name)) {
                          setSelectedPlayers(selectedPlayers.filter(n => n !== name));
                        } else {
                          setSelectedPlayers([...selectedPlayers, name]);
                        }
                      }}
                      className="w-full flex items-center gap-2 px-3 py-2 hover:bg-blaze-surface-light text-left text-sm text-blaze-text"
                    >
                      <div className={`w-4 h-4 rounded border flex items-center justify-center ${
                        selectedPlayers.includes(name) ? 'bg-blaze-blue border-blaze-blue' : 'border-blaze-border'
                      }`}>
                        {selectedPlayers.includes(name) && <Check className="w-3 h-3 text-white" />}
                      </div>
                      {name}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Clear filters */}
          {(selectedTeam || selectedMatch || (canSelectPlayer && selectedPlayer) || selectedPlayers.length > 0) && (
            <button
              onClick={() => {
                setSelectedTeam('');
                setSelectedMatch(null);
                setSelectedPlayer(canSelectPlayer ? '' : ownPlayerName);
                setSelectedPlayers([]);
              }}
              className="mt-6 px-3 py-2 text-sm text-blaze-text-secondary hover:text-blaze-text"
            >
              Clear filters
            </button>
          )}
        </div>

        {/* Selected player tags */}
        {selectedPlayers.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mt-3">
            {selectedPlayers.map(name => (
              <span key={name} className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs bg-blaze-blue/20 text-blaze-blue">
                {name}
                <button onClick={() => setSelectedPlayers(selectedPlayers.filter(n => n !== name))}>
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}
          </div>
        )}
      </div>

      {/* Data Summary Bar */}
      <DataSummaryBar
        events={currentEvents}
        positions={positions}
        selectedMatch={selectedMatch}
        hasAnyEvents={unifiedEvents.length > 0}
      />

      {/* Overview Grid */}
      {activeVisual === 'overview' && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          <MapCard title="Heat Map" icon={Map} onClick={() => setActiveVisual('heatmap')}
            legend={<div className="flex items-center space-x-2 text-xs text-blaze-text-secondary">
              <span className="w-3 h-3 bg-yellow-400 rounded"></span><span>Low</span>
              <span className="w-3 h-3 bg-red-500 rounded"></span><span>High</span>
            </div>}>
            <canvas ref={heatmapCanvasRef} width={360} height={240} className="rounded-lg w-full" />
          </MapCard>

          <MapCard title="Shots Map" icon={Target} onClick={() => setActiveVisual('shots')}
            legend={<div className="flex items-center space-x-2 text-xs text-blaze-text-secondary">
              <span className="w-3 h-3 bg-green-500 rounded-full"></span><span>Goal</span>
              <span className="w-3 h-3 bg-yellow-500 rounded-full"></span><span>Saved</span>
              <span className="w-3 h-3 bg-red-400 rounded-full"></span><span>Miss</span>
            </div>}>
            <canvas ref={shotsCanvasRef} width={360} height={240} className="rounded-lg w-full" />
          </MapCard>

          <MapCard title="Passing Map" icon={GitBranch} onClick={() => setActiveVisual('passing')}
            legend={<div className="flex items-center space-x-2 text-xs text-blaze-text-secondary">
              <span className="w-3 h-1 bg-blue-500 inline-block"></span><span>Pass</span>
              <span className="w-3 h-1 bg-green-500 inline-block"></span><span>Progressive</span>
            </div>}>
            <canvas ref={passingCanvasRef} width={360} height={240} className="rounded-lg w-full" />
          </MapCard>

          <MapCard title="Progressive Actions" icon={TrendingUp} onClick={() => setActiveVisual('progressive')}
            legend={<div className="flex items-center space-x-2 text-xs text-blaze-text-secondary">
              <span className="w-3 h-1 bg-green-500 inline-block"></span><span>Pass</span>
              <span className="w-3 h-1 bg-amber-500 inline-block"></span><span>Carry</span>
            </div>}>
            <canvas ref={progressiveCanvasRef} width={360} height={240} className="rounded-lg w-full" />
          </MapCard>

          <MapCard title="Duels Map" icon={Swords} onClick={() => setActiveVisual('duels')}
            legend={<div className="flex items-center space-x-2 text-xs text-blaze-text-secondary">
              <span className="w-3 h-3 bg-green-500 rounded-full"></span><span>Won</span>
              <span className="text-red-500 font-bold text-sm leading-none">&#10005;</span><span>Lost</span>
            </div>}>
            <canvas ref={duelsCanvasRef} width={360} height={240} className="rounded-lg w-full" />
          </MapCard>

          <MapCard title="Pass Distribution" icon={PieChart} onClick={() => setActiveVisual('distribution')}
            legend={<div className="text-xs text-blaze-text-secondary">Pass count per zone</div>}>
            <canvas ref={distributionCanvasRef} width={360} height={240} className="rounded-lg w-full" />
          </MapCard>
        </div>
      )}

      {/* Detail View */}
      {activeVisual !== 'overview' && (
        <div className="bg-blaze-surface rounded-xl shadow-sm p-6">
          <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-blaze-text">
              {activeVisual === 'heatmap' && 'Heat Map'}
              {activeVisual === 'shots' && 'Shots Map'}
              {activeVisual === 'passing' && 'Passing Map'}
              {activeVisual === 'progressive' && 'Progressive Actions'}
              {activeVisual === 'duels' && 'Duels Map'}
              {activeVisual === 'distribution' && 'Pass Distribution'}
            </h2>
            <button onClick={() => setActiveVisual('overview')} className="flex items-center text-sm text-blaze-text-secondary hover:text-blaze-text">
              <X className="w-4 h-4 mr-1" /> Back to Overview
            </button>
          </div>
          <div className="flex flex-col md:flex-row justify-center gap-4">
            <div className="flex flex-col items-center">
              <span className="text-sm font-medium text-blaze-text-secondary mb-2">1st Half</span>
              <canvas ref={detailCanvas1stHalfRef} width={370} height={540} className="rounded-lg" style={{ maxWidth: '100%', height: 'auto' }} />
            </div>
            <div className="flex flex-col items-center">
              <span className="text-sm font-medium text-blaze-text-secondary mb-2">2nd Half</span>
              <canvas ref={detailCanvas2ndHalfRef} width={370} height={540} className="rounded-lg" style={{ maxWidth: '100%', height: 'auto' }} />
            </div>
          </div>
          <div className="mt-4 flex justify-center">
            {activeVisual === 'heatmap' && (
              <div className="flex items-center space-x-4 text-sm text-blaze-text-secondary">
                <span className="flex items-center"><span className="w-4 h-4 bg-yellow-400 rounded mr-2"></span>Low activity</span>
                <span className="flex items-center"><span className="w-4 h-4 bg-red-500 rounded mr-2"></span>High activity</span>
              </div>
            )}
            {activeVisual === 'shots' && (
              <div className="flex items-center space-x-4 text-sm text-blaze-text-secondary">
                <span className="flex items-center"><span className="w-4 h-4 bg-green-500 rounded-full mr-2"></span>Goal</span>
                <span className="flex items-center"><span className="w-4 h-4 bg-yellow-500 rounded-full mr-2"></span>Saved</span>
                <span className="flex items-center"><span className="w-4 h-4 bg-purple-500 rounded-full mr-2"></span>Blocked</span>
                <span className="flex items-center"><span className="w-4 h-4 bg-red-400 rounded-full mr-2"></span>Off target</span>
                <span className="text-xs">(Size = xG)</span>
              </div>
            )}
            {activeVisual === 'passing' && (
              <div className="flex items-center space-x-4 text-sm text-blaze-text-secondary">
                <span className="flex items-center"><span className="w-4 h-1 bg-blue-500 mr-2 inline-block"></span>Completed</span>
                <span className="flex items-center"><span className="w-4 h-1 bg-green-500 mr-2 inline-block"></span>Progressive</span>
                <span className="flex items-center"><span className="w-4 h-1 bg-red-500 mr-2 inline-block"></span>Failed</span>
              </div>
            )}
            {activeVisual === 'progressive' && (
              <div className="flex items-center space-x-4 text-sm text-blaze-text-secondary">
                <span className="flex items-center"><span className="w-4 h-1 bg-green-500 mr-2 inline-block"></span>Progressive Pass (+10m forward)</span>
                <span className="flex items-center"><span className="w-4 h-1 bg-amber-500 mr-2 inline-block"></span>Progressive Carry</span>
              </div>
            )}
            {activeVisual === 'duels' && (
              <div className="flex items-center space-x-4 text-sm text-blaze-text-secondary">
                <span className="flex items-center"><span className="w-4 h-4 bg-green-500 rounded-full mr-2"></span>Won</span>
                <span className="flex items-center"><span className="text-red-500 font-bold mr-2">&#10005;</span>Lost</span>
              </div>
            )}
            {activeVisual === 'distribution' && (
              <div className="text-sm text-blaze-text-secondary">Numbers show pass count in each zone. Darker = more passes</div>
            )}
          </div>
        </div>
      )}

      {/* Stats Summary */}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-6 gap-4">
        <StatCard value={currentEvents.length.toLocaleString()} label="Total Events" />
        <StatCard value={goals.length} label="Goals" color="green" />
        <StatCard value={shots.length} label="Shots" color="red" subValue={`${totalXg.toFixed(2)} xG`} />
        <StatCard value={passes.length.toLocaleString()} label="Passes" color="blue" />
        <StatCard value={progressive.length} label="Progressive" color="amber" />
        <StatCard value={duels.length} label="Duels" color="amber" subValue={`${duelsWon.length} won`} />
      </div>

      {/* Top Scorers/Passers for filtered data */}
      {currentEvents.length > 0 && (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-blaze-surface rounded-xl shadow-sm p-4">
            <h3 className="font-semibold text-blaze-text mb-3">Top Shooters (by xG)</h3>
            <div className="space-y-2">
              {Object.entries(
                shots.reduce((acc, s) => {
                  const name = s.playerName || 'Unknown';
                  if (!acc[name]) acc[name] = { shots: 0, goals: 0, xg: 0 };
                  acc[name].shots++;
                  if (s.eventType === 'Goal') acc[name].goals++;
                  acc[name].xg += s.xg || 0;
                  return acc;
                }, {} as Record<string, { shots: number; goals: number; xg: number }>)
              )
                .sort((a, b) => b[1].xg - a[1].xg)
                .slice(0, 5)
                .map(([name, stats]) => (
                  <div key={name} className="flex justify-between items-center text-sm">
                    <span className="text-blaze-text">{name}</span>
                    <span className="text-blaze-text-secondary">
                      {stats.goals}G / {stats.shots}S ({stats.xg.toFixed(2)} xG)
                    </span>
                  </div>
                ))}
            </div>
          </div>
          <div className="bg-blaze-surface rounded-xl shadow-sm p-4">
            <h3 className="font-semibold text-blaze-text mb-3">Top Passers</h3>
            <div className="space-y-2">
              {Object.entries(
                passes.reduce((acc, p) => {
                  const name = p.playerName || 'Unknown';
                  if (!acc[name]) acc[name] = { total: 0, progressive: 0 };
                  acc[name].total++;
                  if (p.isProgressive) acc[name].progressive++;
                  return acc;
                }, {} as Record<string, { total: number; progressive: number }>)
              )
                .sort((a, b) => b[1].total - a[1].total)
                .slice(0, 5)
                .map(([name, stats]) => (
                  <div key={name} className="flex justify-between items-center text-sm">
                    <span className="text-blaze-text">{name}</span>
                    <span className="text-blaze-text-secondary">
                      {stats.total} passes ({stats.progressive} progressive)
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function VisualTab({ active, onClick, icon: Icon, label }: {
  active: boolean; onClick: () => void; icon: React.ElementType; label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center px-4 py-2 rounded-lg font-medium transition-colors ${
        active ? 'bg-blaze-blue text-white' : 'bg-blaze-surface text-blaze-text-secondary hover:bg-blaze-surface-light shadow-sm'
      }`}
    >
      <Icon className="w-4 h-4 mr-2" />
      {label}
    </button>
  );
}

function MapCard({ title, icon: Icon, onClick, legend, children }: {
  title: string; icon: React.ElementType; onClick: () => void; legend: React.ReactNode; children: React.ReactNode;
}) {
  return (
    <div onClick={onClick} className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden cursor-pointer hover:shadow-md transition-shadow">
      <div className="p-3 border-b flex justify-between items-center">
        <div className="flex items-center">
          <Icon className="w-5 h-5 text-blaze-green mr-2" />
          <h3 className="font-semibold text-blaze-text">{title}</h3>
        </div>
        {legend}
      </div>
      <div className="p-3">{children}</div>
      <div className="px-3 py-2 bg-blaze-surface-light text-center">
        <span className="text-sm text-blaze-green font-medium">Click for details</span>
      </div>
    </div>
  );
}

function StatCard({ value, label, color, subValue }: {
  value: string | number; label: string; color?: string; subValue?: string;
}) {
  const colorClass = {
    green: 'text-green-500',
    red: 'text-red-500',
    blue: 'text-blue-500',
    amber: 'text-amber-500',
  }[color || ''] || 'text-blaze-text';

  return (
    <div className="bg-blaze-surface rounded-xl shadow-sm p-4 text-center">
      <p className={`text-2xl font-bold ${colorClass}`}>{value}</p>
      <p className="text-sm text-blaze-text-secondary">{label}</p>
      {subValue && <p className="text-xs text-blaze-text-muted mt-1">{subValue}</p>}
    </div>
  );
}

function DataSummaryBar({ events, positions, selectedMatch, hasAnyEvents }: {
  events: UnifiedEvent[];
  positions: Position[];
  selectedMatch: string | null;
  hasAnyEvents: boolean;
}) {
  // Count events by source
  const sourceCounts: Record<string, number> = {};
  for (const e of events) {
    sourceCounts[e.source] = (sourceCounts[e.source] || 0) + 1;
  }

  // Count positions for selected match
  const matchPositions = selectedMatch
    ? positions.filter(p => p.matchId === selectedMatch)
    : positions;

  const sourceLabels: Record<string, string> = {
    cv: 'CV Pipeline',
    manual: 'Manual',
    statsbomb: 'StatsBomb',
    metrica: 'Metrica',
    gps: 'GPS',
    hybrid: 'Hybrid',
  };

  // No data at all
  if (!hasAnyEvents && matchPositions.length === 0) {
    return (
      <div className="flex items-center gap-3 px-4 py-3 mb-6 rounded-lg bg-blaze-surface border border-blaze-border border-dashed">
        <Database className="w-4 h-4 text-blaze-text-muted" />
        <span className="text-sm text-blaze-text-muted">
          No match data loaded. Import CSV files from the CV pipeline to populate visualizations.
        </span>
      </div>
    );
  }

  // Has data — show summary
  const sourceStrings = Object.entries(sourceCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([source, count]) => `${count.toLocaleString()} ${sourceLabels[source] || source}`);

  const posCount = matchPositions.length;

  return (
    <div className="flex items-center gap-3 px-4 py-3 mb-6 rounded-lg bg-blaze-surface border border-blaze-border">
      <Database className="w-4 h-4 text-blaze-green flex-shrink-0" />
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
        {events.length > 0 && (
          <span className="text-blaze-text">
            <span className="font-medium">{events.length.toLocaleString()}</span>
            <span className="text-blaze-text-secondary"> events</span>
            {sourceStrings.length > 0 && (
              <span className="text-blaze-text-muted"> ({sourceStrings.join(', ')})</span>
            )}
          </span>
        )}
        {posCount > 0 && (
          <span className="text-blaze-text">
            <span className="font-medium">{posCount.toLocaleString()}</span>
            <span className="text-blaze-text-secondary"> positions</span>
          </span>
        )}
        {events.length === 0 && posCount === 0 && selectedMatch && (
          <span className="text-blaze-text-muted">
            No data for this match. Import CV pipeline files to see visualizations.
          </span>
        )}
      </div>
    </div>
  );
}

