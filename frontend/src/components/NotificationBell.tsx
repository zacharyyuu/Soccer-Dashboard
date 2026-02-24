import { useState, useEffect, useRef } from 'react';
import { Bell, X, Info, AlertTriangle, CheckCircle, AlertCircle } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { announcementsService } from '@/lib/firebase/announcements';
import type { Announcement } from '@/lib/firebase/types';

const typeIcons = {
  info: Info,
  warning: AlertTriangle,
  success: CheckCircle,
  urgent: AlertCircle,
};

const typeColors = {
  info: 'text-blaze-blue bg-blaze-blue/10',
  warning: 'text-yellow-400 bg-yellow-500/10',
  success: 'text-blaze-green bg-blaze-green/10',
  urgent: 'text-red-400 bg-red-500/10',
};

function formatTimeAgo(dateString: string): string {
  const date = new Date(dateString);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin < 1) return 'Just now';
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

export default function NotificationBell() {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!user) return;

    const unsubscribe = announcementsService.onActiveSnapshot(
      user.role,
      (active) => setAnnouncements(active),
    );

    return () => unsubscribe();
  }, [user]);

  // Close dropdown on outside click
  useEffect(() => {
    if (!isOpen) return;
    const handleClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClick);
    return () => document.removeEventListener('mousedown', handleClick);
  }, [isOpen]);

  const unreadCount = user
    ? announcements.filter((a) => !a.readBy.includes(user.id)).length
    : 0;

  const handleMarkRead = async (id: string) => {
    if (!user) return;
    try {
      await announcementsService.markRead(id, user.id);
    } catch {
      // silently fail
    }
  };

  if (!user) return null;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 text-blaze-text-secondary hover:text-blaze-text rounded-lg hover:bg-blaze-surface-light transition-colors"
      >
        <Bell className="w-5 h-5" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] flex items-center justify-center bg-red-500 text-white text-[10px] font-bold rounded-full px-1">
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 top-full mt-2 w-80 bg-blaze-surface border border-blaze-border rounded-xl shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-blaze-border">
            <h3 className="text-sm font-semibold text-blaze-text">Notifications</h3>
            <button
              onClick={() => setIsOpen(false)}
              className="p-1 text-blaze-text-muted hover:text-blaze-text rounded transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="max-h-80 overflow-y-auto">
            {announcements.length === 0 ? (
              <div className="py-8 text-center text-blaze-text-secondary">
                <Bell className="w-8 h-8 mx-auto mb-2 opacity-40" />
                <p className="text-sm">No notifications</p>
              </div>
            ) : (
              announcements.slice(0, 10).map((a) => {
                const isUnread = !a.readBy.includes(user.id);
                const Icon = typeIcons[a.type] || Info;
                const colorClass = typeColors[a.type] || typeColors.info;

                return (
                  <div
                    key={a.id}
                    className={`px-4 py-3 border-b border-blaze-border/50 hover:bg-blaze-surface-light transition-colors ${
                      isUnread ? 'bg-blaze-blue/5' : ''
                    }`}
                    onClick={() => isUnread && handleMarkRead(a.id)}
                    role="button"
                    tabIndex={0}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && isUnread) handleMarkRead(a.id);
                    }}
                  >
                    <div className="flex items-start gap-3">
                      <div className={`flex-shrink-0 w-8 h-8 rounded-full ${colorClass} flex items-center justify-center mt-0.5`}>
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <p className="text-sm font-medium text-blaze-text truncate">{a.title}</p>
                          {isUnread && (
                            <span className="flex-shrink-0 w-2 h-2 bg-blaze-blue rounded-full" />
                          )}
                        </div>
                        <p className="text-xs text-blaze-text-secondary line-clamp-2 mt-0.5">{a.content}</p>
                        <p className="text-xs text-blaze-text-muted mt-1">{formatTimeAgo(a.createdAt)}</p>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
