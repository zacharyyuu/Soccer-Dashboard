import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trophy, Target, Shield, Percent, Calendar as CalendarIcon, X, Users, Zap, CheckCircle } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { teamAPI, matchesAPI, statsAPI, playersAPI, leagueAPI, teamsAPI, TeamPlayerStats, Match, PlayerStats, Player, LeagueTable, MatchCreate, Team } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';

export default function HomePage() {
  const router = useRouter();
  const { user, isPlayer, isCoach, isAdmin } = useAuth();
  const { hasCapability } = usePermissions();
  const showCoachView = hasCapability('viewCoachDashboard');
  const [teamStats, setTeamStats] = useState<TeamPlayerStats[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [allStats, setAllStats] = useState<PlayerStats[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [leagueTables, setLeagueTables] = useState<LeagueTable[]>([]);
  const [loading, setLoading] = useState(true);

  // Player carousel state
  const [currentPlayerIndex, setCurrentPlayerIndex] = useState(0);

  // Calendar state
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [showAddMatch, setShowAddMatch] = useState(false);
  const [newMatch, setNewMatch] = useState<Partial<MatchCreate>>({
    date: '',
    opponent: '',
    team: 'School Varsity',
    homeScore: 0,
    awayScore: 0,
    venue: '',
  });

  // Coach team management
  const [coachTeams, setCoachTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<Team | null>(null);
  const [showJoinTeamModal, setShowJoinTeamModal] = useState(false);
  const [teamCode, setTeamCode] = useState('');
  const [joinError, setJoinError] = useState('');

  useEffect(() => {
    async function fetchData() {
      try {
        const [stats, matchData, playerStats, playerList] = await Promise.all([
          teamAPI.getSeasonStats().catch(() => []),
          matchesAPI.getAll(),
          statsAPI.getAll(),
          playersAPI.getAll(),
        ]);
        setTeamStats(Array.isArray(stats) ? stats : []);
        setMatches(matchData);
        setAllStats(playerStats);
        setPlayers(playerList);
      } catch (error) {
        console.error('Failed to fetch data:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  // Fetch league tables filtered by team
  // For coaches/admins: use selectedTeam
  // For players: use their assigned team (user.team)
  useEffect(() => {
    async function fetchLeagueTables() {
      try {
        let teamName: string | undefined;

        if (showCoachView) {
          // Coach dashboard view uses selectedTeam
          teamName = selectedTeam?.name;
        } else if (user?.team) {
          // Players use their assigned team
          teamName = user.team;
        }

        const tables = await leagueAPI.getTables(teamName).catch(() => []);
        setLeagueTables(Array.isArray(tables) ? tables : []);
      } catch (error) {
        console.error('Failed to fetch league tables:', error);
        setLeagueTables([]);
      }
    }
    fetchLeagueTables();
  }, [selectedTeam, user, showCoachView]);

  // Fetch coach's teams
  useEffect(() => {
    async function fetchCoachTeams() {
      if (!showCoachView || !user?.id) return;
      try {
        const teams = await teamsAPI.getMyTeams(user.id);
        setCoachTeams(teams);
        if (teams.length > 0 && !selectedTeam) {
          setSelectedTeam(teams[0]);
        }
        // Show modal if coach has no teams (but not for admins — they can work without a team)
        if (isCoach && !isAdmin && teams.length === 0) {
          setShowJoinTeamModal(true);
        }
      } catch (error) {
        console.error('Failed to fetch teams:', error);
      }
    }
    fetchCoachTeams();
  }, [showCoachView, isCoach, isAdmin, user]);

  // Handle joining a team
  async function handleJoinTeam(e: React.FormEvent) {
    e.preventDefault();
    setJoinError('');
    if (!teamCode.trim() || !user?.id) return;

    try {
      const team = await teamsAPI.joinTeam(teamCode.trim(), user.id, isAdmin ? 'admin' : 'coach');
      setCoachTeams(prev => [...prev, team]);
      setSelectedTeam(team);
      setShowJoinTeamModal(false);
      setTeamCode('');
    } catch (error) {
      setJoinError(error instanceof Error ? error.message : 'Failed to join team');
    }
  }

  // Calculate team KPIs
  const totalMatches = matches.length;
  const wins = matches.filter(m => m.homeScore > m.awayScore).length;
  const draws = matches.filter(m => m.homeScore === m.awayScore).length;
  const losses = matches.filter(m => m.homeScore < m.awayScore).length;
  const goalsFor = matches.reduce((sum, m) => sum + m.homeScore, 0);
  const goalsAgainst = matches.reduce((sum, m) => sum + m.awayScore, 0);
  const totalPoints = (wins * 3) + draws;
  const pointsPerGame = totalMatches > 0 ? (totalPoints / totalMatches).toFixed(2) : '0.00';
  const cleanSheets = matches.filter(m => m.awayScore === 0).length;

  // Calculate average possession (mock - would need real data)
  const avgPossession = 52; // Placeholder - you'd calculate this from actual possession data

  // Build player stats for carousel
  const playerStatsMap = new Map<string, {
    goals: number;
    assists: number;
    passesCompleted: number;
    passesAttempted: number;
    tackles: number;
    tacklesWon: number;
    xg: number;
    minutes: number;
    matches: Set<string>;
  }>();

  // Only aggregate full-match stats (half === null) to avoid double-counting
  // per-half breakdowns
  allStats
    .filter(stat => stat.half === null || stat.half === undefined)
    .forEach(stat => {
      const existing = playerStatsMap.get(stat.playerId) || {
        goals: 0, assists: 0, passesCompleted: 0, passesAttempted: 0,
        tackles: 0, tacklesWon: 0, xg: 0, minutes: 0, matches: new Set<string>()
      };
      existing.goals += stat.goals;
      existing.assists += stat.assists;
      existing.passesCompleted += stat.passesCompleted;
      existing.passesAttempted += stat.passesAttempted;
      existing.tackles += stat.tackles;
      existing.tacklesWon += stat.tacklesWon;
      existing.xg += stat.xg || 0;
      existing.minutes += stat.minutesPlayed;
      existing.matches.add(stat.matchId);
      playerStatsMap.set(stat.playerId, existing);
    });

  const playersWithStats = players.map(player => {
    const stats = playerStatsMap.get(player.id);
    if (!stats || stats.matches.size === 0) return null;
    const passAcc = stats.passesAttempted > 0 ? Math.round((stats.passesCompleted / stats.passesAttempted) * 100) : 0;
    const tackleSucc = stats.tackles > 0 ? Math.round((stats.tacklesWon / stats.tackles) * 100) : 0;
    return {
      ...player,
      goals: stats.goals,
      assists: stats.assists,
      passAccuracy: passAcc,
      tackles: stats.tackles,
      tackleSuccess: tackleSucc,
      xg: stats.xg,
      minutes: stats.minutes,
      matchesPlayed: stats.matches.size,
    };
  }).filter(Boolean) as (Player & {
    goals: number;
    assists: number;
    passAccuracy: number;
    tackles: number;
    tackleSuccess: number;
    xg: number;
    minutes: number;
    matchesPlayed: number;
  })[];

  const currentPlayer = playersWithStats[currentPlayerIndex];

  // Calendar helpers
  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDay = firstDay.getDay();
    return { daysInMonth, startingDay };
  };

  const getMatchesOnDay = (day: number | null) => {
    if (!day) return [];
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    return matches.filter(m => {
      const matchDate = new Date(m.date);
      return matchDate.getFullYear() === year &&
             matchDate.getMonth() === month &&
             matchDate.getDate() === day;
    });
  };

  // Check if a match is in the future (not yet played)
  const isMatchUpcoming = (match: Match) => {
    const matchDate = new Date(match.date);
    const now = new Date();
    // Consider a match as upcoming if it's today or in the future
    matchDate.setHours(0, 0, 0, 0);
    now.setHours(0, 0, 0, 0);
    return matchDate >= now;
  };

  // Get matches for the selected day
  const selectedDayMatches = getMatchesOnDay(selectedDay);

  const { daysInMonth, startingDay } = getDaysInMonth(currentMonth);
  const calendarDays = [];
  for (let i = 0; i < startingDay; i++) {
    calendarDays.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
    calendarDays.push(i);
  }

  // Add match handler
  async function handleAddMatch(e: React.FormEvent) {
    e.preventDefault();
    if (!newMatch.date || !newMatch.opponent) return;

    try {
      await matchesAPI.create(newMatch as MatchCreate);
      const updatedMatches = await matchesAPI.getAll();
      setMatches(updatedMatches);
      setShowAddMatch(false);
      setNewMatch({
        date: '',
        opponent: '',
        team: 'School Varsity',
        homeScore: 0,
        awayScore: 0,
        venue: '',
      });
    } catch (error) {
      console.error('Failed to add match:', error);
    }
  }

  // showCoachView already defined from hasCapability('viewCoachDashboard')

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blaze-blue"></div>
      </div>
    );
  }

  // Player view - show simplified personal dashboard
  if (!showCoachView) {
    return <PlayerDashboard user={user} players={players} allStats={allStats} matches={matches} leagueTables={leagueTables} />;
  }

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h1 className="text-3xl font-bold text-blaze-text">{user?.name ? `${user.name}'s Dashboard` : 'Dashboard'}</h1>
            {coachTeams.length > 0 && (
              <div className="flex items-center gap-2">
                {coachTeams.length === 1 ? (
                  <span className="px-3 py-1 bg-blaze-blue/20 text-blaze-blue text-sm font-medium rounded-full border border-blaze-blue/30">
                    {coachTeams[0].name}
                  </span>
                ) : (
                  <select
                    value={selectedTeam?.id || ''}
                    onChange={(e) => {
                      const team = coachTeams.find(t => t.id === e.target.value);
                      setSelectedTeam(team || null);
                    }}
                    className="px-3 py-1 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text text-sm focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  >
                    {coachTeams.map(team => (
                      <option key={team.id} value={team.id}>{team.name}</option>
                    ))}
                  </select>
                )}
              </div>
            )}
          </div>
          <button
            onClick={() => setShowJoinTeamModal(true)}
            className="flex items-center gap-2 px-3 py-2 bg-blaze-blue/20 text-blaze-blue text-sm font-medium rounded-lg hover:bg-blaze-blue/30 transition-colors"
          >
            <Plus className="w-4 h-4" />
            Add Team
          </button>
        </div>
        <p className="text-blaze-text-secondary">Welcome back, {user?.name}!</p>
      </div>

      {/* Main Grid: 3 columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">

        {/* LEFT: Team KPIs */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-blaze-surface rounded-xl border border-blaze-border p-4">
            <h2 className="text-lg font-semibold text-blaze-text mb-4 flex items-center gap-2">
              <Trophy className="w-5 h-5 text-yellow-400" />
              Team KPIs
            </h2>

            {/* Record */}
            <div className="mb-4">
              <p className="text-xs text-blaze-text-muted uppercase tracking-wide mb-2">Record</p>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1.5 bg-blaze-green/20 text-blaze-green rounded-lg font-bold">{wins}W</span>
                <span className="px-3 py-1.5 bg-yellow-500/20 text-yellow-400 rounded-lg font-bold">{draws}D</span>
                <span className="px-3 py-1.5 bg-red-500/20 text-red-400 rounded-lg font-bold">{losses}L</span>
              </div>
            </div>

            {/* Points Per Game */}
            <div className="mb-4 p-3 bg-blaze-surface-light rounded-lg">
              <div className="flex items-center justify-between">
                <span className="text-sm text-blaze-text-secondary">Points Per Game</span>
                <span className="text-xl font-bold text-blaze-blue">{pointsPerGame}</span>
              </div>
              <p className="text-xs text-blaze-text-muted mt-1">{totalPoints} pts / {totalMatches} games</p>
            </div>

            {/* Goals */}
            <div className="mb-4 p-3 bg-blaze-surface-light rounded-lg">
              <p className="text-xs text-blaze-text-muted uppercase tracking-wide mb-2">Goals</p>
              <div className="flex items-center justify-between">
                <div className="text-center">
                  <p className="text-2xl font-bold text-blaze-green">{goalsFor}</p>
                  <p className="text-xs text-blaze-text-muted">GF</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-red-400">{goalsAgainst}</p>
                  <p className="text-xs text-blaze-text-muted">GA</p>
                </div>
                <div className="text-center">
                  <p className={`text-2xl font-bold ${goalsFor - goalsAgainst >= 0 ? 'text-blaze-green' : 'text-red-400'}`}>
                    {goalsFor - goalsAgainst >= 0 ? '+' : ''}{goalsFor - goalsAgainst}
                  </p>
                  <p className="text-xs text-blaze-text-muted">GD</p>
                </div>
              </div>
            </div>

            {/* Clean Sheets */}
            <div className="mb-4 p-3 bg-blaze-surface-light rounded-lg flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-blaze-blue" />
                <span className="text-sm text-blaze-text-secondary">Clean Sheets</span>
              </div>
              <span className="text-xl font-bold text-blaze-text">{cleanSheets}</span>
            </div>

            {/* Possession */}
            <div className="p-3 bg-blaze-surface-light rounded-lg flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Percent className="w-5 h-5 text-purple-400" />
                <span className="text-sm text-blaze-text-secondary">Avg Possession</span>
              </div>
              <span className="text-xl font-bold text-purple-400">{avgPossession}%</span>
            </div>
          </div>
        </div>

        {/* MIDDLE: Player Stats Carousel */}
        <div className="lg:col-span-5">
          <div className="bg-blaze-surface rounded-xl border border-blaze-border p-4 h-full">
            <h2 className="text-lg font-semibold text-blaze-text mb-4">Player Stats</h2>

            {playersWithStats.length > 0 ? (
              <>
                {/* Player Selector */}
                <div className="flex items-center justify-between mb-4">
                  <button
                    onClick={() => setCurrentPlayerIndex(prev => prev > 0 ? prev - 1 : playersWithStats.length - 1)}
                    className="p-2 hover:bg-blaze-surface-light rounded-lg transition-colors"
                  >
                    <ChevronLeft className="w-6 h-6 text-blaze-blue" />
                  </button>

                  <div className="text-center">
                    <div className="w-16 h-16 mx-auto bg-gradient-to-br from-blaze-blue to-blaze-green rounded-full flex items-center justify-center mb-2">
                      <span className="text-2xl font-bold text-white">
                        {currentPlayer?.number || '?'}
                      </span>
                    </div>
                    <p className="font-semibold text-blaze-text">{currentPlayer?.name}</p>
                    <p className="text-sm text-blaze-text-muted">{currentPlayer?.position || 'N/A'}</p>
                  </div>

                  <button
                    onClick={() => setCurrentPlayerIndex(prev => prev < playersWithStats.length - 1 ? prev + 1 : 0)}
                    className="p-2 hover:bg-blaze-surface-light rounded-lg transition-colors"
                  >
                    <ChevronRight className="w-6 h-6 text-blaze-blue" />
                  </button>
                </div>

                {/* Player indicator dots */}
                <div className="flex justify-center gap-1 mb-4">
                  {playersWithStats.slice(0, 10).map((_, idx) => (
                    <button
                      key={idx}
                      onClick={() => setCurrentPlayerIndex(idx)}
                      className={`w-2 h-2 rounded-full transition-colors ${
                        idx === currentPlayerIndex ? 'bg-blaze-blue' : 'bg-blaze-surface-light'
                      }`}
                    />
                  ))}
                  {playersWithStats.length > 10 && (
                    <span className="text-xs text-blaze-text-muted ml-1">+{playersWithStats.length - 10}</span>
                  )}
                </div>

                {/* Stats Grid */}
                {currentPlayer && (
                  <div className="grid grid-cols-2 gap-3">
                    <div className="bg-blaze-surface-light rounded-lg p-3 text-center">
                      <p className="text-2xl font-bold text-blaze-green">{currentPlayer.goals}</p>
                      <p className="text-xs text-blaze-text-muted">Goals</p>
                    </div>
                    <div className="bg-blaze-surface-light rounded-lg p-3 text-center">
                      <p className="text-2xl font-bold text-purple-400">{currentPlayer.assists}</p>
                      <p className="text-xs text-blaze-text-muted">Assists</p>
                    </div>
                    <div className="bg-blaze-surface-light rounded-lg p-3 text-center">
                      <p className="text-2xl font-bold text-blaze-blue">{currentPlayer.passAccuracy}%</p>
                      <p className="text-xs text-blaze-text-muted">Pass Accuracy</p>
                    </div>
                    <div className="bg-blaze-surface-light rounded-lg p-3 text-center">
                      <p className="text-2xl font-bold text-blaze-orange">{currentPlayer.tackles}</p>
                      <p className="text-xs text-blaze-text-muted">Tackles</p>
                    </div>
                    <div className="bg-blaze-surface-light rounded-lg p-3 text-center">
                      <p className="text-2xl font-bold text-emerald-400">{currentPlayer.xg.toFixed(2)}</p>
                      <p className="text-xs text-blaze-text-muted">xG</p>
                    </div>
                    <div className="bg-blaze-surface-light rounded-lg p-3 text-center">
                      <p className="text-2xl font-bold text-blaze-text">{currentPlayer.matchesPlayed}</p>
                      <p className="text-xs text-blaze-text-muted">Matches</p>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center justify-center h-48 text-blaze-text-muted">
                <p>No player stats available</p>
              </div>
            )}
          </div>
        </div>

        {/* RIGHT: Calendar */}
        <div className="lg:col-span-4">
          <div className="bg-blaze-surface rounded-xl border border-blaze-border p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-blaze-text flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-blaze-blue" />
                Match Schedule
              </h2>
              <button
                onClick={() => setShowAddMatch(true)}
                className="p-2 bg-blaze-blue/20 text-blaze-blue rounded-lg hover:bg-blaze-blue/30 transition-colors"
              >
                <Plus className="w-4 h-4" />
              </button>
            </div>

            {/* Month Navigation */}
            <div className="flex items-center justify-between mb-4">
              <button
                onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1))}
                className="p-1 hover:bg-blaze-surface-light rounded"
              >
                <ChevronLeft className="w-5 h-5 text-blaze-text-secondary" />
              </button>
              <span className="font-medium text-blaze-text">
                {currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </span>
              <button
                onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1))}
                className="p-1 hover:bg-blaze-surface-light rounded"
              >
                <ChevronRight className="w-5 h-5 text-blaze-text-secondary" />
              </button>
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7 gap-1 mb-2">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(day => (
                <div key={day} className="text-center text-xs text-blaze-text-muted py-1">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day, idx) => {
                const dayMatches = day ? getMatchesOnDay(day) : [];
                const isToday = day && new Date().toDateString() === new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day).toDateString();
                const isSelected = day === selectedDay;
                const hasUpcoming = dayMatches.some(m => isMatchUpcoming(m));
                const hasPlayed = dayMatches.some(m => !isMatchUpcoming(m));
                return (
                  <button
                    key={idx}
                    onClick={() => day && setSelectedDay(day === selectedDay ? null : day)}
                    disabled={!day}
                    className={`aspect-square flex flex-col items-center justify-center text-xs rounded-lg relative transition-all ${
                      day ? 'hover:bg-blaze-surface-light cursor-pointer' : ''
                    } ${isSelected ? 'bg-blaze-blue text-white font-bold ring-2 ring-blaze-blue ring-offset-1 ring-offset-blaze-surface' : ''
                    } ${isToday && !isSelected ? 'bg-blaze-blue/20 text-blaze-blue font-bold' : ''
                    } ${!isSelected && !isToday && day ? 'text-blaze-text-secondary' : ''}`}
                  >
                    {day}
                    {dayMatches.length > 0 && (
                      <div className="absolute bottom-0.5 flex gap-0.5">
                        {hasPlayed && <div className="w-1.5 h-1.5 bg-blaze-green rounded-full" />}
                        {hasUpcoming && <div className="w-1.5 h-1.5 bg-yellow-400 rounded-full" />}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected day matches or this month overview */}
            <div className="mt-4 pt-4 border-t border-blaze-border">
              {selectedDay ? (
                <>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs text-blaze-text-muted uppercase tracking-wide">
                      {currentMonth.toLocaleDateString('en-US', { month: 'short' })} {selectedDay}
                    </p>
                    <button
                      onClick={() => setSelectedDay(null)}
                      className="text-xs text-blaze-blue hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {selectedDayMatches.length > 0 ? (
                      selectedDayMatches.map(match => {
                        const upcoming = isMatchUpcoming(match);
                        return (
                          <div
                            key={match.id}
                            className={`flex items-center justify-between text-sm p-2 rounded-lg ${
                              upcoming ? 'bg-yellow-500/10 border border-yellow-500/20' : 'bg-blaze-surface-light'
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full ${upcoming ? 'bg-yellow-400' : 'bg-blaze-green'}`} />
                              <span className="text-blaze-text">vs {match.opponent}</span>
                            </div>
                            {upcoming ? (
                              <span className="text-xs text-yellow-400 font-medium px-2 py-0.5 bg-yellow-500/20 rounded">
                                Scheduled
                              </span>
                            ) : (
                              <span className="text-blaze-text font-bold">{match.homeScore}-{match.awayScore}</span>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-sm text-blaze-text-muted text-center py-2">No matches on this day</p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs text-blaze-text-muted uppercase tracking-wide mb-2">This Month</p>
                  <div className="space-y-2 max-h-32 overflow-y-auto">
                    {matches
                      .filter(m => {
                        const d = new Date(m.date);
                        return d.getMonth() === currentMonth.getMonth() && d.getFullYear() === currentMonth.getFullYear();
                      })
                      .slice(0, 5)
                      .map(match => {
                        const upcoming = isMatchUpcoming(match);
                        return (
                          <div key={match.id} className="flex items-center justify-between text-sm">
                            <span className="text-blaze-text-secondary">{new Date(match.date).getDate()}</span>
                            <span className="text-blaze-text truncate flex-1 mx-2">vs {match.opponent}</span>
                            {upcoming ? (
                              <span className="text-xs text-yellow-400">Scheduled</span>
                            ) : (
                              <span className="text-blaze-text-muted">{match.homeScore}-{match.awayScore}</span>
                            )}
                          </div>
                        );
                      })
                    }
                    {matches.filter(m => {
                      const d = new Date(m.date);
                      return d.getMonth() === currentMonth.getMonth() && d.getFullYear() === currentMonth.getFullYear();
                    }).length === 0 && (
                      <p className="text-sm text-blaze-text-muted text-center">No matches this month</p>
                    )}
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: League Table & Recent Matches */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* League Table */}
        <div className="bg-blaze-surface rounded-xl border border-blaze-border p-4">
          <h2 className="text-lg font-semibold text-blaze-text mb-4">League Table</h2>
          {leagueTables.length > 0 && leagueTables[0].standings.length > 0 ? (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-blaze-border">
                    <th className="text-left py-2 px-2 text-blaze-text-secondary">#</th>
                    <th className="text-left py-2 px-2 text-blaze-text-secondary">Team</th>
                    <th className="text-center py-2 px-2 text-blaze-text-secondary">P</th>
                    <th className="text-center py-2 px-2 text-blaze-text-secondary">W</th>
                    <th className="text-center py-2 px-2 text-blaze-text-secondary">D</th>
                    <th className="text-center py-2 px-2 text-blaze-text-secondary">L</th>
                    <th className="text-center py-2 px-2 text-blaze-text-secondary">GD</th>
                    <th className="text-center py-2 px-2 text-blaze-text-secondary">Pts</th>
                  </tr>
                </thead>
                <tbody>
                  {leagueTables[0].standings.map((standing) => (
                    <tr
                      key={standing.id}
                      className={`border-b border-blaze-border last:border-0 ${standing.isOurTeam ? 'bg-blaze-blue/10' : ''}`}
                    >
                      <td className="py-2 px-2 text-blaze-text">{standing.position}</td>
                      <td className={`py-2 px-2 truncate max-w-[120px] ${standing.isOurTeam ? 'text-blaze-blue font-medium' : 'text-blaze-text'}`}>
                        {standing.teamName}
                      </td>
                      <td className="text-center py-2 px-2 text-blaze-text-secondary">{standing.played}</td>
                      <td className="text-center py-2 px-2 text-blaze-text-secondary">{standing.won}</td>
                      <td className="text-center py-2 px-2 text-blaze-text-secondary">{standing.drawn}</td>
                      <td className="text-center py-2 px-2 text-blaze-text-secondary">{standing.lost}</td>
                      <td className="text-center py-2 px-2 text-blaze-text-secondary">
                        {standing.goalDifference >= 0 ? '+' : ''}{standing.goalDifference}
                      </td>
                      <td className="text-center py-2 px-2 font-medium text-blaze-text">{standing.points}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="text-xs text-blaze-text-muted mt-2">{leagueTables[0].leagueName}</p>
            </div>
          ) : (
            <div className="text-center py-8 text-blaze-text-muted">
              <p>No league data available</p>
              <Link href="/team-stats" className="text-sm text-blaze-blue hover:underline mt-2 inline-block">
                Add league standings
              </Link>
            </div>
          )}
        </div>

        {/* Recent Matches */}
        <div className="bg-blaze-surface rounded-xl border border-blaze-border p-4">
          <h2 className="text-lg font-semibold text-blaze-text mb-4">Recent Matches</h2>
          <div className="space-y-2">
            {matches.slice(0, 5).map((match) => (
              <button
                key={match.id}
                onClick={() => router.push(`/team-stats?match=${match.id}`)}
                className="w-full flex items-center justify-between p-3 bg-blaze-surface-light rounded-lg hover:bg-blaze-blue/10 transition-colors text-left"
              >
                <div className="flex items-center gap-3">
                  <span className={`w-2 h-2 rounded-full ${
                    match.homeScore > match.awayScore ? 'bg-blaze-green' :
                    match.homeScore < match.awayScore ? 'bg-red-500' : 'bg-yellow-500'
                  }`} />
                  <div>
                    <p className="font-medium text-blaze-text">vs {match.opponent}</p>
                    <p className="text-xs text-blaze-text-muted">
                      {new Date(match.date).toLocaleDateString()} • {match.team}
                    </p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-xl font-bold text-blaze-text">{match.homeScore} - {match.awayScore}</p>
                  <p className={`text-xs font-medium ${
                    match.homeScore > match.awayScore ? 'text-blaze-green' :
                    match.homeScore < match.awayScore ? 'text-red-400' : 'text-yellow-400'
                  }`}>
                    {match.homeScore > match.awayScore ? 'WIN' :
                     match.homeScore < match.awayScore ? 'LOSS' : 'DRAW'}
                  </p>
                </div>
              </button>
            ))}
            {matches.length === 0 && (
              <div className="text-center py-8 text-blaze-text-muted">
                No matches recorded yet
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Add Match Modal */}
      {showAddMatch && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-blaze-surface rounded-xl border border-blaze-border p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-blaze-text">Add Match</h2>
              <button onClick={() => setShowAddMatch(false)} className="text-blaze-text-muted hover:text-blaze-text">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleAddMatch} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Date *</label>
                <input
                  type="datetime-local"
                  required
                  value={newMatch.date}
                  onChange={(e) => setNewMatch({ ...newMatch, date: e.target.value })}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Opponent *</label>
                <input
                  type="text"
                  required
                  value={newMatch.opponent}
                  onChange={(e) => setNewMatch({ ...newMatch, opponent: e.target.value })}
                  placeholder="e.g., Riverside FC"
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Team</label>
                <select
                  value={newMatch.team}
                  onChange={(e) => setNewMatch({ ...newMatch, team: e.target.value })}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                >
                  {Array.from(new Set(['School Varsity', 'YPL U18', 'First Team', ...matches.map(m => m.team).filter(Boolean)])).map(t => (
                    <option key={t} value={t}>{t}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Venue</label>
                <input
                  type="text"
                  value={newMatch.venue}
                  onChange={(e) => setNewMatch({ ...newMatch, venue: e.target.value })}
                  placeholder="e.g., Home Stadium"
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Our Score</label>
                  <input
                    type="number"
                    min="0"
                    value={newMatch.homeScore}
                    onChange={(e) => setNewMatch({ ...newMatch, homeScore: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Their Score</label>
                  <input
                    type="number"
                    min="0"
                    value={newMatch.awayScore}
                    onChange={(e) => setNewMatch({ ...newMatch, awayScore: parseInt(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                  />
                </div>
              </div>
              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowAddMatch(false)}
                  className="px-4 py-2 text-blaze-text-secondary hover:text-blaze-text transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-all"
                >
                  Add Match
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Join Team Modal */}
      {showJoinTeamModal && (
        <div className="fixed inset-0 bg-black/70 backdrop-blur-sm flex items-center justify-center z-50">
          <div className="bg-blaze-surface rounded-xl border border-blaze-border p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold text-blaze-text">Join a Team</h2>
              <button onClick={() => setShowJoinTeamModal(false)} className="text-blaze-text-muted hover:text-blaze-text">
                <X className="w-5 h-5" />
              </button>
            </div>

            {coachTeams.length === 0 && (
              <div className="mb-4 p-3 bg-yellow-500/10 border border-yellow-500/30 rounded-lg">
                <p className="text-sm text-yellow-400">
                  You haven't joined any teams yet. Enter a team access code to get started.
                </p>
              </div>
            )}

            <form onSubmit={handleJoinTeam} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Team Access Code</label>
                <input
                  type="text"
                  required
                  value={teamCode}
                  onChange={(e) => {
                    setTeamCode(e.target.value.toUpperCase());
                    setJoinError('');
                  }}
                  placeholder="e.g., ABC123"
                  maxLength={6}
                  className="w-full px-4 py-3 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text text-center text-2xl tracking-widest font-mono uppercase focus:ring-2 focus:ring-blaze-blue focus:border-transparent"
                />
                <p className="mt-1 text-xs text-blaze-text-muted">
                  Ask your team administrator for the 6-character team code
                </p>
              </div>

              {joinError && (
                <div className="p-3 bg-red-500/10 border border-red-500/30 rounded-lg">
                  <p className="text-sm text-red-400">{joinError}</p>
                </div>
              )}

              <div className="flex justify-end space-x-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowJoinTeamModal(false);
                    setTeamCode('');
                    setJoinError('');
                  }}
                  className="px-4 py-2 text-blaze-text-secondary hover:text-blaze-text transition-colors"
                >
                  {coachTeams.length > 0 ? 'Cancel' : 'Skip for now'}
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light transition-all"
                >
                  Join Team
                </button>
              </div>
            </form>

            {coachTeams.length > 0 && (
              <div className="mt-6 pt-4 border-t border-blaze-border">
                <p className="text-xs text-blaze-text-muted uppercase tracking-wide mb-2">Your Teams</p>
                <div className="space-y-2">
                  {coachTeams.map(team => (
                    <div key={team.id} className="flex items-center justify-between p-2 bg-blaze-surface-light rounded-lg">
                      <div className="flex items-center gap-2">
                        <Users className="w-4 h-4 text-blaze-blue" />
                        <span className="text-sm text-blaze-text">{team.name}</span>
                      </div>
                      <span className="text-xs text-blaze-text-muted font-mono">{team.teamCode}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// RPE Labels for quick training log
const RPE_LABELS: Record<number, string> = {
  0: 'Rest',
  1: 'Very easy',
  2: 'Easy',
  3: 'Moderate',
  4: 'Somewhat hard',
  5: 'Hard',
  6: 'Hard+',
  7: 'Very Hard',
  8: 'Very Hard+',
  9: 'Near Max',
  10: 'Maximal',
};

// Player Dashboard Component - Similar to Coach but without other players' stats
function PlayerDashboard({ user, players, allStats, matches, leagueTables }: {
  user: any;
  players: Player[];
  allStats: PlayerStats[];
  matches: Match[];
  leagueTables: LeagueTable[];
}) {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [teamKpiIndex, setTeamKpiIndex] = useState(0);
  const [leagueTableIndex, setLeagueTableIndex] = useState(0);

  // Quick Training Log state
  const [workloadEntry, setWorkloadEntry] = useState({
    date: new Date().toISOString().split('T')[0],
    duration: 90,
    rpe: 5,
  });
  const [logSuccess, setLogSuccess] = useState(false);

  // Handle quick log submission (stores in localStorage for now)
  function handleQuickLog() {
    if (workloadEntry.duration === 0) return;

    // Get existing logs from localStorage
    const existingLogs = JSON.parse(localStorage.getItem('trainingLogs') || '[]');

    // Check if entry for this date exists
    const existingIdx = existingLogs.findIndex((l: any) => l.date === workloadEntry.date);
    if (existingIdx >= 0) {
      existingLogs[existingIdx] = { ...workloadEntry, load: workloadEntry.duration * workloadEntry.rpe };
    } else {
      existingLogs.push({ ...workloadEntry, load: workloadEntry.duration * workloadEntry.rpe });
    }

    localStorage.setItem('trainingLogs', JSON.stringify(existingLogs));

    // Show success feedback
    setLogSuccess(true);
    setTimeout(() => setLogSuccess(false), 2000);

    // Reset form with today's date
    setWorkloadEntry({
      date: new Date().toISOString().split('T')[0],
      duration: 90,
      rpe: 5,
    });
  }

  const currentPlayer = user?.playerId ? players.find(p => p.id === user.playerId) : null;
  // Only full-match stats (half === null) to avoid double-counting per-half breakdowns
  const myStats = user?.playerId
    ? allStats.filter(s => s.playerId === user.playerId && (s.half === null || s.half === undefined))
    : [];

  // Get unique teams from matches
  const teams = Array.from(new Set(matches.map(m => m.team)));
  const currentTeamForKpi = teams[teamKpiIndex] || teams[0];

  // Filter matches by team for KPIs
  const teamMatches = matches.filter(m => m.team === currentTeamForKpi);

  // Team colors for calendar — known teams get fixed colors, others get auto-assigned
  const PALETTE = ['bg-blaze-blue', 'bg-purple-500', 'bg-blaze-green', 'bg-amber-500', 'bg-rose-500', 'bg-cyan-500', 'bg-indigo-500', 'bg-teal-500'];
  const KNOWN_COLORS: Record<string, string> = {
    'School Varsity': 'bg-blaze-blue',
    'YPL U18': 'bg-purple-500',
    'First Team': 'bg-blaze-green',
  };
  const teamColors: Record<string, string> = {};
  let colorIdx = 0;
  teams.forEach(t => {
    if (KNOWN_COLORS[t]) {
      teamColors[t] = KNOWN_COLORS[t];
    } else {
      teamColors[t] = PALETTE[colorIdx % PALETTE.length];
      colorIdx++;
    }
  });

  // Calculate team KPIs for selected team
  const totalMatches = teamMatches.length;
  const wins = teamMatches.filter(m => m.homeScore > m.awayScore).length;
  const draws = teamMatches.filter(m => m.homeScore === m.awayScore).length;
  const losses = teamMatches.filter(m => m.homeScore < m.awayScore).length;
  const goalsFor = teamMatches.reduce((sum, m) => sum + m.homeScore, 0);
  const goalsAgainst = teamMatches.reduce((sum, m) => sum + m.awayScore, 0);
  const totalPoints = (wins * 3) + draws;
  const pointsPerGame = totalMatches > 0 ? (totalPoints / totalMatches).toFixed(2) : '0.00';
  const cleanSheets = teamMatches.filter(m => m.awayScore === 0).length;

  // My personal stats
  const myGoals = myStats.reduce((sum, s) => sum + s.goals, 0);
  const myAssists = myStats.reduce((sum, s) => sum + s.assists, 0);
  const myMatchCount = new Set(myStats.map(s => s.matchId)).size;
  const myMinutes = myStats.reduce((sum, s) => sum + s.minutesPlayed, 0);
  const myPassesCompleted = myStats.reduce((sum, s) => sum + s.passesCompleted, 0);
  const myPassesAttempted = myStats.reduce((sum, s) => sum + s.passesAttempted, 0);
  const myPassAccuracy = myPassesAttempted > 0 ? Math.round((myPassesCompleted / myPassesAttempted) * 100) : 0;
  const myXg = myStats.reduce((sum, s) => sum + (s.xg || 0), 0);
  const myTackles = myStats.reduce((sum, s) => sum + s.tackles, 0);
  const myTacklesWon = myStats.reduce((sum, s) => sum + s.tacklesWon, 0);
  const myTackleSuccess = myTackles > 0 ? Math.round((myTacklesWon / myTackles) * 100) : 0;

  // Calendar helpers
  const getDaysInMonth = (date: Date) => {
    const year = date.getFullYear();
    const month = date.getMonth();
    const firstDay = new Date(year, month, 1);
    const lastDay = new Date(year, month + 1, 0);
    const daysInMonth = lastDay.getDate();
    const startingDay = firstDay.getDay();
    return { daysInMonth, startingDay };
  };

  const getMatchesOnDay = (day: number | null) => {
    if (!day) return [];
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    return matches.filter(m => {
      const matchDate = new Date(m.date);
      return matchDate.getFullYear() === year &&
             matchDate.getMonth() === month &&
             matchDate.getDate() === day;
    });
  };

  const isMatchUpcoming = (match: Match) => {
    const matchDate = new Date(match.date);
    const now = new Date();
    matchDate.setHours(0, 0, 0, 0);
    now.setHours(0, 0, 0, 0);
    return matchDate >= now;
  };

  const { daysInMonth, startingDay } = getDaysInMonth(currentMonth);
  const calendarDays: (number | null)[] = [];
  for (let i = 0; i < startingDay; i++) {
    calendarDays.push(null);
  }
  for (let i = 1; i <= daysInMonth; i++) {
    calendarDays.push(i);
  }

  const selectedDayMatches = getMatchesOnDay(selectedDay);

  // Get league tables for navigation
  const currentLeagueTable = leagueTables[leagueTableIndex];

  return (
    <div className="max-w-7xl mx-auto">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-3xl font-bold text-blaze-text">{user?.name ? `${user.name}'s Dashboard` : 'My Dashboard'}</h1>
        <p className="text-blaze-text-secondary">Welcome back, {user?.name}!</p>
      </div>

      {/* Quick Training Log - Prominent placement for easy access */}
      <div className={`mb-6 border rounded-xl p-4 transition-all ${
        logSuccess
          ? 'bg-green-500/20 border-green-500/50'
          : 'bg-gradient-to-r from-blaze-blue/10 to-blaze-green/10 border-blaze-blue/30'
      }`}>
        <div className="flex items-center gap-2 mb-3">
          {logSuccess ? (
            <>
              <CheckCircle className="w-5 h-5 text-green-500" />
              <h3 className="font-semibold text-green-500">Training Logged!</h3>
            </>
          ) : (
            <>
              <Zap className="w-5 h-5 text-blaze-blue" />
              <h3 className="font-semibold text-blaze-text">Quick Training Log</h3>
              <span className="text-xs text-blaze-text-muted ml-auto">Log your session right after training</span>
            </>
          )}
        </div>

        <div className="grid grid-cols-2 md:grid-cols-12 gap-3 items-end">
          {/* Date */}
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-blaze-text-secondary mb-1">Date</label>
            <input
              type="date"
              value={workloadEntry.date}
              onChange={(e) => setWorkloadEntry({ ...workloadEntry, date: e.target.value })}
              className="w-full px-3 py-2 bg-blaze-surface border border-blaze-border rounded-lg text-blaze-text text-sm"
            />
          </div>

          {/* Duration */}
          <div className="md:col-span-2">
            <label className="block text-xs font-medium text-blaze-text-secondary mb-1">Duration (min)</label>
            <input
              type="number"
              value={workloadEntry.duration}
              onChange={(e) => setWorkloadEntry({ ...workloadEntry, duration: Number(e.target.value) || 0 })}
              className="w-full px-3 py-2 bg-blaze-surface border border-blaze-border rounded-lg text-blaze-text text-center font-semibold"
              min={0}
              max={300}
              placeholder="90"
            />
          </div>

          {/* RPE Slider */}
          <div className="col-span-2 md:col-span-5">
            <label className="block text-xs font-medium text-blaze-text-secondary mb-1">
              RPE: <span className={`text-lg font-bold ${
                workloadEntry.rpe <= 3 ? 'text-green-500' :
                workloadEntry.rpe <= 5 ? 'text-yellow-500' :
                workloadEntry.rpe <= 7 ? 'text-orange-500' : 'text-red-500'
              }`}>{workloadEntry.rpe}</span>
              <span className="text-blaze-text-muted ml-1">({RPE_LABELS[workloadEntry.rpe]})</span>
            </label>
            <input
              type="range"
              min={0}
              max={10}
              value={workloadEntry.rpe}
              onChange={(e) => setWorkloadEntry({ ...workloadEntry, rpe: Number(e.target.value) })}
              className="w-full h-3 rounded-lg appearance-none cursor-pointer"
              style={{
                background: `linear-gradient(to right,
                  ${workloadEntry.rpe <= 3 ? '#22c55e' : workloadEntry.rpe <= 5 ? '#eab308' : workloadEntry.rpe <= 7 ? '#f97316' : '#ef4444'} 0%,
                  ${workloadEntry.rpe <= 3 ? '#22c55e' : workloadEntry.rpe <= 5 ? '#eab308' : workloadEntry.rpe <= 7 ? '#f97316' : '#ef4444'} ${(workloadEntry.rpe / 10) * 100}%,
                  #374151 ${(workloadEntry.rpe / 10) * 100}%,
                  #374151 100%)`,
              }}
            />
            <div className="flex justify-between text-xs text-blaze-text-muted mt-0.5">
              <span>Rest</span>
              <span>Moderate</span>
              <span>Max</span>
            </div>
          </div>

          {/* Daily Load Preview & Save */}
          <div className="col-span-2 md:col-span-3 flex items-center gap-3">
            <div className="text-center flex-1">
              <p className="text-xs text-blaze-text-muted">Load</p>
              <p className="text-xl font-bold text-blaze-blue">{workloadEntry.duration * workloadEntry.rpe}</p>
            </div>
            <button
              onClick={handleQuickLog}
              disabled={workloadEntry.duration === 0}
              className={`px-5 py-2.5 rounded-lg font-medium transition-all flex items-center gap-2 ${
                workloadEntry.duration > 0
                  ? 'bg-blaze-blue text-white hover:bg-blaze-blue-light hover:shadow-glow-blue'
                  : 'bg-blaze-surface-light text-blaze-text-muted cursor-not-allowed'
              }`}
            >
              <Plus className="w-4 h-4" />
              Log
            </button>
          </div>
        </div>

        <p className="text-xs text-blaze-text-muted mt-2 text-center md:text-left">
          Track your training to monitor your ACWR (Acute:Chronic Workload Ratio) • <Link href="/fitness" className="text-blaze-blue hover:underline">View full Recovery & Fitness</Link>
        </p>
      </div>

      {/* Main Grid: 3 columns */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 mb-6">

        {/* LEFT: Team KPIs with navigation */}
        <div className="lg:col-span-3 space-y-4">
          <div className="bg-blaze-surface rounded-xl border border-blaze-border p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-blaze-text flex items-center gap-2">
                <Trophy className="w-5 h-5 text-yellow-400" />
                Team KPIs
              </h2>
              {teams.length > 1 && (
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setTeamKpiIndex(prev => prev > 0 ? prev - 1 : teams.length - 1)}
                    className="p-1 hover:bg-blaze-surface-light rounded"
                  >
                    <ChevronLeft className="w-4 h-4 text-blaze-text-secondary" />
                  </button>
                  <button
                    onClick={() => setTeamKpiIndex(prev => prev < teams.length - 1 ? prev + 1 : 0)}
                    className="p-1 hover:bg-blaze-surface-light rounded"
                  >
                    <ChevronRight className="w-4 h-4 text-blaze-text-secondary" />
                  </button>
                </div>
              )}
            </div>

            {/* Current team indicator */}
            <div className="mb-4 px-3 py-2 bg-blaze-blue/20 text-blaze-blue rounded-lg text-center text-sm font-medium">
              {currentTeamForKpi}
              {teams.length > 1 && <span className="text-xs ml-2 opacity-70">({teamKpiIndex + 1}/{teams.length})</span>}
            </div>

            {/* Record */}
            <div className="mb-4">
              <p className="text-xs text-blaze-text-muted uppercase tracking-wide mb-2">Record</p>
              <div className="flex items-center gap-2">
                <span className="px-3 py-1.5 bg-blaze-green/20 text-blaze-green rounded-lg font-bold">{wins}W</span>
                <span className="px-3 py-1.5 bg-yellow-500/20 text-yellow-400 rounded-lg font-bold">{draws}D</span>
                <span className="px-3 py-1.5 bg-red-500/20 text-red-400 rounded-lg font-bold">{losses}L</span>
              </div>
            </div>

            {/* Points Per Game */}
            <div className="mb-4 p-3 bg-blaze-surface-light rounded-lg">
              <div className="flex items-center justify-between">
                <span className="text-sm text-blaze-text-secondary">Points Per Game</span>
                <span className="text-xl font-bold text-blaze-blue">{pointsPerGame}</span>
              </div>
              <p className="text-xs text-blaze-text-muted mt-1">{totalPoints} pts / {totalMatches} games</p>
            </div>

            {/* Goals */}
            <div className="mb-4 p-3 bg-blaze-surface-light rounded-lg">
              <p className="text-xs text-blaze-text-muted uppercase tracking-wide mb-2">Goals</p>
              <div className="flex items-center justify-between">
                <div className="text-center">
                  <p className="text-2xl font-bold text-blaze-green">{goalsFor}</p>
                  <p className="text-xs text-blaze-text-muted">GF</p>
                </div>
                <div className="text-center">
                  <p className="text-2xl font-bold text-red-400">{goalsAgainst}</p>
                  <p className="text-xs text-blaze-text-muted">GA</p>
                </div>
                <div className="text-center">
                  <p className={`text-2xl font-bold ${goalsFor - goalsAgainst >= 0 ? 'text-blaze-green' : 'text-red-400'}`}>
                    {goalsFor - goalsAgainst >= 0 ? '+' : ''}{goalsFor - goalsAgainst}
                  </p>
                  <p className="text-xs text-blaze-text-muted">GD</p>
                </div>
              </div>
            </div>

            {/* Clean Sheets */}
            <div className="p-3 bg-blaze-surface-light rounded-lg flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Shield className="w-5 h-5 text-blaze-blue" />
                <span className="text-sm text-blaze-text-secondary">Clean Sheets</span>
              </div>
              <span className="text-xl font-bold text-blaze-text">{cleanSheets}</span>
            </div>
          </div>
        </div>

        {/* MIDDLE: My Personal Stats */}
        <div className="lg:col-span-5">
          <div className="bg-blaze-surface rounded-xl border border-blaze-border p-4 h-full">
            {/* Player Card Header */}
            <div className="flex items-center gap-4 mb-4 pb-4 border-b border-blaze-border">
              <div className="w-16 h-16 bg-gradient-to-br from-blaze-blue to-blaze-green rounded-full flex items-center justify-center">
                <span className="text-2xl font-bold text-white">{currentPlayer?.number || '?'}</span>
              </div>
              <div>
                <h2 className="text-lg font-semibold text-blaze-text">{currentPlayer?.name || user?.name}</h2>
                <p className="text-sm text-blaze-text-muted">{currentPlayer?.position || 'Position not set'}</p>
              </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-2 gap-3">
              <div className="bg-blaze-surface-light rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-blaze-green">{myGoals}</p>
                <p className="text-xs text-blaze-text-muted">Goals</p>
              </div>
              <div className="bg-blaze-surface-light rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-purple-400">{myAssists}</p>
                <p className="text-xs text-blaze-text-muted">Assists</p>
              </div>
              <div className="bg-blaze-surface-light rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-blaze-blue">{myPassAccuracy}%</p>
                <p className="text-xs text-blaze-text-muted">Pass Accuracy</p>
              </div>
              <div className="bg-blaze-surface-light rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-blaze-orange">{myTackleSuccess}%</p>
                <p className="text-xs text-blaze-text-muted">Tackle Success</p>
              </div>
              <div className="bg-blaze-surface-light rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-emerald-400">{myXg.toFixed(2)}</p>
                <p className="text-xs text-blaze-text-muted">xG</p>
              </div>
              <div className="bg-blaze-surface-light rounded-lg p-3 text-center">
                <p className="text-2xl font-bold text-blaze-text">{myMatchCount}</p>
                <p className="text-xs text-blaze-text-muted">Matches</p>
              </div>
            </div>

            {/* Performance Summary */}
            <div className="mt-4 p-3 bg-blaze-surface-light rounded-lg">
              <div className="flex justify-between items-center">
                <span className="text-sm text-blaze-text-secondary">Minutes Played</span>
                <span className="font-bold text-blaze-text">{myMinutes}</span>
              </div>
              <div className="flex justify-between items-center mt-2">
                <span className="text-sm text-blaze-text-secondary">Goals - xG</span>
                <span className={`font-bold ${myGoals - myXg >= 0 ? 'text-blaze-green' : 'text-red-400'}`}>
                  {myGoals - myXg >= 0 ? '+' : ''}{(myGoals - myXg).toFixed(2)}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* RIGHT: Calendar - All teams color coded */}
        <div className="lg:col-span-4">
          <div className="bg-blaze-surface rounded-xl border border-blaze-border p-4">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-blaze-text flex items-center gap-2">
                <CalendarIcon className="w-5 h-5 text-blaze-blue" />
                Match Schedule
              </h2>
            </div>

            {/* Team Legend */}
            <div className="flex flex-wrap gap-2 mb-3">
              {teams.map(team => (
                <div key={team} className="flex items-center gap-1 text-xs">
                  <div className={`w-2 h-2 rounded-full ${teamColors[team] || 'bg-gray-500'}`} />
                  <span className="text-blaze-text-muted">{team}</span>
                </div>
              ))}
            </div>

            {/* Month Navigation */}
            <div className="flex items-center justify-between mb-4">
              <button
                onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() - 1))}
                className="p-1 hover:bg-blaze-surface-light rounded"
              >
                <ChevronLeft className="w-5 h-5 text-blaze-text-secondary" />
              </button>
              <span className="font-medium text-blaze-text">
                {currentMonth.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}
              </span>
              <button
                onClick={() => setCurrentMonth(new Date(currentMonth.getFullYear(), currentMonth.getMonth() + 1))}
                className="p-1 hover:bg-blaze-surface-light rounded"
              >
                <ChevronRight className="w-5 h-5 text-blaze-text-secondary" />
              </button>
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7 gap-1 mb-2">
              {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(day => (
                <div key={day} className="text-center text-xs text-blaze-text-muted py-1">
                  {day}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map((day, idx) => {
                const dayMatches = day ? getMatchesOnDay(day) : [];
                const isToday = day && new Date().toDateString() === new Date(currentMonth.getFullYear(), currentMonth.getMonth(), day).toDateString();
                const isSelected = day === selectedDay;
                return (
                  <button
                    key={idx}
                    onClick={() => day && setSelectedDay(day === selectedDay ? null : day)}
                    disabled={!day}
                    className={`aspect-square flex flex-col items-center justify-center text-xs rounded-lg relative transition-all ${
                      day ? 'hover:bg-blaze-surface-light cursor-pointer' : ''
                    } ${isSelected ? 'bg-blaze-blue text-white font-bold ring-2 ring-blaze-blue ring-offset-1 ring-offset-blaze-surface' : ''
                    } ${isToday && !isSelected ? 'bg-blaze-blue/20 text-blaze-blue font-bold' : ''
                    } ${!isSelected && !isToday && day ? 'text-blaze-text-secondary' : ''}`}
                  >
                    {day}
                    {dayMatches.length > 0 && (
                      <div className="absolute bottom-0.5 flex gap-0.5">
                        {dayMatches.map((m, i) => (
                          <div key={i} className={`w-1.5 h-1.5 rounded-full ${teamColors[m.team] || 'bg-gray-500'}`} />
                        ))}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Selected day matches or this month overview */}
            <div className="mt-4 pt-4 border-t border-blaze-border">
              {selectedDay ? (
                <>
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-xs text-blaze-text-muted uppercase tracking-wide">
                      {currentMonth.toLocaleDateString('en-US', { month: 'short' })} {selectedDay}
                    </p>
                    <button
                      onClick={() => setSelectedDay(null)}
                      className="text-xs text-blaze-blue hover:underline"
                    >
                      Clear
                    </button>
                  </div>
                  <div className="space-y-2 max-h-24 overflow-y-auto">
                    {selectedDayMatches.length > 0 ? (
                      selectedDayMatches.map(match => {
                        const upcoming = isMatchUpcoming(match);
                        return (
                          <div
                            key={match.id}
                            className="flex items-center justify-between text-sm p-2 rounded-lg bg-blaze-surface-light"
                          >
                            <div className="flex items-center gap-2">
                              <span className={`w-2 h-2 rounded-full ${teamColors[match.team] || 'bg-gray-500'}`} />
                              <span className="text-blaze-text">vs {match.opponent}</span>
                            </div>
                            {upcoming ? (
                              <span className="text-xs text-yellow-400 font-medium">Scheduled</span>
                            ) : (
                              <span className="text-blaze-text font-bold">{match.homeScore}-{match.awayScore}</span>
                            )}
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-sm text-blaze-text-muted text-center py-2">No matches</p>
                    )}
                  </div>
                </>
              ) : (
                <>
                  <p className="text-xs text-blaze-text-muted uppercase tracking-wide mb-2">This Month</p>
                  <div className="space-y-2 max-h-24 overflow-y-auto">
                    {matches
                      .filter(m => {
                        const d = new Date(m.date);
                        return d.getMonth() === currentMonth.getMonth() && d.getFullYear() === currentMonth.getFullYear();
                      })
                      .slice(0, 5)
                      .map(match => (
                        <div key={match.id} className="flex items-center justify-between text-sm">
                          <div className="flex items-center gap-2">
                            <span className={`w-2 h-2 rounded-full ${teamColors[match.team] || 'bg-gray-500'}`} />
                            <span className="text-blaze-text-secondary">{new Date(match.date).getDate()}</span>
                            <span className="text-blaze-text truncate">vs {match.opponent}</span>
                          </div>
                          {isMatchUpcoming(match) ? (
                            <span className="text-xs text-yellow-400">Scheduled</span>
                          ) : (
                            <span className="text-blaze-text-muted">{match.homeScore}-{match.awayScore}</span>
                          )}
                        </div>
                      ))
                    }
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Row: League Table & All Matches */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* League Table with navigation */}
        <div className="bg-blaze-surface rounded-xl border border-blaze-border p-4">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-lg font-semibold text-blaze-text">League Table</h2>
            {leagueTables.length > 1 && (
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setLeagueTableIndex(prev => prev > 0 ? prev - 1 : leagueTables.length - 1)}
                  className="p-1 hover:bg-blaze-surface-light rounded"
                >
                  <ChevronLeft className="w-4 h-4 text-blaze-text-secondary" />
                </button>
                <span className="text-xs text-blaze-text-muted">
                  {leagueTableIndex + 1}/{leagueTables.length}
                </span>
                <button
                  onClick={() => setLeagueTableIndex(prev => prev < leagueTables.length - 1 ? prev + 1 : 0)}
                  className="p-1 hover:bg-blaze-surface-light rounded"
                >
                  <ChevronRight className="w-4 h-4 text-blaze-text-secondary" />
                </button>
              </div>
            )}
          </div>

          {currentLeagueTable && currentLeagueTable.standings.length > 0 ? (
            <>
              <p className="text-sm text-blaze-blue mb-3">{currentLeagueTable.leagueName} - {currentLeagueTable.ourTeam}</p>
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="border-b border-blaze-border">
                      <th className="text-left py-2 px-2 text-blaze-text-secondary">#</th>
                      <th className="text-left py-2 px-2 text-blaze-text-secondary">Team</th>
                      <th className="text-center py-2 px-2 text-blaze-text-secondary">P</th>
                      <th className="text-center py-2 px-2 text-blaze-text-secondary">W</th>
                      <th className="text-center py-2 px-2 text-blaze-text-secondary">D</th>
                      <th className="text-center py-2 px-2 text-blaze-text-secondary">L</th>
                      <th className="text-center py-2 px-2 text-blaze-text-secondary">GD</th>
                      <th className="text-center py-2 px-2 text-blaze-text-secondary">Pts</th>
                    </tr>
                  </thead>
                  <tbody>
                    {currentLeagueTable.standings.map((standing) => (
                      <tr
                        key={standing.id}
                        className={`border-b border-blaze-border last:border-0 ${standing.isOurTeam ? 'bg-blaze-blue/10' : ''}`}
                      >
                        <td className="py-2 px-2 text-blaze-text">{standing.position}</td>
                        <td className={`py-2 px-2 truncate max-w-[120px] ${standing.isOurTeam ? 'text-blaze-blue font-medium' : 'text-blaze-text'}`}>
                          {standing.teamName}
                        </td>
                        <td className="text-center py-2 px-2 text-blaze-text-secondary">{standing.played}</td>
                        <td className="text-center py-2 px-2 text-blaze-text-secondary">{standing.won}</td>
                        <td className="text-center py-2 px-2 text-blaze-text-secondary">{standing.drawn}</td>
                        <td className="text-center py-2 px-2 text-blaze-text-secondary">{standing.lost}</td>
                        <td className="text-center py-2 px-2 text-blaze-text-secondary">
                          {standing.goalDifference >= 0 ? '+' : ''}{standing.goalDifference}
                        </td>
                        <td className="text-center py-2 px-2 font-medium text-blaze-text">{standing.points}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          ) : (
            <div className="text-center py-8 text-blaze-text-muted">
              <p>No league data available</p>
            </div>
          )}
        </div>

        {/* All Matches - Single scrollable list */}
        <div className="bg-blaze-surface rounded-xl border border-blaze-border p-4">
          <h2 className="text-lg font-semibold text-blaze-text mb-4">All My Matches</h2>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {matches.length > 0 ? matches.map((match) => {
              const upcoming = isMatchUpcoming(match);
              return (
                <div
                  key={match.id}
                  className="flex items-center justify-between p-3 bg-blaze-surface-light rounded-lg"
                >
                  <div className="flex items-center gap-3">
                    <span className={`w-2 h-8 rounded-full ${teamColors[match.team] || 'bg-gray-500'}`} />
                    <div>
                      <p className="font-medium text-blaze-text">vs {match.opponent}</p>
                      <p className="text-xs text-blaze-text-muted">
                        {new Date(match.date).toLocaleDateString()} • {match.team}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    {upcoming ? (
                      <span className="text-sm text-yellow-400 font-medium px-2 py-1 bg-yellow-500/20 rounded">
                        Scheduled
                      </span>
                    ) : (
                      <>
                        <p className="text-xl font-bold text-blaze-text">{match.homeScore} - {match.awayScore}</p>
                        <p className={`text-xs font-medium ${
                          match.homeScore > match.awayScore ? 'text-blaze-green' :
                          match.homeScore < match.awayScore ? 'text-red-400' : 'text-yellow-400'
                        }`}>
                          {match.homeScore > match.awayScore ? 'WIN' :
                           match.homeScore < match.awayScore ? 'LOSS' : 'DRAW'}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              );
            }) : (
              <div className="text-center py-8 text-blaze-text-muted">
                No matches recorded yet
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
