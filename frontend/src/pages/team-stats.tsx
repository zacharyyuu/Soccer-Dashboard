import { useEffect, useState } from 'react';
import { Check, Square, CheckSquare, ChevronLeft, ChevronRight } from 'lucide-react';
import { matchesAPI, statsAPI, playersAPI, leagueAPI, teamsAPI } from '@/lib/api';
import type { Match, PlayerStats, Player, LeagueTable, Team } from '@/lib/api';
import { useAuth } from '@/contexts/AuthContext';

type HalfView = 'total' | 'first' | 'second';

export default function TeamStatsPage() {
  const { user, isAdmin, isPlayer } = useAuth();
  const [matches, setMatches] = useState<Match[]>([]);
  const [allStats, setAllStats] = useState<PlayerStats[]>([]);
  const [players, setPlayers] = useState<Player[]>([]);
  const [userTeams, setUserTeams] = useState<Team[]>([]);
  const [selectedTeam, setSelectedTeam] = useState<string>('');
  const [selectedMatchIds, setSelectedMatchIds] = useState<Set<string>>(new Set());
  const [halfView, setHalfView] = useState<HalfView>('total');
  const [loading, setLoading] = useState(true);
  const [teamsLoading, setTeamsLoading] = useState(true);

  // League table state (view-only, management is in Admin page)
  const [leagueTables, setLeagueTables] = useState<LeagueTable[]>([]);

  // Derive team names dynamically from loaded matches
  const matchTeams = Array.from(new Set(matches.map(m => m.team).filter(Boolean)));

  // Compute available teams based on role
  const availableTeams = isAdmin || isPlayer
    ? ['All Teams', ...matchTeams]
    : userTeams.length > 0
      ? userTeams.map(t => t.name)
      : [];

  // Fetch user's teams for coaches, or set defaults for admin/player
  useEffect(() => {
    async function fetchUserTeams() {
      if (isAdmin || isPlayer) {
        // Admin and players see all teams, default to "All Teams"
        if (!selectedTeam) {
          setSelectedTeam('All Teams');
        }
        setTeamsLoading(false);
      } else {
        // Coaches fetch their joined teams
        try {
          const teams = await teamsAPI.getMyTeams(user!.id);
          setUserTeams(teams);
          // Set default team to first available team
          if (teams.length > 0 && !selectedTeam) {
            setSelectedTeam(teams[0].name);
          }
        } catch (error) {
          console.error('Failed to fetch user teams:', error);
        } finally {
          setTeamsLoading(false);
        }
      }
    }
    fetchUserTeams();
  }, [isAdmin, isPlayer]);

  useEffect(() => {
    async function fetchData() {
      try {
        const [matchData, statsData, playersData] = await Promise.all([
          matchesAPI.getAll(),
          statsAPI.getAll(),
          playersAPI.getAll(),
        ]);
        setMatches(matchData);
        setAllStats(statsData);
        setPlayers(playersData);
        // Default to only the last (most recent) match selected
        if (matchData.length > 0) {
          setSelectedMatchIds(new Set([matchData[0].id]));
        }
      } catch (error) {
        console.error('Failed to fetch data:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  // Fetch league tables when team changes
  useEffect(() => {
    if (selectedTeam !== 'All Teams') {
      fetchLeagueTables();
    }
  }, [selectedTeam]);

  async function fetchLeagueTables() {
    try {
      const tables = await leagueAPI.getTables(selectedTeam);
      setLeagueTables(tables);
    } catch (error) {
      console.error('Failed to fetch league tables:', error);
    }
  }

  // Filter matches by team
  const filteredMatches = selectedTeam === 'All Teams'
    ? matches
    : matches.filter(m => m.team === selectedTeam);

  // Update selection when team filter changes - only select last match
  useEffect(() => {
    if (filteredMatches.length > 0) {
      setSelectedMatchIds(new Set([filteredMatches[0].id]));
    } else {
      setSelectedMatchIds(new Set());
    }
  }, [selectedTeam]);

  // Get stats only for selected matches, filtered by half view
  const selectedStats = allStats.filter(s => {
    if (!selectedMatchIds.has(s.matchId)) return false;
    if (halfView === 'total') return s.half === null || s.half === undefined;
    if (halfView === 'first') return s.half === 1;
    if (halfView === 'second') return s.half === 2;
    return true;
  });
  const selectedMatches = matches.filter(m => selectedMatchIds.has(m.id));

  // Cycle through half views
  function cycleHalfView(direction: 'prev' | 'next') {
    const views: HalfView[] = ['total', 'first', 'second'];
    const currentIndex = views.indexOf(halfView);
    if (direction === 'next') {
      setHalfView(views[(currentIndex + 1) % views.length]);
    } else {
      setHalfView(views[(currentIndex - 1 + views.length) % views.length]);
    }
  }

  function getHalfViewLabel() {
    if (halfView === 'total') return 'Full Match';
    if (halfView === 'first') return '1st Half';
    return '2nd Half';
  }

  // Build a playerId → team lookup
  const playerTeamMap = new Map<string, string>();
  players.forEach(p => {
    if (p.team) playerTeamMap.set(p.id, p.team);
  });

  // Split stats into "our team" vs "opponent" based on player team matching match team
  const ourStats: PlayerStats[] = [];
  const oppStats: PlayerStats[] = [];
  selectedStats.forEach(s => {
    const playerTeam = playerTeamMap.get(s.playerId);
    const match = matches.find(m => m.id === s.matchId);
    if (!match) return;
    // Player belongs to "our team" if their team matches the match team,
    // or if they have no team set (pre-StatsBomb data only tracked our players)
    if (!playerTeam || playerTeam === match.team) {
      ourStats.push(s);
    } else {
      oppStats.push(s);
    }
  });

  // Helper to aggregate stats from a set
  function sumStats(stats: PlayerStats[]) {
    return {
      goals: stats.reduce((sum, s) => sum + s.goals, 0),
      assists: stats.reduce((sum, s) => sum + s.assists, 0),
      shots: stats.reduce((sum, s) => sum + (s.shots || 0), 0),
      shotsOnTarget: stats.reduce((sum, s) => sum + (s.shotsOnTarget || 0), 0),
      xg: stats.reduce((sum, s) => sum + (s.xg || 0), 0),
      passesCompleted: stats.reduce((sum, s) => sum + s.passesCompleted, 0),
      passesAttempted: stats.reduce((sum, s) => sum + s.passesAttempted, 0),
      longPassesCompleted: stats.reduce((sum, s) => sum + (s.longPassesCompleted || 0), 0),
      longPassesAttempted: stats.reduce((sum, s) => sum + (s.longPassesAttempted || 0), 0),
      crossesCompleted: stats.reduce((sum, s) => sum + (s.crossesCompleted || 0), 0),
      crossesAttempted: stats.reduce((sum, s) => sum + (s.crossesAttempted || 0), 0),
      passesFinalThirdCompleted: stats.reduce((sum, s) => sum + (s.passesFinalThirdCompleted || 0), 0),
      passesFinalThirdAttempted: stats.reduce((sum, s) => sum + (s.passesFinalThirdAttempted || 0), 0),
      dribblesCompleted: stats.reduce((sum, s) => sum + (s.dribblesCompleted || 0), 0),
      dribblesAttempted: stats.reduce((sum, s) => sum + (s.dribblesAttempted || 0), 0),
      duelsWon: stats.reduce((sum, s) => sum + (s.duelsWon || 0), 0),
      duelsTotal: stats.reduce((sum, s) => sum + (s.duelsTotal || 0), 0),
      interceptions: stats.reduce((sum, s) => sum + (s.interceptions || 0), 0),
      clearances: stats.reduce((sum, s) => sum + (s.clearances || 0), 0),
      tackles: stats.reduce((sum, s) => sum + s.tackles, 0),
      tacklesWon: stats.reduce((sum, s) => sum + (s.tacklesWon || 0), 0),
      fouls: stats.reduce((sum, s) => sum + (s.fouls || 0), 0),
      foulsSuffered: stats.reduce((sum, s) => sum + (s.foulsSuffered || 0), 0),
      yellowCards: stats.reduce((sum, s) => sum + (s.yellowCards || 0), 0),
      redCards: stats.reduce((sum, s) => sum + (s.redCards || 0), 0),
    };
  }

  const ours = sumStats(ourStats);
  const theirs = sumStats(oppStats);

  // Use match scores for goals (more reliable than summing from stats)
  const ourGoals = selectedMatches.reduce((sum, m) => sum + m.homeScore, 0);
  const oppGoals = selectedMatches.reduce((sum, m) => sum + m.awayScore, 0);

  // Check if opponent data exists (manual tagging only captures our team)
  const hasOpponentData = oppStats.length > 0;

  // Possession estimate from pass volume (only meaningful with opponent data)
  const totalPasses = ours.passesAttempted + theirs.passesAttempted;
  const ourPossession = totalPasses > 0 ? Math.round((ours.passesAttempted / totalPasses) * 100) : 50;
  const oppPossession = 100 - ourPossession;

  const ourShotsOffTarget = ours.shots - ours.shotsOnTarget;
  const oppShotsOffTarget = theirs.shots - theirs.shotsOnTarget;

  const metrics: { label: string; ours: string | number; theirs: string | number }[] = [
    { label: 'Goals', ours: ourGoals, theirs: oppGoals },
    { label: 'Possession %', ours: hasOpponentData ? `${ourPossession}%` : '-', theirs: hasOpponentData ? `${oppPossession}%` : '-' },
    { label: 'Total Shots', ours: ours.shots, theirs: theirs.shots },
    { label: 'Shots on Target', ours: ours.shotsOnTarget, theirs: theirs.shotsOnTarget },
    { label: 'Shots off Target', ours: ourShotsOffTarget, theirs: oppShotsOffTarget },
    { label: 'Total Passes', ours: ours.passesAttempted, theirs: hasOpponentData ? theirs.passesAttempted : '-' },
    { label: 'Fouls', ours: ours.fouls, theirs: theirs.fouls },
  ];

  function toggleMatch(matchId: string) {
    const newSelected = new Set(selectedMatchIds);
    if (newSelected.has(matchId)) {
      newSelected.delete(matchId);
    } else {
      newSelected.add(matchId);
    }
    setSelectedMatchIds(newSelected);
  }

  function toggleAll() {
    if (selectedMatchIds.size === filteredMatches.length) {
      setSelectedMatchIds(new Set());
    } else {
      setSelectedMatchIds(new Set(filteredMatches.map(m => m.id)));
    }
  }

  function getResultBadge(match: Match) {
    if (match.homeScore > match.awayScore) {
      return <span className="px-2 py-0.5 text-xs font-medium bg-blaze-green/20 text-blaze-green rounded">W</span>;
    } else if (match.homeScore < match.awayScore) {
      return <span className="px-2 py-0.5 text-xs font-medium bg-red-500/20 text-red-400 rounded">L</span>;
    }
    return <span className="px-2 py-0.5 text-xs font-medium bg-yellow-500/20 text-yellow-400 rounded">D</span>;
  }

  if (loading || teamsLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blaze-blue"></div>
      </div>
    );
  }

  // Show message if coach hasn't joined any teams (players see all teams by default)
  if (!isAdmin && !isPlayer && userTeams.length === 0) {
    return (
      <div className="max-w-2xl mx-auto mt-12">
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-8 text-center">
          <h2 className="text-xl font-semibold text-yellow-400 mb-2">No Teams Joined</h2>
          <p className="text-yellow-300 mb-4">
            You haven&apos;t joined any teams yet. Please contact an admin to get team access codes.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-blaze-text">Team Stats</h1>
          <p className="text-blaze-text-secondary">Select team and matches to view aggregated stats</p>
        </div>
        <select
          value={selectedTeam}
          onChange={(e) => setSelectedTeam(e.target.value)}
          className="px-4 py-2 border border-blaze-border rounded-lg bg-blaze-surface font-medium"
          disabled={availableTeams.length === 0}
        >
          {availableTeams.length === 0 ? (
            <option value="">No teams available</option>
          ) : (
            availableTeams.map(team => (
              <option key={team} value={team}>{team}</option>
            ))
          )}
        </select>
      </div>

      {/* Half View Selector - above grid */}
      {selectedMatchIds.size > 0 && (
        <div className="flex items-center justify-center mb-4">
          <div className="flex items-center bg-blaze-surface border border-blaze-border rounded-xl shadow-md">
            <button
              onClick={() => cycleHalfView('prev')}
              className="p-3 rounded-l-xl hover:bg-blaze-surface-light transition-colors"
              title="Previous view"
            >
              <ChevronLeft className="w-7 h-7 text-blaze-blue" />
            </button>
            <div className="px-5 py-2 min-w-[140px] text-center border-x border-blaze-border">
              <span className={`text-lg font-bold ${
                halfView === 'total' ? 'text-blaze-green' :
                halfView === 'first' ? 'text-blaze-blue' : 'text-blaze-orange'
              }`}>
                {getHalfViewLabel()}
              </span>
              <p className="text-xs text-blaze-text-muted">Click arrows to switch</p>
            </div>
            <button
              onClick={() => cycleHalfView('next')}
              className="p-3 rounded-r-xl hover:bg-blaze-surface-light transition-colors"
              title="Next view"
            >
              <ChevronRight className="w-7 h-7 text-blaze-blue" />
            </button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Match Selector */}
        <div className="lg:col-span-1">
          <div className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden">
            <div className="px-4 py-3 border-b bg-blaze-surface-light flex justify-between items-center">
              <h2 className="font-semibold text-blaze-text">Matches</h2>
              <button
                onClick={toggleAll}
                className="text-sm text-blue-600 hover:text-blue-800 flex items-center"
              >
                {selectedMatchIds.size === filteredMatches.length ? (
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
            </div>

            {filteredMatches.length === 0 ? (
              <div className="p-8 text-center text-blaze-text-secondary">
                No matches found for {selectedTeam}
              </div>
            ) : (
              <div className="divide-y max-h-[400px] overflow-y-auto">
                {filteredMatches.map(match => (
                  <div
                    key={match.id}
                    onClick={() => toggleMatch(match.id)}
                    className={`p-3 cursor-pointer transition-colors ${
                      selectedMatchIds.has(match.id)
                        ? 'bg-blaze-green/10 hover:bg-blaze-green/20'
                        : 'hover:bg-blaze-surface-light'
                    }`}
                  >
                    <div className="flex items-center">
                      <div className={`w-5 h-5 rounded border mr-3 flex items-center justify-center ${
                        selectedMatchIds.has(match.id)
                          ? 'bg-blaze-blue border-blaze-blue'
                          : 'border-blaze-border'
                      }`}>
                        {selectedMatchIds.has(match.id) && (
                          <Check className="w-3 h-3 text-white" />
                        )}
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <p className="font-medium text-blaze-text">vs {match.opponent}</p>
                          {getResultBadge(match)}
                        </div>
                        <div className="flex items-center justify-between mt-1">
                          <p className="text-sm text-blaze-text-secondary">
                            {new Date(match.date).toLocaleDateString()}
                          </p>
                          <p className="text-sm font-medium">
                            {match.homeScore} - {match.awayScore}
                          </p>
                        </div>
                        {match.team && selectedTeam === 'All Teams' && (
                          <p className="text-xs text-blaze-text-muted mt-1">{match.team}</p>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="px-4 py-3 border-t bg-blaze-surface-light text-center">
              <p className="text-sm text-blaze-text-secondary">
                <span className="font-medium">{selectedMatchIds.size}</span> of{' '}
                <span className="font-medium">{filteredMatches.length}</span> matches selected
              </p>
            </div>
          </div>
        </div>

        {/* Stats Comparison */}
        <div className="lg:col-span-2">
          {selectedMatchIds.size === 0 ? (
            <div className="bg-blaze-surface rounded-xl shadow-sm p-12 text-center">
              <p className="text-blaze-text-secondary">Select at least one match to view stats</p>
            </div>
          ) : (
            <>
              <div className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden">
                <div className="grid grid-cols-3 bg-blaze-surface-light border-b">
                  <div className="px-6 py-4 text-center">
                    <p className="text-lg font-bold text-blaze-green">
                      {selectedTeam !== 'All Teams' ? selectedTeam : 'Our Team'}
                    </p>
                  </div>
                  <div className="px-6 py-4 text-center border-x">
                    <p className="text-lg font-bold text-blaze-text-secondary">Metric</p>
                  </div>
                  <div className="px-6 py-4 text-center">
                    <p className="text-lg font-bold text-red-500">Opponent</p>
                  </div>
                </div>

                {metrics.map((metric, idx) => (
                  <div
                    key={metric.label}
                    className={`grid grid-cols-3 ${idx !== metrics.length - 1 ? 'border-b' : ''}`}
                  >
                    <div className="px-6 py-3 text-center">
                      <p className="text-xl font-bold text-blaze-text">{metric.ours}</p>
                    </div>
                    <div className="px-6 py-3 text-center border-x bg-blaze-surface-light">
                      <p className="text-sm font-medium text-blaze-text-secondary">{metric.label}</p>
                    </div>
                    <div className="px-6 py-3 text-center">
                      <p className="text-xl font-bold text-blaze-text">{metric.theirs}</p>
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-4 bg-blaze-surface rounded-xl shadow-sm p-4">
                <div className="grid grid-cols-3 gap-4 text-center">
                  <div>
                    <p className="text-2xl font-bold text-blaze-green">
                      {selectedMatches.filter(m => m.homeScore > m.awayScore).length}
                    </p>
                    <p className="text-sm text-blaze-text-secondary">Wins</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-yellow-600">
                      {selectedMatches.filter(m => m.homeScore === m.awayScore).length}
                    </p>
                    <p className="text-sm text-blaze-text-secondary">Draws</p>
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-red-600">
                      {selectedMatches.filter(m => m.homeScore < m.awayScore).length}
                    </p>
                    <p className="text-sm text-blaze-text-secondary">Losses</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* League Tables Section (View Only - Management in Admin page) */}
      {selectedTeam !== 'All Teams' && leagueTables.length > 0 && (
        <div className="mt-8">
          <h2 className="text-xl font-bold text-blaze-text mb-4">League Tables</h2>

          <div className="space-y-6">
            {leagueTables.map(table => (
              <div key={table.id} className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b bg-blaze-surface-light">
                  <h3 className="font-semibold text-blaze-text">{table.leagueName}</h3>
                  <p className="text-xs text-blaze-text-secondary">
                    Updated: {new Date(table.updatedAt).toLocaleDateString()}
                  </p>
                </div>

                {table.standings.length === 0 ? (
                  <div className="p-6 text-center text-blaze-text-secondary">
                    <p>No standings available</p>
                  </div>
                ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-blaze-surface-light">
                          <tr>
                            <th className="px-3 py-2 text-left">#</th>
                            <th className="px-3 py-2 text-left">Team</th>
                            <th className="px-3 py-2 text-center">P</th>
                            <th className="px-3 py-2 text-center">W</th>
                            <th className="px-3 py-2 text-center">D</th>
                            <th className="px-3 py-2 text-center">L</th>
                            <th className="px-3 py-2 text-center">GF</th>
                            <th className="px-3 py-2 text-center">GA</th>
                            <th className="px-3 py-2 text-center">GD</th>
                            <th className="px-3 py-2 text-center font-bold">Pts</th>
                          </tr>
                        </thead>
                        <tbody>
                          {table.standings
                            .sort((a, b) => a.position - b.position)
                            .map(standing => (
                              <tr
                                key={standing.id}
                                className={standing.isOurTeam ? 'bg-blaze-green/10 font-medium text-blaze-text' : 'hover:bg-blaze-surface-light text-blaze-text'}
                              >
                                <td className="px-3 py-2">{standing.position}</td>
                                <td className="px-3 py-2">
                                  {standing.teamName}
                                  {standing.isOurTeam && (
                                    <span className="ml-2 text-xs text-blaze-green">(Us)</span>
                                  )}
                                </td>
                                <td className="px-3 py-2 text-center">{standing.played}</td>
                                <td className="px-3 py-2 text-center">{standing.won}</td>
                                <td className="px-3 py-2 text-center">{standing.drawn}</td>
                                <td className="px-3 py-2 text-center">{standing.lost}</td>
                                <td className="px-3 py-2 text-center">{standing.goalsFor}</td>
                                <td className="px-3 py-2 text-center">{standing.goalsAgainst}</td>
                                <td className="px-3 py-2 text-center">{standing.goalDifference}</td>
                                <td className="px-3 py-2 text-center font-bold">{standing.points}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              ))}
          </div>
        </div>
      )}

      {/* Note about CV */}
      <div className="mt-6 bg-blaze-blue/10 rounded-xl p-4 text-center border border-blaze-blue/30">
        <p className="text-sm text-blaze-blue">
          Opponent stats are available for matches with full event data (e.g. StatsBomb). Distance/speed metrics will be available when CV/GPS integration is added.
        </p>
      </div>
    </div>
  );
}
