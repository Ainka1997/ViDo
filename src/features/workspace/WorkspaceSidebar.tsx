import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useLocation, Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Sun,
  CalendarDays,
  CheckSquare,
  AlertCircle,
  CheckCircle2,
  Calendar,
  BarChart3,
  Plus,
  LogOut,
  Users,
  Settings,
  X,
  PanelLeftClose,
  PanelLeftOpen,
  MessageSquare,
} from 'lucide-react';
import { Team } from '../teams/types';

export const DEFAULT_SIDEBAR_WIDTH = 245;
export const MIN_SIDEBAR_WIDTH = 220;
export const MAX_SIDEBAR_WIDTH = 360;
export const COLLAPSED_SIDEBAR_WIDTH = 68;
export const SIDEBAR_WIDTH_STORAGE_KEY = 'vido_sidebar_width';
export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'vido_sidebar_collapsed';

export interface WorkspaceSidebarProps {
  isPreview?: boolean;
  basePath?: string;
  user?: {
    id?: string;
    name: string;
    email?: string;
  };
  counts: {
    total?: number;
    today: number;
    needsAttention: number;
    upcoming: number;
    completed: number;
    archived: number;
  };
  teams?: Team[];
  sidebarWidth?: number;
  onSidebarWidthChange?: (width: number) => void;
  isMobileOpen?: boolean;
  onCloseMobile?: () => void;
  onNewTaskClick?: () => void;
  onCreateTeamClick?: () => void;
  onOpenSettings?: () => void;
  onSignOut?: () => void;
}

export const WorkspaceSidebar: React.FC<WorkspaceSidebarProps> = ({
  isPreview = true,
  basePath = '/preview',
  user,
  counts,
  teams = [],
  isMobileOpen = false,
  onCloseMobile,
  onCreateTeamClick,
  onOpenSettings,
  onSignOut,
}) => {
  const location = useLocation();
  const [isCollapsed, setIsCollapsed] = useState(false);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isMobileOpen) return;
    closeBtnRef.current?.focus();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCloseMobile?.();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isMobileOpen, onCloseMobile]);

  const userName = user?.name || (isPreview ? 'Demo User' : 'Account');
  const userInitial = (userName.trim()[0] || 'V').toUpperCase();

  const workspaceItems = [
    { to: basePath, end: true, label: 'Dashboard', icon: LayoutDashboard },
    {
      to: `${basePath}/tasks`,
      label: 'All Tasks',
      icon: CheckSquare,
      count: counts.total,
    },
    {
      to: `${basePath}/today`,
      label: 'Today',
      icon: Sun,
      count: counts.today,
      highlightCount: counts.today > 0,
    },
    { to: `${basePath}/upcoming`, label: 'Upcoming', icon: CalendarDays, count: counts.upcoming },
    {
      to: `${basePath}/needs-attention`,
      label: 'Needs Attention',
      icon: AlertCircle,
      count: counts.needsAttention,
      danger: counts.needsAttention > 0,
    },
    { to: `${basePath}/completed`, label: 'Completed', icon: CheckCircle2 },
    { to: `${basePath}/calendar`, label: 'Calendar', icon: Calendar },
    { to: `${basePath}/analytics`, label: 'Analytics', icon: BarChart3 },
    { to: `${basePath}/converse`, label: 'Converse', icon: MessageSquare },
  ];

  const isNavItemActive = (to: string, end?: boolean) => {
    if (end) {
      return location.pathname === to || location.pathname === `${to}/`;
    }
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  const renderSidebarBody = (mobile = false) => {
    const collapsed = !mobile && isCollapsed;
    return (
      <div className="flex flex-col h-full bg-[var(--surface)] text-[var(--ink)] select-none">
        {/* Brand Row */}
        <div
          className={`flex items-center ${
            collapsed ? 'justify-center px-2 pt-5 pb-3' : 'justify-between px-5 pt-6 pb-2'
          }`}
        >
          {!collapsed && (
            <Link
              to={basePath}
              onClick={mobile ? onCloseMobile : undefined}
              className="flex items-center gap-2.5 group min-w-0"
            >
              <span
                className="w-[34px] h-[34px] rounded-[11px] bg-[var(--lime)] text-[var(--lime-ink)] flex items-center justify-center font-black text-[17px] -rotate-[7deg] transition-transform group-hover:rotate-0 shrink-0"
                aria-hidden="true"
              >
                ✓
              </span>
              <span className="font-display font-extrabold text-[22px] tracking-[-0.04em] text-[var(--ink)] leading-none">
                ViDo<span className="text-[var(--dot-olive)]">.</span>
              </span>
            </Link>
          )}

          {mobile ? (
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onCloseMobile}
              aria-label="Close navigation menu"
              className="p-1.5 rounded-[9px] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsCollapsed((c) => !c)}
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              className={`hidden lg:inline-flex items-center justify-center cursor-pointer transition-colors ${
                collapsed
                  ? 'w-10 h-10 rounded-[11px] bg-[var(--accent-soft)] text-[var(--accent-ink)] hover:bg-[var(--lime)]'
                  : 'p-1.5 rounded-[8px] text-[var(--faint)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)]'
              }`}
            >
              {collapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
          )}
        </div>

        {/* Scrollable Navigation */}
        <nav
          aria-label="Workspace navigation"
          className="flex-1 overflow-y-auto px-3.5 pt-4 pb-4 space-y-5 workspace-sidebar-scrollbar"
        >
          <div>
            {!collapsed && (
              <p className="px-2.5 mb-1.5 text-[11px] font-extrabold uppercase tracking-[1.4px] text-[var(--faint)]">
                Workspace
              </p>
            )}
            <div className="space-y-0.5">
              {workspaceItems.map((item) => {
                const Icon = item.icon;
                const active = isNavItemActive(item.to, item.end);
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={mobile ? onCloseMobile : undefined}
                    title={collapsed ? item.label : undefined}
                    className={`flex items-center ${
                      collapsed ? 'justify-center px-2' : 'justify-between px-3'
                    } py-2 rounded-[10px] text-[13.5px] transition-colors ${
                      active
                        ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] font-bold'
                        : 'text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] font-semibold'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active ? 'text-[var(--accent)]' : 'opacity-80'
                        }`}
                      />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                    </span>
                    {!collapsed && typeof item.count === 'number' && item.count > 0 && (
                      <span
                        className={`text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-[5px] ${
                          item.highlightCount && active
                            ? 'bg-[var(--accent-badge)] text-[var(--accent-ink)]'
                            : item.highlightCount
                              ? 'bg-[var(--accent-badge)] text-[var(--accent-ink)]'
                              : item.danger
                                ? 'bg-[var(--amber-soft)] text-[var(--amber)]'
                                : 'bg-[var(--badge-muted)] text-[var(--muted)]'
                        }`}
                      >
                        {item.count}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </div>
          </div>

          {/* Teams Group */}
          <div>
            {!collapsed && (
              <div className="flex items-center justify-between px-2.5 mb-1.5">
                <p className="text-[11px] font-extrabold uppercase tracking-[1.4px] text-[var(--faint)]">
                  Teams
                </p>
                {onCreateTeamClick && (
                  <button
                    type="button"
                    onClick={() => {
                      onCreateTeamClick();
                      if (mobile) onCloseMobile?.();
                    }}
                    aria-label="Create team"
                    title="Create team"
                    className="p-0.5 rounded text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            )}
            <div className="space-y-0.5">
              {teams.length === 0 ? (
                !collapsed && onCreateTeamClick ? (
                  <button
                    type="button"
                    onClick={() => {
                      onCreateTeamClick();
                      if (mobile) onCloseMobile?.();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 rounded-[10px] text-[13px] font-semibold text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    <span>Create your first team</span>
                  </button>
                ) : null
              ) : (
                teams.map((team, idx) => {
                  const dotColors = [
                    'bg-[var(--cat-work)]',
                    'bg-[var(--cat-personal)]',
                    'bg-[var(--cat-learning)]',
                    'bg-[var(--cat-wellness)]',
                  ];
                  const teamTo = `${basePath}/team/${team.id}`;
                  const active = isNavItemActive(teamTo);
                  return (
                    <NavLink
                      key={team.id}
                      to={teamTo}
                      onClick={mobile ? onCloseMobile : undefined}
                      title={collapsed ? team.name : undefined}
                      className={`flex items-center ${
                        collapsed ? 'justify-center px-2' : 'gap-2.5 px-3'
                      } py-2 rounded-[10px] text-[13.5px] transition-colors ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent-ink)] font-bold'
                          : 'text-[var(--muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--ink)] font-semibold'
                      }`}
                    >
                      {collapsed ? (
                        <Users className="w-4 h-4 shrink-0" />
                      ) : (
                        <>
                          <span
                            className={`w-2.5 h-2.5 rounded-[4px] shrink-0 ${
                              dotColors[idx % dotColors.length]
                            }`}
                            aria-hidden="true"
                          />
                          <span className="truncate">{team.name}</span>
                        </>
                      )}
                    </NavLink>
                  );
                })
              )}
            </div>
          </div>
        </nav>

        {/* Bottom Note + Utility Links */}
        <div className={`px-3.5 pb-5 pt-2 space-y-2 ${collapsed ? 'items-center' : ''}`}>
          {!collapsed && (
            <div className="p-3 rounded-[13px] bg-[var(--note-bg)] text-[12px] leading-snug">
              <strong className="block text-[var(--ink)] font-bold">
                Small steps, big things.
              </strong>
              <span className="text-[var(--muted)]">One calm task at a time.</span>
            </div>
          )}

          <div className="flex flex-col gap-0.5 pt-1">
            {onOpenSettings && (
              <button
                type="button"
                onClick={() => {
                  onOpenSettings();
                  if (mobile) onCloseMobile?.();
                }}
                aria-label={`${userName} settings`}
                title={collapsed ? `${userName} · Settings` : undefined}
                className={`w-full flex items-center ${
                  collapsed ? 'justify-center p-1.5' : 'gap-2.5 px-2.5 py-2'
                } rounded-[12px] bg-[var(--rail)] border border-[var(--line)] hover:border-[var(--line-strong)] hover:bg-[var(--surface-hover)] text-left transition-colors cursor-pointer mt-1`}
              >
                <span className="w-8 h-8 rounded-[9px] bg-[var(--avatar-bg)] text-[var(--avatar-ink)] font-extrabold text-xs flex items-center justify-center shrink-0">
                  {userInitial}
                </span>
                {!collapsed && (
                  <>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13px] font-bold text-[var(--ink)] truncate leading-tight">
                        {userName}
                      </span>
                      <span className="block text-[11px] text-[var(--muted)] leading-tight mt-0.5">
                        Settings
                      </span>
                    </span>
                    <Settings className="w-3.5 h-3.5 text-[var(--faint)] shrink-0" />
                  </>
                )}
              </button>
            )}

            {!isPreview && onSignOut && (
              <button
                type="button"
                onClick={() => {
                  onSignOut();
                  if (mobile) onCloseMobile?.();
                }}
                title={collapsed ? 'Sign Out' : undefined}
                className={`flex items-center ${
                  collapsed ? 'justify-center' : 'gap-2.5 px-3'
                } py-1.5 rounded-[9px] text-[12.5px] font-semibold text-[var(--muted)] hover:text-[var(--red)] hover:bg-[var(--red-soft)] transition-colors cursor-pointer`}
              >
                <LogOut className="w-3.5 h-3.5 shrink-0" />
                {!collapsed && <span>Sign Out</span>}
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Desktop Sticky Rail */}
      <aside
        aria-label="Sidebar"
        style={{
          width: isCollapsed ? COLLAPSED_SIDEBAR_WIDTH : DEFAULT_SIDEBAR_WIDTH,
        }}
        className={`hidden lg:flex flex-col shrink-0 sticky border-r border-[var(--line)] bg-[var(--surface)] transition-[width] duration-200 ${
          isPreview ? 'top-[42px] h-[calc(100vh-42px)]' : 'top-0 h-screen'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobile Drawer */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Workspace navigation drawer"
        >
          <div
            className="fixed inset-0 bg-black/45 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative w-[260px] max-w-[82vw] h-full border-r border-[var(--line)] bg-[var(--surface)] shadow-2xl">
            {renderSidebarBody(true)}
          </aside>
        </div>
      )}
    </>
  );
};
