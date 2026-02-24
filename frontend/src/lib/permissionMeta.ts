import type { PageKey, CapabilityKey, PageMeta, CapabilityMeta } from './firebase/types';

export const PAGE_META: PageMeta[] = [
  { key: 'dashboard', label: 'Dashboard', description: 'Main dashboard overview' },
  { key: 'matches', label: 'Matches', description: 'Match schedule and results' },
  { key: 'teamStats', label: 'Team Stats', description: 'Team-level statistics and analytics' },
  { key: 'events', label: 'Events', description: 'Match event data and timelines' },
  { key: 'manualTagging', label: 'Manual Tagging', description: 'Tag and annotate match events' },
  { key: 'personalStats', label: 'Personal Stats', description: 'Individual player statistics' },
  { key: 'visuals', label: 'Visuals', description: 'Heat maps and pitch visualizations' },
  { key: 'videos', label: 'Videos', description: 'Match video library' },
  { key: 'highlights', label: 'Highlights', description: 'Video highlights and compilations' },
  { key: 'messages', label: 'Messages', description: 'Team messaging and communication' },
  { key: 'fitness', label: 'Recovery & Fitness', description: 'Fitness tracking and recovery data' },
  { key: 'coachAi', label: 'Coach AI', description: 'AI-powered coaching assistant' },
  { key: 'players', label: 'Players', description: 'Player profiles and management' },
  { key: 'admin', label: 'Admin Panel', description: 'Platform administration and settings' },
];

export const CAPABILITY_META: CapabilityMeta[] = [
  { key: 'managePlayers', label: 'Manage Players', description: 'Add, edit, and remove player profiles' },
  { key: 'selectAnyPlayer', label: 'Select Any Player', description: 'View stats/visuals for any player (not just self)' },
  { key: 'manageVideos', label: 'Manage Videos', description: 'Upload and manage match videos' },
  { key: 'manageHighlights', label: 'Manage Highlights', description: 'Create and manage highlight reels' },
  { key: 'manageClips', label: 'Manage Clips', description: 'Create, share, and delete video clips' },
  { key: 'viewTeamMonitoring', label: 'View Team Monitoring', description: 'See all players\' fitness data' },
  { key: 'adminFitnessActions', label: 'Admin Fitness Actions', description: 'Edit and manage fitness records' },
  { key: 'viewCoachDashboard', label: 'View Coach Dashboard', description: 'See coach-specific dashboard widgets' },
  { key: 'manageMatches', label: 'Manage Matches', description: 'Create and edit match records' },
];

/** Map page href → PageKey for Layout navigation */
export const HREF_TO_PAGE_KEY: Record<string, PageKey> = {
  '/': 'dashboard',
  '/matches': 'matches',
  '/team-stats': 'teamStats',
  '/events': 'events',
  '/events/manual-tagging': 'manualTagging',
  '/personal-stats': 'personalStats',
  '/visuals': 'visuals',
  '/videos': 'videos',
  '/highlights': 'highlights',
  '/messages': 'messages',
  '/fitness': 'fitness',
  '/coach': 'coachAi',
  '/players': 'players',
  '/admin': 'admin',
};
