import React, { useEffect, useRef, useState, useMemo } from 'react';
import {
  Routes,
  Route,
  useLocation,
  useNavigate,
  Link,
  Navigate,
  useParams,
} from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { Button, useFocusTrap } from '../../components/ui';
import {
  BENCHMARK_DATE_STR,
  BENCHMARK_DATE_TIME,
  SAMPLE_TASKS,
  type SampleTask,
} from '../../data/sampleTasks';
import { getFilteredTasks, buildHomeDashboard } from '../../data/taskFilters';
import {
  buildTaskCsvFilename,
  mergeImportedTasks,
  parseTasksCsv,
  tasksToCsv,
} from '../../data/taskCsv';
import { getTodayDateString } from '../../utils/dateUtils';
import { todayISO } from '../../data/calendar';

import { WorkspaceSidebar } from './WorkspaceSidebar';
import { WorkspaceTopBar, type GlobalPriorityFilter } from './WorkspaceTopBar';
import { HomeView } from './views/HomeView';
import { ListView } from './views/ListView';
import { CalendarView } from './views/CalendarView';
import { AnalyticsView } from './views/AnalyticsView';
import { ConverseView } from './views/ConverseView';
import { SettingsModal } from './SettingsModal';
import { NotFoundView } from './views/NotFoundView';
import { TaskDetailModal } from './TaskDetailModal';
import { TaskCreateModal } from './TaskCreateModal';
import { useAuth } from '../auth';
import { TeamSpaceView } from '../teams/TeamSpaceView';
import { CreateTeamModal } from '../teams/CreateTeamModal';
import { getTeamRepository } from '../teams/teamRepository';
import { Team } from '../teams/types';
import { useCalendar } from './useCalendar';
import { usePlanningTargets } from './usePlanningTargets';
import { useCategories } from './useCategories';
import {
  fetchUserTasks,
  createUserTask,
  updateUserTask,
  deleteUserTask,
  fetchPendingDeletions,
  restoreUserTask,
  TaskStoreApiError,
  type PendingTaskDeletion,
} from '../../lib/taskStore';

/**
 * The demo preview is anchored to a fixed day (see AGENTS.md), so its pickers
 * must treat that moment as "now" to agree with the Today / Upcoming views.
 */
const PREVIEW_NOW = (() => {
  const [y, m, d] = BENCHMARK_DATE_STR.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0);
})();

const MAX_CSV_IMPORT_BYTES = 2 * 1024 * 1024;

const pluralize = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export interface WorkspaceLayoutProps {
  isPreview?: boolean;
}

interface WorkspaceToast {
  message: string;
  tone: 'success' | 'error';
  action?: {
    label: string;
    ariaLabel: string;
    onClick: () => void;
  };
}

const CompleteTaskConfirmDialog: React.FC<{
  task: SampleTask | null;
  onCancel: () => void;
  onConfirm: (task: SampleTask) => void;
}> = ({ task, onCancel, onConfirm }) => {
  const panelRef = useFocusTrap<HTMLDivElement>({
    isOpen: Boolean(task),
    onEscape: onCancel,
  });

  if (!task) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="confirm-complete-title"
      aria-describedby="confirm-complete-desc"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
    >
      <div
        ref={panelRef}
        className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--line-strong)] shadow-2xl p-6 space-y-4"
      >
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2
              id="confirm-complete-title"
              className="font-display font-bold text-base text-[var(--ink)]"
            >
              Mark task as complete?
            </h2>
            <p
              id="confirm-complete-desc"
              className="mt-1 text-sm text-[var(--muted)] leading-relaxed"
            >
              “{task.title}” will be moved to Completed. You can still undo or reopen it anytime.
            </p>
          </div>
        </div>
        <div className="flex items-center justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" size="sm" onClick={onCancel}>
            Cancel
          </Button>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => onConfirm(task)}
          >
            Confirm Complete
          </Button>
        </div>
      </div>
    </div>
  );
};

const TeamSpaceRouteWrapper: React.FC<{
  currentUser: { id: string; name: string; email: string };
  basePath: string;
  teams: Team[];
  onSwitchTeam: (teamId: string) => void;
  onTeamDeleted?: (teamId: string, teamName: string) => void;
  onNotify?: (
    message: string,
    tone?: 'success' | 'error',
    duration?: number,
    action?: WorkspaceToast['action']
  ) => void;
}> = ({ currentUser, basePath, teams, onSwitchTeam, onTeamDeleted, onNotify }) => {
  const { teamId } = useParams<{ teamId: string }>();
  if (!teamId) return null;
  return (
    <TeamSpaceView
      teamId={teamId}
      currentUser={currentUser}
      basePath={basePath}
      teams={teams}
      onSwitchTeam={onSwitchTeam}
      onTeamDeleted={onTeamDeleted}
      onNotify={onNotify}
    />
  );
};

export const isKnownWorkspacePath = (pathname: string, basePath: string): boolean => {
  // Normalize pathname and basePath: collapse consecutive slashes and strip trailing slashes (except root)
  const normalized = pathname.replace(/\/+/g, '/').replace(/\/$/, '') || '/';
  const normalizedBase = basePath.replace(/\/+/g, '/').replace(/\/$/, '') || '/';

  if (normalized === normalizedBase) return true;
  if (!normalized.startsWith(`${normalizedBase}/`)) return false;

  const subPath = normalized.slice(normalizedBase.length + 1);

  const exactKnownSubPaths = new Set([
    'dashboard',
    'tasks',
    'today',
    'upcoming',
    'needs-attention',
    'completed',
    'archived',
    'calendar',
    'analytics',
    'settings',
    'converse',
  ]);

  if (exactKnownSubPaths.has(subPath)) return true;

  // team/:teamId only - exactly one segment after team/, with no further sub-paths
  if (subPath.startsWith('team/')) {
    const teamParts = subPath.split('/');
    return teamParts.length === 2 && Boolean(teamParts[1]);
  }

  return false;
};

export const WorkspaceLayout: React.FC<WorkspaceLayoutProps> = ({
  isPreview: explicitIsPreview,
}) => {
  const location = useLocation();
  const navigate = useNavigate();
  const { user: authUser, loading, signOut, authMode } = useAuth();

  const isPreview =
    explicitIsPreview !== undefined
      ? explicitIsPreview
      : location.pathname.startsWith('/preview');
  const isLive = !isPreview;
  const basePath = isPreview ? '/preview' : '/workspace';
  const referenceDate = isPreview ? BENCHMARK_DATE_STR : todayISO();

  const user = isPreview
    ? { id: 'demo-user-uid', name: 'Demo User', email: 'demo@vido.app' }
    : {
        id: authUser?.uid || 'user-1',
        name: authUser?.displayName || 'Authenticated User',
        email: authUser?.email || 'user@vido.app',
      };

  // Team workspace state
  const [teams, setTeams] = useState<Team[]>([]);
  const [isCreateTeamOpen, setIsCreateTeamOpen] = useState(false);

  const loadTeams = async () => {
    try {
      const repo = getTeamRepository();
      const userTeams = await repo.getTeams(user.id);
      setTeams(userTeams);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    if (!isPreview && loading) return;
    void loadTeams();
    const handleFocus = () => {
      void loadTeams();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [user.id, user.email, isPreview, loading]);

  // Calendar events, planning targets, and custom categories live in the NestJS
  // backend database for signed-in users.
  const calendar = useCalendar(authUser?.uid, isLive ? 'live' : 'demo');
  const planningTargets = usePlanningTargets(authUser?.uid, isLive ? 'live' : 'demo');
  const categoriesState = useCategories(authUser?.uid, isLive ? 'live' : 'demo');

  // Task state: for preview, use SAMPLE_TASKS. For authenticated users, fetch from NestJS backend API.
  const activityKey = 'vido.taskActivity.' + (isPreview ? 'preview' : authUser?.uid || 'anonymous');
  const notificationStorageKey = 'vido.notificationsRead.' + (isPreview ? 'preview' : authUser?.uid || 'anonymous');
  type Activity = { title: string; action: string; at: string };
  const [feeds, setFeeds] = useState<Record<string, Activity[]>>({});
  const readActivity = (key: string): Activity[] => {
    try {
      const rows: unknown = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(rows) ? rows.filter(row => row && typeof row.title === 'string' && typeof row.action === 'string' && typeof row.at === 'string') : [];
    } catch { return []; }
  };
  const activityCache = useRef<Record<string, Activity[]>>({});
  const recordActivity = (task: SampleTask, action: string) => {
    const entries = [{ title: task.title, action, at: new Date().toISOString() }, ...(activityCache.current[activityKey] ?? readActivity(activityKey))];
    activityCache.current[activityKey] = entries;
    try { localStorage.setItem(activityKey, JSON.stringify(entries)); } catch { /* Keep session history when storage is full. */ }
    setFeeds(previous => ({ ...previous, [activityKey]: entries }));
  };
  const clearActivity = () => {
    activityCache.current[activityKey] = [];
    try { localStorage.removeItem(activityKey); } catch { /* Ignore storage errors. */ }
    setFeeds(previous => ({ ...previous, [activityKey]: [] }));
  };
  const [tasks, setTasks] = useState<SampleTask[]>(() => {
    if (isPreview) {
      return SAMPLE_TASKS;
    }
    return [];
  });

  // Re-sync tasks from NestJS backend when active user changes
  useEffect(() => {
    if (isPreview) {
      setTasks(SAMPLE_TASKS);
      return;
    }
    if (!authUser?.uid) {
      setTasks([]);
      return;
    }

    let isCurrent = true;
    fetchUserTasks(authUser.uid)
      .then((serverTasks) => {
        if (isCurrent) {
          setTasks(serverTasks);
        }
      })
      .catch(() => {
        // Handled via memory fallback
      });

    return () => {
      isCurrent = false;
    };
  }, [authUser?.uid, isPreview]);

  const [selectedTask, setSelectedTask] = useState<SampleTask | null>(null);
  const [taskToConfirmComplete, setTaskToConfirmComplete] = useState<SampleTask | null>(null);
  const [isDetailOpen, setIsDetailOpen] = useState(false);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [priorityFilter, setPriorityFilter] = useState<GlobalPriorityFilter>('all');
  const [isImportingCsv, setIsImportingCsv] = useState(false);
  const [toastMessage, setToastMessage] = useState<WorkspaceToast | null>(null);
  const [pendingDeletions, setPendingDeletions] = useState<PendingTaskDeletion[]>([]);
  const [restoringTaskIds, setRestoringTaskIds] = useState<Set<string>>(
    () => new Set()
  );
  const toastTimeoutRef = useRef<number | null>(null);
  const pendingDeletionOverridesRef = useRef(
    new Map<string, PendingTaskDeletion | null>()
  );

  const showToast = (
    message: string,
    tone: WorkspaceToast['tone'] = 'success',
    duration = 3500,
    action?: WorkspaceToast['action']
  ) => {
    setToastMessage({ message, tone, action });
    if (toastTimeoutRef.current !== null) {
      window.clearTimeout(toastTimeoutRef.current);
    }
    toastTimeoutRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimeoutRef.current = null;
    }, duration);
  };

  useEffect(
    () => () => {
      if (toastTimeoutRef.current !== null) {
        window.clearTimeout(toastTimeoutRef.current);
      }
    },
    []
  );

  useEffect(() => {
    pendingDeletionOverridesRef.current.clear();
    setPendingDeletions([]);
    if (isPreview || !authUser?.uid) {
      return;
    }

    let isCurrent = true;
    fetchPendingDeletions(authUser.uid)
      .then((deletions) => {
        if (!isCurrent) return;

        const mergedDeletions = new Map(
          deletions.map((deletion) => [deletion.task.id, deletion])
        );
        for (const [taskId, override] of pendingDeletionOverridesRef.current) {
          if (override) {
            mergedDeletions.set(taskId, override);
          } else {
            mergedDeletions.delete(taskId);
          }
        }
        setPendingDeletions(
          Array.from(mergedDeletions.values()).sort(
            (left, right) =>
              Date.parse(right.deletedAt) - Date.parse(left.deletedAt)
          )
        );
      })
      .catch((error: unknown) => {
        if (isCurrent) {
          showToast(
            error instanceof Error
              ? error.message
              : 'Unable to load pending task deletions.',
            'error'
          );
        }
      });

    return () => {
      isCurrent = false;
    };
  }, [authUser?.uid, isPreview]);

  useEffect(() => {
    if (pendingDeletions.length === 0) return;
    const expiries = pendingDeletions
      .map((deletion) => Date.parse(deletion.undoExpiresAt))
      .filter(Number.isFinite);
    if (expiries.length === 0) return;

    const nextExpiry = Math.min(...expiries);
    const timeout = window.setTimeout(() => {
      const now = Date.now();
      setPendingDeletions((current) => {
        const remaining = current.filter((deletion) => {
          const isUnexpired = Date.parse(deletion.undoExpiresAt) > now;
          if (!isUnexpired) {
            pendingDeletionOverridesRef.current.set(deletion.task.id, null);
          }
          return isUnexpired;
        });
        return remaining;
      });
    }, Math.max(0, nextExpiry - Date.now()) + 10);

    return () => window.clearTimeout(timeout);
  }, [pendingDeletions]);

  const isSettingsRoute = location.pathname.endsWith('/settings');
  const showSettingsModal = isSettingsOpen || isSettingsRoute;

  const handleCloseSettings = () => {
    setIsSettingsOpen(false);
    if (isSettingsRoute) {
      navigate(basePath, { replace: true });
    }
  };

  const todayStr = getTodayDateString();
  const benchmarkDateStr = isPreview ? BENCHMARK_DATE_STR : todayStr;
  const benchmarkDateTime = isPreview ? BENCHMARK_DATE_TIME : new Date().toISOString();

  const views = useMemo(
    () => getFilteredTasks(tasks, benchmarkDateStr, benchmarkDateTime, todayStr),
    [tasks, benchmarkDateStr, benchmarkDateTime, todayStr]
  );

  const filteredTasks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return tasks.filter((task) => {
      if (priorityFilter !== 'all') {
        if (priorityFilter === 'none') {
          if (task.priority) return false;
        } else if (task.priority !== priorityFilter) {
          return false;
        }
      }
      if (q) {
        const haystack = `${task.title} ${task.description ?? ''} ${task.category}`.toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [tasks, searchQuery, priorityFilter]);

  const filteredViews = useMemo(
    () => getFilteredTasks(filteredTasks, benchmarkDateStr, benchmarkDateTime, todayStr),
    [filteredTasks, benchmarkDateStr, benchmarkDateTime, todayStr]
  );

  const dashboard = useMemo(
    () => buildHomeDashboard(filteredViews),
    [filteredViews]
  );
  const syncError = calendar.error ?? planningTargets.error;

  // Authentication guards: evaluated AFTER all hooks have executed unconditionally
  if (!isPreview && loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--canvas)] text-[var(--muted)] text-sm">
        <div className="flex items-center gap-2.5">
          <div className="w-4 h-4 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
          <span>Verifying authentication...</span>
        </div>
      </div>
    );
  }

  // If the path is not a recognized workspace route, render the standalone not-found view directly
  // without the sidebar or top bar chrome.
  if (!isKnownWorkspacePath(location.pathname, basePath)) {
    return <NotFoundView isPreview={isPreview} />;
  }

  if (!isPreview && !authUser) {
    return <Navigate to="/" replace />;
  }

  const handleTaskClick = (task: SampleTask) => {
    setSelectedTask(task);
    setIsDetailOpen(true);
  };

  const handleCreateTask = (newTask: SampleTask) => {
    setTasks((prev) => [newTask, ...prev]);
    if (!isPreview && authUser?.uid) {
      void createUserTask(newTask, authUser.uid).then(saved => recordActivity(saved, 'Created')).catch(() => showToast('Task could not be saved.', 'error'));
    }
    if (isPreview) recordActivity(newTask, 'Created');
    showToast(`Task "${newTask.title}" added to your workspace.`);
  };

  const handleExportCsv = () => {
    // Leading BOM so Excel opens UTF-8 text (accents, emoji) correctly
    const blob = new Blob(['\uFEFF' + tasksToCsv(tasks)], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildTaskCsvFilename(todayStr);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${pluralize(tasks.length, 'task')} to CSV.`);
  };

  /**
   * Saves one imported task for a signed-in user. Rows matching an existing
   * task are sent as PATCH requests (field edits and lifecycle changes must be
   * separate requests); all other rows are created with a fresh id so a file
   * exported from another account never collides with its task ids.
   */
  const saveImportedTask = async (
    task: SampleTask,
    existing: SampleTask | undefined,
    uid: string,
    index: number
  ): Promise<SampleTask> => {
    if (!existing) {
      return createUserTask({ ...task, id: `task-${Date.now()}-${index}` }, uid);
    }

    let saved = await updateUserTask(
      task.id,
      {
        title: task.title,
        description: task.description ?? '',
        startDate: task.startDate ?? '',
        dueDate: task.dueDate,
        dueTime: task.dueTime ?? '',
        priority: task.priority,
        category: task.category,
      },
      uid
    );

    const lifecycleChanged =
      task.state !== existing.state ||
      (task.state === 'completed' && task.completedAt !== existing.completedAt) ||
      JSON.stringify(task.checkpoints ?? []) !== JSON.stringify(existing.checkpoints ?? []);
    if (lifecycleChanged) {
      saved = await updateUserTask(
        task.id,
        {
          state: task.state,
          completedAt: task.state === 'completed' ? task.completedAt : undefined,
          checkpoints: task.checkpoints ?? [],
        },
        uid
      );
    }
    return saved;
  };

  const handleImportCsv = async (file: File) => {
    if (file.size > MAX_CSV_IMPORT_BYTES) {
      showToast('Import failed: CSV file is larger than 2 MB.', 'error', 5000);
      return;
    }
    let text: string;
    try {
      text = await file.text();
    } catch {
      showToast('Import failed: the file could not be read.', 'error', 5000);
      return;
    }

    const { tasks: imported, errors } = parseTasksCsv(text, {
      categories: categoriesState.categories,
    });
    if (imported.length === 0) {
      const reason = errors[0] ? ` Row ${errors[0].row}: ${errors[0].message}` : '';
      showToast(`No tasks imported.${reason}`, 'error', 6000);
      return;
    }

    let savedTasks: SampleTask[] = imported;
    let failedSaves = 0;

    if (!isPreview) {
      if (!authUser?.uid) {
        showToast('Sign in again before importing tasks.', 'error');
        return;
      }
      const existingById = new Map(tasks.map((t) => [t.id, t]));
      savedTasks = [];
      setIsImportingCsv(true);
      try {
        // Sequential on purpose: keeps request volume predictable for large files
        for (const [index, task] of imported.entries()) {
          try {
            savedTasks.push(
              await saveImportedTask(task, existingById.get(task.id), authUser.uid, index)
            );
          } catch {
            failedSaves++;
          }
        }
      } finally {
        setIsImportingCsv(false);
      }
    }

    for (const item of savedTasks) recordActivity(item, tasks.some(t => t.id === item.id) ? 'Updated by import' : 'Imported');
    const result = mergeImportedTasks(tasks, savedTasks);
    setTasks((current) => mergeImportedTasks(current, savedTasks).tasks);

    let message =
      result.added + result.updated === 0
        ? 'No tasks imported.'
        : `Imported ${pluralize(result.added, 'new task')}` +
          (result.updated > 0 ? `, updated ${result.updated}` : '') +
          '.';
    if (failedSaves > 0) {
      message += ` ${pluralize(failedSaves, 'task')} could not be saved.`;
    }
    if (errors.length > 0) {
      message += ` Skipped ${pluralize(errors.length, 'invalid row')} (row ${errors[0].row}: ${errors[0].message})`;
    }
    const hasProblems = failedSaves > 0 || errors.length > 0;
    showToast(
      message,
      result.added + result.updated === 0 ? 'error' : 'success',
      hasProblems ? 7000 : 3500
    );
  };

  const commitToggleTask = (taskToToggle: SampleTask) => {
    const isNowCompleted = taskToToggle.state !== 'completed';
    const previousState = taskToToggle.state;
    const previousCompletedAt = taskToToggle.completedAt;
    const previousCheckpoints = taskToToggle.checkpoints || [];
    const nowIso = new Date().toISOString();
    const nextCheckpoints = [
      ...previousCheckpoints,
      {
        id: `cp-${Date.now()}`,
        timestamp: nowIso,
        note: isNowCompleted
          ? 'Task marked as completed.'
          : 'Task reopened in workspace.',
      },
    ];

    const updates: Partial<SampleTask> = {
      state: isNowCompleted ? 'completed' : 'active',
      completedAt: isNowCompleted ? nowIso : undefined,
      checkpoints: nextCheckpoints,
    };

    const updatedTask = { ...taskToToggle, ...updates };
    const applyUpdatedTask = (task: SampleTask) => {
      recordActivity(task, task.state === 'completed' ? 'Completed' : 'Reopened');
      setTasks((current) =>
        current.map((item) => (item.id === task.id ? task : item))
      );
      setSelectedTask((current) => (current?.id === task.id ? task : current));
    };

    const buildUndoAction = (uid?: string): WorkspaceToast['action'] | undefined => {
      if (!isNowCompleted) return undefined;
      return {
        label: 'Undo',
        ariaLabel: `Undo completion of ${taskToToggle.title}`,
        onClick: () => {
          const revertUpdates: Partial<SampleTask> = {
            state: previousState,
            completedAt: previousCompletedAt,
            checkpoints: previousCheckpoints,
          };
          if (isPreview) {
            applyUpdatedTask({ ...taskToToggle, ...revertUpdates });
            showToast(`Marked "${taskToToggle.title}" active again.`, 'success', 3000);
            return;
          }
          if (!uid) {
            showToast('Sign in again before undoing this completion.', 'error');
            return;
          }
          void updateUserTask(taskToToggle.id, revertUpdates, uid)
            .then((revertedTask) => {
              applyUpdatedTask(revertedTask);
              showToast(`Marked "${taskToToggle.title}" active again.`, 'success', 3000);
            })
            .catch((error: unknown) => {
              showToast(
                error instanceof Error ? error.message : 'Unable to undo completion.',
                'error'
              );
            });
        },
      };
    };

    if (isPreview) {
      applyUpdatedTask(updatedTask);
      showToast(
        isNowCompleted
          ? `Task "${taskToToggle.title}" marked as completed!`
          : `Task "${taskToToggle.title}" reopened.`,
        'success',
        isNowCompleted ? 6000 : 3000,
        buildUndoAction()
      );
      return;
    }

    if (!authUser?.uid) {
      showToast('Sign in again before updating this task.', 'error');
      return;
    }

    const activeUid = authUser.uid;
    void updateUserTask(taskToToggle.id, updates, activeUid)
      .then((savedTask) => {
        applyUpdatedTask(savedTask);
        showToast(
          isNowCompleted
            ? `Task "${taskToToggle.title}" marked as completed!`
            : `Task "${taskToToggle.title}" reopened.`,
          'success',
          isNowCompleted ? 6000 : 3000,
          buildUndoAction(activeUid)
        );
      })
      .catch((error: unknown) => {
        showToast(
          error instanceof Error ? error.message : 'Unable to update this task.',
          'error'
        );
      });
  };

  const handleToggleTask = (taskToToggle: SampleTask) => {
    if (taskToToggle.state !== 'completed') {
      setTaskToConfirmComplete(taskToToggle);
      return;
    }
    commitToggleTask(taskToToggle);
  };

  const handleUpdateTask = async (
    taskId: string,
    updates: Partial<SampleTask>
  ): Promise<SampleTask> => {
    if (isPreview) {
      const current = tasks.find(t => t.id === taskId);
      if (!current) throw new Error('Task unavailable');
      const edited = { ...current, ...updates };
      setTasks(previous => previous.map(t => t.id === taskId ? edited : t));
      setSelectedTask(previous => previous?.id === taskId ? edited : previous);
      recordActivity(edited, 'Edited');
      return edited;
    }
    if (!authUser?.uid) {
      throw new Error('Sign in before editing a personal task.');
    }

    const updatedTask = await updateUserTask(taskId, updates, authUser.uid);
    recordActivity(updatedTask, 'Edited');
    setTasks((current) =>
      current.map((task) => (task.id === taskId ? updatedTask : task))
    );
    setSelectedTask((current) =>
      current?.id === taskId ? updatedTask : current
    );
    return updatedTask;
  };

  const handleAddCheckpoint = async (
    task: SampleTask,
    note: string
  ): Promise<SampleTask> => {
    const trimmed = note.trim();
    if (!trimmed) return task;

    const newCheckpoint = {
      id: `cp-${Date.now()}`,
      timestamp: new Date().toISOString(),
      note: trimmed,
    };
    const nextCheckpoints = [...(task.checkpoints || []), newCheckpoint];

    if (isPreview) {
      const updatedTask: SampleTask = { ...task, checkpoints: nextCheckpoints };
      setTasks((current) =>
        current.map((item) => (item.id === task.id ? updatedTask : item))
      );
      setSelectedTask((current) => (current?.id === task.id ? updatedTask : current));
      recordActivity(task, 'Checkpoint added');
    showToast('Checkpoint note added.');
      return updatedTask;
    }

    if (!authUser?.uid) {
      throw new Error('Sign in before adding a checkpoint.');
    }

    const saved = await updateUserTask(
      task.id,
      { checkpoints: nextCheckpoints },
      authUser.uid
    );
    setTasks((current) =>
      current.map((item) => (item.id === task.id ? saved : item))
    );
    setSelectedTask((current) => (current?.id === task.id ? saved : current));
    recordActivity(task, 'Checkpoint added');
    showToast('Checkpoint note added.');
    return saved;
  };

  const handleDeleteTask = async (task: SampleTask): Promise<void> => {
    if (isPreview || !authUser?.uid) {
      throw new Error('Sign in before deleting a personal task.');
    }

    const deletion = await deleteUserTask(task.id, authUser.uid);
    recordActivity(task, 'Deleted');
    const pendingDeletion = {
      task,
      deletedAt: deletion.deletedAt,
      undoExpiresAt: deletion.undoExpiresAt,
      deletionToken: deletion.deletionToken,
    };
    pendingDeletionOverridesRef.current.set(task.id, pendingDeletion);
    setTasks((current) => current.filter((item) => item.id !== task.id));
    setSelectedTask((current) => (current?.id === task.id ? null : current));
    setIsDetailOpen(false);
    setPendingDeletions((current) => [
      pendingDeletion,
      ...current.filter((item) => item.task.id !== task.id),
    ]);
  };

  const handleRestoreDeletion = async (deletion: PendingTaskDeletion) => {
    if (!authUser?.uid) {
      showToast('Sign in again before restoring this task.', 'error');
      return;
    }

    setRestoringTaskIds((current) => new Set(current).add(deletion.task.id));
    try {
      const restoredTask = await restoreUserTask(
        deletion.task.id,
        deletion.deletionToken,
        authUser.uid
      );
      recordActivity(restoredTask, 'Restored');
      pendingDeletionOverridesRef.current.set(deletion.task.id, null);
      setTasks((current) =>
        [
          restoredTask,
          ...current.filter((task) => task.id !== restoredTask.id),
        ].sort(
          (left, right) =>
            new Date(right.createdAt).getTime() -
            new Date(left.createdAt).getTime()
        )
      );
      setPendingDeletions((current) =>
        current.filter((item) => item.task.id !== deletion.task.id)
      );
      showToast(`Task "${restoredTask.title}" restored.`);
    } catch (error) {
      if (
        error instanceof TaskStoreApiError &&
        (error.status === 410 || error.code === 'UNDO_EXPIRED')
      ) {
        pendingDeletionOverridesRef.current.set(deletion.task.id, null);
        setPendingDeletions((current) =>
          current.filter((item) => item.task.id !== deletion.task.id)
        );
        showToast('The undo window has expired.', 'error');
      } else if (error instanceof TaskStoreApiError && error.status === 404) {
        pendingDeletionOverridesRef.current.set(deletion.task.id, null);
        setPendingDeletions((current) =>
          current.filter((item) => item.task.id !== deletion.task.id)
        );
        showToast('This task is no longer available to restore.', 'error');
      } else {
        showToast(
          error instanceof Error ? error.message : 'Unable to restore this task.',
          'error'
        );
      }
    } finally {
      setRestoringTaskIds((current) => {
        const next = new Set(current);
        next.delete(deletion.task.id);
        return next;
      });
    }
  };

  const handleSignOut = () => {
    if (!isPreview) {
      void signOut();
    }
    navigate('/');
  };

  return (
    <div className="flex flex-col min-h-screen bg-[var(--canvas)] text-[var(--ink)] antialiased">
      {/* 1. Global Persistent Demo Preview Notice Bar - ONLY in Preview mode */}
      {isPreview && (
        <aside
          aria-label="Demo environment announcement"
          className="sticky top-0 z-50 h-[42px] bg-[var(--dark)] text-[#f7f8f2] px-4 sm:px-6 flex items-center justify-between gap-4 border-b border-white/10"
        >
          <div className="flex items-center gap-3 min-w-0">
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-[8px] bg-[var(--lime)] hover:bg-[var(--lime-hover)] text-[var(--lime-ink)] font-bold text-xs transition-all shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Landing Page</span>
            </Link>

            <p className="text-xs text-[#d6e0ca] truncate hidden sm:block">
              <span className="font-semibold text-white">Demo Preview</span> — Exploring ViDo with sample data.
            </p>
          </div>

          <span className="text-[11px] font-mono text-[#a9ba96] hidden md:block shrink-0">
            Sample workspace
          </span>
        </aside>
      )}

      {syncError && (
        <div
          role="alert"
          className="bg-red-50 border-b border-red-200 text-red-700 px-6 py-2.5 text-xs flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span className="truncate">{syncError}</span>
        </div>
      )}

      {/* Momentum Sidebar + Ivory Topbar Shell */}
      <div className="flex flex-1 min-h-0">
        <WorkspaceSidebar
          isPreview={isPreview}
          basePath={basePath}
          user={user}
          teams={teams}
          counts={{
            total: tasks.filter((t) => !t.isArchived).length,
            today: views.today.length,
            needsAttention: views.needsAttention.length,
            upcoming: views.upcoming.length,
            completed: views.completed.length,
            archived: views.archived.length,
          }}
          isMobileOpen={isMobileSidebarOpen}
          onCloseMobile={() => setIsMobileSidebarOpen(false)}
          onNewTaskClick={() => setIsCreateOpen(true)}
          onCreateTeamClick={() => setIsCreateTeamOpen(true)}
          onOpenSettings={() => setIsSettingsOpen(true)}
          onSignOut={handleSignOut}
        />

        <div className="flex flex-col flex-1 min-w-0 min-h-0">
          <WorkspaceTopBar
            activity={feeds[activityKey] ?? readActivity(activityKey)}
            reminders={[...views.needsAttention.map(task => ({ task, label: "Needs attention" })), ...views.today.map(task => ({ task, label: "Due today" }))]}
            onOpenReminder={handleTaskClick}
            onClearActivity={clearActivity}
            notificationStorageKey={notificationStorageKey}
            isPreview={isPreview}
            basePath={basePath}
            isSettings={showSettingsModal}
            user={user}
            authMode={authMode}
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            priorityFilter={priorityFilter}
            onPriorityFilterChange={setPriorityFilter}
            onOpenMobileMenu={() => setIsMobileSidebarOpen(true)}
            onNewTaskClick={() => setIsCreateOpen(true)}
            onCreateTeamClick={() => setIsCreateTeamOpen(true)}
            onOpenSettings={() => setIsSettingsOpen(true)}
            onSignOut={handleSignOut}
            teams={teams}
            counts={{
              total: tasks.filter((t) => t.state === 'active').length,
              today: views.today.length,
              needsAttention: views.needsAttention.length,
              upcoming: views.upcoming.length,
              completed: views.completed.length,
              archived: views.archived.length,
            }}
            onRespondInvitation={async (invitationId, accept) => {
              const repo = getTeamRepository();
              await repo.respondToInvitation(invitationId, accept, user);
              if (accept) {
                await loadTeams();
              }
            }}
          />

          <main className="flex-1 flex flex-col min-w-0 min-h-0">
            <Routes>
              <Route
                index
                element={
                  <HomeView
                    isPreview={isPreview}
                    basePath={basePath}
                    user={user}
                    tasks={filteredTasks}
                    categories={categoriesState.categories}
                    dashboard={dashboard}
                    now={isPreview ? PREVIEW_NOW : undefined}
                    initialTab="dashboard"
                    searchQuery={searchQuery}
                    priorityFilter={priorityFilter}
                    onClearGlobalFilters={() => {
                      setSearchQuery('');
                      setPriorityFilter('all');
                    }}
                    onTaskClick={handleTaskClick}
                    onToggleTask={handleToggleTask}
                    onCreateTask={handleCreateTask}
                    onAddCheckpoint={handleAddCheckpoint}
                    onUpdateTask={isLive ? handleUpdateTask : undefined}
                    onDeleteTask={isLive ? handleDeleteTask : undefined}
                    onNewTaskClick={() => setIsCreateOpen(true)}
                  />
                }
              />
              <Route
                path="dashboard"
                element={<Navigate to={basePath} replace />}
              />
              <Route
                path="tasks"
                element={
                  <HomeView
                    isPreview={isPreview}
                    basePath={basePath}
                    user={user}
                    tasks={filteredTasks}
                    categories={categoriesState.categories}
                    dashboard={dashboard}
                    now={isPreview ? PREVIEW_NOW : undefined}
                    initialTab="tasks"
                    initialStatus="all"
                    searchQuery={searchQuery}
                    priorityFilter={priorityFilter}
                    onClearGlobalFilters={() => {
                      setSearchQuery('');
                      setPriorityFilter('all');
                    }}
                    onTaskClick={handleTaskClick}
                    onToggleTask={handleToggleTask}
                    onCreateTask={handleCreateTask}
                    onAddCheckpoint={handleAddCheckpoint}
                    onUpdateTask={isLive ? handleUpdateTask : undefined}
                    onDeleteTask={isLive ? handleDeleteTask : undefined}
                    onNewTaskClick={() => setIsCreateOpen(true)}
                    onExportCsv={handleExportCsv}
                    onImportCsv={(file) => void handleImportCsv(file)}
                    isImportingCsv={isImportingCsv}
                  />
                }
              />
              <Route
                path="team/:teamId"
                element={
                  <TeamSpaceRouteWrapper
                    currentUser={user}
                    basePath={basePath}
                    teams={teams}
                    onSwitchTeam={(nextTeamId) => navigate(`${basePath}/team/${nextTeamId}`)}
                    onTeamDeleted={(deletedId, deletedName) => {
                      setTeams((prev) => prev.filter((t) => t.id !== deletedId));
                      showToast(`Team "${deletedName}" deleted.`, 'success', 3500);
                      navigate(basePath);
                    }}
                    onNotify={showToast}
                  />
                }
              />
              <Route
                path="today"
                element={
                  <ListView
                    title="Today's Work"
                    description={
                      isPreview
                        ? 'Tasks targeted for completion by end of day 17 November 2026.'
                        : 'Tasks targeted for completion by end of day today.'
                    }
                    tasks={filteredViews.today}
                    categories={categoriesState.categories}
                    onTaskClick={handleTaskClick}
                    onToggleTask={handleToggleTask}
                    onAddCheckpoint={handleAddCheckpoint}
                    onUpdateTask={isLive ? handleUpdateTask : undefined}
                    onDeleteTask={isLive ? handleDeleteTask : undefined}
                    onNewTaskClick={() => setIsCreateOpen(true)}
                    isPreview={isPreview}
                  />
                }
              />
              <Route
                path="upcoming"
                element={
                  <ListView
                    title="Upcoming Schedule"
                    description="Planned tasks due beyond today's horizon."
                    tasks={filteredViews.upcoming}
                    categories={categoriesState.categories}
                    onTaskClick={handleTaskClick}
                    onToggleTask={handleToggleTask}
                    onAddCheckpoint={handleAddCheckpoint}
                    onUpdateTask={isLive ? handleUpdateTask : undefined}
                    onDeleteTask={isLive ? handleDeleteTask : undefined}
                    onNewTaskClick={() => setIsCreateOpen(true)}
                    isPreview={isPreview}
                  />
                }
              />
              <Route
                path="needs-attention"
                element={
                  <ListView
                    title="Needs Attention"
                    description="Tasks past their target deadline or requiring urgent intervention."
                    tasks={filteredViews.needsAttention}
                    categories={categoriesState.categories}
                    onTaskClick={handleTaskClick}
                    onToggleTask={handleToggleTask}
                    onAddCheckpoint={handleAddCheckpoint}
                    onUpdateTask={isLive ? handleUpdateTask : undefined}
                    onDeleteTask={isLive ? handleDeleteTask : undefined}
                    onNewTaskClick={() => setIsCreateOpen(true)}
                    isPreview={isPreview}
                  />
                }
              />
              <Route
                path="completed"
                element={
                  <ListView
                    title="Completed Tasks"
                    description="Full historical record of delivered responsibilities."
                    tasks={filteredViews.completed}
                    categories={categoriesState.categories}
                    onTaskClick={handleTaskClick}
                    onToggleTask={handleToggleTask}
                    onAddCheckpoint={handleAddCheckpoint}
                    onUpdateTask={isLive ? handleUpdateTask : undefined}
                    onDeleteTask={isLive ? handleDeleteTask : undefined}
                    isPreview={isPreview}
                  />
                }
              />
              <Route
                path="archived"
                element={
                  <ListView
                    title="Archived Tasks"
                    description="Shelved tasks preserved with their complete checkpoint history."
                    tasks={filteredViews.archived}
                    categories={categoriesState.categories}
                    onTaskClick={handleTaskClick}
                    onToggleTask={handleToggleTask}
                    onAddCheckpoint={handleAddCheckpoint}
                    onUpdateTask={isLive ? handleUpdateTask : undefined}
                    onDeleteTask={isLive ? handleDeleteTask : undefined}
                    isPreview={isPreview}
                  />
                }
              />
              <Route
                path="calendar"
                element={
                  <CalendarView
                    tasks={tasks}
                    events={calendar.events}
                    onCreateEvent={(event) => {
                      void calendar.addEvent(event).catch(() => undefined);
                    }}
                    onDeleteEvent={(eventId) => {
                      void calendar.deleteEvent(eventId).catch(() => undefined);
                    }}
                    onCreateTask={handleCreateTask}
                    onTaskClick={handleTaskClick}
                    referenceDate={referenceDate}
                    mode={isLive ? 'live' : 'demo'}
                  />
                }
              />
              <Route
                path="analytics"
                element={
                  <AnalyticsView
                    tasks={tasks}
                    targets={planningTargets.targets}
                    onTargetsChange={(next) => {
                      void planningTargets.setTargets(next).catch(() => undefined);
                    }}
                    referenceDate={referenceDate}
                    mode={isLive ? 'live' : 'demo'}
                  />
                }
              />
              <Route
                path="settings"
                element={
                  <HomeView
                    isPreview={isPreview}
                    basePath={basePath}
                    user={user}
                    tasks={tasks}
                    categories={categoriesState.categories}
                    dashboard={dashboard}
                    initialTab="dashboard"
                    onTaskClick={handleTaskClick}
                    onToggleTask={handleToggleTask}
                    onNewTaskClick={() => setIsCreateOpen(true)}
                  />
                }
              />
              <Route
                path="converse"
                element={
                  <ConverseView
                    onEditTask={handleTaskClick}
                    dashboardTasks={filteredTasks}
                    tasks={tasks}
                    onCreateTask={async (task) => {
                      if (!isPreview && !authUser?.uid) throw new Error('Sign-in required');
                      const saved = isPreview ? task : await createUserTask(task, authUser!.uid);
                      recordActivity(saved, 'Created in Converse');
                      setTasks((previous) => [saved, ...previous]);
                    }}
                    isPreview={isPreview}
                  />
                }
              />
              <Route path="*" element={<Navigate to={basePath} replace />} />
            </Routes>
          </main>
        </div>
      </div>

      {/* Modals */}
      <SettingsModal
        isOpen={showSettingsModal}
        onClose={handleCloseSettings}
        isPreview={isPreview}
        user={user}
        categories={categoriesState.categories}
        onAddCategory={categoriesState.addCategory}
        onDeleteCategory={categoriesState.deleteCategory}
        onSignOut={handleSignOut}
      />

      <TaskDetailModal
        task={selectedTask}
        isOpen={isDetailOpen}
        onClose={() => {
          setIsDetailOpen(false);
          setSelectedTask(null);
        }}
        onToggleTask={handleToggleTask}
        onAddCheckpoint={handleAddCheckpoint}
        onUpdateTask={handleUpdateTask}
        onDeleteTask={isLive ? handleDeleteTask : undefined}
        categories={categoriesState.categories}
        isPreview={isPreview}
      />

      <TaskCreateModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onCreateTask={handleCreateTask}
        now={isPreview ? PREVIEW_NOW : undefined}
        categories={categoriesState.categories}
        onAddCategory={categoriesState.addCategory}
        existingTasks={tasks}
      />

      <CreateTeamModal
        isOpen={isCreateTeamOpen}
        onClose={() => setIsCreateTeamOpen(false)}
        currentUser={user}
        onTeamCreated={(newTeam) => {
          setTeams((prev) => [...prev, newTeam]);
          navigate(`${basePath}/team/${newTeam.id}`);
        }}
      />

      <CompleteTaskConfirmDialog
        task={taskToConfirmComplete}
        onCancel={() => setTaskToConfirmComplete(null)}
        onConfirm={(task) => {
          setTaskToConfirmComplete(null);
          commitToggleTask(task);
        }}
      />

      {(pendingDeletions.length > 0 || toastMessage) && (
        <div className="fixed bottom-6 right-6 z-50 flex max-h-[70vh] w-[min(24rem,calc(100vw-3rem))] flex-col gap-2 overflow-y-auto">
          {pendingDeletions.map((deletion) => (
            <div
              key={deletion.task.id}
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-3 rounded-xl border border-white/20 bg-[var(--dark)] px-4 py-3 text-white shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-200"
            >
              <p className="min-w-0 text-xs font-medium text-gray-100">
                “{deletion.task.title}” deleted
              </p>
              <button
                type="button"
                aria-label={`Undo deletion of ${deletion.task.title}`}
                disabled={restoringTaskIds.has(deletion.task.id)}
                onClick={() => void handleRestoreDeletion(deletion)}
                className="shrink-0 rounded-md px-2 py-1 text-xs font-bold text-white underline decoration-white/60 underline-offset-2 hover:text-[var(--accent-soft)] disabled:cursor-wait disabled:opacity-60"
              >
                {restoringTaskIds.has(deletion.task.id) ? 'Restoring…' : 'Undo'}
              </button>
            </div>
          ))}
          {toastMessage && (
            <div
              role={toastMessage.tone === 'error' ? 'alert' : 'status'}
              aria-live={toastMessage.tone === 'error' ? 'assertive' : 'polite'}
              className={`flex items-center gap-3 rounded-xl bg-[var(--dark)] px-4 py-3 text-white shadow-2xl animate-in fade-in slide-in-from-bottom-2 duration-200 ${
                toastMessage.tone === 'error'
                  ? 'border border-[var(--red)]/70'
                  : 'border border-white/20'
              }`}
            >
              <div
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                  toastMessage.tone === 'error'
                    ? 'bg-[var(--red)]/20 text-[var(--red-soft)]'
                    : 'bg-emerald-500/20 text-emerald-400'
                }`}
              >
                {toastMessage.tone === 'error' ? '!' : '✓'}
              </div>
              <p className="min-w-0 flex-1 text-xs font-medium text-gray-100">
                {toastMessage.message}
              </p>
              {toastMessage.action && (
                <button
                  type="button"
                  aria-label={toastMessage.action.ariaLabel}
                  onClick={toastMessage.action.onClick}
                  className="shrink-0 cursor-pointer rounded-md px-2 py-1 text-xs font-bold text-white underline decoration-white/60 underline-offset-2 hover:text-[var(--accent-soft)]"
                >
                  {toastMessage.action.label}
                </button>
              )}
              <button
                onClick={() => setToastMessage(null)}
                className="ml-1 cursor-pointer text-xs text-gray-400 hover:text-white"
                aria-label="Dismiss notification"
              >
                ✕
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
