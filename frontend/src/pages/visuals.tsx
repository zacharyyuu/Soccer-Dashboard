import { useEffect, useState, useRef, useCallback } from 'react';
import { Map, Target, GitBranch, PieChart, Grid, X, Plus, Check, TrendingUp, Database, Upload, AlertTriangle, FileText, Loader2 } from 'lucide-react';
import {
  positionsAPI,
  playersAPI,
  matchesAPI,
  unifiedEventsAPI,
  Position,
  Player,
  Match,
  UnifiedEvent,
  UnifiedEventStats,
  ImportResult,
  SourceFormat,
  toStatsBombCoords,
  fromStatsBombCoords,
} from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

type VisualType = 'overview' | 'heatmap' | 'shots' | 'passing' | 'distribution' | 'progressive';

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
 * Convert legacy 0-100 coordinates to StatsBomb 120x80
 */
function legacyToStatsBomb(x: number, y: number) {
  return toStatsBombCoords(x, y);
}

export default function VisualsPage() {
  const { user, isCoach, isAdmin, isPlayer } = useAuth();
  const heatmapCanvasRef = useRef<HTMLCanvasElement>(null);
  const shotsCanvasRef = useRef<HTMLCanvasElement>(null);
  const passingCanvasRef = useRef<HTMLCanvasElement>(null);
  const distributionCanvasRef = useRef<HTMLCanvasElement>(null);
  const progressiveCanvasRef = useRef<HTMLCanvasElement>(null);
  const detailCanvasRef = useRef<HTMLCanvasElement>(null);

  const [activeVisual, setActiveVisual] = useState<VisualType>('overview');
  const [positions, setPositions] = useState<Position[]>([]);
  const [unifiedEvents, setUnifiedEvents] = useState<UnifiedEvent[]>([]);
  const [eventStats, setEventStats] = useState<UnifiedEventStats | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<string>('');
  const [selectedPlayers, setSelectedPlayers] = useState<string[]>([]);
  const [selectedMatch, setSelectedMatch] = useState<number | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [showPlayerDropdown, setShowPlayerDropdown] = useState(false);
  const [hoveredEvent, setHoveredEvent] = useState<UnifiedEvent | null>(null);
  const [showLoadModal, setShowLoadModal] = useState(false);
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

  const canSelectPlayer = isCoach || isAdmin;

  // Get unique teams and players from unified events
  const availableTeams = [...new Set(unifiedEvents.map(e => e.team))];
  const availablePlayers = [...new Set(unifiedEvents.map(e => e.player_name).filter(Boolean))] as string[];

  // Filter matches by selected team
  const filteredMatches = selectedTeam
    ? matches.filter(m => m.team === selectedTeam || m.opponent === selectedTeam)
    : matches;

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      const [posData, playersData, matchesData, eventsData, statsData] = await Promise.all([
        positionsAPI.getAll(),
        playersAPI.getAll(),
        matchesAPI.getAll(),
        unifiedEventsAPI.getAll({ limit: 5000 }),
        unifiedEventsAPI.getStats(),
      ]);
      setPositions(posData);
      setPlayers(playersData);
      setMatches(matchesData);
      setUnifiedEvents(eventsData);
      setEventStats(statsData);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }

  // Filter events based on selections
  const filteredEvents = useCallback(() => {
    let events = unifiedEvents;

    if (selectedTeam) {
      events = events.filter(e => e.team === selectedTeam);
    }
    if (selectedMatch) {
      events = events.filter(e => e.match_id === selectedMatch);
    }
    if (selectedPlayer) {
      events = events.filter(e => e.player_name === selectedPlayer);
    }
    if (selectedPlayers.length > 0) {
      events = events.filter(e => e.player_name && selectedPlayers.includes(e.player_name));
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

  const drawHeatMap = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    drawField(ctx, width, height);

    const events = filteredEvents();
    if (events.length === 0) return;

    const gridSize = 20;
    const cols = Math.ceil(width / gridSize);
    const rows = Math.ceil(height / gridSize);
    const density: number[][] = Array(rows).fill(null).map(() => Array(cols).fill(0));

    events.forEach(event => {
      const { x: canvasX, y: canvasY } = toCanvas(event.x, event.y, width, height);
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

  const drawShotsMap = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    drawField(ctx, width, height);

    const shots = filteredEvents().filter(e =>
      e.event_type === 'Shot' || e.event_type === 'Goal'
    );

    shots.forEach(shot => {
      const { x: canvasX, y: canvasY } = toCanvas(shot.x, shot.y, width, height);

      // Size based on xG (larger = higher xG)
      const baseSize = shot.event_type === 'Goal' ? 12 : 8;
      const xgSize = shot.xg ? baseSize + shot.xg * 10 : baseSize;

      ctx.beginPath();
      ctx.arc(canvasX, canvasY, xgSize, 0, Math.PI * 2);

      if (shot.event_type === 'Goal') {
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
      if (shot.xg && canvas.width > 600) {
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(shot.xg.toFixed(2), canvasX, canvasY + 4);
      }
    });
  }, [filteredEvents, drawField]);

  const drawPassingMap = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    drawField(ctx, width, height);

    const passes = filteredEvents().filter(e =>
      e.event_type === 'Pass' && e.end_x != null && e.end_y != null
    );

    // Limit passes for performance
    const passesToDraw = passes.slice(0, 500);

    passesToDraw.forEach(pass => {
      const start = toCanvas(pass.x, pass.y, width, height);
      const end = toCanvas(pass.end_x!, pass.end_y!, width, height);

      // Color by outcome
      let color = 'rgba(59, 130, 246, 0.5)'; // default blue
      if (pass.outcome === 'Success') {
        color = pass.is_progressive ? 'rgba(34, 197, 94, 0.7)' : 'rgba(59, 130, 246, 0.5)';
      } else if (pass.outcome === 'Failure') {
        color = 'rgba(239, 68, 68, 0.5)';
      }

      ctx.beginPath();
      ctx.moveTo(start.x, start.y);
      ctx.lineTo(end.x, end.y);
      ctx.strokeStyle = color;
      ctx.lineWidth = pass.is_progressive ? 3 : 2;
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

  const drawProgressiveMap = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    drawField(ctx, width, height);

    const progressiveActions = filteredEvents().filter(e =>
      e.is_progressive && e.end_x != null && e.end_y != null
    );

    progressiveActions.forEach(action => {
      const start = toCanvas(action.x, action.y, width, height);
      const end = toCanvas(action.end_x!, action.end_y!, width, height);

      // Color by type
      const isPass = action.event_type === 'Pass';
      const isCarry = action.event_type === 'Carry';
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

  const drawDistribution = useCallback((canvas: HTMLCanvasElement | null) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;
    drawField(ctx, width, height);

    // 6 zones using StatsBomb coordinates
    const zones = [
      { name: 'Def Third\nLeft', xMin: 0, xMax: 40, yMin: 0, yMax: 40 },
      { name: 'Def Third\nRight', xMin: 0, xMax: 40, yMin: 40, yMax: 80 },
      { name: 'Mid Third\nLeft', xMin: 40, xMax: 80, yMin: 0, yMax: 40 },
      { name: 'Mid Third\nRight', xMin: 40, xMax: 80, yMin: 40, yMax: 80 },
      { name: 'Att Third\nLeft', xMin: 80, xMax: 120, yMin: 0, yMax: 40 },
      { name: 'Att Third\nRight', xMin: 80, xMax: 120, yMin: 40, yMax: 80 },
    ];

    const passes = filteredEvents().filter(e => e.event_type === 'Pass');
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

      const topLeft = toCanvas(zone.xMin, zone.yMin, width, height);
      const bottomRight = toCanvas(zone.xMax, zone.yMax, width, height);
      const w = bottomRight.x - topLeft.x;
      const h = bottomRight.y - topLeft.y;

      ctx.fillStyle = `rgba(59, 130, 246, ${intensity * 0.5})`;
      ctx.fillRect(topLeft.x, topLeft.y, w, h);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.strokeRect(topLeft.x, topLeft.y, w, h);

      ctx.fillStyle = '#fff';
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${count}`, topLeft.x + w / 2, topLeft.y + h / 2);

      ctx.font = '10px sans-serif';
      const lines = zone.name.split('\n');
      lines.forEach((line, i) => {
        ctx.fillText(line, topLeft.x + w / 2, topLeft.y + h / 2 + 16 + i * 12);
      });
    });

    ctx.textAlign = 'left';
  }, [filteredEvents, drawField]);

  // Redraw on filter changes
  useEffect(() => {
    if (!loading && activeVisual === 'overview') {
      drawHeatMap(heatmapCanvasRef.current);
      drawShotsMap(shotsCanvasRef.current);
      drawPassingMap(passingCanvasRef.current);
      drawDistribution(distributionCanvasRef.current);
      drawProgressiveMap(progressiveCanvasRef.current);
    }
  }, [loading, activeVisual, selectedTeam, selectedMatch, selectedPlayers, drawHeatMap, drawShotsMap, drawPassingMap, drawDistribution, drawProgressiveMap]);

  useEffect(() => {
    if (!loading && activeVisual !== 'overview') {
      switch (activeVisual) {
        case 'heatmap': drawHeatMap(detailCanvasRef.current); break;
        case 'shots': drawShotsMap(detailCanvasRef.current); break;
        case 'passing': drawPassingMap(detailCanvasRef.current); break;
        case 'distribution': drawDistribution(detailCanvasRef.current); break;
        case 'progressive': drawProgressiveMap(detailCanvasRef.current); break;
      }
    }
  }, [loading, activeVisual, selectedTeam, selectedMatch, selectedPlayer, drawHeatMap, drawShotsMap, drawPassingMap, drawDistribution, drawProgressiveMap]);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blaze-blue"></div>
      </div>
    );
  }

  const currentEvents = filteredEvents();
  const shots = currentEvents.filter(e => e.event_type === 'Shot' || e.event_type === 'Goal');
  const goals = currentEvents.filter(e => e.event_type === 'Goal');
  const passes = currentEvents.filter(e => e.event_type === 'Pass');
  const progressive = currentEvents.filter(e => e.is_progressive);
  const totalXg = shots.reduce((sum, s) => sum + (s.xg || 0), 0);

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-blaze-text">Visuals</h1>
          <p className="text-blaze-text-secondary">
            {unifiedEvents.length > 0
              ? `${unifiedEvents.length.toLocaleString()} events from ${availableTeams.join(' vs ')}`
              : 'Match visualizations and analysis'}
          </p>
        </div>
        {(isAdmin || isCoach) && (
          <button
            onClick={() => setShowLoadModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blaze-green text-white rounded-lg hover:bg-blaze-green/90 transition-colors"
          >
            <Upload className="w-4 h-4" />
            Load Match Data
          </button>
        )}
      </div>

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

      {/* Visual Type Tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        <VisualTab active={activeVisual === 'overview'} onClick={() => setActiveVisual('overview')} icon={Grid} label="Overview" />
        <VisualTab active={activeVisual === 'heatmap'} onClick={() => setActiveVisual('heatmap')} icon={Map} label="Heat Map" />
        <VisualTab active={activeVisual === 'shots'} onClick={() => setActiveVisual('shots')} icon={Target} label="Shots Map" />
        <VisualTab active={activeVisual === 'passing'} onClick={() => setActiveVisual('passing')} icon={GitBranch} label="Passing" />
        <VisualTab active={activeVisual === 'progressive'} onClick={() => setActiveVisual('progressive')} icon={TrendingUp} label="Progressive" />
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
              onChange={(e) => setSelectedTeam(e.target.value)}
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
              onChange={(e) => setSelectedMatch(e.target.value ? Number(e.target.value) : null)}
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
          {activeVisual !== 'overview' && (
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
          {(selectedTeam || selectedMatch || selectedPlayer || selectedPlayers.length > 0) && (
            <button
              onClick={() => {
                setSelectedTeam('');
                setSelectedMatch(null);
                setSelectedPlayer('');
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
              {activeVisual === 'distribution' && 'Pass Distribution'}
            </h2>
            <button onClick={() => setActiveVisual('overview')} className="flex items-center text-sm text-blaze-text-secondary hover:text-blaze-text">
              <X className="w-4 h-4 mr-1" /> Back to Overview
            </button>
          </div>
          <div className="flex justify-center">
            <canvas ref={detailCanvasRef} width={800} height={520} className="rounded-lg" style={{ maxWidth: '100%', height: 'auto' }} />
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
            {activeVisual === 'distribution' && (
              <div className="text-sm text-blaze-text-secondary">Numbers show pass count in each zone. Darker = more passes</div>
            )}
          </div>
        </div>
      )}

      {/* Stats Summary */}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-5 gap-4">
        <StatCard value={currentEvents.length.toLocaleString()} label="Total Events" />
        <StatCard value={goals.length} label="Goals" color="green" />
        <StatCard value={shots.length} label="Shots" color="red" subValue={`${totalXg.toFixed(2)} xG`} />
        <StatCard value={passes.length.toLocaleString()} label="Passes" color="blue" />
        <StatCard value={progressive.length} label="Progressive" color="amber" />
      </div>

      {/* Top Scorers/Passers for filtered data */}
      {currentEvents.length > 0 && (
        <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-blaze-surface rounded-xl shadow-sm p-4">
            <h3 className="font-semibold text-blaze-text mb-3">Top Shooters (by xG)</h3>
            <div className="space-y-2">
              {Object.entries(
                shots.reduce((acc, s) => {
                  const name = s.player_name || 'Unknown';
                  if (!acc[name]) acc[name] = { shots: 0, goals: 0, xg: 0 };
                  acc[name].shots++;
                  if (s.event_type === 'Goal') acc[name].goals++;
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
                  const name = p.player_name || 'Unknown';
                  if (!acc[name]) acc[name] = { total: 0, progressive: 0 };
                  acc[name].total++;
                  if (p.is_progressive) acc[name].progressive++;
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
  selectedMatch: number | null;
  hasAnyEvents: boolean;
}) {
  // Count events by source
  const sourceCounts: Record<string, number> = {};
  for (const e of events) {
    sourceCounts[e.source] = (sourceCounts[e.source] || 0) + 1;
  }

  // Count positions for selected match
  const matchPositions = selectedMatch
    ? positions.filter(p => p.match_id === selectedMatch)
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

// =============================================================================
// LOAD MATCH DATA MODAL
// =============================================================================

// Expected CSV column headers for client-side validation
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
    // Only read first 4KB — enough for the header line
    reader.readAsText(file.slice(0, 4096));
  });
}

function LoadMatchDataModal({ matches, onClose, onImportComplete }: {
  matches: Match[];
  onClose: () => void;
  onImportComplete: () => void;
}) {
  const [selectedMatchId, setSelectedMatchId] = useState<number | null>(
    matches.length > 0 ? matches[0].id : null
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

    // Check extension
    if (!file.name.endsWith('.csv')) {
      setFiles(prev => ({
        ...prev,
        [slot]: { file, status: 'invalid', headerError: 'File must be a .csv', result: null },
      }));
      return;
    }

    // Read first line and validate headers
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

      // Mark as importing
      setFiles(prev => ({
        ...prev,
        [slot]: { ...prev[slot], status: 'importing' },
      }));

      try {
        const result = await unifiedEventsAPI.importPipelineData(
          fileSlot.file,
          format,
          selectedMatchId,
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
              onChange={(e) => setSelectedMatchId(e.target.value ? Number(e.target.value) : null)}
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
              Done — Refresh Visuals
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

  // Successful import with no errors
  if (imported > 0 && !hasErrors) {
    return (
      <p className="text-xs text-blaze-green mt-1">{result.message}</p>
    );
  }

  // Nothing imported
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
            validationErrors={result.validation_errors}
            dbErrors={result.db_errors}
          />
        )}
      </div>
    );
  }

  // Partial success (some imported, some errors)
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
              validationErrors={result.validation_errors}
              dbErrors={result.db_errors}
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
