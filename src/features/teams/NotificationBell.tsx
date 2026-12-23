import React, { useState, useRef, useEffect, useMemo } from 'react';
import { Bell, Check, CheckCheck, X, Users } from 'lucide-react';
import { TeamInvitation } from './types';

import type { SampleTask } from '../../data/sampleTasks';

interface ReadNotificationState {
  dismissedActivity: string[];
  dismissedReminders: string[];
  readInvitations: string[];
}

const EMPTY_READ_STATE: ReadNotificationState = {
  dismissedActivity: [],
  dismissedReminders: [],
  readInvitations: [],
};

function getActivityKey(entry: { title: string; action: string; at: string }): string {
  return `${entry.at}:${entry.action}:${entry.title}`;
}

function getReminderKey(task: SampleTask, label: string): string {
  return `${task.id}:${label}:${task.dueDate}:${task.dueTime ?? ''}`;
}

function loadReadState(storageKey?: string): ReadNotificationState {
  if (!storageKey) return EMPTY_READ_STATE;
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey) || 'null');
    if (!raw || typeof raw !== 'object') return EMPTY_READ_STATE;
    return {
      dismissedActivity: Array.isArray(raw.dismissedActivity) ? raw.dismissedActivity.filter((k: unknown): k is string => typeof k === 'string') : [],
      dismissedReminders: Array.isArray(raw.dismissedReminders) ? raw.dismissedReminders.filter((k: unknown): k is string => typeof k === 'string') : [],
      readInvitations: Array.isArray(raw.readInvitations) ? raw.readInvitations.filter((k: unknown): k is string => typeof k === 'string') : [],
    };
  } catch {
    return EMPTY_READ_STATE;
  }
}

export interface NotificationBellProps {
  activity?: { title: string; action: string; at: string }[];
  reminders?: { task: SampleTask; label: string }[];
  onOpenReminder?: (task: SampleTask) => void;
  onClearActivity?: () => void;
  storageKey?: string;
  invitations: TeamInvitation[];
  onRespond: (invitationId: string, accept: boolean) => Promise<void>;
  isLoading?: boolean;
}

export const NotificationBell: React.FC<NotificationBellProps> = ({
  activity = [],
  reminders = [],
  onOpenReminder,
  onClearActivity,
  storageKey,
  invitations,
  onRespond,
  isLoading = false,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [readStates, setReadStates] = useState<Record<string, ReadNotificationState>>({});
  const menuRef = useRef<HTMLDivElement>(null);

  const stateKey = storageKey ?? '__memory__';
  const readState = readStates[stateKey] ?? loadReadState(storageKey);

  const updateReadState = (updater: (current: ReadNotificationState) => ReadNotificationState) => {
    setReadStates((prev) => {
      const current = prev[stateKey] ?? loadReadState(storageKey);
      const next = updater(current);
      if (storageKey) {
        try {
          localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // Keep in-memory state if storage is unavailable.
        }
      }
      return { ...prev, [stateKey]: next };
    });
  };

  const dismissedActivitySet = useMemo(() => new Set(readState.dismissedActivity), [readState.dismissedActivity]);
  const dismissedReminderSet = useMemo(() => new Set(readState.dismissedReminders), [readState.dismissedReminders]);
  const readInvitationSet = useMemo(() => new Set(readState.readInvitations), [readState.readInvitations]);

  const visibleActivity = useMemo(
    () => activity.filter((entry) => !dismissedActivitySet.has(getActivityKey(entry))),
    [activity, dismissedActivitySet]
  );
  const visibleReminders = useMemo(
    () => reminders.filter(({ task, label }) => !dismissedReminderSet.has(getReminderKey(task, label))),
    [reminders, dismissedReminderSet]
  );
  const unreadInvitationCount = useMemo(
    () => invitations.filter((inv) => !readInvitationSet.has(inv.id)).length,
    [invitations, readInvitationSet]
  );

  const total = unreadInvitationCount + visibleReminders.length + visibleActivity.length;
  const pendingCount = invitations.length;
  const canClear = total > 0;

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      document.addEventListener('keydown', handleKeyDown);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const handleAction = async (invitationId: string, accept: boolean) => {
    try {
      setRespondingId(invitationId);
      await onRespond(invitationId, accept);
    } finally {
      setRespondingId(null);
    }
  };

  const handleClearActivity = () => {
    if (visibleActivity.length > 0) {
      const nextKeys = visibleActivity.map(getActivityKey);
      updateReadState((current) => ({
        ...current,
        dismissedActivity: Array.from(new Set([...current.dismissedActivity, ...nextKeys])),
      }));
    }
    onClearActivity?.();
  };

  const handleDismissReminder = (task: SampleTask, label: string) => {
    const key = getReminderKey(task, label);
    updateReadState((current) => ({
      ...current,
      dismissedReminders: current.dismissedReminders.includes(key)
        ? current.dismissedReminders
        : [...current.dismissedReminders, key],
    }));
  };

  const handleMarkAllRead = () => {
    const activityKeys = visibleActivity.map(getActivityKey);
    const reminderKeys = visibleReminders.map(({ task, label }) => getReminderKey(task, label));
    const invitationIds = invitations.map((inv) => inv.id);

    updateReadState((current) => ({
      dismissedActivity: Array.from(new Set([...current.dismissedActivity, ...activityKeys])),
      dismissedReminders: Array.from(new Set([...current.dismissedReminders, ...reminderKeys])),
      readInvitations: Array.from(new Set([...current.readInvitations, ...invitationIds])),
    }));
    onClearActivity?.();
  };

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--canvas)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] transition-colors cursor-pointer"
        aria-label={`Notifications: ${pendingCount} pending invitations${visibleActivity.length ? ", " + visibleActivity.length + " task updates" : ""}${visibleReminders.length ? ', ' + visibleReminders.length + ' task reminders' : ''}`}
        aria-expanded={isOpen}
      >
        <Bell className="w-4 h-4" />
        {total > 0 && (
          <span
            data-testid="notification-badge"
            className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 bg-[var(--accent)] text-white text-[10px] font-bold tabular-nums rounded-full flex items-center justify-center shadow-xs"
          >
            {total}
          </span>
        )}
      </button>

      {isOpen && (
        <div
          data-testid="notification-dropdown"
          className="absolute right-0 mt-2 w-[min(22rem,calc(100vw-1.5rem))] sm:w-96 rounded-xl border border-[var(--line)] bg-[var(--surface)] shadow-lg z-50 overflow-hidden text-sm"
        >
          <div className="px-4 py-2.5 border-b border-[var(--line)] flex items-center justify-between gap-2 bg-[var(--canvas)]">
            <span className="font-semibold text-[var(--ink)]">
              Notifications{total > 0 ? ` (${total})` : ''}
            </span>
            {canClear && (
              <button
                type="button"
                onClick={handleMarkAllRead}
                className="inline-flex items-center gap-1 text-xs font-medium text-[var(--accent)] hover:underline cursor-pointer"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          {visibleActivity.length > 0 && (
            <section aria-label="Task activity" className="max-h-52 overflow-auto border-b border-[var(--line)]">
              <div className="px-4 py-2 flex items-center justify-between">
                <h3 className="font-semibold text-[var(--ink)]">Task activity</h3>
                <button
                  type="button"
                  onClick={handleClearActivity}
                  className="text-xs font-medium text-[var(--muted)] hover:text-[var(--ink)] cursor-pointer"
                >
                  Clear
                </button>
              </div>
              {visibleActivity.map((entry, index) => (
                <div key={getActivityKey(entry) + index} className="px-4 py-2 hover:bg-[var(--canvas)]/40">
                  <span className="block font-medium text-[var(--ink)]">{entry.action} · {entry.title}</span>
                  <time className="text-xs text-[var(--muted)]" dateTime={entry.at}>{new Date(entry.at).toLocaleString()}</time>
                </div>
              ))}
            </section>
          )}
          {visibleReminders.length > 0 && (
            <section aria-label="Task reminders" className="max-h-52 overflow-auto border-b border-[var(--line)]">
              <h3 className="px-4 py-2 font-semibold text-[var(--ink)]">Task reminders</h3>
              {visibleReminders.map(({ task, label }) => (
                <div key={getReminderKey(task, label)} className="flex items-start justify-between gap-2 px-4 py-2 hover:bg-[var(--canvas)]">
                  <button
                    type="button"
                    className="flex-1 min-w-0 text-left cursor-pointer"
                    onClick={() => { setIsOpen(false); onOpenReminder?.(task); }}
                  >
                    <span className="block font-medium text-[var(--ink)]">{task.title}</span>
                    <span className="text-xs text-[var(--muted)]">{label} · {task.dueDate} {task.dueTime}</span>
                  </button>
                  <button
                    type="button"
                    aria-label="Dismiss reminder"
                    title="Dismiss reminder"
                    onClick={() => handleDismissReminder(task, label)}
                    className="p-1 rounded text-[var(--faint)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </section>
          )}
          <div className="px-4 py-3 border-b border-[var(--line)] flex items-center justify-between bg-[var(--canvas)]/60">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--accent)]" />
              <span className="font-semibold text-[var(--ink)]">Team Invitations</span>
            </div>
            {pendingCount > 0 && (
              <span className="text-xs font-mono px-2.5 py-0.5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] font-semibold">
                {pendingCount} pending
              </span>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-[var(--line)]">
            {pendingCount === 0 ? (
              <div className="p-6 text-center text-[var(--muted)]">
                <p className="text-sm">{visibleActivity.length === 0 && visibleReminders.length === 0 ? 'All caught up' : 'No pending invitations'}</p>
                <p className="text-xs text-[var(--faint)] mt-1">
                  {visibleActivity.length === 0 && visibleReminders.length === 0
                    ? 'No unread notifications right now.'
                    : 'When someone adds you to a team, invitations will appear here.'}
                </p>
              </div>
            ) : (
              invitations.map((inv) => {
                const isProcessing = respondingId === inv.id;
                const isRead = readInvitationSet.has(inv.id);
                return (
                  <div key={inv.id} className={`p-4 hover:bg-[var(--canvas)]/40 transition-colors ${isRead ? 'opacity-80' : ''}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div>
                        <div className="flex items-center gap-2">
                          {!isRead && (
                            <span className="w-2 h-2 rounded-full bg-[var(--accent)] shrink-0" aria-hidden="true" />
                          )}
                          <h4 className="font-semibold text-[var(--ink)] text-sm">{inv.teamName}</h4>
                        </div>
                        <p className="text-xs text-[var(--muted)] mt-0.5">
                          Invited by <span className="font-medium text-[var(--ink)]">{inv.inviterName}</span> ({inv.inviterEmail})
                        </p>
                      </div>
                    </div>

                    <div className="mt-3 flex items-center justify-end gap-2">
                      <button
                        type="button"
                        disabled={isProcessing || isLoading}
                        onClick={() => handleAction(inv.id, false)}
                        className="px-3 py-1.5 rounded-md border border-[var(--line)] text-xs font-medium text-[var(--muted)] hover:text-[var(--red)] hover:border-[var(--red)]/30 hover:bg-[var(--red-soft)] transition-colors cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <X className="w-3.5 h-3.5" />
                        <span>Reject</span>
                      </button>
                      <button
                        type="button"
                        disabled={isProcessing || isLoading}
                        onClick={() => handleAction(inv.id, true)}
                        className="px-3 py-1.5 rounded-md bg-[var(--accent)] text-white text-xs font-medium hover:opacity-95 shadow-2xs transition-all cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>{isProcessing ? 'Accepting...' : 'Accept'}</span>
                      </button>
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
};
