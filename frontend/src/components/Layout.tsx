import Link from 'next/link';
import { useRouter } from 'next/router';
import { useAuth } from '@/contexts/AuthContext';
import { usePermissions } from '@/contexts/PermissionsContext';
import { HREF_TO_PAGE_KEY } from '@/lib/permissionMeta';
import type { PageKey } from '@/lib/firebase/types';
import NotificationBell from './NotificationBell';
import FeedbackButton from './FeedbackButton';
import {
  Home,
  Users,
  BarChart3,
  User,
  Tag,
  Map,
  MessageCircle,
  Dumbbell,
  LogOut,
  Mail,
  ArrowLeft,
  Calendar,
  Video,
  Film,
  Edit3,
} from 'lucide-react';

interface NavItem {
  name: string;
  href: string;
  icon: React.ComponentType<{ className?: string }>;
  pageKey: PageKey;
}

const navigation: NavItem[] = [
  { name: 'Dashboard', href: '/', icon: Home, pageKey: 'dashboard' },
  { name: 'Matches', href: '/matches', icon: Calendar, pageKey: 'matches' },
  { name: 'Team Stats', href: '/team-stats', icon: BarChart3, pageKey: 'teamStats' },
  { name: 'Events', href: '/events', icon: Tag, pageKey: 'events' },
  { name: 'Manual Tagging', href: '/manual-tagging', icon: Edit3, pageKey: 'manualTagging' },
  { name: 'Personal Stats', href: '/personal-stats', icon: User, pageKey: 'personalStats' },
  { name: 'Visuals', href: '/visuals', icon: Map, pageKey: 'visuals' },
  { name: 'Videos', href: '/videos', icon: Video, pageKey: 'videos' },
  { name: 'Highlights', href: '/highlights', icon: Film, pageKey: 'highlights' },
  { name: 'Messages', href: '/messages', icon: Mail, pageKey: 'messages' },
  { name: 'Recovery & Fitness', href: '/fitness', icon: Dumbbell, pageKey: 'fitness' },
  { name: 'Coach AI', href: '/coach', icon: MessageCircle, pageKey: 'coachAi' },
  { name: 'Players', href: '/players', icon: Users, pageKey: 'players' },
];

// Custom Fireball Icon Component
function BlazeIcon({ className }: { className?: string }) {
  return (
    <svg
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id="fireGradient" x1="50%" y1="100%" x2="50%" y2="0%">
          <stop offset="0%" stopColor="#FF4500" />
          <stop offset="40%" stopColor="#FF6B00" />
          <stop offset="70%" stopColor="#FF8C00" />
          <stop offset="100%" stopColor="#FFD700" />
        </linearGradient>
        <radialGradient id="coreGradient" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#FFFF00" />
          <stop offset="50%" stopColor="#FFD700" />
          <stop offset="100%" stopColor="#FF8C00" />
        </radialGradient>
      </defs>
      {/* Outer flames */}
      <path
        d="M12 2C12 2 8 6 8 10C8 11.5 8.5 13 9.5 14C9 13 8.5 11.5 9 10C9.5 8.5 10.5 7.5 11 7C11 9 11.5 11 12 12C12.5 11 13 9 13 7C13.5 7.5 14.5 8.5 15 10C15.5 11.5 15 13 14.5 14C15.5 13 16 11.5 16 10C16 6 12 2 12 2Z"
        fill="url(#fireGradient)"
      />
      <path
        d="M12 22C7.5 22 4 18.5 4 14C4 10.5 6 7.5 8 5C8 8 9 11 12 14C15 11 16 8 16 5C18 7.5 20 10.5 20 14C20 18.5 16.5 22 12 22Z"
        fill="url(#fireGradient)"
      />
      {/* Inner bright core */}
      <ellipse cx="12" cy="15" rx="4" ry="5" fill="url(#coreGradient)" />
      {/* Bright center */}
      <ellipse cx="12" cy="15" rx="2" ry="2.5" fill="#FFFACD" opacity="0.9" />
    </svg>
  );
}

export default function Layout({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { canAccessPage } = usePermissions();

  const filteredNavigation = navigation.filter((item) => {
    if (!user) return false;
    return canAccessPage(item.pageKey);
  });

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
      case 'admin':
        return 'bg-purple-500/20 text-purple-400 border border-purple-500/30';
      case 'coach':
        return 'bg-blaze-blue/20 text-blaze-blue border border-blaze-blue/30';
      case 'player':
        return 'bg-blaze-green/20 text-blaze-green border border-blaze-green/30';
      default:
        return 'bg-gray-500/20 text-gray-400 border border-gray-500/30';
    }
  };

  return (
    <div className="min-h-screen bg-blaze-bg">
      {/* Sidebar */}
      <aside className="fixed inset-y-0 left-0 w-64 bg-blaze-surface border-r border-blaze-border flex flex-col">
        {/* Logo */}
        <div className="flex items-center justify-center h-16 border-b border-blaze-border">
          <div className="flex items-center gap-2">
            <div className="fire-icon">
              <BlazeIcon className="w-8 h-8" />
            </div>
            <span className="text-xl font-bold text-gradient-blaze">Blaze Analytics</span>
          </div>
        </div>

        {/* Navigation */}
        <nav className="flex-1 mt-4 overflow-y-auto px-3">
          {filteredNavigation.map((item) => {
            const isActive = router.pathname === item.href;
            return (
              <Link
                key={item.name}
                href={item.href}
                className={`flex items-center px-4 py-3 mb-1 text-sm font-medium rounded-lg transition-all duration-200 ${
                  isActive
                    ? 'bg-blaze-blue/20 text-blaze-blue border-l-2 border-blaze-blue shadow-glow-blue'
                    : 'text-blaze-text-secondary hover:bg-blaze-surface-light hover:text-blaze-text'
                }`}
              >
                <item.icon className={`w-5 h-5 mr-3 ${isActive ? 'text-blaze-blue' : ''}`} />
                {item.name}
              </Link>
            );
          })}
        </nav>

        {/* Back to Admin link */}
        {user && user.role === 'admin' && (
          <div className="px-3 pb-2">
            <Link
              href="/admin"
              className="flex items-center gap-2 w-full px-4 py-2.5 text-sm font-medium text-blaze-text-secondary hover:text-purple-400 hover:bg-purple-500/10 rounded-lg transition-all duration-200 border border-blaze-border"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Admin
            </Link>
          </div>
        )}

        {/* User profile section */}
        {user && (
          <div className="border-t border-blaze-border p-4">
            <div className="flex items-center gap-3 mb-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-br from-blaze-blue to-blaze-green flex items-center justify-center">
                <User className="w-5 h-5 text-blaze-bg" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-blaze-text truncate">{user.name}</p>
                <span
                  className={`inline-block px-2 py-0.5 text-xs font-medium rounded-full ${getRoleBadgeColor(
                    user.role
                  )}`}
                >
                  {user.role}
                </span>
              </div>
            </div>
            <button
              onClick={logout}
              className="flex items-center gap-2 w-full px-3 py-2 text-sm text-blaze-text-secondary hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-all duration-200"
            >
              <LogOut className="w-4 h-4" />
              Sign out
            </button>
          </div>
        )}
      </aside>

      {/* Main content */}
      <main className="ml-64 min-h-screen">
        {/* Top bar with notification bell */}
        <div className="flex items-center justify-end px-8 py-3 border-b border-blaze-border bg-blaze-surface/50">
          <NotificationBell />
        </div>
        <div className="p-8">{children}</div>
      </main>

      {/* Floating feedback button */}
      <FeedbackButton />
    </div>
  );
}
