import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Plus, X, MapPin, Users } from 'lucide-react';
import { playersAPI, matchesAPI, statsAPI, Player, Match, PlayerStats, PlayerStatsCreate } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

// Teams are derived dynamically from match data (see teamStatsData computation below)

// Position options
const POSITIONS = [
  { value: 'GK', label: 'Goalkeeper', category: 'Goalkeeper' },
  { value: 'CB', label: 'Center Back', category: 'Defender' },
  { value: 'LB', label: 'Left Back', category: 'Defender' },
  { value: 'RB', label: 'Right Back', category: 'Defender' },
  { value: 'LWB', label: 'Left Wing Back', category: 'Defender' },
  { value: 'RWB', label: 'Right Wing Back', category: 'Defender' },
  { value: 'CDM', label: 'Defensive Mid', category: 'Midfielder' },
  { value: 'CM', label: 'Central Mid', category: 'Midfielder' },
  { value: 'CAM', label: 'Attacking Mid', category: 'Midfielder' },
  { value: 'LM', label: 'Left Mid', category: 'Midfielder' },
  { value: 'RM', label: 'Right Mid', category: 'Midfielder' },
  { value: 'LW', label: 'Left Winger', category: 'Forward' },
  { value: 'RW', label: 'Right Winger', category: 'Forward' },
  { value: 'CF', label: 'Center Forward', category: 'Forward' },
  { value: 'ST', label: 'Striker', category: 'Forward' },
];

const POSITION_CATEGORIES = ['Goalkeeper', 'Defender', 'Midfielder', 'Forward'];

interface TeamStats {
  team: string;
  matches: number;
  minutes: number;
  goals: number;
  assists: number;
  shots: number;
  shotsOnTarget: number;
  xg: number;
  passesCompleted: number;
  passesAttempted: number;
  longPassesCompleted: number;
  longPassesAttempted: number;
  crossesCompleted: number;
  crossesAttempted: number;
  passesFinalThirdCompleted: number;
  passesFinalThirdAttempted: number;
  dribblesCompleted: number;
  dribblesAttempted: number;
  duelsWon: number;
  duelsTotal: number;
  interceptions: number;
  clearances: number;
  tackles: number;
  tacklesWon: number;
  fouls: number;
  foulsSuffered: number;
  distance: number;
  highSpeedDistance: number;
  yellowCards: number;
  redCards: number;
  matchStats: (PlayerStats & { match?: Match })[];
}

export default function PersonalStatsPage() {
  const { user, isAdmin, isCoach } = useAuth();
  const canSelectPlayers = isAdmin || isCoach;

  const [players, setPlayers] = useState<Player[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [allStats, setAllStats] = useState<PlayerStats[]>([]);
  const [selectedPlayer, setSelectedPlayer] = useState<number | null>(null);
  const [selectedTeamFilter, setSelectedTeamFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [showPlayerSelector, setShowPlayerSelector] = useState(false);
  const [expandedTeams, setExpandedTeams] = useState<Set<string>>(new Set());
  const [expandedMatches, setExpandedMatches] = useState<Set<number>>(new Set());
  const [showAddStats, setShowAddStats] = useState(false);
  const [selectedMatch, setSelectedMatch] = useState<number | null>(null);
  const [highlightedStatId, setHighlightedStatId] = useState<number | null>(null);
  const [selectedHalf, setSelectedHalf] = useState<number | null>(null); // null = full match, 1 = 1st half, 2 = 2nd half

  const [newStats, setNewStats] = useState<Partial<PlayerStatsCreate>>({
    position_played: '',
    minutes_played: 90,
    goals: 0,
    assists: 0,
    xg: 0,
    passes_completed: 0,
    passes_attempted: 0,
    long_passes_completed: 0,
    long_passes_attempted: 0,
    dribbles_completed: 0,
    dribbles_attempted: 0,
    duels_won: 0,
    duels_total: 0,
    interceptions: 0,
    clearances: 0,
    tackles: 0,
    fouls: 0,
    fouls_suffered: 0,
    distance_covered: 0,
    high_speed_distance: 0,
    yellow_cards: 0,
    red_cards: 0,
  });
  const [selectedPositions, setSelectedPositions] = useState<string[]>([]);

  useEffect(() => {
    async function fetchData() {
      try {
        const [playersData, matchesData, statsData] = await Promise.all([
          playersAPI.getAll(),
          matchesAPI.getAll(),
          statsAPI.getAll(),
        ]);
        setPlayers(playersData);
        setMatches(matchesData);
        setAllStats(statsData);
        // For players, default to their own player_id; for admin/coach, first player
        if (user?.player_id) {
          setSelectedPlayer(user.player_id);
        } else if (playersData.length > 0) {
          setSelectedPlayer(playersData[0].id);
        }
      } catch (error) {
        console.error('Failed to fetch data:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.player_id]);

  // Close dropdown when clicking outside
  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      const target = e.target as HTMLElement;
      if (showPlayerSelector && !target.closest('[data-player-selector]')) {
        setShowPlayerSelector(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showPlayerSelector]);

  // Get stats for selected player grouped by team
  const playerStats = allStats.filter(s => s.player_id === selectedPlayer);

  // Get stats for a match, considering half data
  const getMatchStats = (matchId: number, stats: PlayerStats[]) => {
    const matchStats = stats.filter(s => s.match_id === matchId);
    const fullMatchStats = matchStats.find(s => s.half === null || s.half === undefined);
    const firstHalf = matchStats.find(s => s.half === 1);
    const secondHalf = matchStats.find(s => s.half === 2);
    return { fullMatchStats, firstHalf, secondHalf, hasHalfData: !!(firstHalf || secondHalf) };
  };

  // Derive teams dynamically from match data
  const dynamicTeams = Array.from(new Set(matches.map(m => m.team).filter(Boolean)));

  const teamStatsData: TeamStats[] = dynamicTeams.map(team => {
    const teamMatches = matches.filter(m => m.team === team);
    const teamMatchIds = new Set(teamMatches.map(m => m.id));
    const allTeamStats = playerStats.filter(s => teamMatchIds.has(s.match_id));

    // Show full match stats only (half === null or undefined)
    const stats = allTeamStats.filter(s => s.half === null || s.half === undefined);

    return {
      team,
      matches: stats.length,
      minutes: stats.reduce((sum, s) => sum + s.minutes_played, 0),
      goals: stats.reduce((sum, s) => sum + s.goals, 0),
      assists: stats.reduce((sum, s) => sum + s.assists, 0),
      shots: stats.reduce((sum, s) => sum + (s.shots || 0), 0),
      shotsOnTarget: stats.reduce((sum, s) => sum + (s.shots_on_target || 0), 0),
      xg: stats.reduce((sum, s) => sum + (s.xg || 0), 0),
      passesCompleted: stats.reduce((sum, s) => sum + s.passes_completed, 0),
      passesAttempted: stats.reduce((sum, s) => sum + s.passes_attempted, 0),
      longPassesCompleted: stats.reduce((sum, s) => sum + (s.long_passes_completed || 0), 0),
      longPassesAttempted: stats.reduce((sum, s) => sum + (s.long_passes_attempted || 0), 0),
      crossesCompleted: stats.reduce((sum, s) => sum + (s.crosses_completed || 0), 0),
      crossesAttempted: stats.reduce((sum, s) => sum + (s.crosses_attempted || 0), 0),
      passesFinalThirdCompleted: stats.reduce((sum, s) => sum + (s.passes_final_third_completed || 0), 0),
      passesFinalThirdAttempted: stats.reduce((sum, s) => sum + (s.passes_final_third_attempted || 0), 0),
      dribblesCompleted: stats.reduce((sum, s) => sum + (s.dribbles_completed || 0), 0),
      dribblesAttempted: stats.reduce((sum, s) => sum + (s.dribbles_attempted || 0), 0),
      duelsWon: stats.reduce((sum, s) => sum + (s.duels_won || 0), 0),
      duelsTotal: stats.reduce((sum, s) => sum + (s.duels_total || 0), 0),
      interceptions: stats.reduce((sum, s) => sum + (s.interceptions || 0), 0),
      clearances: stats.reduce((sum, s) => sum + (s.clearances || 0), 0),
      tackles: stats.reduce((sum, s) => sum + s.tackles, 0),
      tacklesWon: stats.reduce((sum, s) => sum + (s.tackles_won || 0), 0),
      fouls: stats.reduce((sum, s) => sum + (s.fouls || 0), 0),
      foulsSuffered: stats.reduce((sum, s) => sum + (s.fouls_suffered || 0), 0),
      distance: stats.reduce((sum, s) => sum + s.distance_covered, 0),
      highSpeedDistance: stats.reduce((sum, s) => sum + (s.high_speed_distance || 0), 0),
      yellowCards: stats.reduce((sum, s) => sum + (s.yellow_cards || 0), 0),
      redCards: stats.reduce((sum, s) => sum + (s.red_cards || 0), 0),
      matchStats: stats.map(s => ({
        ...s,
        match: matches.find(m => m.id === s.match_id),
      })),
    };
  });

  // Calculate totals
  const totals: TeamStats = {
    team: 'Total',
    matches: teamStatsData.reduce((sum, t) => sum + t.matches, 0),
    minutes: teamStatsData.reduce((sum, t) => sum + t.minutes, 0),
    goals: teamStatsData.reduce((sum, t) => sum + t.goals, 0),
    assists: teamStatsData.reduce((sum, t) => sum + t.assists, 0),
    shots: teamStatsData.reduce((sum, t) => sum + t.shots, 0),
    shotsOnTarget: teamStatsData.reduce((sum, t) => sum + t.shotsOnTarget, 0),
    xg: teamStatsData.reduce((sum, t) => sum + t.xg, 0),
    passesCompleted: teamStatsData.reduce((sum, t) => sum + t.passesCompleted, 0),
    passesAttempted: teamStatsData.reduce((sum, t) => sum + t.passesAttempted, 0),
    longPassesCompleted: teamStatsData.reduce((sum, t) => sum + t.longPassesCompleted, 0),
    longPassesAttempted: teamStatsData.reduce((sum, t) => sum + t.longPassesAttempted, 0),
    crossesCompleted: teamStatsData.reduce((sum, t) => sum + t.crossesCompleted, 0),
    crossesAttempted: teamStatsData.reduce((sum, t) => sum + t.crossesAttempted, 0),
    passesFinalThirdCompleted: teamStatsData.reduce((sum, t) => sum + t.passesFinalThirdCompleted, 0),
    passesFinalThirdAttempted: teamStatsData.reduce((sum, t) => sum + t.passesFinalThirdAttempted, 0),
    dribblesCompleted: teamStatsData.reduce((sum, t) => sum + t.dribblesCompleted, 0),
    dribblesAttempted: teamStatsData.reduce((sum, t) => sum + t.dribblesAttempted, 0),
    duelsWon: teamStatsData.reduce((sum, t) => sum + t.duelsWon, 0),
    duelsTotal: teamStatsData.reduce((sum, t) => sum + t.duelsTotal, 0),
    interceptions: teamStatsData.reduce((sum, t) => sum + t.interceptions, 0),
    clearances: teamStatsData.reduce((sum, t) => sum + t.clearances, 0),
    tackles: teamStatsData.reduce((sum, t) => sum + t.tackles, 0),
    tacklesWon: teamStatsData.reduce((sum, t) => sum + t.tacklesWon, 0),
    fouls: teamStatsData.reduce((sum, t) => sum + t.fouls, 0),
    foulsSuffered: teamStatsData.reduce((sum, t) => sum + t.foulsSuffered, 0),
    distance: teamStatsData.reduce((sum, t) => sum + t.distance, 0),
    highSpeedDistance: teamStatsData.reduce((sum, t) => sum + t.highSpeedDistance, 0),
    yellowCards: teamStatsData.reduce((sum, t) => sum + t.yellowCards, 0),
    redCards: teamStatsData.reduce((sum, t) => sum + t.redCards, 0),
    matchStats: [],
  };

  function toggleTeam(team: string) {
    const newExpanded = new Set(expandedTeams);
    if (newExpanded.has(team)) {
      newExpanded.delete(team);
    } else {
      newExpanded.add(team);
    }
    setExpandedTeams(newExpanded);
  }

  function toggleMatch(matchId: number) {
    const newExpanded = new Set(expandedMatches);
    if (newExpanded.has(matchId)) {
      newExpanded.delete(matchId);
    } else {
      newExpanded.add(matchId);
    }
    setExpandedMatches(newExpanded);
  }

  function formatPercent(completed: number, attempted: number): string {
    if (attempted === 0) return '-';
    return `${completed}/${Math.round((completed / attempted) * 100)}%`;
  }

  function formatMetersPerMin(distance: number, minutes: number): string {
    if (minutes === 0) return '-';
    return (distance / minutes).toFixed(1);
  }

  async function handleAddStats() {
    if (!selectedPlayer || !selectedMatch) return;
    try {
      await statsAPI.create({
        player_id: selectedPlayer,
        match_id: selectedMatch,
        half: selectedHalf,
        ...newStats,
        position_played: selectedPositions.length > 0 ? selectedPositions.join(',') : undefined,
      } as PlayerStatsCreate);
      const statsData = await statsAPI.getAll();
      setAllStats(statsData);
      setShowAddStats(false);
      resetNewStats();
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Failed to add stats';
      alert(msg);
    }
  }

  function resetNewStats() {
    setSelectedHalf(null);
    setSelectedPositions([]);
    setNewStats({
      position_played: '',
      minutes_played: 90, goals: 0, assists: 0, xg: 0,
      passes_completed: 0, passes_attempted: 0,
      long_passes_completed: 0, long_passes_attempted: 0,
      dribbles_completed: 0, dribbles_attempted: 0,
      duels_won: 0, duels_total: 0,
      interceptions: 0, clearances: 0, tackles: 0,
      fouls: 0, fouls_suffered: 0,
      distance_covered: 0, high_speed_distance: 0,
      yellow_cards: 0, red_cards: 0,
    });
  }

  function togglePosition(pos: string) {
    if (selectedPositions.includes(pos)) {
      setSelectedPositions(selectedPositions.filter(p => p !== pos));
    } else {
      setSelectedPositions([...selectedPositions, pos]);
    }
  }

  function getPositionLabel(value: string): string {
    const pos = POSITIONS.find(p => p.value === value);
    return pos ? `${pos.label} (${pos.value})` : value;
  }

  // Get available positions for the selected player (primary + alternatives)
  function getPlayerAvailablePositions(): typeof POSITIONS {
    if (!selectedPlayer) return POSITIONS;
    const player = players.find(p => p.id === selectedPlayer);
    if (!player) return POSITIONS;

    const availableCodes: string[] = [];
    if (player.position) {
      availableCodes.push(player.position);
    }
    if (player.alternative_positions) {
      const alts = player.alternative_positions.split(',').map(p => p.trim()).filter(p => p);
      availableCodes.push(...alts);
    }

    // If player has no positions set, show all positions
    if (availableCodes.length === 0) return POSITIONS;

    // Filter positions to only those available for this player
    return POSITIONS.filter(p => availableCodes.includes(p.value));
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blaze-blue"></div>
      </div>
    );
  }

  // Column definitions for the table
  const columns = [
    { key: 'team', label: 'Team', width: 'w-32' },
    { key: 'matches', label: 'MP', title: 'Matches Played' },
    { key: 'minutes', label: 'Min', title: 'Minutes Played' },
    { key: 'goals', label: 'G', title: 'Goals' },
    { key: 'xg', label: 'xG', title: 'Expected Goals' },
    { key: 'assists', label: 'A', title: 'Assists' },
    { key: 'shots', label: 'Sh', title: 'Shots' },
    { key: 'shotsOnTarget', label: 'SoT', title: 'Shots on Target' },
    { key: 'passes', label: 'Pass%', title: 'Passes / Success %' },
    { key: 'dribbles', label: 'Drb%', title: 'Dribbles / Success %' },
    { key: 'duels', label: 'Duel%', title: 'Duels Won / %' },
    { key: 'interceptions', label: 'Int', title: 'Interceptions' },
    { key: 'clearances', label: 'Clr', title: 'Clearances' },
    { key: 'tackles', label: 'Tkl%', title: 'Tackles Won / %' },
    { key: 'fouls', label: 'Fls', title: 'Fouls Committed' },
    { key: 'foulsSuffered', label: 'FlsS', title: 'Fouls Suffered' },
    { key: 'distance', label: 'Dist', title: 'Distance Covered (m)' },
    { key: 'highSpeed', label: 'HSR', title: 'High Speed Running (m)' },
    { key: 'mpm', label: 'M/M', title: 'Meters per Minute' },
    { key: 'yellow', label: 'YC', title: 'Yellow Cards' },
    { key: 'red', label: 'RC', title: 'Red Cards' },
  ];

  // Get selected player info
  const selectedPlayerData = players.find(p => p.id === selectedPlayer);

  // Derive available teams from players
  const playerTeams = Array.from(new Set(players.map(p => p.team).filter(Boolean))) as string[];

  // Filter players by selected team, then group by position for the selector
  const filteredPlayers = selectedTeamFilter
    ? players.filter(p => p.team === selectedTeamFilter)
    : players;

  const playersByPosition = filteredPlayers.reduce((acc, player) => {
    const pos = player.position || 'Unassigned';
    if (!acc[pos]) acc[pos] = [];
    acc[pos].push(player);
    return acc;
  }, {} as Record<string, Player[]>);

  return (
    <div className="max-w-full mx-auto px-4">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-blaze-text">Personal Stats</h1>
          <p className="text-blaze-text-secondary">Click on a match row to view detailed breakdown below</p>
        </div>
        <div className="flex items-center gap-4">
          {/* Team Filter */}
          {canSelectPlayers && (
            <select
              value={selectedTeamFilter}
              onChange={(e) => { setSelectedTeamFilter(e.target.value); setSelectedPlayer(null); }}
              className="px-3 py-2 border border-blaze-border rounded-lg bg-blaze-surface text-sm"
            >
              <option value="">All Teams</option>
              {playerTeams.map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          )}
          {/* Player Selector for Admin/Coach */}
          {canSelectPlayers && (
            <div className="relative" data-player-selector>
              <button
                onClick={() => setShowPlayerSelector(!showPlayerSelector)}
                className="flex items-center gap-2 px-4 py-2 bg-blaze-surface border border-blaze-border rounded-lg hover:bg-blaze-surface-light transition-colors"
              >
                <Users className="w-4 h-4 text-blaze-text-secondary" />
                <span className="font-medium text-blaze-text">
                  {selectedPlayerData ? (
                    <>
                      {selectedPlayerData.number && <span className="text-blaze-text-muted mr-1">#{selectedPlayerData.number}</span>}
                      {selectedPlayerData.name}
                    </>
                  ) : (
                    'Select Player'
                  )}
                </span>
                <ChevronDown className={`w-4 h-4 text-blaze-text-muted transition-transform ${showPlayerSelector ? 'rotate-180' : ''}`} />
              </button>

              {/* Player Dropdown */}
              {showPlayerSelector && (
                <div className="absolute right-0 top-full mt-2 w-72 bg-blaze-surface border border-blaze-border rounded-xl shadow-lg z-50 max-h-96 overflow-y-auto">
                  <div className="p-2">
                    <p className="text-xs text-blaze-text-muted px-2 py-1 uppercase tracking-wider">Select Player</p>
                    {Object.entries(playersByPosition).map(([position, posPlayers]) => (
                      <div key={position} className="mb-2">
                        <p className="text-xs font-semibold text-blaze-text-secondary px-2 py-1 bg-blaze-surface-light rounded">
                          {position}
                        </p>
                        {posPlayers.map(player => (
                          <button
                            key={player.id}
                            onClick={() => {
                              setSelectedPlayer(player.id);
                              setShowPlayerSelector(false);
                              setHighlightedStatId(null);
                              setExpandedTeams(new Set());
                              setExpandedMatches(new Set());
                            }}
                            className={`w-full text-left px-3 py-2 rounded-lg transition-colors ${
                              selectedPlayer === player.id
                                ? 'bg-blaze-blue/20 text-blaze-blue'
                                : 'hover:bg-blaze-surface-light text-blaze-text'
                            }`}
                          >
                            <span className="text-blaze-text-muted mr-2">#{player.number || '-'}</span>
                            {player.name}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Current Player Badge (for non-admin/coach or to show selection) */}
          {!canSelectPlayers && selectedPlayerData && (
            <div className="flex items-center gap-2 px-4 py-2 bg-blaze-green/10 border border-blaze-green/30 rounded-lg">
              <span className="text-sm text-blaze-text-secondary">Viewing:</span>
              <span className="font-semibold text-blaze-green">
                {selectedPlayerData.number && <span className="mr-1">#{selectedPlayerData.number}</span>}
                {selectedPlayerData.name}
              </span>
            </div>
          )}

          <button
            onClick={() => setShowAddStats(true)}
            className="flex items-center px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light"
          >
            <Plus className="w-4 h-4 mr-2" />
            Add Stats
          </button>
        </div>
      </div>

      {/* Selected Player Info Card */}
      {selectedPlayerData && (
        <div className="mb-4 bg-blaze-surface rounded-xl p-4 border border-blaze-border flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div className="w-12 h-12 bg-blaze-green/20 rounded-full flex items-center justify-center">
              <span className="text-lg font-bold text-blaze-green">
                {selectedPlayerData.number || '?'}
              </span>
            </div>
            <div>
              <h2 className="text-xl font-bold text-blaze-text">{selectedPlayerData.name}</h2>
              <p className="text-sm text-blaze-text-secondary">
                {selectedPlayerData.position || 'No position'}
                {selectedPlayerData.alternative_positions && (
                  <span className="text-blaze-text-muted ml-2">
                    (Alt: {selectedPlayerData.alternative_positions})
                  </span>
                )}
              </p>
            </div>
          </div>
          <div className="flex gap-6 text-center">
            <div>
              <p className="text-2xl font-bold text-blaze-green">{totals.goals}</p>
              <p className="text-xs text-blaze-text-muted">Goals</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-blaze-blue">{totals.assists}</p>
              <p className="text-xs text-blaze-text-muted">Assists</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-blaze-text">{totals.matches}</p>
              <p className="text-xs text-blaze-text-muted">Matches</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-blaze-text">{totals.minutes}</p>
              <p className="text-xs text-blaze-text-muted">Minutes</p>
            </div>
          </div>
        </div>
      )}

      <div className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-blaze-surface-light">
                <tr>
                  {columns.map(col => (
                    <th
                      key={col.key}
                      className={`px-3 py-4 text-center font-semibold text-blaze-text-secondary whitespace-nowrap ${col.width || ''}`}
                      title={col.title}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-blaze-border">
                {teamStatsData.map(teamData => (
                  <>
                    {/* Team Summary Row */}
                    <tr
                      key={teamData.team}
                      className="hover:bg-blaze-surface-light cursor-pointer font-medium"
                      onClick={() => toggleTeam(teamData.team)}
                    >
                      <td className="px-3 py-4 text-left">
                        <div className="flex items-center">
                          {expandedTeams.has(teamData.team) ? (
                            <ChevronDown className="w-5 h-5 mr-2 text-blaze-text-muted" />
                          ) : (
                            <ChevronRight className="w-5 h-5 mr-2 text-blaze-text-muted" />
                          )}
                          {teamData.team}
                        </div>
                      </td>
                      <td className="px-3 py-4 text-center">{teamData.matches}</td>
                      <td className="px-3 py-4 text-center">{teamData.minutes}</td>
                      <td className="px-3 py-4 text-center text-blaze-green font-bold">{teamData.goals}</td>
                      <td className="px-3 py-4 text-center text-emerald-600">{teamData.xg.toFixed(2)}</td>
                      <td className="px-3 py-4 text-center text-blue-600 font-bold">{teamData.assists}</td>
                      <td className="px-3 py-4 text-center">{teamData.shots}</td>
                      <td className="px-3 py-4 text-center">{teamData.shotsOnTarget}</td>
                      <td className="px-3 py-4 text-center">{formatPercent(teamData.passesCompleted, teamData.passesAttempted)}</td>
                      <td className="px-3 py-4 text-center">{formatPercent(teamData.dribblesCompleted, teamData.dribblesAttempted)}</td>
                      <td className="px-3 py-4 text-center">{formatPercent(teamData.duelsWon, teamData.duelsTotal)}</td>
                      <td className="px-3 py-4 text-center">{teamData.interceptions}</td>
                      <td className="px-3 py-4 text-center">{teamData.clearances}</td>
                      <td className="px-3 py-4 text-center">{formatPercent(teamData.tacklesWon, teamData.tackles)}</td>
                      <td className="px-3 py-4 text-center">{teamData.fouls}</td>
                      <td className="px-3 py-4 text-center">{teamData.foulsSuffered}</td>
                      <td className="px-3 py-4 text-center">{Math.round(teamData.distance)}</td>
                      <td className="px-3 py-4 text-center">{Math.round(teamData.highSpeedDistance)}</td>
                      <td className="px-3 py-4 text-center">{formatMetersPerMin(teamData.distance, teamData.minutes)}</td>
                      <td className="px-3 py-4 text-center text-yellow-600">{teamData.yellowCards}</td>
                      <td className="px-3 py-4 text-center text-red-600">{teamData.redCards}</td>
                    </tr>

                    {/* Expanded Match Rows */}
                    {expandedTeams.has(teamData.team) && teamData.matchStats.map(stat => {
                      const matchId = stat.match_id;
                      const { firstHalf, secondHalf, hasHalfData } = getMatchStats(matchId, playerStats);
                      const isMatchExpanded = expandedMatches.has(matchId);

                      return (
                        <>
                          <tr
                            key={stat.id}
                            className={`text-blaze-text-secondary cursor-pointer transition-colors ${
                              highlightedStatId === stat.id
                                ? 'bg-blaze-blue/20 ring-1 ring-blaze-blue/50'
                                : 'bg-blaze-surface-light hover:bg-blaze-blue/10'
                            }`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setHighlightedStatId(highlightedStatId === stat.id ? null : stat.id);
                              if (hasHalfData) toggleMatch(matchId);
                            }}
                          >
                            <td className="px-3 py-3 pl-10 text-left">
                              <div className="flex items-center">
                                {hasHalfData ? (
                                  isMatchExpanded ?
                                    <ChevronDown className="w-4 h-4 mr-2 text-blaze-text-muted" /> :
                                    <ChevronRight className="w-4 h-4 mr-2 text-blaze-text-muted" />
                                ) : (
                                  <div className="w-4 h-4 mr-2" /> // Spacer for alignment
                                )}
                                <span className={highlightedStatId === stat.id ? 'font-medium text-blaze-text' : ''}>
                                  vs {stat.match?.opponent}
                                </span>
                                <span className="text-blaze-text-muted ml-2">
                                  ({stat.match && new Date(stat.match.date).toLocaleDateString()})
                                </span>
                                {stat.position_played && (
                                  <span className="ml-2 text-xs bg-blaze-green/20 text-blaze-green px-1.5 py-0.5 rounded">
                                    {stat.position_played}
                                  </span>
                                )}
                                {hasHalfData && <span className="ml-2 text-xs bg-blaze-blue/20 text-blaze-blue px-1.5 py-0.5 rounded">½</span>}
                                {highlightedStatId === stat.id && (
                                  <span className="ml-2 text-xs bg-blaze-blue/30 text-blaze-blue px-1.5 py-0.5 rounded">
                                    Selected
                                  </span>
                                )}
                              </div>
                            </td>
                            <td className="px-3 py-3 text-center">1</td>
                            <td className="px-3 py-3 text-center">{stat.minutes_played}</td>
                            <td className="px-3 py-3 text-center text-blaze-green">{stat.goals}</td>
                            <td className="px-3 py-3 text-center text-emerald-600">{(stat.xg || 0).toFixed(2)}</td>
                            <td className="px-3 py-3 text-center text-blue-600">{stat.assists}</td>
                            <td className="px-3 py-3 text-center">{stat.shots || 0}</td>
                            <td className="px-3 py-3 text-center">{stat.shots_on_target || 0}</td>
                            <td className="px-3 py-3 text-center">{formatPercent(stat.passes_completed, stat.passes_attempted)}</td>
                            <td className="px-3 py-3 text-center">{formatPercent(stat.dribbles_completed || 0, stat.dribbles_attempted || 0)}</td>
                            <td className="px-3 py-3 text-center">{formatPercent(stat.duels_won || 0, stat.duels_total || 0)}</td>
                            <td className="px-3 py-3 text-center">{stat.interceptions || 0}</td>
                            <td className="px-3 py-3 text-center">{stat.clearances || 0}</td>
                            <td className="px-3 py-3 text-center">{formatPercent(stat.tackles_won || 0, stat.tackles)}</td>
                            <td className="px-3 py-3 text-center">{stat.fouls || 0}</td>
                            <td className="px-3 py-3 text-center">{stat.fouls_suffered || 0}</td>
                            <td className="px-3 py-3 text-center">{Math.round(stat.distance_covered)}</td>
                            <td className="px-3 py-3 text-center">{Math.round(stat.high_speed_distance || 0)}</td>
                            <td className="px-3 py-3 text-center">{formatMetersPerMin(stat.distance_covered, stat.minutes_played)}</td>
                            <td className="px-3 py-3 text-center text-yellow-600">{stat.yellow_cards || 0}</td>
                            <td className="px-3 py-3 text-center text-red-600">{stat.red_cards || 0}</td>
                          </tr>

                          {/* Half breakdown rows */}
                          {isMatchExpanded && firstHalf && (
                            <tr
                              className={`text-blaze-text-secondary text-sm cursor-pointer transition-colors ${
                                highlightedStatId === firstHalf.id
                                  ? 'bg-blaze-blue/30 ring-1 ring-blaze-blue/50'
                                  : 'bg-blaze-blue/10 hover:bg-blaze-blue/20'
                              }`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setHighlightedStatId(highlightedStatId === firstHalf.id ? null : firstHalf.id);
                              }}
                            >
                              <td className="px-3 py-2 pl-16 text-left">
                                <span className={highlightedStatId === firstHalf.id ? 'font-medium text-blaze-blue' : 'italic'}>
                                  1st Half
                                </span>
                                {highlightedStatId === firstHalf.id && (
                                  <span className="ml-2 text-xs bg-blaze-blue/30 text-blaze-blue px-1.5 py-0.5 rounded">Selected</span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-center">-</td>
                              <td className="px-3 py-2 text-center">{firstHalf.minutes_played}</td>
                              <td className="px-3 py-2 text-center text-blaze-green">{firstHalf.goals}</td>
                              <td className="px-3 py-2 text-center text-emerald-600">{(firstHalf.xg || 0).toFixed(2)}</td>
                              <td className="px-3 py-2 text-center text-blue-600">{firstHalf.assists}</td>
                              <td className="px-3 py-2 text-center">{firstHalf.shots || 0}</td>
                              <td className="px-3 py-2 text-center">{firstHalf.shots_on_target || 0}</td>
                              <td className="px-3 py-2 text-center">{formatPercent(firstHalf.passes_completed, firstHalf.passes_attempted)}</td>
                              <td className="px-3 py-2 text-center">{formatPercent(firstHalf.dribbles_completed || 0, firstHalf.dribbles_attempted || 0)}</td>
                              <td className="px-3 py-2 text-center">{formatPercent(firstHalf.duels_won || 0, firstHalf.duels_total || 0)}</td>
                              <td className="px-3 py-2 text-center">{firstHalf.interceptions || 0}</td>
                              <td className="px-3 py-2 text-center">{firstHalf.clearances || 0}</td>
                              <td className="px-3 py-2 text-center">{formatPercent(firstHalf.tackles_won || 0, firstHalf.tackles)}</td>
                              <td className="px-3 py-2 text-center">{firstHalf.fouls || 0}</td>
                              <td className="px-3 py-2 text-center">{firstHalf.fouls_suffered || 0}</td>
                              <td className="px-3 py-2 text-center">{Math.round(firstHalf.distance_covered)}</td>
                              <td className="px-3 py-2 text-center">{Math.round(firstHalf.high_speed_distance || 0)}</td>
                              <td className="px-3 py-2 text-center">{formatMetersPerMin(firstHalf.distance_covered, firstHalf.minutes_played)}</td>
                              <td className="px-3 py-2 text-center text-yellow-600">{firstHalf.yellow_cards || 0}</td>
                              <td className="px-3 py-2 text-center text-red-600">{firstHalf.red_cards || 0}</td>
                            </tr>
                          )}
                          {isMatchExpanded && secondHalf && (
                            <tr
                              className={`text-blaze-text-secondary text-sm cursor-pointer transition-colors ${
                                highlightedStatId === secondHalf.id
                                  ? 'bg-blaze-orange/30 ring-1 ring-blaze-orange/50'
                                  : 'bg-blaze-orange/10 hover:bg-blaze-orange/20'
                              }`}
                              onClick={(e) => {
                                e.stopPropagation();
                                setHighlightedStatId(highlightedStatId === secondHalf.id ? null : secondHalf.id);
                              }}
                            >
                              <td className="px-3 py-2 pl-16 text-left">
                                <span className={highlightedStatId === secondHalf.id ? 'font-medium text-blaze-orange' : 'italic'}>
                                  2nd Half
                                </span>
                                {highlightedStatId === secondHalf.id && (
                                  <span className="ml-2 text-xs bg-blaze-orange/30 text-blaze-orange px-1.5 py-0.5 rounded">Selected</span>
                                )}
                              </td>
                              <td className="px-3 py-2 text-center">-</td>
                              <td className="px-3 py-2 text-center">{secondHalf.minutes_played}</td>
                              <td className="px-3 py-2 text-center text-blaze-green">{secondHalf.goals}</td>
                              <td className="px-3 py-2 text-center text-emerald-600">{(secondHalf.xg || 0).toFixed(2)}</td>
                              <td className="px-3 py-2 text-center text-blue-600">{secondHalf.assists}</td>
                              <td className="px-3 py-2 text-center">{secondHalf.shots || 0}</td>
                              <td className="px-3 py-2 text-center">{secondHalf.shots_on_target || 0}</td>
                              <td className="px-3 py-2 text-center">{formatPercent(secondHalf.passes_completed, secondHalf.passes_attempted)}</td>
                              <td className="px-3 py-2 text-center">{formatPercent(secondHalf.dribbles_completed || 0, secondHalf.dribbles_attempted || 0)}</td>
                              <td className="px-3 py-2 text-center">{formatPercent(secondHalf.duels_won || 0, secondHalf.duels_total || 0)}</td>
                              <td className="px-3 py-2 text-center">{secondHalf.interceptions || 0}</td>
                              <td className="px-3 py-2 text-center">{secondHalf.clearances || 0}</td>
                              <td className="px-3 py-2 text-center">{formatPercent(secondHalf.tackles_won || 0, secondHalf.tackles)}</td>
                              <td className="px-3 py-2 text-center">{secondHalf.fouls || 0}</td>
                              <td className="px-3 py-2 text-center">{secondHalf.fouls_suffered || 0}</td>
                              <td className="px-3 py-2 text-center">{Math.round(secondHalf.distance_covered)}</td>
                              <td className="px-3 py-2 text-center">{Math.round(secondHalf.high_speed_distance || 0)}</td>
                              <td className="px-3 py-2 text-center">{formatMetersPerMin(secondHalf.distance_covered, secondHalf.minutes_played)}</td>
                              <td className="px-3 py-2 text-center text-yellow-600">{secondHalf.yellow_cards || 0}</td>
                              <td className="px-3 py-2 text-center text-red-600">{secondHalf.red_cards || 0}</td>
                            </tr>
                          )}
                        </>
                      );
                    })}

                    {expandedTeams.has(teamData.team) && teamData.matchStats.length === 0 && (
                      <tr className="bg-blaze-surface-light">
                        <td colSpan={21} className="px-10 py-4 text-center text-blaze-text-muted">
                          No matches recorded for {teamData.team}
                        </td>
                      </tr>
                    )}
                  </>
                ))}

                {/* Totals Row */}
                <tr className="bg-blaze-green/10 font-bold border-t-2 border-blaze-green/30 text-blaze-text">
                  <td className="px-3 py-4 text-left">Total</td>
                  <td className="px-3 py-4 text-center">{totals.matches}</td>
                  <td className="px-3 py-4 text-center">{totals.minutes}</td>
                  <td className="px-3 py-4 text-center text-blaze-green">{totals.goals}</td>
                  <td className="px-3 py-4 text-center text-emerald-600">{totals.xg.toFixed(2)}</td>
                  <td className="px-3 py-4 text-center text-blue-600">{totals.assists}</td>
                  <td className="px-3 py-4 text-center">{totals.shots}</td>
                  <td className="px-3 py-4 text-center">{totals.shotsOnTarget}</td>
                  <td className="px-3 py-4 text-center">{formatPercent(totals.passesCompleted, totals.passesAttempted)}</td>
                  <td className="px-3 py-4 text-center">{formatPercent(totals.dribblesCompleted, totals.dribblesAttempted)}</td>
                  <td className="px-3 py-4 text-center">{formatPercent(totals.duelsWon, totals.duelsTotal)}</td>
                  <td className="px-3 py-4 text-center">{totals.interceptions}</td>
                  <td className="px-3 py-4 text-center">{totals.clearances}</td>
                  <td className="px-3 py-4 text-center">{formatPercent(totals.tacklesWon, totals.tackles)}</td>
                  <td className="px-3 py-4 text-center">{totals.fouls}</td>
                  <td className="px-3 py-4 text-center">{totals.foulsSuffered}</td>
                  <td className="px-3 py-4 text-center">{Math.round(totals.distance)}</td>
                  <td className="px-3 py-4 text-center">{Math.round(totals.highSpeedDistance)}</td>
                  <td className="px-3 py-4 text-center">{formatMetersPerMin(totals.distance, totals.minutes)}</td>
                  <td className="px-3 py-4 text-center text-yellow-600">{totals.yellowCards}</td>
                  <td className="px-3 py-4 text-center text-red-600">{totals.redCards}</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Percentage Maps Section */}
          {(() => {
            // Get the highlighted stat data
            const highlightedStat = highlightedStatId
              ? allStats.find(s => s.id === highlightedStatId)
              : null;
            const highlightedMatch = highlightedStat
              ? matches.find(m => m.id === highlightedStat.match_id)
              : null;

            // Calculate percentages
            const calcPercent = (completed: number, attempted: number) =>
              attempted > 0 ? (completed / attempted) * 100 : 0;

            if (!highlightedStat) {
              return (
                <div className="px-6 py-8 bg-blaze-surface-light border-t border-blaze-border">
                  <p className="text-center text-blaze-text-muted">
                    Click on a match row above to view detailed percentage breakdown
                  </p>
                </div>
              );
            }

            const passAccuracy = calcPercent(highlightedStat.passes_completed, highlightedStat.passes_attempted);
            const longPassAccuracy = calcPercent(highlightedStat.long_passes_completed || 0, highlightedStat.long_passes_attempted || 0);
            const dribbleSuccess = calcPercent(highlightedStat.dribbles_completed || 0, highlightedStat.dribbles_attempted || 0);
            const duelWinRate = calcPercent(highlightedStat.duels_won || 0, highlightedStat.duels_total || 0);
            const shotAccuracy = calcPercent(highlightedStat.shots_on_target || 0, highlightedStat.shots || 0);
            const tackleSuccess = calcPercent(highlightedStat.tackles_won || 0, highlightedStat.tackles || 0);
            const crossAccuracy = calcPercent(highlightedStat.crosses_completed || 0, highlightedStat.crosses_attempted || 0);
            const finalThirdAccuracy = calcPercent(highlightedStat.passes_final_third_completed || 0, highlightedStat.passes_final_third_attempted || 0);

            // Determine if this is a half stat or full match
            const periodLabel = highlightedStat.half === 1 ? '1st Half' : highlightedStat.half === 2 ? '2nd Half' : 'Full Match';
            const periodColor = highlightedStat.half === 1 ? 'bg-blaze-blue/20 text-blaze-blue' : highlightedStat.half === 2 ? 'bg-blaze-orange/20 text-blaze-orange' : 'bg-blaze-green/20 text-blaze-green';

            return (
              <div className="px-6 py-6 bg-blaze-surface-light border-t border-blaze-border">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-blaze-text">Performance Breakdown</h3>
                    <p className="text-sm text-blaze-text-secondary">
                      vs {highlightedMatch?.opponent} ({highlightedMatch && new Date(highlightedMatch.date).toLocaleDateString()})
                      <span className={`ml-2 text-xs px-2 py-0.5 rounded font-medium ${periodColor}`}>
                        {periodLabel}
                      </span>
                      {highlightedStat.position_played && (
                        <span className="ml-2 text-xs bg-blaze-green/20 text-blaze-green px-2 py-0.5 rounded">
                          {highlightedStat.position_played}
                        </span>
                      )}
                    </p>
                  </div>
                  <button
                    onClick={() => setHighlightedStatId(null)}
                    className="text-sm text-blaze-text-muted hover:text-blaze-text"
                  >
                    Clear
                  </button>
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-6">
                  <CircleProgress
                    percentage={passAccuracy}
                    label="Pass Accuracy"
                    sublabel={`${highlightedStat.passes_completed}/${highlightedStat.passes_attempted}`}
                    color="auto"
                  />
                  <CircleProgress
                    percentage={longPassAccuracy}
                    label="Long Pass"
                    sublabel={`${highlightedStat.long_passes_completed || 0}/${highlightedStat.long_passes_attempted || 0}`}
                    color="auto"
                  />
                  <CircleProgress
                    percentage={crossAccuracy}
                    label="Cross Accuracy"
                    sublabel={`${highlightedStat.crosses_completed || 0}/${highlightedStat.crosses_attempted || 0}`}
                    color="auto"
                  />
                  <CircleProgress
                    percentage={finalThirdAccuracy}
                    label="Final Third"
                    sublabel={`${highlightedStat.passes_final_third_completed || 0}/${highlightedStat.passes_final_third_attempted || 0}`}
                    color="auto"
                  />
                  <CircleProgress
                    percentage={dribbleSuccess}
                    label="Dribble Success"
                    sublabel={`${highlightedStat.dribbles_completed || 0}/${highlightedStat.dribbles_attempted || 0}`}
                    color="auto"
                  />
                  <CircleProgress
                    percentage={duelWinRate}
                    label="Duel Win Rate"
                    sublabel={`${highlightedStat.duels_won || 0}/${highlightedStat.duels_total || 0}`}
                    color="auto"
                  />
                  <CircleProgress
                    percentage={shotAccuracy}
                    label="Shot Accuracy"
                    sublabel={`${highlightedStat.shots_on_target || 0}/${highlightedStat.shots || 0}`}
                    color="auto"
                  />
                  <CircleProgress
                    percentage={tackleSuccess}
                    label="Tackle Success"
                    sublabel={`${highlightedStat.tackles_won || 0}/${highlightedStat.tackles || 0}`}
                    color="auto"
                  />
                </div>

                {/* Additional Stats Summary */}
                <div className="mt-6 grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4">
                  <div className="bg-blaze-surface rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-blaze-green">{highlightedStat.goals}</p>
                    <p className="text-xs text-blaze-text-muted">Goals</p>
                  </div>
                  <div className="bg-blaze-surface rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-blaze-blue">{highlightedStat.assists}</p>
                    <p className="text-xs text-blaze-text-muted">Assists</p>
                  </div>
                  <div className="bg-blaze-surface rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-emerald-500">{(highlightedStat.xg || 0).toFixed(2)}</p>
                    <p className="text-xs text-blaze-text-muted">xG</p>
                  </div>
                  <div className="bg-blaze-surface rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-blaze-text">{highlightedStat.interceptions || 0}</p>
                    <p className="text-xs text-blaze-text-muted">Interceptions</p>
                  </div>
                  <div className="bg-blaze-surface rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-blaze-text">{highlightedStat.clearances || 0}</p>
                    <p className="text-xs text-blaze-text-muted">Clearances</p>
                  </div>
                  <div className="bg-blaze-surface rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-blaze-text">{Math.round(highlightedStat.distance_covered)}m</p>
                    <p className="text-xs text-blaze-text-muted">Distance</p>
                  </div>
                  <div className="bg-blaze-surface rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-yellow-500">{highlightedStat.yellow_cards || 0}</p>
                    <p className="text-xs text-blaze-text-muted">Yellow</p>
                  </div>
                  <div className="bg-blaze-surface rounded-lg p-3 text-center">
                    <p className="text-2xl font-bold text-red-500">{highlightedStat.red_cards || 0}</p>
                    <p className="text-xs text-blaze-text-muted">Red</p>
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Legend */}
          <div className="px-6 py-4 bg-blaze-surface-light border-t">
            <h3 className="text-sm font-semibold text-blaze-text-secondary mb-3">Column Legend</h3>
            <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-x-6 gap-y-2 text-sm text-blaze-text-secondary">
              <div><span className="font-medium text-blaze-text">MP</span> - Matches Played</div>
              <div><span className="font-medium text-blaze-text">Min</span> - Minutes Played</div>
              <div><span className="font-medium text-blaze-text">G</span> - Goals</div>
              <div><span className="font-medium text-emerald-600">xG</span> - Expected Goals</div>
              <div><span className="font-medium text-blaze-text">A</span> - Assists</div>
              <div><span className="font-medium text-blaze-text">Sh</span> - Shots</div>
              <div><span className="font-medium text-blaze-text">SoT</span> - Shots on Target</div>
              <div><span className="font-medium text-blaze-text">Pass%</span> - Passes / Success %</div>
              <div><span className="font-medium text-blaze-text">Drb%</span> - Dribbles / Success %</div>
              <div><span className="font-medium text-blaze-text">Duel%</span> - Duels Won / %</div>
              <div><span className="font-medium text-blaze-text">Int</span> - Interceptions</div>
              <div><span className="font-medium text-blaze-text">Clr</span> - Clearances</div>
              <div><span className="font-medium text-blaze-text">Tkl%</span> - Tackles Won / %</div>
              <div><span className="font-medium text-blaze-text">Fls</span> - Fouls Committed</div>
              <div><span className="font-medium text-blaze-text">FlsS</span> - Fouls Suffered</div>
              <div><span className="font-medium text-blaze-text">Dist</span> - Distance Covered (m)</div>
              <div><span className="font-medium text-blaze-text">HSR</span> - High Speed Running (m)</div>
              <div><span className="font-medium text-blaze-text">M/M</span> - Meters per Minute</div>
              <div><span className="font-medium text-yellow-600">YC</span> - Yellow Cards</div>
              <div><span className="font-medium text-red-600">RC</span> - Red Cards</div>
            </div>
          </div>
        </div>

      {/* Add Stats Modal */}
      {showAddStats && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-blaze-surface rounded-xl border border-blaze-border p-6 w-full max-w-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-blaze-text">Add Match Stats</h2>
              <button onClick={() => setShowAddStats(false)} className="text-blaze-text-muted hover:text-blaze-text">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Player Selection */}
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-2">Select Player</label>
                <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 bg-blaze-surface-light rounded-lg border border-blaze-border">
                  {players.map(player => (
                    <button
                      key={player.id}
                      type="button"
                      onClick={() => {
                        setSelectedPlayer(player.id);
                        setSelectedPositions([]);
                      }}
                      className={`px-3 py-1.5 rounded-full text-sm font-medium transition-all ${
                        selectedPlayer === player.id
                          ? 'bg-blaze-blue text-white shadow-glow-blue'
                          : 'bg-blaze-surface text-blaze-text-secondary border border-blaze-border hover:border-blaze-blue/50'
                      }`}
                    >
                      {player.number && <span className="mr-1">#{player.number}</span>}
                      {player.name}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Match</label>
                  <select
                    value={selectedMatch || ''}
                    onChange={(e) => setSelectedMatch(Number(e.target.value))}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text"
                  >
                    <option value="">Select match</option>
                    {matches.map(m => (
                      <option key={m.id} value={m.id}>
                        {m.team} - vs {m.opponent} ({new Date(m.date).toLocaleDateString()})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Period</label>
                  <select
                    value={selectedHalf === null ? '' : selectedHalf}
                    onChange={(e) => setSelectedHalf(e.target.value === '' ? null : Number(e.target.value))}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text"
                  >
                    <option value="">Full Match</option>
                    <option value="1">1st Half</option>
                    <option value="2">2nd Half</option>
                  </select>
                </div>
              </div>

              {/* Multi-Position Selection */}
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-2">
                  <div className="flex items-center gap-1">
                    <MapPin className="w-3 h-3" />
                    Positions Played (select all that apply)
                  </div>
                </label>
                {(() => {
                  const availablePositions = getPlayerAvailablePositions();
                  const availableCategories = POSITION_CATEGORIES.filter(cat =>
                    availablePositions.some(p => p.category === cat)
                  );
                  return (
                    <div className="p-3 bg-blaze-surface-light rounded-lg border border-blaze-border">
                      {availableCategories.map(category => (
                        <div key={category} className="mb-2 last:mb-0">
                          <p className="text-xs font-medium text-blaze-text-muted mb-1">{category}</p>
                          <div className="flex flex-wrap gap-1">
                            {availablePositions.filter(p => p.category === category).map(pos => (
                              <button
                                key={pos.value}
                                type="button"
                                onClick={() => togglePosition(pos.value)}
                                className={`px-2 py-1 text-xs rounded-full transition-all ${
                                  selectedPositions.includes(pos.value)
                                    ? 'bg-blaze-green/20 text-blaze-green border border-blaze-green/50'
                                    : 'bg-blaze-surface text-blaze-text-secondary border border-blaze-border hover:border-blaze-green/30'
                                }`}
                              >
                                {pos.value}
                              </button>
                            ))}
                          </div>
                        </div>
                      ))}
                      {selectedPositions.length > 0 && (
                        <p className="text-xs text-blaze-green mt-2">
                          Selected: {selectedPositions.join(', ')}
                        </p>
                      )}
                    </div>
                  );
                })()}
              </div>

              <div className="grid grid-cols-5 gap-3">
                <StatInput label="Minutes" value={newStats.minutes_played} onChange={(v) => setNewStats({...newStats, minutes_played: v})} />
                <StatInput label="Goals" value={newStats.goals} onChange={(v) => setNewStats({...newStats, goals: v})} />
                <StatInput label="xG" value={newStats.xg} onChange={(v) => setNewStats({...newStats, xg: v})} step={0.01} />
                <StatInput label="Assists" value={newStats.assists} onChange={(v) => setNewStats({...newStats, assists: v})} />
                <StatInput label="Tackles" value={newStats.tackles} onChange={(v) => setNewStats({...newStats, tackles: v})} />
              </div>

              <div className="border-t border-blaze-border pt-4">
                <p className="text-sm font-medium text-blaze-text-secondary mb-2">Passing</p>
                <div className="grid grid-cols-4 gap-3">
                  <StatInput label="Pass Comp" value={newStats.passes_completed} onChange={(v) => setNewStats({...newStats, passes_completed: v})} />
                  <StatInput label="Pass Att" value={newStats.passes_attempted} onChange={(v) => setNewStats({...newStats, passes_attempted: v})} />
                  <StatInput label="Long Comp" value={newStats.long_passes_completed} onChange={(v) => setNewStats({...newStats, long_passes_completed: v})} />
                  <StatInput label="Long Att" value={newStats.long_passes_attempted} onChange={(v) => setNewStats({...newStats, long_passes_attempted: v})} />
                </div>
              </div>

              <div className="border-t border-blaze-border pt-4">
                <p className="text-sm font-medium text-blaze-text-secondary mb-2">Dribbles & Duels</p>
                <div className="grid grid-cols-4 gap-3">
                  <StatInput label="Drb Comp" value={newStats.dribbles_completed} onChange={(v) => setNewStats({...newStats, dribbles_completed: v})} />
                  <StatInput label="Drb Att" value={newStats.dribbles_attempted} onChange={(v) => setNewStats({...newStats, dribbles_attempted: v})} />
                  <StatInput label="Duels Won" value={newStats.duels_won} onChange={(v) => setNewStats({...newStats, duels_won: v})} />
                  <StatInput label="Duels Total" value={newStats.duels_total} onChange={(v) => setNewStats({...newStats, duels_total: v})} />
                </div>
              </div>

              <div className="border-t border-blaze-border pt-4">
                <p className="text-sm font-medium text-blaze-text-secondary mb-2">Defensive</p>
                <div className="grid grid-cols-4 gap-3">
                  <StatInput label="Interceptions" value={newStats.interceptions} onChange={(v) => setNewStats({...newStats, interceptions: v})} />
                  <StatInput label="Clearances" value={newStats.clearances} onChange={(v) => setNewStats({...newStats, clearances: v})} />
                  <StatInput label="Fouls" value={newStats.fouls} onChange={(v) => setNewStats({...newStats, fouls: v})} />
                  <StatInput label="Fouls Suff" value={newStats.fouls_suffered} onChange={(v) => setNewStats({...newStats, fouls_suffered: v})} />
                </div>
              </div>

              <div className="border-t border-blaze-border pt-4">
                <p className="text-sm font-medium text-blaze-text-secondary mb-2">Physical & Cards</p>
                <div className="grid grid-cols-4 gap-3">
                  <StatInput label="Distance (m)" value={newStats.distance_covered} onChange={(v) => setNewStats({...newStats, distance_covered: v})} step={100} />
                  <StatInput label="HSR (m)" value={newStats.high_speed_distance} onChange={(v) => setNewStats({...newStats, high_speed_distance: v})} step={10} />
                  <StatInput label="Yellow" value={newStats.yellow_cards} onChange={(v) => setNewStats({...newStats, yellow_cards: v})} />
                  <StatInput label="Red" value={newStats.red_cards} onChange={(v) => setNewStats({...newStats, red_cards: v})} />
                </div>
              </div>
            </div>

            <div className="flex space-x-3 mt-6">
              <button onClick={() => setShowAddStats(false)} className="flex-1 py-2 border border-blaze-border rounded-lg text-blaze-text-secondary hover:bg-blaze-surface-light transition-colors">
                Cancel
              </button>
              <button
                onClick={handleAddStats}
                disabled={!selectedMatch || !selectedPlayer}
                className="flex-1 py-2 bg-blaze-blue text-white rounded-lg disabled:bg-blaze-surface-light disabled:text-blaze-text-muted hover:bg-blaze-blue-light hover:shadow-glow-blue transition-all"
              >
                Save Stats
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function StatInput({ label, value, onChange, step = 1 }: {
  label: string;
  value: number | undefined;
  onChange: (v: number) => void;
  step?: number;
}) {
  return (
    <div>
      <label className="block text-xs text-blaze-text-secondary mb-1">{label}</label>
      <input
        type="number"
        step={step}
        value={value || 0}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full px-2 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-center text-sm text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
      />
    </div>
  );
}

// Circular Progress Component
function CircleProgress({
  percentage,
  label,
  sublabel,
  size = 100,
  strokeWidth = 8,
  color = '#22c55e'
}: {
  percentage: number;
  label: string;
  sublabel?: string;
  size?: number;
  strokeWidth?: number;
  color?: string;
}) {
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const offset = circumference - (percentage / 100) * circumference;

  // Determine color based on percentage
  const getColor = () => {
    if (percentage >= 75) return '#22c55e'; // green
    if (percentage >= 50) return '#eab308'; // yellow
    if (percentage >= 25) return '#f97316'; // orange
    return '#ef4444'; // red
  };

  const actualColor = color === 'auto' ? getColor() : color;

  return (
    <div className="flex flex-col items-center">
      <div className="relative" style={{ width: size, height: size }}>
        {/* Background circle */}
        <svg className="transform -rotate-90" width={size} height={size}>
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke="currentColor"
            strokeWidth={strokeWidth}
            fill="none"
            className="text-blaze-surface-light"
          />
          {/* Progress circle */}
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            stroke={actualColor}
            strokeWidth={strokeWidth}
            fill="none"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-500 ease-out"
          />
        </svg>
        {/* Center text */}
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-xl font-bold text-blaze-text">{Math.round(percentage)}%</span>
        </div>
      </div>
      <p className="mt-2 text-sm font-medium text-blaze-text">{label}</p>
      {sublabel && <p className="text-xs text-blaze-text-muted">{sublabel}</p>}
    </div>
  );
}

