import { useEffect, useState, useRef, useCallback } from 'react';
import { positionsAPI, playersAPI, matchesAPI } from '@/lib/api';
import type { Position, Player, Match } from '@/lib/api';

export default function HeatMapPage() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [positions, setPositions] = useState<Position[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<string | null>(null);
  const [selectedMatch, setSelectedMatch] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAddingPoints, setIsAddingPoints] = useState(false);

  useEffect(() => {
    fetchData();
  }, []);

  const drawField = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    // Draw grass
    ctx.fillStyle = '#2d5016';
    ctx.fillRect(0, 0, width, height);

    // Draw field lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 2;

    // Outer boundary
    ctx.strokeRect(20, 20, width - 40, height - 40);

    // Center line
    ctx.beginPath();
    ctx.moveTo(width / 2, 20);
    ctx.lineTo(width / 2, height - 20);
    ctx.stroke();

    // Center circle
    ctx.beginPath();
    ctx.arc(width / 2, height / 2, 60, 0, Math.PI * 2);
    ctx.stroke();

    // Penalty areas
    const penaltyWidth = 132;
    const penaltyHeight = 80;

    // Left penalty area
    ctx.strokeRect(20, (height - penaltyHeight) / 2, penaltyWidth, penaltyHeight);

    // Right penalty area
    ctx.strokeRect(width - 20 - penaltyWidth, (height - penaltyHeight) / 2, penaltyWidth, penaltyHeight);

    // Goal areas
    const goalWidth = 44;
    const goalHeight = 40;

    // Left goal area
    ctx.strokeRect(20, (height - goalHeight) / 2, goalWidth, goalHeight);

    // Right goal area
    ctx.strokeRect(width - 20 - goalWidth, (height - goalHeight) / 2, goalWidth, goalHeight);
  }, []);

  const drawHeatMap = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // First draw the field
    drawField();

    // Filter positions
    let filteredPositions = positions;
    if (selectedPlayer) {
      filteredPositions = positions.filter(p => p.playerId === selectedPlayer);
    }
    if (selectedMatch) {
      filteredPositions = filteredPositions.filter(p => p.matchId === selectedMatch);
    }

    if (filteredPositions.length === 0) return;

    // Draw heat map using gradient circles
    const width = canvas.width;
    const height = canvas.height;

    // Create density map
    const gridSize = 20;
    const cols = Math.ceil(width / gridSize);
    const rows = Math.ceil(height / gridSize);
    const density: number[][] = Array(rows).fill(null).map(() => Array(cols).fill(0));

    // Calculate density
    filteredPositions.forEach(pos => {
      const x = (pos.x / 100) * (width - 40) + 20;
      const y = (pos.y / 100) * (height - 40) + 20;
      const col = Math.floor(x / gridSize);
      const row = Math.floor(y / gridSize);

      // Add to surrounding cells with gaussian falloff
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

    // Find max density
    let maxDensity = 0;
    density.forEach(row => row.forEach(val => {
      if (val > maxDensity) maxDensity = val;
    }));

    // Draw density as colors
    if (maxDensity > 0) {
      for (let row = 0; row < rows; row++) {
        for (let col = 0; col < cols; col++) {
          const val = density[row][col] / maxDensity;
          if (val > 0.05) {
            const hue = (1 - val) * 60; // Red to yellow
            ctx.fillStyle = `hsla(${hue}, 100%, 50%, ${val * 0.6})`;
            ctx.fillRect(col * gridSize, row * gridSize, gridSize, gridSize);
          }
        }
      }
    }

    // Draw individual points
    filteredPositions.forEach(pos => {
      const x = (pos.x / 100) * (width - 40) + 20;
      const y = (pos.y / 100) * (height - 40) + 20;

      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
      ctx.fill();
    });
  }, [positions, selectedPlayer, selectedMatch, drawField]);

  async function fetchData() {
    try {
      const [posData, playersData, matchesData] = await Promise.all([
        positionsAPI.getAll(),
        playersAPI.getAll(),
        matchesAPI.getAll(),
      ]);
      setPositions(posData);
      setPlayers(playersData);
      setMatches(matchesData);
    } catch (error) {
      console.error('Failed to fetch data:', error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!loading) {
      drawHeatMap();
    }
  }, [loading, positions, selectedPlayer, selectedMatch, drawHeatMap]);

  async function handleCanvasClick(e: React.MouseEvent<HTMLCanvasElement>) {
    if (!isAddingPoints || !selectedPlayer || !selectedMatch) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;

    const canvasX = (e.clientX - rect.left) * scaleX;
    const canvasY = (e.clientY - rect.top) * scaleY;

    // Convert to percentage (accounting for field margins)
    const x = ((canvasX - 20) / (canvas.width - 40)) * 100;
    const y = ((canvasY - 20) / (canvas.height - 40)) * 100;

    // Clamp values
    const clampedX = Math.max(0, Math.min(100, x));
    const clampedY = Math.max(0, Math.min(100, y));

    try {
      const posData = {
        playerId: selectedPlayer,
        matchId: selectedMatch,
        x: clampedX,
        y: clampedY,
      };
      await positionsAPI.create(posData);
      setPositions([...positions, { ...posData, timestamp: null }]);
    } catch (error) {
      console.error('Failed to add position:', error);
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
    <div>
      <h1 className="text-3xl font-bold text-blaze-text mb-8">Heat Map</h1>

      {/* Controls */}
      <div className="bg-blaze-surface rounded-xl shadow-sm p-6 mb-6">
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div>
            <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Player</label>
            <select
              value={selectedPlayer || ''}
              onChange={(e) => setSelectedPlayer(e.target.value || null)}
              className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
            >
              <option value="">All Players</option>
              {players.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Match</label>
            <select
              value={selectedMatch || ''}
              onChange={(e) => setSelectedMatch(e.target.value || null)}
              className="w-full px-3 py-2 border border-blaze-border rounded-lg focus:ring-2 focus:ring-blaze-blue"
            >
              <option value="">All Matches</option>
              {matches.map((m) => (
                <option key={m.id} value={m.id}>
                  vs {m.opponent} ({new Date(m.date).toLocaleDateString()})
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              onClick={() => setIsAddingPoints(!isAddingPoints)}
              disabled={!selectedPlayer || !selectedMatch}
              className={`px-4 py-2 rounded-lg transition-colors ${
                isAddingPoints
                  ? 'bg-red-600 text-white hover:bg-red-700'
                  : 'bg-blaze-blue text-white hover:bg-blaze-blue-light'
              } disabled:bg-gray-300 disabled:cursor-not-allowed`}
            >
              {isAddingPoints ? 'Stop Adding' : 'Add Points'}
            </button>
          </div>
          <div className="flex items-end">
            <p className="text-sm text-blaze-text-secondary">
              {isAddingPoints
                ? 'Click on the field to add position points'
                : selectedPlayer && selectedMatch
                  ? 'Click "Add Points" to start adding'
                  : 'Select a player and match first'}
            </p>
          </div>
        </div>
      </div>

      {/* Field Canvas */}
      <div className="bg-blaze-surface rounded-xl shadow-sm p-6">
        <div className="flex justify-center">
          <canvas
            ref={canvasRef}
            width={800}
            height={520}
            onClick={handleCanvasClick}
            className={`rounded-lg ${isAddingPoints ? 'cursor-crosshair' : 'cursor-default'}`}
            style={{ maxWidth: '100%', height: 'auto' }}
          />
        </div>
        <div className="mt-4 flex justify-between text-sm text-blaze-text-secondary">
          <span>
            Total positions: {
              positions.filter(p =>
                (!selectedPlayer || p.playerId === selectedPlayer) &&
                (!selectedMatch || p.matchId === selectedMatch)
              ).length
            }
          </span>
          <div className="flex items-center space-x-4">
            <span className="flex items-center">
              <span className="w-4 h-4 bg-yellow-400 rounded mr-2"></span>
              Low activity
            </span>
            <span className="flex items-center">
              <span className="w-4 h-4 bg-red-500 rounded mr-2"></span>
              High activity
            </span>
          </div>
        </div>
      </div>

      {/* Instructions */}
      <div className="mt-6 bg-blaze-blue/10 border border-blaze-blue/30 rounded-xl p-6">
        <h3 className="font-semibold text-blaze-blue mb-2">How to use the Heat Map</h3>
        <ul className="text-sm text-blaze-blue space-y-1">
          <li>1. Select a player and match from the dropdowns</li>
          <li>2. Click &quot;Add Points&quot; to enable point placement mode</li>
          <li>3. Click anywhere on the field to record a position</li>
          <li>4. Add multiple points to build up the heat map</li>
          <li>5. Filter by player or match to see individual patterns</li>
        </ul>
      </div>
    </div>
  );
}
