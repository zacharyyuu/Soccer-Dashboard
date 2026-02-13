import { useEffect, useState, useRef, useCallback } from 'react';
import { Map, Target, GitBranch, PieChart, Grid, X, Plus, Check } from 'lucide-react';
import { positionsAPI, playersAPI, matchesAPI, Position, Player, Match } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

type VisualType = 'overview' | 'heatmap' | 'shots' | 'passing' | 'distribution';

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

export default function VisualsPage() {
  const { user, isCoach, isAdmin, isPlayer } = useAuth();
  const heatmapCanvasRef = useRef<HTMLCanvasElement>(null);
  const shotsCanvasRef = useRef<HTMLCanvasElement>(null);
  const passingCanvasRef = useRef<HTMLCanvasElement>(null);
  const distributionCanvasRef = useRef<HTMLCanvasElement>(null);
  const detailCanvasRef = useRef<HTMLCanvasElement>(null);

  const [activeVisual, setActiveVisual] = useState<VisualType>('overview');
  const [positions, setPositions] = useState<Position[]>([]);
  const [events, setEvents] = useState<Event[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<number | null>(null);
  const [selectedPlayers, setSelectedPlayers] = useState<number[]>([]); // For multi-select in overview
  const [selectedMatch, setSelectedMatch] = useState<number | null>(null);
  const [selectedTeam, setSelectedTeam] = useState<string>(''); // For overview team filter
  const [selectedOverviewMatch, setSelectedOverviewMatch] = useState<number | null>(null); // For overview match filter
  const [loading, setLoading] = useState(true);
  const [showPlayerDropdown, setShowPlayerDropdown] = useState(false);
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

  // For players, default to their own data
  useEffect(() => {
    if (isPlayer && user?.player_id && !selectedPlayer) {
      setSelectedPlayer(user.player_id);
    }
  }, [isPlayer, user?.player_id, selectedPlayer]);

  // Can select players if coach or admin
  const canSelectPlayer = isCoach || isAdmin;

  // Get unique teams from matches
  const availableTeams = [...new Set(matches.map(m => m.team))];

  // Filter matches by selected team for overview
  const filteredMatchesForOverview = selectedTeam
    ? matches.filter(m => m.team === selectedTeam)
    : matches;

  useEffect(() => {
    fetchData();
  }, []);

  async function fetchData() {
    try {
      const [posData, playersData, matchesData, eventsRes] = await Promise.all([
        positionsAPI.getAll(),
        playersAPI.getAll(),
        matchesAPI.getAll(),
        fetch(`${API_BASE}/api/events`, { headers: getAuthHeaders() }),
      ]);
      setPositions(posData);
      setPlayers(playersData);
      setMatches(matchesData);
      const eventsData = await eventsRes.json();
      setEvents(Array.isArray(eventsData) ? eventsData : []);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }

  const drawField = useCallback((ctx: CanvasRenderingContext2D, width: number, height: number) => {
    // Pitch dimensions (based on standard 105m x 68m, scaled)
    const padding = 20;
    const pitchWidth = width - padding * 2;
    const pitchHeight = height - padding * 2;
    const pitchX = padding;
    const pitchY = padding;

    // Draw grass background with gradient for realistic look
    const grassGradient = ctx.createLinearGradient(0, 0, 0, height);
    grassGradient.addColorStop(0, '#3d8c40');
    grassGradient.addColorStop(0.5, '#4a9f4d');
    grassGradient.addColorStop(1, '#3d8c40');
    ctx.fillStyle = grassGradient;
    ctx.fillRect(0, 0, width, height);

    // Draw grass stripes for professional look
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

    // Center circle (scaled to ~9.15m radius on standard pitch)
    const centerCircleRadius = pitchHeight * 0.134;
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, centerCircleRadius, 0, Math.PI * 2);
    ctx.stroke();

    // Center spot
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 4, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    ctx.fill();

    // Penalty areas (16.5m from goal line, 40.3m wide)
    const penaltyAreaWidth = pitchWidth * 0.157;  // ~16.5m
    const penaltyAreaHeight = pitchHeight * 0.593; // ~40.3m

    // Left penalty area
    ctx.strokeRect(
      pitchX,
      (height - penaltyAreaHeight) / 2,
      penaltyAreaWidth,
      penaltyAreaHeight
    );

    // Right penalty area
    ctx.strokeRect(
      pitchX + pitchWidth - penaltyAreaWidth,
      (height - penaltyAreaHeight) / 2,
      penaltyAreaWidth,
      penaltyAreaHeight
    );

    // Goal areas (5.5m from goal line, 18.3m wide)
    const goalAreaWidth = pitchWidth * 0.052;   // ~5.5m
    const goalAreaHeight = pitchHeight * 0.269; // ~18.3m

    // Left goal area
    ctx.strokeRect(
      pitchX,
      (height - goalAreaHeight) / 2,
      goalAreaWidth,
      goalAreaHeight
    );

    // Right goal area
    ctx.strokeRect(
      pitchX + pitchWidth - goalAreaWidth,
      (height - goalAreaHeight) / 2,
      goalAreaWidth,
      goalAreaHeight
    );

    // Penalty spots (11m from goal line)
    const penaltySpotDistance = pitchWidth * 0.105; // ~11m

    // Left penalty spot
    ctx.beginPath();
    ctx.arc(pitchX + penaltySpotDistance, height / 2, 3, 0, Math.PI * 2);
    ctx.fill();

    // Right penalty spot
    ctx.beginPath();
    ctx.arc(pitchX + pitchWidth - penaltySpotDistance, height / 2, 3, 0, Math.PI * 2);
    ctx.fill();

    // Penalty arcs (arc outside penalty area, 9.15m from penalty spot)
    const penaltyArcRadius = centerCircleRadius;

    // Calculate where the arc intersects the penalty area edge
    const distFromSpotToPenaltyEdge = penaltyAreaWidth - penaltySpotDistance;

    // Left penalty arc (only the part outside the penalty area)
    if (penaltyArcRadius > distFromSpotToPenaltyEdge) {
      ctx.beginPath();
      const arcAngle = Math.acos(distFromSpotToPenaltyEdge / penaltyArcRadius);
      ctx.arc(
        pitchX + penaltySpotDistance,
        height / 2,
        penaltyArcRadius,
        -arcAngle,
        arcAngle
      );
      ctx.stroke();
    }

    // Right penalty arc (only the part outside the penalty area)
    if (penaltyArcRadius > distFromSpotToPenaltyEdge) {
      ctx.beginPath();
      const arcAngle = Math.acos(distFromSpotToPenaltyEdge / penaltyArcRadius);
      ctx.arc(
        pitchX + pitchWidth - penaltySpotDistance,
        height / 2,
        penaltyArcRadius,
        Math.PI - arcAngle,
        Math.PI + arcAngle
      );
      ctx.stroke();
    }

    // Corner arcs (1m radius)
    const cornerRadius = pitchWidth * 0.01;

    // Top-left corner
    ctx.beginPath();
    ctx.arc(pitchX, pitchY, cornerRadius, 0, Math.PI / 2);
    ctx.stroke();

    // Top-right corner
    ctx.beginPath();
    ctx.arc(pitchX + pitchWidth, pitchY, cornerRadius, Math.PI / 2, Math.PI);
    ctx.stroke();

    // Bottom-left corner
    ctx.beginPath();
    ctx.arc(pitchX, pitchY + pitchHeight, cornerRadius, -Math.PI / 2, 0);
    ctx.stroke();

    // Bottom-right corner
    ctx.beginPath();
    ctx.arc(pitchX + pitchWidth, pitchY + pitchHeight, cornerRadius, Math.PI, 3 * Math.PI / 2);
    ctx.stroke();

    // Goals (drawn as rectangles behind the goal line)
    const goalWidth = pitchHeight * 0.108; // ~7.32m
    const goalDepth = pitchWidth * 0.02;   // Goal depth

    ctx.fillStyle = 'rgba(255, 255, 255, 0.15)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 3;

    // Left goal
    ctx.fillRect(pitchX - goalDepth, (height - goalWidth) / 2, goalDepth, goalWidth);
    ctx.strokeRect(pitchX - goalDepth, (height - goalWidth) / 2, goalDepth, goalWidth);

    // Right goal
    ctx.fillRect(pitchX + pitchWidth, (height - goalWidth) / 2, goalDepth, goalWidth);
    ctx.strokeRect(pitchX + pitchWidth, (height - goalWidth) / 2, goalDepth, goalWidth);

    // Reset line width for other drawings
    ctx.lineWidth = 2;
  }, []);

  const drawHeatMap = useCallback((canvas: HTMLCanvasElement | null, playerIds?: number[], overrideMatchId?: number | null) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    drawField(ctx, width, height);

    let filteredPositions = positions;

    // Filter by player(s)
    const playersToFilter = playerIds && playerIds.length > 0 ? playerIds : (selectedPlayer ? [selectedPlayer] : []);
    if (playersToFilter.length > 0) {
      filteredPositions = positions.filter(p => playersToFilter.includes(p.player_id));
    }
    // Use override match ID if provided, otherwise use selectedMatch
    const matchToFilter = overrideMatchId !== undefined ? overrideMatchId : selectedMatch;
    if (matchToFilter) {
      filteredPositions = filteredPositions.filter(p => p.match_id === matchToFilter);
    }

    if (filteredPositions.length === 0) return;

    const gridSize = 20;
    const cols = Math.ceil(width / gridSize);
    const rows = Math.ceil(height / gridSize);
    const density: number[][] = Array(rows).fill(null).map(() => Array(cols).fill(0));

    filteredPositions.forEach(pos => {
      const x = (pos.x / 100) * (width - 40) + 20;
      const y = (pos.y / 100) * (height - 40) + 20;
      const col = Math.floor(x / gridSize);
      const row = Math.floor(y / gridSize);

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
    density.forEach(row => row.forEach(val => {
      if (val > maxDensity) maxDensity = val;
    }));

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
  }, [positions, selectedPlayer, selectedMatch, drawField]);

  const drawShotsMap = useCallback((canvas: HTMLCanvasElement | null, playerIds?: number[], overrideMatchId?: number | null) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    drawField(ctx, width, height);

    let shots = events.filter(e => e.event_type === 'Shot' || e.event_type === 'Goal');

    // Filter by match - use override if provided
    const matchToFilter = overrideMatchId !== undefined ? overrideMatchId : selectedMatch;
    if (matchToFilter) {
      shots = shots.filter(s => s.match_id === matchToFilter);
    }

    // Filter by selected player(s)
    const playersToFilter = playerIds && playerIds.length > 0 ? playerIds : (selectedPlayer ? [selectedPlayer] : []);
    if (playersToFilter.length > 0) {
      const playerNames = playersToFilter.map(id => players.find(p => p.id === id)?.name).filter(Boolean);
      if (playerNames.length > 0) {
        shots = shots.filter(s => playerNames.includes(s.player));
      }
    }

    shots.forEach(shot => {
      const x = (shot.x / 100) * (width - 40) + 20;
      const y = (shot.y / 100) * (height - 40) + 20;

      ctx.beginPath();
      ctx.arc(x, y, shot.event_type === 'Goal' ? 12 : 8, 0, Math.PI * 2);

      if (shot.event_type === 'Goal') {
        ctx.fillStyle = '#22c55e';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.7)';
        ctx.fill();
      }
    });
  }, [events, selectedPlayer, selectedMatch, players, drawField]);

  const drawPassingMap = useCallback((canvas: HTMLCanvasElement | null, playerIds?: number[], overrideMatchId?: number | null) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    drawField(ctx, width, height);

    let passes = events.filter(e => e.event_type === 'Pass' && e.x2 !== null);

    // Filter by match - use override if provided
    const matchToFilter = overrideMatchId !== undefined ? overrideMatchId : selectedMatch;
    if (matchToFilter) {
      passes = passes.filter(p => p.match_id === matchToFilter);
    }

    // Filter by selected player(s)
    const playersToFilter = playerIds && playerIds.length > 0 ? playerIds : (selectedPlayer ? [selectedPlayer] : []);
    if (playersToFilter.length > 0) {
      const playerNames = playersToFilter.map(id => players.find(p => p.id === id)?.name).filter(Boolean);
      if (playerNames.length > 0) {
        passes = passes.filter(p => playerNames.includes(p.player));
      }
    }

    passes.forEach(pass => {
      const x1 = (pass.x / 100) * (width - 40) + 20;
      const y1 = (pass.y / 100) * (height - 40) + 20;
      const x2 = ((pass.x2 || 0) / 100) * (width - 40) + 20;
      const y2 = ((pass.y2 || 0) / 100) * (height - 40) + 20;

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = 'rgba(59, 130, 246, 0.6)';
      ctx.lineWidth = 2;
      ctx.stroke();

      const angle = Math.atan2(y2 - y1, x2 - x1);
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - 10 * Math.cos(angle - Math.PI / 6), y2 - 10 * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(x2 - 10 * Math.cos(angle + Math.PI / 6), y2 - 10 * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fillStyle = 'rgba(59, 130, 246, 0.8)';
      ctx.fill();

      ctx.beginPath();
      ctx.arc(x1, y1, 4, 0, Math.PI * 2);
      ctx.fillStyle = '#3b82f6';
      ctx.fill();
    });
  }, [events, selectedPlayer, selectedMatch, players, drawField]);

  const drawDistribution = useCallback((canvas: HTMLCanvasElement | null, playerIds?: number[], overrideMatchId?: number | null) => {
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    drawField(ctx, width, height);

    const zones = [
      { name: 'Def Left', x: 0, y: 0, w: 33, h: 50 },
      { name: 'Def Right', x: 0, y: 50, w: 33, h: 50 },
      { name: 'Mid Left', x: 33, y: 0, w: 34, h: 50 },
      { name: 'Mid Right', x: 33, y: 50, w: 34, h: 50 },
      { name: 'Att Left', x: 67, y: 0, w: 33, h: 50 },
      { name: 'Att Right', x: 67, y: 50, w: 33, h: 50 },
    ];

    let passes = events.filter(e => e.event_type === 'Pass');

    // Filter by match - use override if provided
    const matchToFilter = overrideMatchId !== undefined ? overrideMatchId : selectedMatch;
    if (matchToFilter) {
      passes = passes.filter(p => p.match_id === matchToFilter);
    }

    // Filter by selected player(s)
    const playersToFilter = playerIds && playerIds.length > 0 ? playerIds : (selectedPlayer ? [selectedPlayer] : []);
    if (playersToFilter.length > 0) {
      const playerNames = playersToFilter.map(id => players.find(p => p.id === id)?.name).filter(Boolean);
      if (playerNames.length > 0) {
        passes = passes.filter(p => playerNames.includes(p.player));
      }
    }
    const zoneCounts: Record<string, number> = {};

    passes.forEach(pass => {
      zones.forEach(zone => {
        if (pass.x >= zone.x && pass.x < zone.x + zone.w &&
            pass.y >= zone.y && pass.y < zone.y + zone.h) {
          zoneCounts[zone.name] = (zoneCounts[zone.name] || 0) + 1;
        }
      });
    });

    const maxCount = Math.max(...Object.values(zoneCounts), 1);

    zones.forEach(zone => {
      const count = zoneCounts[zone.name] || 0;
      const intensity = count / maxCount;

      const x = (zone.x / 100) * (width - 40) + 20;
      const y = (zone.y / 100) * (height - 40) + 20;
      const w = (zone.w / 100) * (width - 40);
      const h = (zone.h / 100) * (height - 40);

      ctx.fillStyle = `rgba(59, 130, 246, ${intensity * 0.5})`;
      ctx.fillRect(x, y, w, h);

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.3)';
      ctx.strokeRect(x, y, w, h);

      ctx.fillStyle = '#fff';
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${count}`, x + w / 2, y + h / 2);
      ctx.font = '10px sans-serif';
      ctx.fillText(zone.name, x + w / 2, y + h / 2 + 14);
    });

    ctx.textAlign = 'left';
  }, [events, selectedPlayer, selectedMatch, players, drawField]);

  // Draw all overview maps - use overview-specific filters
  useEffect(() => {
    if (!loading && activeVisual === 'overview') {
      // Temporarily set selectedMatch for overview drawing
      const prevMatch = selectedMatch;
      // The drawing functions use selectedMatch internally, so we need to work around this
      // by passing the match filter through the playerIds parameter or updating the functions
      drawHeatMap(heatmapCanvasRef.current, selectedPlayers, selectedOverviewMatch);
      drawShotsMap(shotsCanvasRef.current, selectedPlayers, selectedOverviewMatch);
      drawPassingMap(passingCanvasRef.current, selectedPlayers, selectedOverviewMatch);
      drawDistribution(distributionCanvasRef.current, selectedPlayers, selectedOverviewMatch);
    }
  }, [loading, activeVisual, positions, events, selectedPlayers, selectedOverviewMatch, drawHeatMap, drawShotsMap, drawPassingMap, drawDistribution]);

  // Draw detail view
  useEffect(() => {
    if (!loading && activeVisual !== 'overview') {
      switch (activeVisual) {
        case 'heatmap':
          drawHeatMap(detailCanvasRef.current);
          break;
        case 'shots':
          drawShotsMap(detailCanvasRef.current);
          break;
        case 'passing':
          drawPassingMap(detailCanvasRef.current);
          break;
        case 'distribution':
          drawDistribution(detailCanvasRef.current);
          break;
      }
    }
  }, [loading, activeVisual, positions, events, selectedPlayer, selectedMatch, drawHeatMap, drawShotsMap, drawPassingMap, drawDistribution]);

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
          <h1 className="text-3xl font-bold text-blaze-text">Visuals</h1>
          <p className="text-blaze-text-secondary">Match visualizations and analysis</p>
        </div>
      </div>

      {/* Visual Type Tabs */}
      <div className="flex flex-wrap gap-2 mb-6">
        <VisualTab
          active={activeVisual === 'overview'}
          onClick={() => setActiveVisual('overview')}
          icon={Grid}
          label="Overview"
        />
        <VisualTab
          active={activeVisual === 'heatmap'}
          onClick={() => setActiveVisual('heatmap')}
          icon={Map}
          label="Heat Map"
        />
        <VisualTab
          active={activeVisual === 'shots'}
          onClick={() => setActiveVisual('shots')}
          icon={Target}
          label="Shots Map"
        />
        <VisualTab
          active={activeVisual === 'passing'}
          onClick={() => setActiveVisual('passing')}
          icon={GitBranch}
          label="Passing Map"
        />
        <VisualTab
          active={activeVisual === 'distribution'}
          onClick={() => setActiveVisual('distribution')}
          icon={PieChart}
          label="Pass Distribution"
        />
      </div>

      {/* Overview - All Maps Grid */}
      {activeVisual === 'overview' && (
        <>
          {/* Team and Match Filter for Overview */}
          <div className="bg-blaze-surface rounded-xl shadow-sm p-4 mb-6">
            <div className="flex flex-wrap items-center gap-4">
              {/* Team Filter */}
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Team</label>
                <select
                  value={selectedTeam}
                  onChange={(e) => {
                    setSelectedTeam(e.target.value);
                    setSelectedOverviewMatch(null); // Reset match when team changes
                  }}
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
                  value={selectedOverviewMatch || ''}
                  onChange={(e) => setSelectedOverviewMatch(e.target.value ? Number(e.target.value) : null)}
                  className="px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text min-w-[200px]"
                >
                  <option value="">All Matches</option>
                  {filteredMatchesForOverview.map((m) => (
                    <option key={m.id} value={m.id}>
                      vs {m.opponent} ({new Date(m.date).toLocaleDateString()})
                    </option>
                  ))}
                </select>
              </div>

              {/* Player Filter - only for coach/admin */}
              {canSelectPlayer && (
                <>
                  <div className="relative" ref={playerDropdownRef}>
                    <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Players</label>
                    <button
                      onClick={() => setShowPlayerDropdown(!showPlayerDropdown)}
                      className="flex items-center gap-2 px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text min-w-[200px]"
                    >
                      <Plus className="w-4 h-4" />
                      {selectedPlayers.length === 0 ? 'Select Players' : `${selectedPlayers.length} player${selectedPlayers.length > 1 ? 's' : ''} selected`}
                    </button>
                    {showPlayerDropdown && (
                      <div className="absolute z-10 mt-1 w-64 bg-blaze-surface border border-blaze-border rounded-lg shadow-lg max-h-64 overflow-y-auto">
                        <div className="p-2 border-b border-blaze-border">
                          <button
                            onClick={() => setSelectedPlayers([])}
                            className="text-xs text-blaze-blue hover:underline"
                          >
                            Clear all
                          </button>
                        </div>
                        {players.map((p) => (
                          <button
                            key={p.id}
                            onClick={() => {
                              if (selectedPlayers.includes(p.id)) {
                                setSelectedPlayers(selectedPlayers.filter(id => id !== p.id));
                              } else {
                                setSelectedPlayers([...selectedPlayers, p.id]);
                              }
                            }}
                            className="w-full flex items-center gap-2 px-3 py-2 hover:bg-blaze-surface-light text-left text-sm text-blaze-text"
                          >
                            <div className={`w-4 h-4 rounded border flex items-center justify-center ${
                              selectedPlayers.includes(p.id)
                                ? 'bg-blaze-blue border-blaze-blue'
                                : 'border-blaze-border'
                            }`}>
                              {selectedPlayers.includes(p.id) && <Check className="w-3 h-3 text-white" />}
                            </div>
                            {p.name}
                            {p.position && <span className="text-xs text-blaze-text-muted ml-auto">{p.position}</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {/* Selected players tags */}
                  {selectedPlayers.length > 0 && (
                    <div className="flex flex-wrap items-center gap-2">
                      {selectedPlayers.map(id => {
                        const player = players.find(p => p.id === id);
                        return player ? (
                          <span key={id} className="inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs bg-blaze-blue/20 text-blaze-blue">
                            {player.name}
                            <button
                              onClick={() => setSelectedPlayers(selectedPlayers.filter(pid => pid !== id))}
                              className="hover:text-blaze-text"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        ) : null;
                      })}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <MapCard
            title="Heat Map"
            icon={Map}
            onClick={() => setActiveVisual('heatmap')}
            legend={
              <div className="flex items-center space-x-3 text-xs text-blaze-text-secondary">
                <span className="flex items-center">
                  <span className="w-3 h-3 bg-yellow-400 rounded mr-1"></span>
                  Low
                </span>
                <span className="flex items-center">
                  <span className="w-3 h-3 bg-red-500 rounded mr-1"></span>
                  High
                </span>
              </div>
            }
          >
            <canvas
              ref={heatmapCanvasRef}
              width={400}
              height={260}
              className="rounded-lg w-full"
            />
          </MapCard>

          <MapCard
            title="Shots Map"
            icon={Target}
            onClick={() => setActiveVisual('shots')}
            legend={
              <div className="flex items-center space-x-3 text-xs text-blaze-text-secondary">
                <span className="flex items-center">
                  <span className="w-3 h-3 bg-blaze-green/100 rounded-full mr-1"></span>
                  Goal
                </span>
                <span className="flex items-center">
                  <span className="w-3 h-3 bg-red-400 rounded-full mr-1"></span>
                  Shot
                </span>
              </div>
            }
          >
            <canvas
              ref={shotsCanvasRef}
              width={400}
              height={260}
              className="rounded-lg w-full"
            />
          </MapCard>

          <MapCard
            title="Passing Map"
            icon={GitBranch}
            onClick={() => setActiveVisual('passing')}
            legend={
              <div className="text-xs text-blaze-text-secondary">
                Arrows show pass direction
              </div>
            }
          >
            <canvas
              ref={passingCanvasRef}
              width={400}
              height={260}
              className="rounded-lg w-full"
            />
          </MapCard>

          <MapCard
            title="Pass Distribution"
            icon={PieChart}
            onClick={() => setActiveVisual('distribution')}
            legend={
              <div className="text-xs text-blaze-text-secondary">
                Numbers show pass count per zone
              </div>
            }
          >
            <canvas
              ref={distributionCanvasRef}
              width={400}
              height={260}
              className="rounded-lg w-full"
            />
          </MapCard>
        </div>
        </>
      )}

      {/* Detail View */}
      {activeVisual !== 'overview' && (
        <>
          {/* Filters for all visualizations */}
          <div className="bg-blaze-surface rounded-xl shadow-sm p-4 mb-6">
            <div className="flex flex-wrap items-center gap-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Player</label>
                <select
                  value={selectedPlayer || ''}
                  onChange={(e) => setSelectedPlayer(e.target.value ? Number(e.target.value) : null)}
                  className="px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text"
                  disabled={!canSelectPlayer && isPlayer}
                >
                  {canSelectPlayer && <option value="">All Players</option>}
                  {players.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
                {!canSelectPlayer && isPlayer && (
                  <p className="text-xs text-blaze-text-secondary mt-1">Showing your data</p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Match</label>
                <select
                  value={selectedMatch || ''}
                  onChange={(e) => setSelectedMatch(e.target.value ? Number(e.target.value) : null)}
                  className="px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface-light text-blaze-text"
                >
                  <option value="">All Matches</option>
                  {matches.map((m) => (
                    <option key={m.id} value={m.id}>
                      vs {m.opponent} ({new Date(m.date).toLocaleDateString()})
                    </option>
                  ))}
                </select>
              </div>
              {(selectedPlayer || selectedMatch) && (
                <div className="ml-auto flex items-center gap-2">
                  {selectedPlayer && (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm bg-blaze-green/20 text-blaze-green">
                      {players.find(p => p.id === selectedPlayer)?.name}
                      <button onClick={() => setSelectedPlayer(null)} className="hover:text-blaze-text">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                  {selectedMatch && (
                    <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-sm bg-blaze-blue/20 text-blaze-blue">
                      vs {matches.find(m => m.id === selectedMatch)?.opponent}
                      <button onClick={() => setSelectedMatch(null)} className="hover:text-blaze-text">
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* Large Canvas */}
          <div className="bg-blaze-surface rounded-xl shadow-sm p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold text-blaze-text">
                {activeVisual === 'heatmap' && 'Heat Map'}
                {activeVisual === 'shots' && 'Shots Map'}
                {activeVisual === 'passing' && 'Passing Map'}
                {activeVisual === 'distribution' && 'Pass Distribution'}
              </h2>
              <button
                onClick={() => setActiveVisual('overview')}
                className="flex items-center text-sm text-blaze-text-secondary hover:text-blaze-text-secondary"
              >
                <X className="w-4 h-4 mr-1" />
                Back to Overview
              </button>
            </div>
            <div className="flex justify-center">
              <canvas
                ref={detailCanvasRef}
                width={800}
                height={520}
                className="rounded-lg"
                style={{ maxWidth: '100%', height: 'auto' }}
              />
            </div>

            {/* Legend */}
            <div className="mt-4 flex justify-center">
              {activeVisual === 'heatmap' && (
                <div className="flex items-center space-x-4 text-sm text-blaze-text-secondary">
                  <span className="flex items-center">
                    <span className="w-4 h-4 bg-yellow-400 rounded mr-2"></span>
                    Low activity
                  </span>
                  <span className="flex items-center">
                    <span className="w-4 h-4 bg-red-500 rounded mr-2"></span>
                    High activity
                  </span>
                </div>
              )}
              {activeVisual === 'shots' && (
                <div className="flex items-center space-x-4 text-sm text-blaze-text-secondary">
                  <span className="flex items-center">
                    <span className="w-4 h-4 bg-blaze-green/100 rounded-full mr-2"></span>
                    Goal
                  </span>
                  <span className="flex items-center">
                    <span className="w-4 h-4 bg-red-400 rounded-full mr-2"></span>
                    Shot (missed/saved)
                  </span>
                </div>
              )}
              {activeVisual === 'passing' && (
                <div className="text-sm text-blaze-text-secondary">
                  Arrows show pass direction from start to end point
                </div>
              )}
              {activeVisual === 'distribution' && (
                <div className="text-sm text-blaze-text-secondary">
                  Numbers show pass count in each zone. Darker = more passes
                </div>
              )}
            </div>
          </div>
        </>
      )}

      {/* Stats Summary */}
      <div className="mt-6 grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="bg-blaze-surface rounded-xl shadow-sm p-4 text-center">
          <p className="text-2xl font-bold text-blaze-text">{positions.length}</p>
          <p className="text-sm text-blaze-text-secondary">Position Points</p>
        </div>
        <div className="bg-blaze-surface rounded-xl shadow-sm p-4 text-center">
          <p className="text-2xl font-bold text-blaze-green">
            {events.filter(e => e.event_type === 'Goal').length}
          </p>
          <p className="text-sm text-blaze-text-secondary">Goals</p>
        </div>
        <div className="bg-blaze-surface rounded-xl shadow-sm p-4 text-center">
          <p className="text-2xl font-bold text-red-600">
            {events.filter(e => e.event_type === 'Shot').length}
          </p>
          <p className="text-sm text-blaze-text-secondary">Shots</p>
        </div>
        <div className="bg-blaze-surface rounded-xl shadow-sm p-4 text-center">
          <p className="text-2xl font-bold text-blue-600">
            {events.filter(e => e.event_type === 'Pass').length}
          </p>
          <p className="text-sm text-blaze-text-secondary">Passes Tagged</p>
        </div>
      </div>
    </div>
  );
}

function VisualTab({ active, onClick, icon: Icon, label }: {
  active: boolean;
  onClick: () => void;
  icon: React.ElementType;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center px-4 py-2 rounded-lg font-medium transition-colors ${
        active
          ? 'bg-blaze-blue text-white'
          : 'bg-blaze-surface text-blaze-text-secondary hover:bg-blaze-surface-light shadow-sm'
      }`}
    >
      <Icon className="w-4 h-4 mr-2" />
      {label}
    </button>
  );
}

function MapCard({ title, icon: Icon, onClick, legend, children }: {
  title: string;
  icon: React.ElementType;
  onClick: () => void;
  legend: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      onClick={onClick}
      className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden cursor-pointer hover:shadow-md transition-shadow"
    >
      <div className="p-4 border-b flex justify-between items-center">
        <div className="flex items-center">
          <Icon className="w-5 h-5 text-blaze-green mr-2" />
          <h3 className="font-semibold text-blaze-text">{title}</h3>
        </div>
        {legend}
      </div>
      <div className="p-4">
        {children}
      </div>
      <div className="px-4 py-2 bg-blaze-surface-light text-center">
        <span className="text-sm text-blaze-green font-medium">Click for details</span>
      </div>
    </div>
  );
}
