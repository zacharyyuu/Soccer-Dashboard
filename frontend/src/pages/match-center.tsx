import { useState, useEffect } from 'react';
import { useRouter } from 'next/router';
import { Check, ChevronRight, ChevronLeft, Clock } from 'lucide-react';
import { matchesAPI, statsAPI, playersAPI, Player, MatchCreate, PlayerStatsCreate } from '@/lib/api';

const TEAMS = ['School Varsity', 'YPL U18', 'First Team'];
const POSITIONS = ['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LW', 'RW', 'ST'];
const COMPETITIONS = ['League', 'Cup', 'Friendly', 'Tournament'];

interface QuickStats {
  minutes_played: number;
  goals: number;
  assists: number;
  shots: number;
  shots_on_target: number;
  passes_completed: number;
  passes_attempted: number;
  tackles: number;
  tackles_won: number;
}

export default function MatchCenterPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [players, setPlayers] = useState<Player[]>([]);
  const [saving, setSaving] = useState(false);
  const [matchId, setMatchId] = useState<number | null>(null);

  // Step 1: Game Details
  const [gameDetails, setGameDetails] = useState({
    team: TEAMS[0],
    date: new Date().toISOString().split('T')[0],
    opponent: '',
    competition: COMPETITIONS[0],
    venue: '',
    home_score: 0,
    away_score: 0,
  });

  // Step 2: Player Stats
  const [selectedPlayer, setSelectedPlayer] = useState<number | null>(null);
  const [position, setPosition] = useState('CM');
  const [quickStats, setQuickStats] = useState<QuickStats>({
    minutes_played: 90,
    goals: 0,
    assists: 0,
    shots: 0,
    shots_on_target: 0,
    passes_completed: 0,
    passes_attempted: 0,
    tackles: 0,
    tackles_won: 0,
  });

  useEffect(() => {
    async function fetchPlayers() {
      try {
        const data = await playersAPI.getAll();
        setPlayers(data);
        if (data.length > 0) {
          setSelectedPlayer(data[0].id);
        }
      } catch (error) {
        console.error('Failed to fetch players:', error);
      }
    }
    fetchPlayers();
  }, []);

  async function handleSaveMatch() {
    setSaving(true);
    try {
      const matchData: MatchCreate = {
        date: new Date(gameDetails.date).toISOString(),
        opponent: gameDetails.opponent,
        team: gameDetails.team,
        home_score: gameDetails.home_score,
        away_score: gameDetails.away_score,
        venue: gameDetails.venue,
        notes: gameDetails.competition,
      };
      const match = await matchesAPI.create(matchData);
      setMatchId(match.id);
      setStep(2);
    } catch (error) {
      console.error('Failed to save match:', error);
      alert('Failed to save match');
    } finally {
      setSaving(false);
    }
  }

  async function handleSaveStats() {
    if (!matchId || !selectedPlayer) return;

    setSaving(true);
    try {
      const statsData: PlayerStatsCreate = {
        player_id: selectedPlayer,
        match_id: matchId,
        ...quickStats,
      };
      await statsAPI.create(statsData);
      setStep(3);
    } catch (error) {
      console.error('Failed to save stats:', error);
      alert('Failed to save stats');
    } finally {
      setSaving(false);
    }
  }

  const result = gameDetails.home_score > gameDetails.away_score ? 'WIN' :
                 gameDetails.home_score < gameDetails.away_score ? 'LOSS' : 'DRAW';

  return (
    <div className="max-w-2xl mx-auto">
      {/* Progress Bar */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-2">
          <h1 className="text-2xl font-bold text-blaze-text">Quick Match Log</h1>
          <div className="flex items-center text-sm text-blaze-text-secondary">
            <Clock className="w-4 h-4 mr-1" />
            ~3 min
          </div>
        </div>
        <div className="flex space-x-2">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`flex-1 h-2 rounded-full ${
                s <= step ? 'bg-blaze-green/100' : 'bg-blaze-surface'
              }`}
            />
          ))}
        </div>
        <div className="flex justify-between text-xs text-blaze-text-secondary mt-1">
          <span>Game Details</span>
          <span>Your Stats</span>
          <span>Done!</span>
        </div>
      </div>

      {/* Step 1: Game Details */}
      {step === 1 && (
        <div className="bg-blaze-surface rounded-xl shadow-sm p-6">
          <h2 className="text-lg font-semibold mb-4">Game Details</h2>

          <div className="space-y-4">
            {/* Team & Date Row */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Team</label>
                <select
                  value={gameDetails.team}
                  onChange={(e) => setGameDetails({ ...gameDetails, team: e.target.value })}
                  className="w-full px-3 py-3 border border-blaze-border rounded-lg text-lg"
                >
                  {TEAMS.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Date</label>
                <input
                  type="date"
                  value={gameDetails.date}
                  onChange={(e) => setGameDetails({ ...gameDetails, date: e.target.value })}
                  className="w-full px-3 py-3 border border-blaze-border rounded-lg text-lg"
                />
              </div>
            </div>

            {/* Opponent */}
            <div>
              <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Opponent</label>
              <input
                type="text"
                placeholder="Enter opponent name"
                value={gameDetails.opponent}
                onChange={(e) => setGameDetails({ ...gameDetails, opponent: e.target.value })}
                className="w-full px-3 py-3 border border-blaze-border rounded-lg text-lg"
              />
            </div>

            {/* Competition & Venue */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Competition</label>
                <select
                  value={gameDetails.competition}
                  onChange={(e) => setGameDetails({ ...gameDetails, competition: e.target.value })}
                  className="w-full px-3 py-3 border border-blaze-border rounded-lg"
                >
                  {COMPETITIONS.map(c => <option key={c} value={c}>{c}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Venue</label>
                <input
                  type="text"
                  placeholder="Home/Away"
                  value={gameDetails.venue}
                  onChange={(e) => setGameDetails({ ...gameDetails, venue: e.target.value })}
                  className="w-full px-3 py-3 border border-blaze-border rounded-lg"
                />
              </div>
            </div>

            {/* Score */}
            <div>
              <label className="block text-sm font-medium text-blaze-text-secondary mb-2">Final Score</label>
              <div className="flex items-center justify-center space-x-4 p-4 bg-blaze-surface-light rounded-lg">
                <div className="text-center">
                  <p className="text-sm text-blaze-text-secondary mb-1">Us</p>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setGameDetails({ ...gameDetails, home_score: Math.max(0, gameDetails.home_score - 1) })}
                      className="w-10 h-10 bg-blaze-surface rounded-lg text-xl font-bold"
                    >-</button>
                    <span className="text-4xl font-bold w-12 text-center">{gameDetails.home_score}</span>
                    <button
                      onClick={() => setGameDetails({ ...gameDetails, home_score: gameDetails.home_score + 1 })}
                      className="w-10 h-10 bg-blaze-green/100 text-white rounded-lg text-xl font-bold"
                    >+</button>
                  </div>
                </div>
                <span className="text-2xl text-blaze-text-muted">-</span>
                <div className="text-center">
                  <p className="text-sm text-blaze-text-secondary mb-1">Them</p>
                  <div className="flex items-center space-x-2">
                    <button
                      onClick={() => setGameDetails({ ...gameDetails, away_score: Math.max(0, gameDetails.away_score - 1) })}
                      className="w-10 h-10 bg-blaze-surface rounded-lg text-xl font-bold"
                    >-</button>
                    <span className="text-4xl font-bold w-12 text-center">{gameDetails.away_score}</span>
                    <button
                      onClick={() => setGameDetails({ ...gameDetails, away_score: gameDetails.away_score + 1 })}
                      className="w-10 h-10 bg-red-500 text-white rounded-lg text-xl font-bold"
                    >+</button>
                  </div>
                </div>
              </div>
              <p className={`text-center mt-2 font-medium ${
                result === 'WIN' ? 'text-blaze-green' : result === 'LOSS' ? 'text-red-600' : 'text-yellow-600'
              }`}>
                {result}
              </p>
            </div>
          </div>

          <button
            onClick={handleSaveMatch}
            disabled={!gameDetails.opponent || saving}
            className="w-full mt-6 py-4 bg-blaze-blue text-white rounded-xl font-medium text-lg hover:bg-blaze-blue-light disabled:bg-gray-300 flex items-center justify-center"
          >
            {saving ? 'Saving...' : 'Next: Add Your Stats'}
            <ChevronRight className="w-5 h-5 ml-2" />
          </button>
        </div>
      )}

      {/* Step 2: Player Stats */}
      {step === 2 && (
        <div className="bg-blaze-surface rounded-xl shadow-sm p-6">
          <h2 className="text-lg font-semibold mb-4">Your Performance</h2>

          <div className="space-y-4">
            {/* Player & Position */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Player</label>
                <select
                  value={selectedPlayer || ''}
                  onChange={(e) => setSelectedPlayer(Number(e.target.value))}
                  className="w-full px-3 py-3 border border-blaze-border rounded-lg"
                >
                  {players.map(p => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Position</label>
                <select
                  value={position}
                  onChange={(e) => setPosition(e.target.value)}
                  className="w-full px-3 py-3 border border-blaze-border rounded-lg"
                >
                  {POSITIONS.map(p => <option key={p} value={p}>{p}</option>)}
                </select>
              </div>
            </div>

            {/* Minutes */}
            <div>
              <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Minutes Played</label>
              <input
                type="range"
                min="0"
                max="120"
                value={quickStats.minutes_played}
                onChange={(e) => setQuickStats({ ...quickStats, minutes_played: Number(e.target.value) })}
                className="w-full"
              />
              <div className="flex justify-between text-sm text-blaze-text-secondary">
                <span>0</span>
                <span className="font-medium text-blaze-text">{quickStats.minutes_played} min</span>
                <span>120</span>
              </div>
            </div>

            {/* Goals & Assists - Big buttons */}
            <div className="grid grid-cols-2 gap-4">
              <StatCounter
                label="Goals"
                value={quickStats.goals}
                onChange={(v) => setQuickStats({ ...quickStats, goals: v })}
                color="green"
              />
              <StatCounter
                label="Assists"
                value={quickStats.assists}
                onChange={(v) => setQuickStats({ ...quickStats, assists: v })}
                color="blue"
              />
            </div>

            {/* Shots */}
            <div className="grid grid-cols-2 gap-4">
              <StatCounter
                label="Shots"
                value={quickStats.shots}
                onChange={(v) => setQuickStats({ ...quickStats, shots: v })}
                color="gray"
              />
              <StatCounter
                label="On Target"
                value={quickStats.shots_on_target}
                onChange={(v) => setQuickStats({ ...quickStats, shots_on_target: Math.min(v, quickStats.shots) })}
                color="gray"
              />
            </div>

            {/* Passes */}
            <div className="p-4 bg-blaze-surface-light rounded-lg">
              <label className="block text-sm font-medium text-blaze-text-secondary mb-2">Passes</label>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-xs text-blaze-text-secondary">Completed</label>
                  <input
                    type="number"
                    min="0"
                    value={quickStats.passes_completed}
                    onChange={(e) => setQuickStats({ ...quickStats, passes_completed: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-blaze-border rounded-lg text-center text-lg"
                  />
                </div>
                <div>
                  <label className="text-xs text-blaze-text-secondary">Attempted</label>
                  <input
                    type="number"
                    min="0"
                    value={quickStats.passes_attempted}
                    onChange={(e) => setQuickStats({ ...quickStats, passes_attempted: Number(e.target.value) })}
                    className="w-full px-3 py-2 border border-blaze-border rounded-lg text-center text-lg"
                  />
                </div>
              </div>
              {quickStats.passes_attempted > 0 && (
                <p className="text-center mt-2 text-sm text-blaze-text-secondary">
                  Accuracy: {Math.round((quickStats.passes_completed / quickStats.passes_attempted) * 100)}%
                </p>
              )}
            </div>

            {/* Tackles */}
            <div className="grid grid-cols-2 gap-4">
              <StatCounter
                label="Tackles"
                value={quickStats.tackles}
                onChange={(v) => setQuickStats({ ...quickStats, tackles: v })}
                color="yellow"
              />
              <StatCounter
                label="Won"
                value={quickStats.tackles_won}
                onChange={(v) => setQuickStats({ ...quickStats, tackles_won: Math.min(v, quickStats.tackles) })}
                color="yellow"
              />
            </div>
          </div>

          <div className="flex space-x-3 mt-6">
            <button
              onClick={() => setStep(1)}
              className="flex-1 py-4 border border-blaze-border rounded-xl font-medium flex items-center justify-center"
            >
              <ChevronLeft className="w-5 h-5 mr-2" />
              Back
            </button>
            <button
              onClick={handleSaveStats}
              disabled={saving}
              className="flex-1 py-4 bg-blaze-blue text-white rounded-xl font-medium hover:bg-blaze-blue-light disabled:bg-gray-300 flex items-center justify-center"
            >
              {saving ? 'Saving...' : 'Save Stats'}
              <Check className="w-5 h-5 ml-2" />
            </button>
          </div>
        </div>
      )}

      {/* Step 3: Complete */}
      {step === 3 && (
        <div className="bg-blaze-surface rounded-xl shadow-sm p-8 text-center">
          <div className="w-16 h-16 bg-blaze-green/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <Check className="w-8 h-8 text-blaze-green" />
          </div>
          <h2 className="text-2xl font-bold text-blaze-text mb-2">Match Logged!</h2>
          <p className="text-blaze-text-secondary mb-6">
            Your performance has been recorded. Keep tracking to see your progress!
          </p>

          <div className="bg-blaze-surface-light rounded-lg p-4 mb-6">
            <p className="text-sm text-blaze-text-secondary mb-1">Match Result</p>
            <p className="text-xl font-bold">
              vs {gameDetails.opponent}: {gameDetails.home_score} - {gameDetails.away_score}
            </p>
          </div>

          <div className="grid grid-cols-3 gap-4 mb-6">
            <div className="bg-blaze-green/10 rounded-lg p-3">
              <p className="text-2xl font-bold text-blaze-green">{quickStats.goals}</p>
              <p className="text-xs text-blaze-text-secondary">Goals</p>
            </div>
            <div className="bg-blaze-blue/10 border border-blaze-blue/30 rounded-lg p-3">
              <p className="text-2xl font-bold text-blue-600">{quickStats.assists}</p>
              <p className="text-xs text-blaze-text-secondary">Assists</p>
            </div>
            <div className="bg-purple-50 rounded-lg p-3">
              <p className="text-2xl font-bold text-purple-600">{quickStats.minutes_played}</p>
              <p className="text-xs text-blaze-text-secondary">Minutes</p>
            </div>
          </div>

          <div className="flex space-x-3">
            <button
              onClick={() => {
                setStep(1);
                setMatchId(null);
                setGameDetails({
                  team: TEAMS[0],
                  date: new Date().toISOString().split('T')[0],
                  opponent: '',
                  competition: COMPETITIONS[0],
                  venue: '',
                  home_score: 0,
                  away_score: 0,
                });
                setQuickStats({
                  minutes_played: 90,
                  goals: 0,
                  assists: 0,
                  shots: 0,
                  shots_on_target: 0,
                  passes_completed: 0,
                  passes_attempted: 0,
                  tackles: 0,
                  tackles_won: 0,
                });
              }}
              className="flex-1 py-3 border border-blaze-border rounded-xl font-medium"
            >
              Log Another
            </button>
            <button
              onClick={() => router.push('/')}
              className="flex-1 py-3 bg-blaze-blue text-white rounded-xl font-medium hover:bg-blaze-blue-light"
            >
              View Dashboard
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function StatCounter({ label, value, onChange, color }: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  color: 'green' | 'blue' | 'yellow' | 'gray';
}) {
  const colors = {
    green: 'bg-blaze-green/100',
    blue: 'bg-blue-500',
    yellow: 'bg-yellow-500',
    gray: 'bg-blaze-surface-light0',
  };

  return (
    <div className="text-center">
      <label className="block text-sm font-medium text-blaze-text-secondary mb-2">{label}</label>
      <div className="flex items-center justify-center space-x-2">
        <button
          onClick={() => onChange(Math.max(0, value - 1))}
          className="w-12 h-12 bg-blaze-surface rounded-lg text-xl font-bold"
        >
          -
        </button>
        <span className="text-3xl font-bold w-12">{value}</span>
        <button
          onClick={() => onChange(value + 1)}
          className={`w-12 h-12 ${colors[color]} text-white rounded-lg text-xl font-bold`}
        >
          +
        </button>
      </div>
    </div>
  );
}
