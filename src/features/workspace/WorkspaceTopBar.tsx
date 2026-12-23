import React, { useState, useEffect, useRef } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Search,
  Filter,
  Menu,
  Check,
  Plus,
  X,
} from 'lucide-react';
import { NotificationBell, type NotificationBellProps } from '../teams/NotificationBell';
import { getTeamRepository } from '../teams/teamRepository';
import { Team, TeamInvitation } from '../teams/types';
import { formatTopBarDate } from '../../utils/dateUtils';
import { Button } from '../../components/ui';

export type GlobalPriorityFilter = 'all' | 'high' | 'medium' | 'low' | 'none';

export interface WorkspaceTopBarProps {
  isPreview?: boolean;
  user?: {
    id?: string;
    name: string;
    email?: string;
  };
  authMode?: 'firebase' | 'emulator' | 'unconfigured';
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
  priorityFilter?: GlobalPriorityFilter;
  onPriorityFilterChange?: (priority: GlobalPriorityFilter) => void;
  onSearchFocus?: () => void;
  onOpenMobileMenu?: () => void;
  onOpenSettings?: () => void;
  onNewTaskClick?: () => void;
  onCreateTeamClick?: () => void;
  onSignOut?: () => void;
  activity?: NotificationBellProps['activity'];
  reminders?: NotificationBellProps['reminders'];
  onOpenReminder?: NotificationBellProps['onOpenReminder'];
  onClearActivity?: NotificationBellProps['onClearActivity'];
  notificationStorageKey?: NotificationBellProps['storageKey'];
  invitations?: TeamInvitation[];
  onRespondInvitation?: (invitationId: string, accept: boolean) => Promise<void>;
  currentDate?: string;
  basePath?: string;
  isSettings?: boolean;
  teams?: Team[];
  counts?: {
    total?: number;
    today: number;
    needsAttention: number;
    upcoming: number;
    completed: number;
    archived: number;
  };
}

const PRIORITY_OPTIONS: { value: GlobalPriorityFilter; label: string }[] = [
  { value: 'all', label: 'All Priorities' },
  { value: 'high', label: 'High Priority' },
  { value: 'medium', label: 'Medium Priority' },
  { value: 'low', label: 'Low Priority' },
  { value: 'none', label: 'No Priority' },
];

export const WorkspaceTopBar: React.FC<WorkspaceTopBarProps> = ({
  isPreview = true,
  user,
  searchQuery = '',
  onSearchChange,
  priorityFilter = 'all',
  onPriorityFilterChange,
  onOpenMobileMenu,
  onNewTaskClick,
  activity, reminders, onOpenReminder, onClearActivity, notificationStorageKey,
  invitations: propInvitations,
  onRespondInvitation: propOnRespond,
  currentDate,
  basePath = '/preview',
  isSettings = false,
  teams = [],
}) => {
  const location = useLocation();
  const [filterOpen, setFilterOpen] = useState(false);
  const [invitations, setInvitations] = useState<TeamInvitation[]>(propInvitations || []);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const filterRef = useRef<HTMLDivElement>(null);

  const userEmail = user?.email || 'demo@vido.app';
  const userName = user?.name || (isPreview ? 'Demo User' : 'Account');
  const userId = user?.id || 'demo-user-uid';
  const formattedDate = currentDate || formatTopBarDate();

  // Sync invitations
  useEffect(() => {
    if (propInvitations) {
      setInvitations(propInvitations);
      return;
    }
    const repo = getTeamRepository();
    let mounted = true;
    repo
      .getInvitations(userEmail)
      .then((list) => {
        if (mounted) setInvitations(list);
      })
      .catch(() => undefined);
    const unsub = repo.subscribeToInvitations(userEmail, (list) => {
      if (mounted) setInvitations(list);
    });
    return () => {
      mounted = false;
      unsub();
    };
  }, [userEmail, propInvitations]);

  // Keyboard shortcuts: Cmd/Ctrl+K or '/' focuses search
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === '/' && !isTyping) {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === 'Escape') {
        setFilterOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  // Outside click closes filter menu
  useEffect(() => {
    const handleDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (filterRef.current && !filterRef.current.contains(target)) {
        setFilterOpen(false);
      }
    };
    document.addEventListener('mousedown', handleDown);
    return () => document.removeEventListener('mousedown', handleDown);
  }, []);

  const handleRespondInvite = async (invitationId: string, accept: boolean) => {
    if (propOnRespond) {
      await propOnRespond(invitationId, accept);
      return;
    }
    const repo = getTeamRepository();
    await repo.respondToInvitation(invitationId, accept, {
      id: userId,
      name: userName,
      email: userEmail,
    });
    setInvitations((prev) => prev.filter((inv) => inv.id !== invitationId));
  };

  // Derive clean breadcrumb label
  const getBreadcrumb = (): { section: string; page: string } => {
    if (isSettings || location.pathname.startsWith(`${basePath}/settings`)) {
      return { section: 'Workspace', page: 'Settings' };
    }
    if (location.pathname.startsWith(`${basePath}/team/`)) {
      const teamId = location.pathname.slice(`${basePath}/team/`.length).split('/')[0];
      const match = teams.find((t) => t.id === teamId);
      return { section: 'Teams', page: match?.name || 'Team Space' };
    }
    const sub = location.pathname.replace(basePath, '').replace(/^\/+/, '').split('/')[0];
    const map: Record<string, string> = {
      '': 'Dashboard',
      dashboard: 'Dashboard',
      today: 'Today',
      upcoming: 'Upcoming',
      tasks: 'All Tasks',
      'needs-attention': 'Needs Attention',
      completed: 'Completed',
      archived: 'Archived',
      calendar: 'Calendar',
      analytics: 'Analytics',
      converse: 'Converse',
    };
    return { section: 'Workspace', page: map[sub] || 'Dashboard' };
  };

  const crumb = getBreadcrumb();

  return (
    <header
      className={`sticky z-30 h-[72px] bg-[var(--canvas)]/95 backdrop-blur-sm border-b border-[var(--line)] px-4 sm:px-8 flex items-center justify-between gap-3 ${
        isPreview ? 'top-[42px]' : 'top-0'
      }`}
    >
      {/* Left: Mobile Menu + Compact Logo + Breadcrumb */}
      <div className="flex items-center gap-3 min-w-0">
        {onOpenMobileMenu && (
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="lg:hidden p-2 -ml-2 rounded-[10px] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] border border-transparent hover:border-[var(--line)] cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>
        )}

        <Link
          to={basePath}
          className="lg:hidden flex items-center gap-2 shrink-0"
          aria-label="ViDo Home"
        >
          <span
            className="w-7 h-7 rounded-[9px] bg-[var(--lime)] text-[var(--lime-ink)] flex items-center justify-center font-black text-sm -rotate-[7deg]"
            aria-hidden="true"
          >
            ✓
          </span>
        </Link>

        <nav aria-label="Breadcrumb" className="flex items-center gap-2 text-[14px] min-w-0">
          <span className="hidden sm:inline text-[var(--muted)] font-medium">
            {crumb.section}
          </span>
          <span className="hidden sm:inline text-[var(--faint)]" aria-hidden="true">
            /
          </span>
          <span className="font-bold text-[var(--ink)] truncate">{crumb.page}</span>
        </nav>

        <span
          data-testid="topbar-date"
          className="hidden xl:inline-block ml-2 pl-3 border-l border-[var(--line)] text-xs text-[var(--faint)] tabular-nums"
        >
          {formattedDate}
        </span>
      </div>

      {/* Right: Search + Priority Filter + Notifications + Lime Primary CTA */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        <div className="relative w-[150px] sm:w-[220px] md:w-[250px]">
          <Search
            className="w-3.5 h-3.5 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="search"
            value={searchQuery}
            onChange={(e) => onSearchChange?.(e.target.value)}
            placeholder="Search tasks..."
            aria-label="Search tasks"
            className="w-full pl-8 pr-10 py-2 text-[13.5px] bg-[var(--surface)] border border-[var(--line)] rounded-[10px] text-[var(--ink)] placeholder-[var(--faint)] hover:border-[var(--line-strong)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] transition-colors"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => onSearchChange?.('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded text-[var(--faint)] hover:text-[var(--ink)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : (
            <kbd className="hidden sm:inline-block absolute right-2.5 top-1/2 -translate-y-1/2 text-[11px] font-mono text-[var(--muted)] bg-[var(--canvas)] border border-[var(--line)] px-1.5 py-0.2 rounded-[5px] pointer-events-none">
              /
            </kbd>
          )}
        </div>

        {/* Priority Filter */}
        <div ref={filterRef} className="relative">
          <button
            type="button"
            onClick={() => setFilterOpen((o) => !o)}
            aria-haspopup="menu"
            aria-expanded={filterOpen}
            aria-label="Filter by priority"
            className={`inline-flex items-center gap-1.5 px-2.5 py-2 rounded-[10px] text-xs font-semibold border transition-colors cursor-pointer ${
              priorityFilter !== 'all'
                ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] border-[var(--accent-badge)]'
                : 'bg-[var(--surface)] text-[var(--muted)] border-[var(--line)] hover:border-[var(--line-strong)] hover:text-[var(--ink)]'
            }`}
          >
            <Filter className="w-3.5 h-3.5" />
            <span className="hidden md:inline">
              {priorityFilter === 'all'
                ? 'Filter'
                : PRIORITY_OPTIONS.find((p) => p.value === priorityFilter)?.label.replace(' Priority', '')}
            </span>
          </button>

          {filterOpen && (
            <div
              role="menu"
              aria-label="Priority filter options"
              className="absolute right-0 mt-2 w-44 rounded-[13px] bg-[var(--surface)] border border-[var(--line)] shadow-[0_12px_32px_rgba(36,43,32,0.12)] py-1.5 z-50"
            >
              {PRIORITY_OPTIONS.map((opt) => {
                const selected = priorityFilter === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="menuitemradio"
                    aria-checked={selected}
                    onClick={() => {
                      onPriorityFilterChange?.(opt.value);
                      setFilterOpen(false);
                    }}
                    className={`w-full flex items-center justify-between px-3.5 py-2 text-xs font-semibold text-left transition-colors cursor-pointer ${
                      selected
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)]'
                        : 'text-[var(--ink)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-[var(--accent)]" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <NotificationBell
          activity={activity}
          reminders={reminders}
          onOpenReminder={onOpenReminder}
          onClearActivity={onClearActivity}
          storageKey={notificationStorageKey}
          invitations={invitations}
          onRespond={handleRespondInvite}
        />

        {onNewTaskClick && (
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={onNewTaskClick}
            className="px-3.5 sm:px-4 py-2 text-[13.5px] font-bold"
          >
            <Plus className="w-4 h-4 stroke-[2.5]" />
            <span className="hidden sm:inline">New Task</span>
          </Button>
        )}
      </div>
    </header>
  );
};
