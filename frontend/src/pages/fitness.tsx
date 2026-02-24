import { useState, useMemo } from 'react';
import { Plus, X, Heart, Dumbbell, Activity, TrendingUp, Zap, Users, AlertTriangle, CheckCircle } from 'lucide-react';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, ReferenceLine, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, BarChart } from 'recharts';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import { playersAPI, Player } from '@/lib/api';
import { useEffect } from 'react';

// Consistent date formatting to avoid hydration mismatch
function formatDate(dateString: string): string {
  const date = new Date(dateString);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function formatShortDate(dateString: string): string {
  const date = new Date(dateString);
  return `${date.getMonth() + 1}/${date.getDate()}`;
}

// Workload entry for ACWR
interface WorkloadEntry {
  date: string;
  duration: number; // minutes
  rpe: number; // 1-10
}

interface FitnessData {
  date: string;
  cmj: number;
  nhe: number;
  sprint10m: number;
  sprint20m: number;
  squat1rm: number;
  squatBw: number;
  bench1rm: number;
  benchBw: number;
}

const RPE_LABELS: Record<number, string> = {
  0: 'Rest',
  1: 'Very, very easy',
  2: 'Easy',
  3: 'Moderate',
  4: 'Somewhat hard',
  5: 'Hard',
  6: '',
  7: 'Very Hard',
  8: '',
  9: '',
  10: 'Maximal',
};

type AgeGroup = 'U16' | 'U18' | 'U23';
type Grade = 'Poor' | 'Below Average' | 'Average' | 'Good' | 'Excellent';

const BENCHMARKS: Record<AgeGroup, Record<string, Record<Grade, { min: number; max: number }>>> = {
  U16: {
    cmj: { Poor: { min: 0, max: 30 }, 'Below Average': { min: 30, max: 35 }, Average: { min: 35, max: 40 }, Good: { min: 40, max: 45 }, Excellent: { min: 45, max: 999 } },
    sprint10m: { Excellent: { min: 0, max: 1.75 }, Good: { min: 1.75, max: 1.85 }, Average: { min: 1.85, max: 1.95 }, 'Below Average': { min: 1.95, max: 2.05 }, Poor: { min: 2.05, max: 999 } },
    sprint20m: { Excellent: { min: 0, max: 3.00 }, Good: { min: 3.00, max: 3.15 }, Average: { min: 3.15, max: 3.30 }, 'Below Average': { min: 3.30, max: 3.45 }, Poor: { min: 3.45, max: 999 } },
    squatBw: { Poor: { min: 0, max: 1.0 }, 'Below Average': { min: 1.0, max: 1.3 }, Average: { min: 1.3, max: 1.5 }, Good: { min: 1.5, max: 1.8 }, Excellent: { min: 1.8, max: 999 } },
    benchBw: { Poor: { min: 0, max: 0.6 }, 'Below Average': { min: 0.6, max: 0.8 }, Average: { min: 0.8, max: 1.0 }, Good: { min: 1.0, max: 1.2 }, Excellent: { min: 1.2, max: 999 } },
  },
  U18: {
    cmj: { Poor: { min: 0, max: 35 }, 'Below Average': { min: 35, max: 40 }, Average: { min: 40, max: 45 }, Good: { min: 45, max: 50 }, Excellent: { min: 50, max: 999 } },
    sprint10m: { Excellent: { min: 0, max: 1.70 }, Good: { min: 1.70, max: 1.80 }, Average: { min: 1.80, max: 1.90 }, 'Below Average': { min: 1.90, max: 2.00 }, Poor: { min: 2.00, max: 999 } },
    sprint20m: { Excellent: { min: 0, max: 2.90 }, Good: { min: 2.90, max: 3.05 }, Average: { min: 3.05, max: 3.20 }, 'Below Average': { min: 3.20, max: 3.35 }, Poor: { min: 3.35, max: 999 } },
    squatBw: { Poor: { min: 0, max: 1.2 }, 'Below Average': { min: 1.2, max: 1.5 }, Average: { min: 1.5, max: 1.8 }, Good: { min: 1.8, max: 2.0 }, Excellent: { min: 2.0, max: 999 } },
    benchBw: { Poor: { min: 0, max: 0.7 }, 'Below Average': { min: 0.7, max: 0.9 }, Average: { min: 0.9, max: 1.1 }, Good: { min: 1.1, max: 1.3 }, Excellent: { min: 1.3, max: 999 } },
  },
  U23: {
    cmj: { Poor: { min: 0, max: 40 }, 'Below Average': { min: 40, max: 45 }, Average: { min: 45, max: 50 }, Good: { min: 50, max: 55 }, Excellent: { min: 55, max: 999 } },
    sprint10m: { Excellent: { min: 0, max: 1.65 }, Good: { min: 1.65, max: 1.75 }, Average: { min: 1.75, max: 1.85 }, 'Below Average': { min: 1.85, max: 1.95 }, Poor: { min: 1.95, max: 999 } },
    sprint20m: { Excellent: { min: 0, max: 2.85 }, Good: { min: 2.85, max: 3.00 }, Average: { min: 3.00, max: 3.15 }, 'Below Average': { min: 3.15, max: 3.30 }, Poor: { min: 3.30, max: 999 } },
    squatBw: { Poor: { min: 0, max: 1.4 }, 'Below Average': { min: 1.4, max: 1.7 }, Average: { min: 1.7, max: 2.0 }, Good: { min: 2.0, max: 2.2 }, Excellent: { min: 2.2, max: 999 } },
    benchBw: { Poor: { min: 0, max: 0.8 }, 'Below Average': { min: 0.8, max: 1.0 }, Average: { min: 1.0, max: 1.2 }, Good: { min: 1.2, max: 1.4 }, Excellent: { min: 1.4, max: 999 } },
  },
};

const GRADES: Grade[] = ['Poor', 'Below Average', 'Average', 'Good', 'Excellent'];
const METRICS = [
  { key: 'cmj', label: 'CMJ (cm)', unit: 'cm' },
  { key: 'sprint10m', label: '10M Sprint (s)', unit: 's' },
  { key: 'sprint20m', label: '20M Sprint (s)', unit: 's' },
  { key: 'squatBw', label: 'Squat (BW)', unit: 'x' },
  { key: 'benchBw', label: 'Bench (BW)', unit: 'x' },
];

// STATSports-style benchmarks for youth players (normalized to 0-100 scale)
interface STATSportsBenchmark {
  metric: string;
  label: string;
  elite: number;     // Elite level benchmark (100%)
  good: number;      // Good level (75%)
  average: number;   // Average level (50%)
  unit: string;
  lowerIsBetter?: boolean;
}

const STATSPORTS_BENCHMARKS: STATSportsBenchmark[] = [
  { metric: 'totalDistance', label: 'Total Distance', elite: 10500, good: 9000, average: 7500, unit: 'm' },
  { metric: 'highSpeedRunning', label: 'High Speed Running', elite: 850, good: 650, average: 450, unit: 'm' },
  { metric: 'sprintDistance', label: 'Sprint Distance', elite: 350, good: 250, average: 150, unit: 'm' },
  { metric: 'accelerations', label: 'Accelerations', elite: 65, good: 50, average: 35, unit: 'count' },
  { metric: 'decelerations', label: 'Decelerations', elite: 60, good: 45, average: 30, unit: 'count' },
  { metric: 'maxSpeed', label: 'Max Speed', elite: 32, good: 29, average: 26, unit: 'km/h' },
];

interface PlayerGPSData {
  totalDistance: number;
  highSpeedRunning: number;
  sprintDistance: number;
  accelerations: number;
  decelerations: number;
  maxSpeed: number;
}

// Calculate fitness score as percentage of elite benchmark
function calculateFitnessScore(value: number, benchmark: STATSportsBenchmark): number {
  const percentage = (value / benchmark.elite) * 100;
  return Math.min(100, Math.round(percentage));
}


// Generate sample workload data for the past 35 days
function generateSampleWorkloadData(seed: number = 0): WorkloadEntry[] {
  const data: WorkloadEntry[] = [];
  const today = new Date();
  // Simple seeded random for consistent data per player
  const seededRandom = (s: number) => {
    const x = Math.sin(s) * 10000;
    return x - Math.floor(x);
  };
  for (let i = 34; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    // Simulate varying training loads
    const isRestDay = date.getDay() === 0; // Sunday rest
    const randVal = seededRandom(seed + i);
    const duration = isRestDay ? 0 : Math.floor(randVal * 60) + 60; // 60-120 min
    const rpe = isRestDay ? 0 : Math.floor(seededRandom(seed + i + 100) * 4) + 5; // RPE 5-8
    data.push({
      date: date.toISOString().split('T')[0],
      duration,
      rpe,
    });
  }
  return data;
}

// Generate sample fitness data for a player
function generateSampleFitnessData(seed: number = 0): FitnessData[] {
  const seededRandom = (s: number) => {
    const x = Math.sin(s) * 10000;
    return x - Math.floor(x);
  };
  const baseCmj = 38 + Math.floor(seededRandom(seed) * 10);
  const baseNhe = 22 + Math.floor(seededRandom(seed + 1) * 10);
  const baseSprint10m = 1.9 - seededRandom(seed + 2) * 0.2;
  const baseSprint20m = 3.3 - seededRandom(seed + 3) * 0.3;
  const baseSquat = 1.3 + seededRandom(seed + 4) * 0.5;
  const baseBench = 0.8 + seededRandom(seed + 5) * 0.3;

  return [
    {
      date: '2026-01-01',
      cmj: baseCmj,
      nhe: baseNhe,
      sprint10m: Number(baseSprint10m.toFixed(2)),
      sprint20m: Number(baseSprint20m.toFixed(2)),
      squat1rm: Math.floor(baseCmj * 2.5),
      squatBw: Number(baseSquat.toFixed(2)),
      bench1rm: Math.floor(baseCmj * 1.5),
      benchBw: Number(baseBench.toFixed(2))
    },
    {
      date: '2026-01-15',
      cmj: baseCmj + 2,
      nhe: baseNhe + 3,
      sprint10m: Number((baseSprint10m - 0.06).toFixed(2)),
      sprint20m: Number((baseSprint20m - 0.07).toFixed(2)),
      squat1rm: Math.floor(baseCmj * 2.5) + 10,
      squatBw: Number((baseSquat + 0.13).toFixed(2)),
      bench1rm: Math.floor(baseCmj * 1.5) + 5,
      benchBw: Number((baseBench + 0.06).toFixed(2))
    },
    {
      date: '2026-02-01',
      cmj: baseCmj + 4,
      nhe: baseNhe + 5,
      sprint10m: Number((baseSprint10m - 0.1).toFixed(2)),
      sprint20m: Number((baseSprint20m - 0.12).toFixed(2)),
      squat1rm: Math.floor(baseCmj * 2.5) + 15,
      squatBw: Number((baseSquat + 0.2).toFixed(2)),
      bench1rm: Math.floor(baseCmj * 1.5) + 7,
      benchBw: Number((baseBench + 0.09).toFixed(2))
    },
  ];
}

// Calculate ACWR from workload data
function calculateACWR(workloadData: WorkloadEntry[]): { acwr: number; acuteWorkload: number; chronicWorkload: number; status: string; color: string } {
  const sortedData = [...workloadData].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const dailyLoads = sortedData.map(entry => ({ ...entry, load: entry.duration * entry.rpe }));
  const last7Days = dailyLoads.slice(-7);
  const acuteWorkload = last7Days.reduce((sum, day) => sum + day.load, 0);
  const last28Days = dailyLoads.slice(-28);
  const chronicTotal = last28Days.reduce((sum, day) => sum + day.load, 0);
  const chronicWorkload = last28Days.length >= 7 ? chronicTotal / 4 : chronicTotal;
  const acwr = chronicWorkload > 0 ? Math.round((acuteWorkload / chronicWorkload) * 100) / 100 : 0;

  let status = 'Optimal';
  let color = 'text-green-500';
  if (acwr > 1.5) { status = 'High Risk'; color = 'text-red-500'; }
  else if (acwr > 1.3) { status = 'Caution'; color = 'text-orange-500'; }
  else if (acwr < 0.8) { status = 'Undertraining'; color = 'text-yellow-500'; }

  return { acwr, acuteWorkload, chronicWorkload: Math.round(chronicWorkload), status, color };
}

// Generate GPS data for a player
function generateSampleGPSData(seed: number = 0): (PlayerGPSData & { date: string })[] {
  const seededRandom = (s: number) => {
    const x = Math.sin(s) * 10000;
    return x - Math.floor(x);
  };
  const baseDistance = 7000 + seededRandom(seed) * 2000;
  const baseHSR = 350 + seededRandom(seed + 1) * 300;
  const baseSprint = 100 + seededRandom(seed + 2) * 150;

  return [
    {
      date: '2026-01-28',
      totalDistance: Math.round(baseDistance),
      highSpeedRunning: Math.round(baseHSR),
      sprintDistance: Math.round(baseSprint),
      accelerations: 30 + Math.round(seededRandom(seed + 3) * 20),
      decelerations: 28 + Math.round(seededRandom(seed + 4) * 15),
      maxSpeed: 26 + seededRandom(seed + 5) * 4,
    },
    {
      date: '2026-02-04',
      totalDistance: Math.round(baseDistance * 1.05),
      highSpeedRunning: Math.round(baseHSR * 1.1),
      sprintDistance: Math.round(baseSprint * 1.15),
      accelerations: 33 + Math.round(seededRandom(seed + 6) * 20),
      decelerations: 30 + Math.round(seededRandom(seed + 7) * 15),
      maxSpeed: 26.5 + seededRandom(seed + 8) * 4,
    },
    {
      date: '2026-02-11',
      totalDistance: Math.round(baseDistance * 1.1),
      highSpeedRunning: Math.round(baseHSR * 1.2),
      sprintDistance: Math.round(baseSprint * 1.25),
      accelerations: 36 + Math.round(seededRandom(seed + 9) * 20),
      decelerations: 33 + Math.round(seededRandom(seed + 10) * 15),
      maxSpeed: 27 + seededRandom(seed + 11) * 4,
    },
  ];
}

// Player fitness data type for multi-player view
interface PlayerFitnessOverview {
  player: Player;
  acwrData: ReturnType<typeof calculateACWR>;
  latestFitness: FitnessData | null;
  gpsData: PlayerGPSData | null;
  overallScore: number;
}

export default function RecoveryFitnessPage() {
  const { user } = useAuth();
  const { hasCapability } = usePermissions();
  const canViewTeam = hasCapability('viewTeamMonitoring');
  const canAdminFitness = hasCapability('adminFitnessActions');
  const [activeTab, setActiveTab] = useState<'recovery' | 'fitness'>('recovery');
  const [showAddModal, setShowAddModal] = useState(false);
  const [showAddWorkloadModal, setShowAddWorkloadModal] = useState(false);
  const [selectedAgeGroup, setSelectedAgeGroup] = useState<AgeGroup | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string | null>(null);
  const [loadingPlayers, setLoadingPlayers] = useState(false);

  // Fetch players for team monitoring view
  useEffect(() => {
    if (canViewTeam) {
      setLoadingPlayers(true);
      playersAPI.getAll()
        .then(data => setPlayers(data))
        .catch(console.error)
        .finally(() => setLoadingPlayers(false));
    }
  }, [canViewTeam]);

  // Generate all players' fitness overview data for admin/coach
  const allPlayersFitnessData = useMemo<PlayerFitnessOverview[]>(() => {
    if (!canViewTeam) return [];
    return players.map((player, idx) => {
      // Hash string ID to numeric seed for sample data generation
      const seed = player.id.split('').reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
      const workload = generateSampleWorkloadData(seed);
      const acwrData = calculateACWR(workload);
      const fitness = generateSampleFitnessData(seed);
      const gps = generateSampleGPSData(seed);
      const latestGps = gps[gps.length - 1];

      // Calculate overall fitness score
      const fitnessScores = STATSPORTS_BENCHMARKS.map(b => {
        const val = latestGps[b.metric as keyof PlayerGPSData] as number;
        return Math.min(100, Math.round((val / b.elite) * 100));
      });
      const overallScore = Math.round(fitnessScores.reduce((a, b) => a + b, 0) / fitnessScores.length);

      return {
        player,
        acwrData,
        latestFitness: fitness[fitness.length - 1] || null,
        gpsData: latestGps,
        overallScore,
      };
    });
  }, [players, canViewTeam]);

  // Get selected player data or default personal data
  const currentPlayerId = selectedPlayerId || (user?.playerId || '1');

  const [fitnessData, setFitnessData] = useState<FitnessData[]>([
    { date: '2026-01-01', cmj: 40, nhe: 25, sprint10m: 1.88, sprint20m: 3.22, squat1rm: 110, squatBw: 1.47, bench1rm: 65, benchBw: 0.87 },
    { date: '2026-01-15', cmj: 42, nhe: 28, sprint10m: 1.82, sprint20m: 3.15, squat1rm: 120, squatBw: 1.6, bench1rm: 70, benchBw: 0.93 },
    { date: '2026-02-01', cmj: 44, nhe: 30, sprint10m: 1.78, sprint20m: 3.10, squat1rm: 125, squatBw: 1.67, bench1rm: 72, benchBw: 0.96 },
  ]);

  const [workloadData, setWorkloadData] = useState<WorkloadEntry[]>(() => generateSampleWorkloadData(0));

  const [newEntry, setNewEntry] = useState<Partial<FitnessData>>({
    date: new Date().toISOString().split('T')[0],
    cmj: 0, nhe: 0, sprint10m: 0, sprint20m: 0,
    squat1rm: 0, squatBw: 0, bench1rm: 0, benchBw: 0,
  });

  const [newWorkload, setNewWorkload] = useState({
    date: new Date().toISOString().split('T')[0],
    duration: 90,
    rpe: 5,
  });

  // Pagination for training log
  const [trainingLogPage, setTrainingLogPage] = useState(0);
  const logsPerPage = 10;

  // Success message for quick log
  const [logSuccess, setLogSuccess] = useState(false);

  // Sample GPS/STATSports data - last 3 sessions for progress tracking
  const [gpsHistory] = useState<(PlayerGPSData & { date: string })[]>([
    {
      date: '2026-01-28',
      totalDistance: 7500,
      highSpeedRunning: 420,
      sprintDistance: 140,
      accelerations: 35,
      decelerations: 32,
      maxSpeed: 27.2,
    },
    {
      date: '2026-02-04',
      totalDistance: 7850,
      highSpeedRunning: 480,
      sprintDistance: 165,
      accelerations: 38,
      decelerations: 35,
      maxSpeed: 27.8,
    },
    {
      date: '2026-02-11',
      totalDistance: 8200,
      highSpeedRunning: 520,
      sprintDistance: 180,
      accelerations: 42,
      decelerations: 38,
      maxSpeed: 28.5,
    },
  ]);

  // Use latest GPS data for comparison
  const gpsData = gpsHistory[gpsHistory.length - 1];

  // Progress chart data - normalized to show % change from first session
  const progressChartData = useMemo(() => {
    if (gpsHistory.length < 2) return [];

    const baseline = gpsHistory[0];
    return gpsHistory.map((session, idx) => ({
      date: formatShortDate(session.date),
      fullDate: session.date,
      sessionNum: idx + 1,
      totalDistance: session.totalDistance,
      highSpeedRunning: session.highSpeedRunning,
      sprintDistance: session.sprintDistance,
      accelerations: session.accelerations,
      maxSpeed: session.maxSpeed,
      // Calculate % change from baseline
      distanceChange: Math.round(((session.totalDistance - baseline.totalDistance) / baseline.totalDistance) * 100),
      hsrChange: Math.round(((session.highSpeedRunning - baseline.highSpeedRunning) / baseline.highSpeedRunning) * 100),
      sprintChange: Math.round(((session.sprintDistance - baseline.sprintDistance) / baseline.sprintDistance) * 100),
      accelChange: Math.round(((session.accelerations - baseline.accelerations) / baseline.accelerations) * 100),
      speedChange: Math.round(((session.maxSpeed - baseline.maxSpeed) / baseline.maxSpeed) * 100),
    }));
  }, [gpsHistory]);

  // Calculate overall progress
  const overallProgress = useMemo(() => {
    if (gpsHistory.length < 2) return 0;
    const first = gpsHistory[0];
    const last = gpsHistory[gpsHistory.length - 1];
    const metrics = [
      (last.totalDistance - first.totalDistance) / first.totalDistance,
      (last.highSpeedRunning - first.highSpeedRunning) / first.highSpeedRunning,
      (last.sprintDistance - first.sprintDistance) / first.sprintDistance,
      (last.accelerations - first.accelerations) / first.accelerations,
      (last.maxSpeed - first.maxSpeed) / first.maxSpeed,
    ];
    return Math.round((metrics.reduce((a, b) => a + b, 0) / metrics.length) * 100);
  }, [gpsHistory]);

  // Calculate fitness comparison data for radar chart
  const fitnessComparisonData = useMemo(() => {
    return STATSPORTS_BENCHMARKS.map(benchmark => {
      const playerValue = gpsData[benchmark.metric as keyof PlayerGPSData];
      const score = calculateFitnessScore(playerValue, benchmark);
      return {
        metric: benchmark.metric,
        label: benchmark.label,
        playerScore: score,
        eliteScore: 100,
        goodScore: 75,
        averageScore: 50,
        playerValue,
        eliteValue: benchmark.elite,
        unit: benchmark.unit,
      };
    });
  }, [gpsData]);

  // Get overall fitness level
  const overallFitnessScore = useMemo(() => {
    const total = fitnessComparisonData.reduce((sum, d) => sum + d.playerScore, 0);
    return Math.round(total / fitnessComparisonData.length);
  }, [fitnessComparisonData]);


  // Fitness test progress data - last 3 tests
  const fitnessProgressData = useMemo(() => {
    const lastThree = fitnessData.slice(-3);
    if (lastThree.length < 2) return { chartData: [], changes: [], overallProgress: 0 };

    const baseline = lastThree[0];

    const chartData = lastThree.map((test, idx) => ({
      date: formatShortDate(test.date),
      fullDate: test.date,
      testNum: idx + 1,
      cmj: test.cmj,
      nhe: test.nhe,
      sprint10m: test.sprint10m,
      sprint20m: test.sprint20m,
      squatBw: test.squatBw,
      benchBw: test.benchBw,
    }));

    const latest = lastThree[lastThree.length - 1];

    // Calculate % changes (note: for sprints, lower is better so we invert)
    const changes = [
      {
        key: 'cmj',
        label: 'CMJ',
        unit: 'cm',
        current: latest.cmj,
        change: Math.round(((latest.cmj - baseline.cmj) / baseline.cmj) * 100),
        color: 'bg-blue-500'
      },
      {
        key: 'nhe',
        label: 'NHE',
        unit: 'reps',
        current: latest.nhe,
        change: Math.round(((latest.nhe - baseline.nhe) / baseline.nhe) * 100),
        color: 'bg-green-500'
      },
      {
        key: 'sprint10m',
        label: '10M Sprint',
        unit: 's',
        current: latest.sprint10m,
        change: Math.round(((baseline.sprint10m - latest.sprint10m) / baseline.sprint10m) * 100), // Inverted - lower is better
        color: 'bg-purple-500',
        lowerIsBetter: true
      },
      {
        key: 'sprint20m',
        label: '20M Sprint',
        unit: 's',
        current: latest.sprint20m,
        change: Math.round(((baseline.sprint20m - latest.sprint20m) / baseline.sprint20m) * 100), // Inverted - lower is better
        color: 'bg-orange-500',
        lowerIsBetter: true
      },
      {
        key: 'squatBw',
        label: 'Squat (BW)',
        unit: 'x',
        current: latest.squatBw,
        change: Math.round(((latest.squatBw - baseline.squatBw) / baseline.squatBw) * 100),
        color: 'bg-red-500'
      },
      {
        key: 'benchBw',
        label: 'Bench (BW)',
        unit: 'x',
        current: latest.benchBw,
        change: Math.round(((latest.benchBw - baseline.benchBw) / baseline.benchBw) * 100),
        color: 'bg-yellow-500'
      },
    ];

    // Overall progress (average of all improvements)
    const overallProgress = Math.round(changes.reduce((sum, c) => sum + c.change, 0) / changes.length);

    return { chartData, changes, overallProgress };
  }, [fitnessData]);

  // Calculate ACWR metrics
  const acwrData = useMemo(() => {
    const sortedData = [...workloadData].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

    // Calculate daily loads
    const dailyLoads = sortedData.map(entry => ({
      ...entry,
      load: entry.duration * entry.rpe,
    }));

    // Get last 7 days for chart
    const last7Days = dailyLoads.slice(-7);

    // Calculate acute workload (sum of last 7 days)
    const acuteWorkload = last7Days.reduce((sum, day) => sum + day.load, 0);

    // Calculate chronic workload (average weekly load over 28 days)
    const last28Days = dailyLoads.slice(-28);
    const chronicTotal = last28Days.reduce((sum, day) => sum + day.load, 0);
    const chronicWorkload = last28Days.length >= 7 ? chronicTotal / 4 : chronicTotal; // 4 weeks average

    // Calculate ACWR
    const acwr = chronicWorkload > 0 ? acuteWorkload / chronicWorkload : 0;

    // Prepare chart data with rolling ACWR for each day
    const chartData = last7Days.map((day, idx) => {
      // Calculate rolling acute (7 days ending on this day)
      const endIdx = dailyLoads.findIndex(d => d.date === day.date);
      const startIdx = Math.max(0, endIdx - 6);
      const rollingAcute = dailyLoads.slice(startIdx, endIdx + 1).reduce((sum, d) => sum + d.load, 0);

      // Calculate rolling chronic (28 days before this 7-day period)
      const chronicEndIdx = Math.max(0, startIdx - 1);
      const chronicStartIdx = Math.max(0, chronicEndIdx - 27);
      const chronicDays = dailyLoads.slice(chronicStartIdx, chronicEndIdx + 1);
      const rollingChronic = chronicDays.length >= 7 ? chronicDays.reduce((sum, d) => sum + d.load, 0) / 4 : 0;

      const rollingAcwr = rollingChronic > 0 ? rollingAcute / rollingChronic : 0;

      return {
        date: formatShortDate(day.date),
        fullDate: day.date,
        dailyLoad: day.load,
        duration: day.duration,
        rpe: day.rpe,
        acwr: Math.round(rollingAcwr * 100) / 100,
      };
    });

    return {
      acuteWorkload,
      chronicWorkload: Math.round(chronicWorkload),
      acwr: Math.round(acwr * 100) / 100,
      chartData,
    };
  }, [workloadData]);

  function handleAddEntry() {
    if (!newEntry.date) return;
    setFitnessData([...fitnessData, newEntry as FitnessData]);
    setShowAddModal(false);
    setNewEntry({
      date: new Date().toISOString().split('T')[0],
      cmj: 0, nhe: 0, sprint10m: 0, sprint20m: 0,
      squat1rm: 0, squatBw: 0, bench1rm: 0, benchBw: 0,
    });
  }

  function handleAddWorkload() {
    if (!newWorkload.date || newWorkload.duration === 0) return;
    // Check if entry for this date exists
    const existingIdx = workloadData.findIndex(w => w.date === newWorkload.date);
    if (existingIdx >= 0) {
      const updated = [...workloadData];
      updated[existingIdx] = newWorkload;
      setWorkloadData(updated);
    } else {
      setWorkloadData([...workloadData, newWorkload]);
    }
    setShowAddWorkloadModal(false);
    // Show success feedback
    setLogSuccess(true);
    setTimeout(() => setLogSuccess(false), 2000);
    // Reset form with today's date
    setNewWorkload({
      date: new Date().toISOString().split('T')[0],
      duration: 90,
      rpe: 5,
    });
  }

  const latestFitness = fitnessData[fitnessData.length - 1];
  const previousFitness = fitnessData.length > 1 ? fitnessData[fitnessData.length - 2] : null;

  function getTrend(current: number, previous: number | undefined, lowerIsBetter = false): 'up' | 'down' | 'same' {
    if (previous === undefined) return 'same';
    if (current === previous) return 'same';
    if (lowerIsBetter) return current < previous ? 'up' : 'down';
    return current > previous ? 'up' : 'down';
  }

  function getGrade(metric: string, value: number, ageGroup: AgeGroup): Grade {
    const benchmarks = BENCHMARKS[ageGroup][metric];
    for (const grade of GRADES) {
      const range = benchmarks[grade];
      if (value >= range.min && value < range.max) {
        return grade;
      }
    }
    return 'Average';
  }

  function getGradeColor(grade: Grade): string {
    switch (grade) {
      case 'Excellent': return 'bg-blaze-green/100 text-white';
      case 'Good': return 'bg-green-200 text-blaze-green';
      case 'Average': return 'bg-yellow-200 text-yellow-300';
      case 'Below Average': return 'bg-orange-200 text-orange-800';
      case 'Poor': return 'bg-red-200 text-red-400';
    }
  }

  function getAcwrStatus(acwr: number): { color: string; status: string; bgColor: string } {
    if (acwr >= 0.8 && acwr <= 1.3) {
      return { color: 'text-blaze-green', status: 'Optimal Zone', bgColor: 'bg-blaze-green/20' };
    } else if (acwr > 1.5) {
      return { color: 'text-red-600', status: 'High Risk', bgColor: 'bg-red-500/20' };
    } else if (acwr < 0.8) {
      return { color: 'text-yellow-600', status: 'Undertraining', bgColor: 'bg-yellow-500/20' };
    } else {
      return { color: 'text-orange-600', status: 'Caution', bgColor: 'bg-orange-100' };
    }
  }

  const acwrStatus = getAcwrStatus(acwrData.acwr);

  return (
    <div className="max-w-6xl mx-auto">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-3xl font-bold text-blaze-text">Recovery & Fitness</h1>
          <p className="text-blaze-text-secondary">
            {canAdminFitness ? 'Monitor all players\' training load and physical performance' :
             canViewTeam ? 'Team recovery and fitness overview' :
             'Track your training load and physical performance'}
          </p>
        </div>
        {canAdminFitness && selectedPlayerId && (
          <button
            onClick={() => setSelectedPlayerId(null)}
            className="px-4 py-2 bg-blaze-surface-light text-blaze-text-secondary rounded-lg hover:bg-blaze-surface transition-colors"
          >
            View Team Overview
          </button>
        )}
      </div>

      {/* Tabs */}
      <div className="flex space-x-1 mb-6 bg-blaze-surface-light p-1 rounded-lg w-fit">
        <button
          onClick={() => setActiveTab('recovery')}
          className={`flex items-center px-4 py-2 rounded-md font-medium transition-colors ${
            activeTab === 'recovery' ? 'bg-blaze-surface shadow-sm text-blaze-green' : 'text-blaze-text-secondary'
          }`}
        >
          <Heart className="w-4 h-4 mr-2" />
          Recovery
        </button>
        <button
          onClick={() => setActiveTab('fitness')}
          className={`flex items-center px-4 py-2 rounded-md font-medium transition-colors ${
            activeTab === 'fitness' ? 'bg-blaze-surface shadow-sm text-blaze-green' : 'text-blaze-text-secondary'
          }`}
        >
          <Dumbbell className="w-4 h-4 mr-2" />
          Fitness
        </button>
      </div>

      {/* Coach/Admin Team Overview */}
      {canViewTeam && activeTab === 'recovery' && !selectedPlayerId && (
        <div className="space-y-6">
          {/* Team ACWR Overview Card */}
          <div className="bg-blaze-surface rounded-xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <Users className="w-6 h-6 text-blaze-blue" />
                <div>
                  <h2 className="text-lg font-semibold text-blaze-text">Team Recovery Status</h2>
                  <p className="text-sm text-blaze-text-secondary">ACWR overview for all players this week</p>
                </div>
              </div>
              {loadingPlayers && (
                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-blaze-blue"></div>
              )}
            </div>

            {/* ACWR Summary Stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-green-500/10 rounded-lg p-4 text-center">
                <p className="text-3xl font-bold text-green-500">
                  {allPlayersFitnessData.filter(p => p.acwrData.acwr >= 0.8 && p.acwrData.acwr <= 1.3).length}
                </p>
                <p className="text-sm text-blaze-text-secondary">Optimal Zone</p>
              </div>
              <div className="bg-yellow-500/10 rounded-lg p-4 text-center">
                <p className="text-3xl font-bold text-yellow-500">
                  {allPlayersFitnessData.filter(p => p.acwrData.acwr < 0.8).length}
                </p>
                <p className="text-sm text-blaze-text-secondary">Undertraining</p>
              </div>
              <div className="bg-orange-500/10 rounded-lg p-4 text-center">
                <p className="text-3xl font-bold text-orange-500">
                  {allPlayersFitnessData.filter(p => p.acwrData.acwr > 1.3 && p.acwrData.acwr <= 1.5).length}
                </p>
                <p className="text-sm text-blaze-text-secondary">Caution</p>
              </div>
              <div className="bg-red-500/10 rounded-lg p-4 text-center">
                <p className="text-3xl font-bold text-red-500">
                  {allPlayersFitnessData.filter(p => p.acwrData.acwr > 1.5).length}
                </p>
                <p className="text-sm text-blaze-text-secondary">High Risk</p>
              </div>
            </div>

            {/* Players ACWR Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-blaze-surface-light">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium text-blaze-text-secondary">Player</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Position</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">ACWR</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Status</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Acute Load</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Chronic Load</th>
                    {canAdminFitness && <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-blaze-border">
                  {allPlayersFitnessData.map(({ player, acwrData, overallScore }) => (
                    <tr key={player.id} className="hover:bg-blaze-surface-light">
                      <td className="px-4 py-3 font-medium text-blaze-text">
                        <div className="flex items-center gap-2">
                          {player.number && (
                            <span className="text-xs text-blaze-text-muted">#{player.number}</span>
                          )}
                          {player.name}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center text-blaze-text-secondary">{player.position || '-'}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`font-bold ${acwrData.color}`}>{acwrData.acwr}</span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-medium ${
                          acwrData.status === 'Optimal' ? 'bg-green-500/20 text-green-500' :
                          acwrData.status === 'High Risk' ? 'bg-red-500/20 text-red-500' :
                          acwrData.status === 'Caution' ? 'bg-orange-500/20 text-orange-500' :
                          'bg-yellow-500/20 text-yellow-500'
                        }`}>
                          {acwrData.status === 'High Risk' && <AlertTriangle className="w-3 h-3" />}
                          {acwrData.status === 'Optimal' && <CheckCircle className="w-3 h-3" />}
                          {acwrData.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-blaze-text-secondary">{acwrData.acuteWorkload}</td>
                      <td className="px-4 py-3 text-center text-blaze-text-secondary">{acwrData.chronicWorkload}</td>
                      {canAdminFitness && (
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => setSelectedPlayerId(player.id)}
                            className="text-blaze-blue hover:text-blaze-blue-light text-sm"
                          >
                            View Details
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Team ACWR Distribution Chart */}
          <div className="bg-blaze-surface rounded-xl shadow-sm p-6">
            <h3 className="text-lg font-semibold text-blaze-text mb-4">Team ACWR Distribution</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={allPlayersFitnessData.map(p => ({
                    name: p.player.name.split(' ')[0],
                    acwr: p.acwrData.acwr,
                    fill: p.acwrData.acwr > 1.5 ? '#ef4444' :
                          p.acwrData.acwr > 1.3 ? '#f97316' :
                          p.acwrData.acwr < 0.8 ? '#eab308' : '#22c55e'
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="name" tick={{ fill: '#9ca3af', fontSize: 10 }} angle={-45} textAnchor="end" height={60} />
                  <YAxis domain={[0, 2]} tick={{ fill: '#9ca3af' }} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="bg-blaze-surface border border-blaze-border p-2 rounded-lg shadow-lg">
                            <p className="font-medium text-blaze-text">{data.name}</p>
                            <p className="text-sm" style={{ color: data.fill }}>ACWR: {data.acwr}</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <ReferenceLine y={0.8} stroke="#22c55e" strokeDasharray="5 5" />
                  <ReferenceLine y={1.3} stroke="#22c55e" strokeDasharray="5 5" />
                  <ReferenceLine y={1.5} stroke="#ef4444" strokeDasharray="5 5" />
                  <Bar dataKey="acwr" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-blaze-text-secondary justify-center">
              <div className="flex items-center gap-2"><div className="w-3 h-3 bg-green-500 rounded"></div>Optimal (0.8-1.3)</div>
              <div className="flex items-center gap-2"><div className="w-3 h-3 bg-yellow-500 rounded"></div>Undertraining (&lt;0.8)</div>
              <div className="flex items-center gap-2"><div className="w-3 h-3 bg-orange-500 rounded"></div>Caution (1.3-1.5)</div>
              <div className="flex items-center gap-2"><div className="w-3 h-3 bg-red-500 rounded"></div>High Risk (&gt;1.5)</div>
            </div>
          </div>

          {/* ACWR Zone Info */}
          <div className="bg-blaze-blue/10 border border-blaze-blue/30 rounded-xl p-4">
            <h4 className="font-semibold text-blaze-blue mb-2">Understanding ACWR Zones</h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm text-blaze-blue/80">
              <div><strong>Optimal (0.8-1.3):</strong> Player is training at a sustainable level with good adaptation</div>
              <div><strong>Undertraining (&lt;0.8):</strong> Risk of detraining; consider increasing workload gradually</div>
              <div><strong>Caution (1.3-1.5):</strong> Monitor closely; slight spike in training load</div>
              <div><strong>High Risk (&gt;1.5):</strong> Elevated injury risk; consider reducing training intensity</div>
            </div>
          </div>
        </div>
      )}

      {/* Selected Player Detail View for Admin */}
      {canAdminFitness && selectedPlayerId && (
        <div className="mb-4">
          <button
            onClick={() => setSelectedPlayerId(null)}
            className="flex items-center gap-2 text-blaze-blue hover:text-blaze-blue-light"
          >
            <X className="w-4 h-4" />
            Back to Team Overview
          </button>
          <p className="text-sm text-blaze-text-secondary mt-1">
            Viewing: {players.find(p => p.id === selectedPlayerId)?.name || 'Player'}
          </p>
        </div>
      )}

      {/* Recovery Tab - ACWR Focus (Player View or Admin Detail View) */}
      {activeTab === 'recovery' && (selectedPlayerId || !canViewTeam) && (
        <div className="space-y-6">
          {/* ACWR Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className={`rounded-xl p-5 ${acwrStatus.bgColor}`}>
              <p className="text-sm font-medium text-blaze-text-secondary">ACWR</p>
              <p className={`text-3xl font-bold ${acwrStatus.color}`}>{acwrData.acwr}</p>
              <p className={`text-sm ${acwrStatus.color}`}>{acwrStatus.status}</p>
            </div>
            <div className="bg-blaze-surface rounded-xl shadow-sm p-5">
              <p className="text-sm font-medium text-blaze-text-secondary">Acute Workload</p>
              <p className="text-3xl font-bold text-blaze-text">{acwrData.acuteWorkload}</p>
              <p className="text-sm text-blaze-text-secondary">Last 7 days</p>
            </div>
            <div className="bg-blaze-surface rounded-xl shadow-sm p-5">
              <p className="text-sm font-medium text-blaze-text-secondary">Chronic Workload</p>
              <p className="text-3xl font-bold text-blaze-text">{acwrData.chronicWorkload}</p>
              <p className="text-sm text-blaze-text-secondary">4-week avg/week</p>
            </div>
            <div className="bg-blaze-surface rounded-xl shadow-sm p-5 flex items-center justify-center">
              <button
                onClick={() => setShowAddWorkloadModal(true)}
                className="flex items-center px-4 py-2 bg-blaze-surface-light text-blaze-text-secondary rounded-lg hover:bg-blaze-border text-sm"
              >
                View All Sessions
              </button>
            </div>
          </div>

          {/* Quick Training Log - Inline Entry for Players */}
          {(!canAdminFitness || selectedPlayerId) && (
            <div className={`border rounded-xl p-5 transition-all ${
              logSuccess
                ? 'bg-green-500/20 border-green-500/50'
                : 'bg-gradient-to-r from-blaze-blue/10 to-blaze-green/10 border-blaze-blue/30'
            }`}>
              <div className="flex items-center gap-2 mb-4">
                {logSuccess ? (
                  <>
                    <CheckCircle className="w-5 h-5 text-green-500" />
                    <h3 className="font-semibold text-green-500">Training Logged Successfully!</h3>
                  </>
                ) : (
                  <>
                    <Zap className="w-5 h-5 text-blaze-blue" />
                    <h3 className="font-semibold text-blaze-text">Quick Training Log</h3>
                    <span className="text-xs text-blaze-text-muted ml-auto">Log your session in seconds</span>
                  </>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-end">
                {/* Date */}
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-blaze-text-secondary mb-1">Date</label>
                  <input
                    type="date"
                    value={newWorkload.date}
                    onChange={(e) => setNewWorkload({ ...newWorkload, date: e.target.value })}
                    className="w-full px-3 py-2 bg-blaze-surface border border-blaze-border rounded-lg text-blaze-text text-sm"
                  />
                </div>

                {/* Duration */}
                <div className="md:col-span-2">
                  <label className="block text-xs font-medium text-blaze-text-secondary mb-1">Duration (min)</label>
                  <input
                    type="number"
                    value={newWorkload.duration}
                    onChange={(e) => setNewWorkload({ ...newWorkload, duration: Number(e.target.value) || 0 })}
                    className="w-full px-3 py-2 bg-blaze-surface border border-blaze-border rounded-lg text-blaze-text text-center font-semibold"
                    min={0}
                    max={300}
                    placeholder="90"
                  />
                </div>

                {/* RPE Slider */}
                <div className="md:col-span-5">
                  <label className="block text-xs font-medium text-blaze-text-secondary mb-1">
                    RPE: <span className={`text-lg font-bold ${
                      newWorkload.rpe <= 3 ? 'text-green-500' :
                      newWorkload.rpe <= 5 ? 'text-yellow-500' :
                      newWorkload.rpe <= 7 ? 'text-orange-500' : 'text-red-500'
                    }`}>{newWorkload.rpe}</span>
                    <span className="text-blaze-text-muted ml-1">({RPE_LABELS[newWorkload.rpe] || 'Moderate'})</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-0 h-3 rounded-lg" style={{
                      background: 'linear-gradient(to right, #22c55e 0%, #84cc16 25%, #eab308 50%, #f97316 75%, #ef4444 100%)',
                      opacity: 0.3
                    }}></div>
                    <input
                      type="range"
                      min={0}
                      max={10}
                      value={newWorkload.rpe}
                      onChange={(e) => setNewWorkload({ ...newWorkload, rpe: Number(e.target.value) })}
                      className="relative w-full h-3 rounded-lg appearance-none cursor-pointer bg-transparent z-10"
                      style={{
                        background: `linear-gradient(to right,
                          ${newWorkload.rpe <= 3 ? '#22c55e' : newWorkload.rpe <= 5 ? '#eab308' : newWorkload.rpe <= 7 ? '#f97316' : '#ef4444'} 0%,
                          ${newWorkload.rpe <= 3 ? '#22c55e' : newWorkload.rpe <= 5 ? '#eab308' : newWorkload.rpe <= 7 ? '#f97316' : '#ef4444'} ${(newWorkload.rpe / 10) * 100}%,
                          #374151 ${(newWorkload.rpe / 10) * 100}%,
                          #374151 100%)`,
                      }}
                    />
                  </div>
                  <div className="flex justify-between text-xs text-blaze-text-muted mt-1">
                    <span>Rest</span>
                    <span>Easy</span>
                    <span>Moderate</span>
                    <span>Hard</span>
                    <span>Max</span>
                  </div>
                </div>

                {/* Daily Load Preview & Save */}
                <div className="md:col-span-3 flex items-center gap-3">
                  <div className="text-center flex-1">
                    <p className="text-xs text-blaze-text-muted">Load</p>
                    <p className="text-xl font-bold text-blaze-blue">{newWorkload.duration * newWorkload.rpe}</p>
                  </div>
                  <button
                    onClick={handleAddWorkload}
                    disabled={newWorkload.duration === 0}
                    className={`px-6 py-2.5 rounded-lg font-medium transition-all flex items-center gap-2 ${
                      newWorkload.duration > 0
                        ? 'bg-blaze-blue text-white hover:bg-blaze-blue-light hover:shadow-glow-blue'
                        : 'bg-blaze-surface-light text-blaze-text-muted cursor-not-allowed'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                    Log
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* ACWR Chart */}
          <div className="bg-blaze-surface rounded-xl shadow-sm p-6">
            <h2 className="text-lg font-semibold mb-4">Training Load & ACWR (Last 7 Days)</h2>
            <div className="h-80">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={acwrData.chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" />
                  <YAxis yAxisId="left" orientation="left" stroke="#3b82f6" label={{ value: 'Daily Load', angle: -90, position: 'insideLeft' }} />
                  <YAxis yAxisId="right" orientation="right" stroke="#10b981" domain={[0, 2]} label={{ value: 'ACWR', angle: 90, position: 'insideRight' }} />
                  <Tooltip
                    content={({ active, payload, label }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="bg-blaze-surface p-3 border rounded-lg shadow-lg">
                            <p className="font-medium">{label}</p>
                            <p className="text-sm text-blaze-text-secondary">Duration: {data.duration} min</p>
                            <p className="text-sm text-blaze-text-secondary">RPE: {data.rpe}</p>
                            <p className="text-sm text-blue-600">Daily Load: {data.dailyLoad}</p>
                            <p className="text-sm text-blaze-green">ACWR: {data.acwr}</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Legend />
                  {/* Reference lines for ACWR zones */}
                  <ReferenceLine yAxisId="right" y={0.8} stroke="#22c55e" strokeDasharray="5 5" />
                  <ReferenceLine yAxisId="right" y={1.3} stroke="#22c55e" strokeDasharray="5 5" />
                  <ReferenceLine yAxisId="right" y={1.5} stroke="#ef4444" strokeDasharray="5 5" />
                  <Bar yAxisId="left" dataKey="dailyLoad" fill="#3b82f6" name="Daily Load" radius={[4, 4, 0, 0]} />
                  <Line yAxisId="right" type="monotone" dataKey="acwr" stroke="#10b981" strokeWidth={3} name="ACWR" dot={{ fill: '#10b981', r: 5 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* ACWR Legend */}
            <div className="mt-4 p-4 bg-blaze-surface-light rounded-lg">
              <h3 className="text-sm font-semibold text-blaze-text-secondary mb-2">ACWR Zones</h3>
              <div className="flex flex-wrap gap-6 text-sm">
                <div className="flex items-center">
                  <div className="w-4 h-4 bg-blaze-green/100 rounded mr-2"></div>
                  <span><strong>0.8 - 1.3:</strong> Ideal, sustainable training zone</span>
                </div>
                <div className="flex items-center">
                  <div className="w-4 h-4 bg-orange-400 rounded mr-2"></div>
                  <span><strong>1.3 - 1.5:</strong> Caution, monitor closely</span>
                </div>
                <div className="flex items-center">
                  <div className="w-4 h-4 bg-red-500 rounded mr-2"></div>
                  <span><strong>&gt;1.5:</strong> High risk, steep spike in load</span>
                </div>
                <div className="flex items-center">
                  <div className="w-4 h-4 bg-yellow-400 rounded mr-2"></div>
                  <span><strong>&lt;0.8:</strong> Undertraining, may lose fitness</span>
                </div>
              </div>
            </div>
          </div>

          {/* Recent Training Log */}
          <div className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b flex justify-between items-center">
              <h2 className="text-lg font-semibold">Recent Training Log</h2>
              <span className="text-sm text-blaze-text-secondary">
                {workloadData.length} total sessions
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-blaze-surface-light">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium text-blaze-text-secondary">Date</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Duration (min)</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">RPE</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Daily Load</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {[...workloadData]
                    .reverse()
                    .slice(trainingLogPage * logsPerPage, (trainingLogPage + 1) * logsPerPage)
                    .map((entry, idx) => (
                    <tr key={idx} className="hover:bg-blaze-surface-light">
                      <td className="px-4 py-3 font-medium">{formatDate(entry.date)}</td>
                      <td className="px-4 py-3 text-center">{entry.duration}</td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-block px-2 py-1 rounded ${
                          entry.rpe >= 8 ? 'bg-red-500/20 text-red-400' :
                          entry.rpe >= 6 ? 'bg-yellow-500/20 text-yellow-400' :
                          'bg-blaze-green/20 text-blaze-green'
                        }`}>
                          {entry.rpe}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center font-semibold">{entry.duration * entry.rpe}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {/* Pagination */}
            {workloadData.length > logsPerPage && (
              <div className="px-6 py-4 border-t flex items-center justify-between">
                <p className="text-sm text-blaze-text-secondary">
                  Showing {trainingLogPage * logsPerPage + 1}-{Math.min((trainingLogPage + 1) * logsPerPage, workloadData.length)} of {workloadData.length}
                </p>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setTrainingLogPage(p => Math.max(0, p - 1))}
                    disabled={trainingLogPage === 0}
                    className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors ${
                      trainingLogPage === 0
                        ? 'bg-blaze-surface-light text-blaze-text-muted cursor-not-allowed'
                        : 'bg-blaze-blue/20 text-blaze-blue hover:bg-blaze-blue/30'
                    }`}
                  >
                    Previous
                  </button>
                  <span className="text-sm text-blaze-text-secondary">
                    Page {trainingLogPage + 1} of {Math.ceil(workloadData.length / logsPerPage)}
                  </span>
                  <button
                    onClick={() => setTrainingLogPage(p => Math.min(Math.ceil(workloadData.length / logsPerPage) - 1, p + 1))}
                    disabled={(trainingLogPage + 1) * logsPerPage >= workloadData.length}
                    className={`px-3 py-1 rounded-lg text-sm font-medium transition-colors ${
                      (trainingLogPage + 1) * logsPerPage >= workloadData.length
                        ? 'bg-blaze-surface-light text-blaze-text-muted cursor-not-allowed'
                        : 'bg-blaze-blue/20 text-blaze-blue hover:bg-blaze-blue/30'
                    }`}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* How ACWR Works */}
          <div className="bg-blaze-blue/10 border border-blaze-blue/30 rounded-xl p-6">
            <h3 className="text-sm font-semibold text-blaze-blue mb-3">How ACWR is Calculated</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-blaze-blue">
              <div>
                <p><span className="font-medium">Daily Load:</span> Duration (min) x RPE (1-10)</p>
                <p className="mt-1"><span className="font-medium">Acute Workload:</span> Sum of daily loads for last 7 days</p>
              </div>
              <div>
                <p><span className="font-medium">Chronic Workload:</span> Average weekly load over previous 4 weeks</p>
                <p className="mt-1"><span className="font-medium">ACWR:</span> Acute Workload / Chronic Workload</p>
              </div>
            </div>
            <p className="mt-4 text-xs text-blaze-blue/70 italic">
              Note: ACWR is calculated based on subjective RPE (Rate of Perceived Exertion) scores reported by the player.
              Accuracy depends on consistent and honest self-reporting of training intensity.
            </p>
          </div>

        </div>
      )}

      {/* Fitness Tab - Team Overview for Coach/Admin */}
      {canViewTeam && activeTab === 'fitness' && !selectedPlayerId && (
        <div className="space-y-6">
          {/* Team Fitness Overview */}
          <div className="bg-blaze-surface rounded-xl shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-3">
                <Dumbbell className="w-6 h-6 text-blaze-green" />
                <div>
                  <h2 className="text-lg font-semibold text-blaze-text">Team Fitness Overview</h2>
                  <p className="text-sm text-blaze-text-secondary">Physical performance benchmarks for all players</p>
                </div>
              </div>
            </div>

            {/* Fitness Scores Summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
              <div className="bg-green-500/10 rounded-lg p-4 text-center">
                <p className="text-3xl font-bold text-green-500">
                  {allPlayersFitnessData.filter(p => p.overallScore >= 75).length}
                </p>
                <p className="text-sm text-blaze-text-secondary">Elite Level</p>
              </div>
              <div className="bg-blue-500/10 rounded-lg p-4 text-center">
                <p className="text-3xl font-bold text-blue-500">
                  {allPlayersFitnessData.filter(p => p.overallScore >= 50 && p.overallScore < 75).length}
                </p>
                <p className="text-sm text-blaze-text-secondary">Good Level</p>
              </div>
              <div className="bg-yellow-500/10 rounded-lg p-4 text-center">
                <p className="text-3xl font-bold text-yellow-500">
                  {allPlayersFitnessData.filter(p => p.overallScore >= 25 && p.overallScore < 50).length}
                </p>
                <p className="text-sm text-blaze-text-secondary">Developing</p>
              </div>
              <div className="bg-gray-500/10 rounded-lg p-4 text-center">
                <p className="text-3xl font-bold text-gray-400">
                  {Math.round(allPlayersFitnessData.reduce((sum, p) => sum + p.overallScore, 0) / (allPlayersFitnessData.length || 1))}%
                </p>
                <p className="text-sm text-blaze-text-secondary">Team Average</p>
              </div>
            </div>

            {/* Players Fitness Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-blaze-surface-light">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium text-blaze-text-secondary">Player</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">CMJ</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">10M Sprint</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">20M Sprint</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Squat (BW)</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Overall</th>
                    {canAdminFitness && <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Actions</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-blaze-border">
                  {allPlayersFitnessData.map(({ player, latestFitness, overallScore }) => (
                    <tr key={player.id} className="hover:bg-blaze-surface-light">
                      <td className="px-4 py-3 font-medium text-blaze-text">
                        <div className="flex items-center gap-2">
                          {player.number && (
                            <span className="text-xs text-blaze-text-muted">#{player.number}</span>
                          )}
                          {player.name}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-center text-blaze-text-secondary">
                        {latestFitness?.cmj || '-'} cm
                      </td>
                      <td className="px-4 py-3 text-center text-blaze-text-secondary">
                        {latestFitness?.sprint10m || '-'}s
                      </td>
                      <td className="px-4 py-3 text-center text-blaze-text-secondary">
                        {latestFitness?.sprint20m || '-'}s
                      </td>
                      <td className="px-4 py-3 text-center text-blaze-text-secondary">
                        {latestFitness?.squatBw || '-'}x
                      </td>
                      <td className="px-4 py-3 text-center">
                        <div className="flex items-center justify-center gap-2">
                          <div className="w-20 h-2 bg-gray-700 rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                overallScore >= 75 ? 'bg-green-500' :
                                overallScore >= 50 ? 'bg-blue-500' :
                                overallScore >= 25 ? 'bg-yellow-500' :
                                'bg-red-500'
                              }`}
                              style={{ width: `${overallScore}%` }}
                            />
                          </div>
                          <span className={`text-sm font-medium ${
                            overallScore >= 75 ? 'text-green-500' :
                            overallScore >= 50 ? 'text-blue-500' :
                            overallScore >= 25 ? 'text-yellow-500' :
                            'text-red-500'
                          }`}>{overallScore}%</span>
                        </div>
                      </td>
                      {canAdminFitness && (
                        <td className="px-4 py-3 text-center">
                          <button
                            onClick={() => setSelectedPlayerId(player.id)}
                            className="text-blaze-blue hover:text-blaze-blue-light text-sm"
                          >
                            View Details
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Team Fitness Distribution Chart */}
          <div className="bg-blaze-surface rounded-xl shadow-sm p-6">
            <h3 className="text-lg font-semibold text-blaze-text mb-4">Team Fitness Scores</h3>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={allPlayersFitnessData.map(p => ({
                    name: p.player.name.split(' ')[0],
                    score: p.overallScore,
                    fill: p.overallScore >= 75 ? '#22c55e' :
                          p.overallScore >= 50 ? '#3b82f6' :
                          p.overallScore >= 25 ? '#eab308' : '#ef4444'
                  }))}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                  <XAxis dataKey="name" tick={{ fill: '#9ca3af', fontSize: 10 }} angle={-45} textAnchor="end" height={60} />
                  <YAxis domain={[0, 100]} tick={{ fill: '#9ca3af' }} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (active && payload && payload.length) {
                        const data = payload[0].payload;
                        return (
                          <div className="bg-blaze-surface border border-blaze-border p-2 rounded-lg shadow-lg">
                            <p className="font-medium text-blaze-text">{data.name}</p>
                            <p className="text-sm" style={{ color: data.fill }}>Score: {data.score}%</p>
                          </div>
                        );
                      }
                      return null;
                    }}
                  />
                  <Bar dataKey="score" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-4 flex flex-wrap gap-4 text-xs text-blaze-text-secondary justify-center">
              <div className="flex items-center gap-2"><div className="w-3 h-3 bg-green-500 rounded"></div>Elite (75%+)</div>
              <div className="flex items-center gap-2"><div className="w-3 h-3 bg-blue-500 rounded"></div>Good (50-74%)</div>
              <div className="flex items-center gap-2"><div className="w-3 h-3 bg-yellow-500 rounded"></div>Developing (25-49%)</div>
              <div className="flex items-center gap-2"><div className="w-3 h-3 bg-red-500 rounded"></div>Needs Work (&lt;25%)</div>
            </div>
          </div>

          {/* Benchmark Info */}
          <div className="bg-blaze-green/10 border border-blaze-green/30 rounded-xl p-4">
            <h4 className="font-semibold text-blaze-green mb-2">Fitness Score Calculation</h4>
            <p className="text-sm text-blaze-green/80">
              Overall fitness score is calculated based on STATSports benchmarks including total distance,
              high-speed running, sprint distance, accelerations, decelerations, and max speed.
              Scores are compared against elite youth player benchmarks.
            </p>
          </div>
        </div>
      )}

      {/* Fitness Tab - Player View */}
      {activeTab === 'fitness' && (selectedPlayerId || !canViewTeam) && (
        <div className="space-y-6">
          {/* Compact Fitness Progress Chart - Last 3 Tests */}
          {fitnessProgressData.chartData.length >= 2 && (
            <div className="bg-blaze-surface rounded-xl shadow-sm p-4">
              <div className="flex items-center justify-between mb-3">
                <h2 className="text-base font-semibold flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-blaze-green" />
                  Progress (Last {fitnessProgressData.chartData.length} Tests)
                </h2>
                <div className={`px-3 py-1 rounded-lg text-sm ${
                  fitnessProgressData.overallProgress > 0 ? 'bg-blaze-green/20' : fitnessProgressData.overallProgress < 0 ? 'bg-red-500/20' : 'bg-gray-500/20'
                }`}>
                  <span className={`font-bold ${
                    fitnessProgressData.overallProgress > 0 ? 'text-blaze-green' : fitnessProgressData.overallProgress < 0 ? 'text-red-500' : 'text-gray-400'
                  }`}>
                    {fitnessProgressData.overallProgress > 0 ? '+' : ''}{fitnessProgressData.overallProgress}%
                  </span>
                  <span className="text-blaze-text-secondary ml-1">Overall</span>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                {/* Compact Line Chart */}
                <div className="lg:col-span-3 h-48">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={fitnessProgressData.chartData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                      <XAxis dataKey="date" tick={{ fill: '#9ca3af', fontSize: 10 }} />
                      <YAxis yAxisId="left" orientation="left" tick={{ fill: '#9ca3af', fontSize: 9 }} domain={['auto', 'auto']} width={30} />
                      <YAxis yAxisId="right" orientation="right" tick={{ fill: '#9ca3af', fontSize: 9 }} domain={[1.5, 3.5]} reversed width={30} />
                      <Tooltip
                        content={({ active, payload }) => {
                          if (active && payload && payload.length) {
                            const data = payload[0].payload;
                            return (
                              <div className="bg-blaze-surface border border-blaze-border p-2 rounded-lg shadow-lg text-xs">
                                <p className="font-medium text-blaze-text mb-1">{data.fullDate}</p>
                                <p className="text-blue-400">CMJ: {data.cmj}cm</p>
                                <p className="text-purple-400">10M: {data.sprint10m}s</p>
                                <p className="text-red-400">Squat: {data.squatBw}x</p>
                              </div>
                            );
                          }
                          return null;
                        }}
                      />
                      <Line yAxisId="left" type="monotone" dataKey="cmj" stroke="#3b82f6" strokeWidth={2} name="CMJ" dot={{ r: 3 }} />
                      <Line yAxisId="right" type="monotone" dataKey="sprint10m" stroke="#a855f7" strokeWidth={2} name="10M" dot={{ r: 3 }} />
                      <Line yAxisId="left" type="monotone" dataKey="squatBw" stroke="#ef4444" strokeWidth={2} name="Squat" dot={{ r: 3 }} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                {/* Compact Progress Indicators */}
                <div className="lg:col-span-2 grid grid-cols-2 gap-2">
                  {fitnessProgressData.changes.map(metric => (
                    <div key={metric.key} className="bg-blaze-surface-light rounded-lg p-2 text-center">
                      <p className="text-xs text-blaze-text-muted">{metric.label}</p>
                      <p className="text-sm font-bold text-blaze-text">{metric.current}{metric.unit}</p>
                      <span className={`text-xs font-medium ${metric.change > 0 ? 'text-blaze-green' : metric.change < 0 ? 'text-red-500' : 'text-gray-400'}`}>
                        {metric.change > 0 ? '↑' : metric.change < 0 ? '↓' : '→'}{Math.abs(metric.change)}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Latest Fitness Test */}
          <div className="bg-blaze-surface rounded-xl shadow-sm p-6">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-lg font-semibold">Latest Fitness Test</h2>
              <div className="flex items-center space-x-3">
                {latestFitness && (
                  <span className="text-sm text-blaze-text-secondary">
                    {formatDate(latestFitness.date)}
                  </span>
                )}
                <button
                  onClick={() => setShowAddModal(true)}
                  className="flex items-center px-4 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Test Results
                </button>
              </div>
            </div>
            {latestFitness ? (
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <FitnessCard label="CMJ" value={`${latestFitness.cmj} cm`} trend={getTrend(latestFitness.cmj, previousFitness?.cmj)} description="Counter Movement Jump" />
                <FitnessCard label="NHE" value={`${latestFitness.nhe}`} trend={getTrend(latestFitness.nhe, previousFitness?.nhe)} description="Nordic Hamstring Exercise" />
                <FitnessCard label="10M Sprint" value={`${latestFitness.sprint10m}s`} trend={getTrend(latestFitness.sprint10m, previousFitness?.sprint10m, true)} description="10 Meter Sprint Time" />
                <FitnessCard label="20M Sprint" value={`${latestFitness.sprint20m}s`} trend={getTrend(latestFitness.sprint20m, previousFitness?.sprint20m, true)} description="20 Meter Sprint Time" />
                <FitnessCard label="1RM Squat" value={`${latestFitness.squat1rm} kg`} trend={getTrend(latestFitness.squat1rm, previousFitness?.squat1rm)} description="One Rep Max Squat" />
                <FitnessCard label="Squat (BW)" value={`${latestFitness.squatBw}x`} trend={getTrend(latestFitness.squatBw, previousFitness?.squatBw)} description="Squat as Body Weight Multiple" />
                <FitnessCard label="1RM Bench" value={`${latestFitness.bench1rm} kg`} trend={getTrend(latestFitness.bench1rm, previousFitness?.bench1rm)} description="One Rep Max Bench Press" />
                <FitnessCard label="Bench (BW)" value={`${latestFitness.benchBw}x`} trend={getTrend(latestFitness.benchBw, previousFitness?.benchBw)} description="Bench as Body Weight Multiple" />
              </div>
            ) : (
              <p className="text-blaze-text-secondary text-center py-8">No fitness data recorded yet</p>
            )}
          </div>

          {/* Fitness History */}
          <div className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b">
              <h2 className="text-lg font-semibold">Test History</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-blaze-surface-light">
                  <tr>
                    <th className="px-4 py-3 text-left font-medium text-blaze-text-secondary">Date</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">CMJ</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">NHE</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">10M</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">20M</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Squat 1RM</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Squat BW</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Bench 1RM</th>
                    <th className="px-4 py-3 text-center font-medium text-blaze-text-secondary">Bench BW</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-200">
                  {[...fitnessData].reverse().map((data, idx) => (
                    <tr key={idx} className="hover:bg-blaze-surface-light">
                      <td className="px-4 py-4 font-medium">{formatDate(data.date)}</td>
                      <td className="px-4 py-4 text-center">{data.cmj} cm</td>
                      <td className="px-4 py-4 text-center">{data.nhe}</td>
                      <td className="px-4 py-4 text-center">{data.sprint10m}s</td>
                      <td className="px-4 py-4 text-center">{data.sprint20m}s</td>
                      <td className="px-4 py-4 text-center">{data.squat1rm} kg</td>
                      <td className="px-4 py-4 text-center">{data.squatBw}x</td>
                      <td className="px-4 py-4 text-center">{data.bench1rm} kg</td>
                      <td className="px-4 py-4 text-center">{data.benchBw}x</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Physical Benchmarks */}
          <div className="bg-blaze-surface rounded-xl shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b">
              <div className="flex justify-between items-center">
                <div>
                  <h2 className="text-lg font-semibold">Physical Benchmarks</h2>
                  <p className="text-sm text-blaze-text-secondary">Compare your results to age group standards</p>
                </div>
                <div className="flex space-x-2">
                  {(['U16', 'U18', 'U23'] as AgeGroup[]).map(age => (
                    <button
                      key={age}
                      onClick={() => setSelectedAgeGroup(selectedAgeGroup === age ? null : age)}
                      className={`px-4 py-2 rounded-lg font-medium transition-colors ${
                        selectedAgeGroup === age ? 'bg-blaze-blue text-white' : 'bg-blaze-surface-light text-blaze-text-secondary hover:bg-blaze-surface'
                      }`}
                    >
                      {age}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {selectedAgeGroup && latestFitness ? (
              <div className="p-6">
                <div className="mb-6 p-4 bg-blaze-blue/10 border border-blaze-blue/30 rounded-lg">
                  <h3 className="font-semibold text-blaze-blue mb-3 flex items-center">
                    <Activity className="w-5 h-5 mr-2" />
                    Your Results vs {selectedAgeGroup} Benchmarks
                  </h3>
                  <div className="grid grid-cols-5 gap-4">
                    {METRICS.map(metric => {
                      const value = latestFitness[metric.key as keyof FitnessData] as number;
                      const grade = getGrade(metric.key, value, selectedAgeGroup);
                      return (
                        <div key={metric.key} className="text-center">
                          <p className="text-sm text-blaze-text-secondary mb-1">{metric.label}</p>
                          <p className="text-lg font-bold text-blaze-text">{value}{metric.unit}</p>
                          <span className={`inline-block mt-1 px-3 py-1 rounded-full text-xs font-semibold ${getGradeColor(grade)}`}>
                            {grade}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b-2 border-blaze-border">
                        <th className="px-4 py-3 text-left font-semibold text-blaze-text-secondary">Grade</th>
                        {METRICS.map(metric => (
                          <th key={metric.key} className="px-4 py-3 text-center font-semibold text-blaze-text-secondary">{metric.label}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {GRADES.map(grade => {
                        const isUserGrade = METRICS.some(metric => {
                          const value = latestFitness[metric.key as keyof FitnessData] as number;
                          return getGrade(metric.key, value, selectedAgeGroup) === grade;
                        });
                        return (
                          <tr key={grade} className={`border-b ${isUserGrade ? 'bg-blaze-blue/10' : ''}`}>
                            <td className={`px-4 py-3 font-medium ${getGradeColor(grade)} rounded-l`}>{grade}</td>
                            {METRICS.map(metric => {
                              const benchmarkRange = BENCHMARKS[selectedAgeGroup][metric.key][grade];
                              const userValue = latestFitness[metric.key as keyof FitnessData] as number;
                              const isThisGrade = getGrade(metric.key, userValue, selectedAgeGroup) === grade;
                              let rangeText = '';
                              if (benchmarkRange.min === 0) rangeText = `< ${benchmarkRange.max}`;
                              else if (benchmarkRange.max === 999) rangeText = `> ${benchmarkRange.min}`;
                              else rangeText = `${benchmarkRange.min} - ${benchmarkRange.max}`;
                              return (
                                <td key={metric.key} className={`px-4 py-3 text-center ${isThisGrade ? 'font-bold text-blaze-green bg-blaze-green/20 border-2 border-green-500' : 'text-blaze-text-secondary'}`}>
                                  {rangeText}
                                  {isThisGrade && <div className="text-xs text-blaze-green mt-1">You: {userValue}{metric.unit}</div>}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="p-8 text-center text-blaze-text-secondary">
                {!latestFitness ? 'Add fitness test results to compare against benchmarks' : 'Select an age group above to view benchmarks'}
              </div>
            )}
          </div>

          {/* Metric Descriptions */}
          <div className="bg-blaze-blue/10 border border-blaze-blue/30 rounded-xl p-6">
            <h3 className="text-sm font-semibold text-blaze-blue mb-3">Metric Descriptions</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-blaze-blue">
              <p><span className="font-medium">CMJ:</span> Counter Movement Jump - measures lower body explosive power</p>
              <p><span className="font-medium">NHE:</span> Nordic Hamstring Exercise - measures hamstring eccentric strength</p>
              <p><span className="font-medium">10M/20M Sprint:</span> Measures acceleration and speed (lower is better)</p>
              <p><span className="font-medium">1RM:</span> One Rep Max - maximum weight lifted for one repetition</p>
              <p><span className="font-medium">BW Multiple:</span> Weight lifted relative to body weight</p>
            </div>
          </div>
        </div>
      )}

      {/* Add Fitness Entry Modal */}
      {showAddModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-blaze-surface rounded-xl p-6 w-full max-w-lg max-h-[90vh] overflow-y-auto">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold">Add Fitness Test Results</h2>
              <button onClick={() => setShowAddModal(false)} className="text-blaze-text-muted hover:text-blaze-text-secondary">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Test Date</label>
                <input type="date" value={newEntry.date} onChange={(e) => setNewEntry({ ...newEntry, date: e.target.value })} className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text" />
              </div>
              <div className="border-t pt-4">
                <p className="text-sm font-medium text-blaze-text-secondary mb-2">Jump & Speed Tests</p>
                <div className="grid grid-cols-2 gap-3">
                  <InputField label="CMJ (cm)" value={newEntry.cmj} onChange={(v) => setNewEntry({ ...newEntry, cmj: v })} step={0.1} />
                  <InputField label="NHE (reps)" value={newEntry.nhe} onChange={(v) => setNewEntry({ ...newEntry, nhe: v })} />
                  <InputField label="10M Sprint (s)" value={newEntry.sprint10m} onChange={(v) => setNewEntry({ ...newEntry, sprint10m: v })} step={0.01} />
                  <InputField label="20M Sprint (s)" value={newEntry.sprint20m} onChange={(v) => setNewEntry({ ...newEntry, sprint20m: v })} step={0.01} />
                </div>
              </div>
              <div className="border-t pt-4">
                <p className="text-sm font-medium text-blaze-text-secondary mb-2">Strength Tests</p>
                <div className="grid grid-cols-2 gap-3">
                  <InputField label="Squat 1RM (kg)" value={newEntry.squat1rm} onChange={(v) => setNewEntry({ ...newEntry, squat1rm: v })} step={0.5} />
                  <InputField label="Squat BW Multiple" value={newEntry.squatBw} onChange={(v) => setNewEntry({ ...newEntry, squatBw: v })} step={0.01} />
                  <InputField label="Bench 1RM (kg)" value={newEntry.bench1rm} onChange={(v) => setNewEntry({ ...newEntry, bench1rm: v })} step={0.5} />
                  <InputField label="Bench BW Multiple" value={newEntry.benchBw} onChange={(v) => setNewEntry({ ...newEntry, benchBw: v })} step={0.01} />
                </div>
              </div>
            </div>
            <div className="flex space-x-3 mt-6">
              <button onClick={() => setShowAddModal(false)} className="flex-1 py-2 border border-blaze-border rounded-lg">Cancel</button>
              <button onClick={handleAddEntry} className="flex-1 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light">Save Results</button>
            </div>
          </div>
        </div>
      )}

      {/* Add Workload Modal */}
      {showAddWorkloadModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-blaze-surface rounded-xl p-6 w-full max-w-md">
            <div className="flex justify-between items-center mb-4">
              <h2 className="text-xl font-bold">Log Training Session</h2>
              <button onClick={() => setShowAddWorkloadModal(false)} className="text-blaze-text-muted hover:text-blaze-text-secondary">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Date</label>
                <input
                  type="date"
                  value={newWorkload.date}
                  onChange={(e) => setNewWorkload({ ...newWorkload, date: e.target.value })}
                  className="w-full px-3 py-2 bg-blaze-surface-light border border-blaze-border rounded-lg text-blaze-text"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-1">Duration (minutes)</label>
                <input
                  type="number"
                  value={newWorkload.duration}
                  onChange={(e) => setNewWorkload({ ...newWorkload, duration: Number(e.target.value) })}
                  className="w-full px-3 py-2 border border-blaze-border rounded-lg text-center text-lg"
                  min={0}
                  max={300}
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-blaze-text-secondary mb-2">RPE (Rating of Perceived Exertion)</label>
                <div className="flex items-center gap-3">
                  <span className="text-sm text-blaze-text-secondary w-4">0</span>
                  <input
                    type="range"
                    min={0}
                    max={10}
                    value={newWorkload.rpe}
                    onChange={(e) => setNewWorkload({ ...newWorkload, rpe: Number(e.target.value) })}
                    className="flex-1 h-3 rounded-lg appearance-none cursor-pointer"
                    style={{ background: `linear-gradient(to right, #4ade80, #facc15, #ef4444)` }}
                  />
                  <span className="text-sm text-blaze-text-secondary w-6">10</span>
                </div>
                <div className="text-center mt-2">
                  <span className="text-3xl font-bold text-blaze-text">{newWorkload.rpe}</span>
                  <span className="ml-2 text-sm text-blaze-text-secondary">{RPE_LABELS[newWorkload.rpe] || ''}</span>
                </div>
                <div className="mt-3 text-xs text-blaze-text-secondary grid grid-cols-2 gap-1">
                  <p><strong>0</strong> - Rest</p>
                  <p><strong>5</strong> - Hard</p>
                  <p><strong>1-2</strong> - Very easy / Easy</p>
                  <p><strong>7</strong> - Very Hard</p>
                  <p><strong>3-4</strong> - Moderate / Somewhat hard</p>
                  <p><strong>10</strong> - Maximal</p>
                </div>
              </div>

              <div className="bg-blaze-surface-light rounded-lg p-3">
                <p className="text-sm text-blaze-text-secondary">
                  <span className="font-medium">Daily Load:</span>{' '}
                  <span className="text-lg font-bold text-blue-600">{newWorkload.duration * newWorkload.rpe}</span>
                  <span className="text-blaze-text-muted ml-1">({newWorkload.duration} x {newWorkload.rpe})</span>
                </p>
              </div>
            </div>

            <div className="flex space-x-3 mt-6">
              <button onClick={() => setShowAddWorkloadModal(false)} className="flex-1 py-2 border border-blaze-border rounded-lg">Cancel</button>
              <button onClick={handleAddWorkload} className="flex-1 py-2 bg-blaze-blue text-white rounded-lg hover:bg-blaze-blue-light">Save</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function FitnessCard({ label, value, trend, description }: { label: string; value: string; trend: 'up' | 'down' | 'same'; description: string }) {
  return (
    <div className="bg-blaze-surface-light rounded-lg p-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-2xl font-bold text-blaze-text">{value}</p>
          <p className="text-sm font-medium text-blaze-text-secondary mt-1">{label}</p>
          <p className="text-xs text-blaze-text-secondary mt-1">{description}</p>
        </div>
        {trend !== 'same' && (
          <span className={`text-lg ${trend === 'up' ? 'text-green-500' : 'text-red-500'}`}>
            {trend === 'up' ? '↑' : '↓'}
          </span>
        )}
      </div>
    </div>
  );
}

function InputField({ label, value, onChange, step = 1 }: { label: string; value: number | undefined; onChange: (v: number) => void; step?: number }) {
  return (
    <div>
      <label className="block text-xs text-blaze-text-secondary mb-1">{label}</label>
      <input type="number" step={step} value={value || ''} onChange={(e) => onChange(Number(e.target.value))} className="w-full px-3 py-2 border border-blaze-border rounded-lg text-center" />
    </div>
  );
}
