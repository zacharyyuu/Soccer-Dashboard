import { useEffect, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, LineChart, Line } from 'recharts';
import { Users, Calendar, Target, TrendingUp } from 'lucide-react';
import { teamAPI, matchesAPI, TeamPlayerStats, Match } from '@/lib/api';

export default function Dashboard() {
  const [teamStats, setTeamStats] = useState<TeamPlayerStats[]>([]);
  const [matches, setMatches] = useState<Match[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function fetchData() {
      try {
        const [stats, matchData] = await Promise.all([
          teamAPI.getSeasonStats(),
          matchesAPI.getAll(),
        ]);
        setTeamStats(stats);
        setMatches(matchData);
      } catch (error) {
        console.error('Failed to fetch data:', error);
      } finally {
        setLoading(false);
      }
    }
    fetchData();
  }, []);

  const totalGoals = teamStats.reduce((sum, p) => sum + p.goals, 0);
  const totalAssists = teamStats.reduce((sum, p) => sum + p.assists, 0);
  const totalMatches = matches.length;
  const wins = matches.filter(m => m.home_score > m.away_score).length;

  const topScorers = [...teamStats]
    .sort((a, b) => b.goals - a.goals)
    .slice(0, 5)
    .map(p => ({ name: p.name, goals: p.goals, assists: p.assists }));

  const matchResults = matches.slice(0, 10).reverse().map(m => ({
    opponent: m.opponent.substring(0, 10),
    scored: m.home_score,
    conceded: m.away_score,
  }));

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-green-600"></div>
      </div>
    );
  }

  return (
    <div>
      <h1 className="text-3xl font-bold text-gray-900 mb-8">Team Dashboard</h1>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-6 mb-8">
        <StatCard
          title="Total Players"
          value={teamStats.length}
          icon={Users}
          color="bg-blue-500"
        />
        <StatCard
          title="Matches Played"
          value={totalMatches}
          icon={Calendar}
          color="bg-green-500"
        />
        <StatCard
          title="Goals Scored"
          value={totalGoals}
          icon={Target}
          color="bg-yellow-500"
        />
        <StatCard
          title="Win Rate"
          value={totalMatches > 0 ? `${Math.round((wins / totalMatches) * 100)}%` : '0%'}
          icon={TrendingUp}
          color="bg-purple-500"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Top Scorers */}
        <div className="bg-white p-6 rounded-xl shadow-sm">
          <h2 className="text-lg font-semibold mb-4">Top Scorers</h2>
          {topScorers.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={topScorers}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="name" />
                <YAxis />
                <Tooltip />
                <Bar dataKey="goals" fill="#22c55e" name="Goals" />
                <Bar dataKey="assists" fill="#3b82f6" name="Assists" />
              </BarChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState message="No player stats yet. Add some matches and stats!" />
          )}
        </div>

        {/* Match Results */}
        <div className="bg-white p-6 rounded-xl shadow-sm">
          <h2 className="text-lg font-semibold mb-4">Recent Match Results</h2>
          {matchResults.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <LineChart data={matchResults}>
                <CartesianGrid strokeDasharray="3 3" />
                <XAxis dataKey="opponent" />
                <YAxis />
                <Tooltip />
                <Line type="monotone" dataKey="scored" stroke="#22c55e" name="Goals Scored" strokeWidth={2} />
                <Line type="monotone" dataKey="conceded" stroke="#ef4444" name="Goals Conceded" strokeWidth={2} />
              </LineChart>
            </ResponsiveContainer>
          ) : (
            <EmptyState message="No matches recorded yet. Add your first match!" />
          )}
        </div>
      </div>

      {/* Recent Matches Table */}
      <div className="mt-8 bg-white rounded-xl shadow-sm overflow-hidden">
        <div className="px-6 py-4 border-b">
          <h2 className="text-lg font-semibold">Recent Matches</h2>
        </div>
        {matches.length > 0 ? (
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Date</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Opponent</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Score</th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase">Result</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {matches.slice(0, 5).map((match) => {
                const result = match.home_score > match.away_score ? 'Win' : match.home_score < match.away_score ? 'Loss' : 'Draw';
                const resultColor = result === 'Win' ? 'text-green-600' : result === 'Loss' ? 'text-red-600' : 'text-gray-600';
                return (
                  <tr key={match.id}>
                    <td className="px-6 py-4 text-sm text-gray-900">
                      {new Date(match.date).toLocaleDateString()}
                    </td>
                    <td className="px-6 py-4 text-sm text-gray-900">{match.opponent}</td>
                    <td className="px-6 py-4 text-sm font-medium">
                      {match.home_score} - {match.away_score}
                    </td>
                    <td className={`px-6 py-4 text-sm font-medium ${resultColor}`}>
                      {result}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        ) : (
          <div className="p-8">
            <EmptyState message="No matches yet. Go to Matches page to add one!" />
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ title, value, icon: Icon, color }: {
  title: string;
  value: string | number;
  icon: React.ElementType;
  color: string;
}) {
  return (
    <div className="bg-white rounded-xl shadow-sm p-6">
      <div className="flex items-center">
        <div className={`${color} p-3 rounded-lg`}>
          <Icon className="w-6 h-6 text-white" />
        </div>
        <div className="ml-4">
          <p className="text-sm text-gray-500">{title}</p>
          <p className="text-2xl font-bold text-gray-900">{value}</p>
        </div>
      </div>
    </div>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <div className="flex flex-col items-center justify-center h-48 text-gray-400">
      <p>{message}</p>
    </div>
  );
}
