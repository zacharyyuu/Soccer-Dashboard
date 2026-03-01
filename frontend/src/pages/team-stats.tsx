import { useEffect, useState, useMemo, useRef } from 'react';
import { Check, Square, CheckSquare, ChevronLeft, ChevronRight } from 'lucide-react';
import { matchesAPI, statsAPI, playersAPI, leagueAPI, teamsAPI, unifiedEventsAPI } from '@/lib/api';
import type { Match, PlayerStats, Player, LeagueTable, Team, UnifiedEvent } from '@/lib/api';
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

  // Set piece events
  const [matchEvents, setMatchEvents] = useState<UnifiedEvent[]>([]);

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

  // Fetch events for selected matches (for set piece stats)
  useEffect(() => {
    if (selectedMatchIds.size === 0) { setMatchEvents([]); return; }
    (async () => {
      const allEvts: UnifiedEvent[] = [];
      for (const mid of Array.from(selectedMatchIds)) {
        const evts = await unifiedEventsAPI.getAllFlat({ matchId: mid });
        allEvts.push(...evts);
      }
      setMatchEvents(allEvts);
    })();
  }, [selectedMatchIds]);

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

  // Build per-match "our team name" from event data.
  // The team with the most events is ours — avoids relying on match.team/opponent
  // which may not exactly match the team names in events.
  const ourTeamByMatch = useMemo(() => {
    const map = new Map<string, string>();
    for (const m of selectedMatches) {
      const evtsForMatch = matchEvents.filter(e => e.matchId === m.id);
      const teamCounts = new Map<string, number>();
      evtsForMatch.forEach(e => {
        if (e.team) teamCounts.set(e.team, (teamCounts.get(e.team) || 0) + 1);
      });
      let ourName = m.team; // fallback to match doc
      let maxCount = 0;
      teamCounts.forEach((count, team) => {
        if (count > maxCount) { maxCount = count; ourName = team; }
      });
      map.set(m.id, ourName);
    }
    return map;
  }, [matchEvents, selectedMatches]);

  // Compute per-match goals from events (used for totals, W/D/L, badges, score display)
  const goalsByMatch = useMemo(() => {
    const map = new Map<string, { ours: number; theirs: number }>();
    // Initialize all selected matches
    for (const m of selectedMatches) {
      map.set(m.id, { ours: m.homeScore, theirs: m.awayScore }); // fallback to stored scores
    }
    // Overwrite with event-derived counts when events are loaded
    const goalEvents = matchEvents.filter(e => e.eventType === 'Goal');
    if (goalEvents.length > 0) {
      // Reset counts for matches that have events
      const matchesWithEvents = new Set(matchEvents.map(e => e.matchId));
      matchesWithEvents.forEach(mid => {
        if (map.has(mid)) map.set(mid, { ours: 0, theirs: 0 });
      });
      // Build opponent name lookup per match
      const opponentByMatch = new Map<string, string>();
      for (const m of selectedMatches) {
        if (m.opponent) opponentByMatch.set(m.id, m.opponent.toLowerCase());
      }
      for (const e of goalEvents) {
        const entry = map.get(e.matchId);
        if (!entry) continue;
        const opponent = opponentByMatch.get(e.matchId) || '';
        // A goal is an opponent goal if playerName OR team matches the opponent team name
        const isOpponentGoal = opponent && (
          (e.playerName && e.playerName.toLowerCase().includes(opponent)) ||
          (e.team && e.team.toLowerCase().includes(opponent))
        );
        if (isOpponentGoal) {
          entry.theirs++;
        } else {
          entry.ours++;
        }
      }
    }
    return map;
  }, [matchEvents, ourTeamByMatch, selectedMatches]);

  const ourGoals = Array.from(goalsByMatch.values()).reduce((sum, g) => sum + g.ours, 0);
  const oppGoals = Array.from(goalsByMatch.values()).reduce((sum, g) => sum + g.theirs, 0);

  // Sync event-derived scores back to Firestore so matches page stays updated
  const syncedEventsRef = useRef<number>(0);
  useEffect(() => {
    if (matchEvents.length === 0 || matchEvents.length === syncedEventsRef.current) return;
    syncedEventsRef.current = matchEvents.length;
    (async () => {
      let anyUpdated = false;
      for (const m of selectedMatches) {
        const g = goalsByMatch.get(m.id);
        if (!g) continue;
        if (m.homeScore !== g.ours || m.awayScore !== g.theirs) {
          await matchesAPI.update(m.id, { homeScore: g.ours, awayScore: g.theirs });
          anyUpdated = true;
        }
      }
      if (anyUpdated) {
        const updated = await matchesAPI.getAll();
        setMatches(updated);
      }
    })();
  }, [matchEvents, goalsByMatch]);

  // Compute cards from events (same approach as goals)
  const { ourYellows, oppYellows, ourReds, oppReds } = useMemo(() => {
    let oY = 0, tY = 0, oR = 0, tR = 0;
    for (const e of matchEvents) {
      if (e.eventType !== 'Yellow Card' && e.eventType !== 'Red Card') continue;
      const ourName = ourTeamByMatch.get(e.matchId);
      if (!ourName) continue;
      const isOurs = e.team === ourName || !e.team;
      if (e.eventType === 'Yellow Card') { isOurs ? oY++ : tY++; }
      else { isOurs ? oR++ : tR++; }
    }
    return { ourYellows: oY, oppYellows: tY, ourReds: oR, oppReds: tR };
  }, [matchEvents, ourTeamByMatch]);

  // Check if opponent data exists (manual tagging only captures our team)
  const hasOpponentData = oppStats.length > 0;

  // Set piece success rates (uses ourTeamByMatch for reliable classification)
  const setPieceStats = useMemo(() => {
    const types = ['Throw In', 'Corner', 'Free Kick'] as const;
    const make = () => ({ total: 0, success: 0 });
    const ourSP = { 'Throw In': make(), 'Corner': make(), 'Free Kick': make() };
    const theirSP = { 'Throw In': make(), 'Corner': make(), 'Free Kick': make() };

    for (const e of matchEvents) {
      if (!types.includes(e.eventType as typeof types[number])) continue;
      const ourName = ourTeamByMatch.get(e.matchId);
      if (!ourName) continue;
      const isOurs = e.team === ourName || !e.team;
      const bucket = isOurs ? ourSP : theirSP;
      bucket[e.eventType as typeof types[number]].total++;
      if (e.outcome === 'Success') bucket[e.eventType as typeof types[number]].success++;
    }
    return { ours: ourSP, theirs: theirSP };
  }, [matchEvents, ourTeamByMatch]);

  // Derive shots and fouls from events (so opponent side is populated even
  // when opponent players are excluded from PlayerStats)
  const eventDerivedStats = useMemo(() => {
    let ourShots = 0, oppShots = 0, ourSoT = 0, oppSoT = 0, ourFouls = 0, oppFouls = 0;
    let ourOffsides = 0, oppOffsides = 0;
    for (const e of matchEvents) {
      const ourName = ourTeamByMatch.get(e.matchId);
      if (!ourName) continue;
      const isOurs = e.team === ourName || !e.team;
      if (e.eventType === 'Shot' || e.eventType === 'Goal') {
        if (isOurs) { ourShots++; } else { oppShots++; }
        if (e.outcome === 'On Target' || e.outcome === 'Saved' || e.eventType === 'Goal') {
          if (isOurs) { ourSoT++; } else { oppSoT++; }
        }
      }
      if (e.eventType === 'Foul Committed') {
        if (isOurs) ourFouls++; else oppFouls++;
      }
      if (e.eventType === 'Offside') {
        if (isOurs) ourOffsides++; else oppOffsides++;
      }
    }
    return { ourShots, oppShots, ourSoT, oppSoT, ourFouls, oppFouls, ourOffsides, oppOffsides };
  }, [matchEvents, ourTeamByMatch]);

  // Use PlayerStats for our side when available (richer data), event-derived for opponent.
  // Never mix sources for shots — use the same source for total and on-target to avoid negatives.
  const usePlayerStatsShots = ours.shots > 0;
  const finalOurShots = usePlayerStatsShots ? ours.shots : eventDerivedStats.ourShots;
  const finalOurSoT = usePlayerStatsShots ? ours.shotsOnTarget : eventDerivedStats.ourSoT;
  const finalOppShots = eventDerivedStats.oppShots;
  const finalOppSoT = eventDerivedStats.oppSoT;
  const finalOurFouls = ours.fouls > 0 ? ours.fouls : eventDerivedStats.ourFouls;
  const finalOppFouls = eventDerivedStats.oppFouls;

  const ourShotsOffTarget = finalOurShots - finalOurSoT;
  const oppShotsOffTarget = finalOppShots - finalOppSoT;

  const metrics: { label: string; ours: string | number; theirs: string | number }[] = [
    { label: 'Goals', ours: ourGoals, theirs: oppGoals },
    { label: 'Possession %', ours: '-', theirs: '-' },
    { label: 'Total Shots', ours: finalOurShots, theirs: finalOppShots },
    { label: 'Shots on Target', ours: finalOurSoT, theirs: finalOppSoT },
    { label: 'Shots off Target', ours: ourShotsOffTarget, theirs: oppShotsOffTarget },
    { label: 'Total Passes', ours: '-', theirs: '-' },
    { label: 'Offsides', ours: eventDerivedStats.ourOffsides, theirs: eventDerivedStats.oppOffsides },
    { label: 'Fouls', ours: finalOurFouls, theirs: finalOppFouls },
    { label: 'Yellow Cards', ours: ourYellows, theirs: oppYellows },
    { label: 'Red Cards', ours: ourReds, theirs: oppReds },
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

  function getMatchGoals(match: Match) {
    const g = goalsByMatch.get(match.id);
    return g || { ours: match.homeScore, theirs: match.awayScore };
  }

  function getResultBadge(match: Match) {
    const g = getMatchGoals(match);
    if (g.ours > g.theirs) {
      return <span className="px-2 py-0.5 text-xs font-medium bg-blaze-green/20 text-blaze-green rounded">W</span>;
    } else if (g.ours < g.theirs) {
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
          {/* W/D/L Banner */}
          {selectedMatchIds.size > 0 && (
            <div className="mb-3 bg-blaze-surface rounded-xl shadow-sm p-2">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div>
                  <p className="text-lg font-bold text-blaze-green">
                    {selectedMatches.filter(m => { const g = getMatchGoals(m); return g.ours > g.theirs; }).length}
                  </p>
                  <p className="text-xs text-blaze-text-secondary">Wins</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-yellow-600">
                    {selectedMatches.filter(m => { const g = getMatchGoals(m); return g.ours === g.theirs; }).length}
                  </p>
                  <p className="text-xs text-blaze-text-secondary">Draws</p>
                </div>
                <div>
                  <p className="text-lg font-bold text-red-600">
                    {selectedMatches.filter(m => { const g = getMatchGoals(m); return g.ours < g.theirs; }).length}
                  </p>
                  <p className="text-xs text-blaze-text-secondary">Losses</p>
                </div>
              </div>
            </div>
          )}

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
                            {getMatchGoals(match).ours} - {getMatchGoals(match).theirs}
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

              {/* Set Pieces Table */}
              <div className="mt-4 bg-blaze-surface rounded-xl shadow-sm overflow-hidden">
                <div className="grid grid-cols-3 bg-blaze-surface-light border-b">
                  <div className="px-6 py-3 text-center">
                    <p className="text-sm font-bold text-blaze-green">Our Team</p>
                  </div>
                  <div className="px-6 py-3 text-center border-x">
                    <p className="text-sm font-bold text-blaze-text-secondary">Set Pieces</p>
                  </div>
                  <div className="px-6 py-3 text-center">
                    <p className="text-sm font-bold text-red-500">Opponent</p>
                  </div>
                </div>
                {(['Throw In', 'Corner', 'Free Kick'] as const).map((type, idx) => {
                  const o = setPieceStats.ours[type];
                  const t = setPieceStats.theirs[type];
                  const fmt = (s: { total: number; success: number }) =>
                    s.total === 0 ? '-' : `${s.success}/${s.total} (${Math.round((s.success / s.total) * 100)}%)`;
                  return (
                    <div key={type} className={`grid grid-cols-3 ${idx < 2 ? 'border-b' : ''}`}>
                      <div className="px-6 py-3 text-center">
                        <p className="text-base font-semibold text-blaze-text">{fmt(o)}</p>
                      </div>
                      <div className="px-6 py-3 text-center border-x bg-blaze-surface-light">
                        <p className="text-sm font-medium text-blaze-text-secondary">{type}s</p>
                      </div>
                      <div className="px-6 py-3 text-center">
                        <p className="text-base font-semibold text-blaze-text">{fmt(t)}</p>
                      </div>
                    </div>
                  );
                })}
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
