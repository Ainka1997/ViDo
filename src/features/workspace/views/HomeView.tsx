import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  SampleTask,
  SAMPLE_TASKS,
  BENCHMARK_DATE_STR,
  BENCHMARK_DATE_TIME,
} from '../../../data/sampleTasks';
import { getHomeDashboardTasks, HomeDashboardTasks } from '../../../data/taskFilters';
import { DEFAULT_CATEGORIES, type UserCategory } from '../../../data/categories';
import { TaskInspectorPane } from '../TaskInspectorPane';
import { Button, Select } from '../../../components/ui';
import {
  Check,
  MessageSquare,
  Inbox,
  Plus,
  Sparkles,
  Tag,
  X,
  ArrowUpDown,
  Download,
  Upload,
} from 'lucide-react';
import type { GlobalPriorityFilter } from '../WorkspaceTopBar';
import {
  getDefaultDueTime,
  getTodayDateString,
  getCurrentTimeString,
} from '../../../utils/dateUtils';
import { useDailyGoalPlugin } from '../../../lib/pluginPreferences';

export interface HomeViewProps {
  isPreview?: boolean;
  now?: Date;
  basePath?: string;
  user?: {
    name: string;
    email?: string;
  };
  tasks?: SampleTask[];
  categories?: UserCategory[];
  dashboard?: HomeDashboardTasks;
  initialTab?: 'dashboard' | 'tasks';
  initialStatus?: 'today' | 'needsAttention' | 'upcoming' | 'completed' | 'all';
  searchQuery?: string;
  priorityFilter?: GlobalPriorityFilter;
  onClearGlobalFilters?: () => void;
  onTaskClick: (task: SampleTask) => void;
  onToggleTask?: (task: SampleTask) => void;
  onCreateTask?: (task: SampleTask) => void;
  onAddCheckpoint?: (task: SampleTask, note: string) => Promise<SampleTask> | SampleTask;
  onUpdateTask?: (taskId: string, updates: Partial<SampleTask>) => Promise<SampleTask>;
  onDeleteTask?: (task: SampleTask) => Promise<void>;
  onNewTaskClick?: () => void;
  /** Downloads all tasks as a CSV file. */
  onExportCsv?: () => void;
  /** Imports tasks from a user-selected CSV file. */
  onImportCsv?: (file: File) => void;
  /** Disables the import button while an import is being saved. */
  isImportingCsv?: boolean;
}

export type StatusFilter = 'all' | 'today' | 'needsAttention' | 'upcoming' | 'completed';
type SortMode = 'default' | 'alpha' | 'priority';

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

function getCategoryDotColor(category: string): string {
  const lower = category.toLowerCase();
  if (lower === 'work') return 'var(--cat-work)';
  if (lower === 'personal') return 'var(--cat-personal)';
  if (lower === 'learning') return 'var(--cat-learning)';
  if (lower === 'home' || lower === 'wellness') return 'var(--cat-wellness)';
  return 'var(--dot-olive)';
}

function buildWeekStrip(anchorStr: string): Array<{
  dateStr: string;
  dayLabel: string;
  dayNum: number;
}> {
  const [y, m, d] = anchorStr.split('-').map(Number);
  const anchor = new Date(y, m - 1, d);
  const dayOfWeek = anchor.getDay(); // 0=Sun..6=Sat
  const diffToMon = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const monday = new Date(y, m - 1, d + diffToMon);
  const labels = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
  return labels.map((dayLabel, i) => {
    const dt = new Date(monday);
    dt.setDate(monday.getDate() + i);
    const yyyy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    return {
      dateStr: `${yyyy}-${mm}-${dd}`,
      dayLabel,
      dayNum: dt.getDate(),
    };
  });
}

export const HomeView: React.FC<HomeViewProps> = ({
  isPreview = true,
  now: nowProp,
  tasks,
  categories = DEFAULT_CATEGORIES,
  dashboard: propDashboard,
  initialTab = 'dashboard',
  initialStatus,
  searchQuery = '',
  priorityFilter = 'all',
  onClearGlobalFilters,
  onToggleTask,
  onCreateTask,
  onAddCheckpoint,
  onUpdateTask,
  onDeleteTask,
  onNewTaskClick,
  onExportCsv,
  onImportCsv,
  isImportingCsv = false,
}) => {
  const now = nowProp ?? new Date();
  const realTodayStr = getTodayDateString(now);
  const currentTimeStr = getCurrentTimeString(now);
  const effectiveAnchorStr = isPreview ? BENCHMARK_DATE_STR : realTodayStr;
  const csvInputRef = useRef<HTMLInputElement>(null);

  const taskPool = tasks ?? SAMPLE_TASKS;
  const nonArchived = useMemo(
    () => taskPool.filter((t) => !t.isArchived),
    [taskPool]
  );

  const dashboard = useMemo(() => {
    if (propDashboard) return propDashboard;
    return getHomeDashboardTasks(
      taskPool,
      isPreview ? BENCHMARK_DATE_STR : realTodayStr,
      isPreview ? BENCHMARK_DATE_TIME : now.toISOString(),
      realTodayStr
    );
  }, [propDashboard, taskPool, isPreview, realTodayStr, now]);

  const [statusFilter, setStatusFilter] = useState<StatusFilter>(
    initialStatus ?? (initialTab === 'tasks' ? 'all' : 'today')
  );
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedDateStr, setSelectedDateStr] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<SortMode>('default');
  const [quickTitle, setQuickTitle] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [inspectorOpen, setInspectorOpen] = useState(false);

  useEffect(() => {
    setStatusFilter(initialStatus ?? (initialTab === 'tasks' ? 'all' : 'today'));
    setSelectedDateStr(null);
  }, [initialTab, initialStatus]);

  // Buckets & counts
  const isOverdue = (task: SampleTask) => {
    if (task.state !== 'active') return false;
    const ref = isPreview ? BENCHMARK_DATE_STR : realTodayStr;
    if (task.dueDate < ref && task.dueDate !== realTodayStr) return true;
    if (task.dueDate === realTodayStr && task.dueTime && task.dueTime < currentTimeStr) {
      return !isPreview;
    }
    return false;
  };

  const todayTasks = useMemo(
    () =>
      nonArchived.filter(
        (t) =>
          t.dueDate === effectiveAnchorStr ||
          t.dueDate === realTodayStr
      ),
    [nonArchived, effectiveAnchorStr, realTodayStr]
  );
  const todayActiveCount = todayTasks.filter((t) => t.state === 'active').length;
  const todayDoneCount = todayTasks.filter((t) => t.state === 'completed').length;
  const todayTotalCount = todayTasks.length;
  const completionPct =
    todayTotalCount > 0 ? Math.round((todayDoneCount / todayTotalCount) * 100) : 0;

  const dailyGoal = useDailyGoalPlugin();
  const totalCompleted = nonArchived.filter((t) => t.state === 'completed').length;
  const dailyGoalTarget = dailyGoal.target;
  const dailyGoalPct = Math.min(100, Math.round((todayDoneCount / dailyGoalTarget) * 100));

  const counts = useMemo(() => {
    const today = nonArchived.filter(
      (t) =>
        t.state === 'active' &&
        (t.dueDate === effectiveAnchorStr || t.dueDate === realTodayStr)
    ).length;
    const needsAttention = nonArchived.filter((t) => isOverdue(t)).length;
    const upcoming = nonArchived.filter(
      (t) =>
        t.state === 'active' &&
        t.dueDate > effectiveAnchorStr &&
        t.dueDate !== realTodayStr
    ).length;
    const completed = nonArchived.filter((t) => t.state === 'completed').length;
    return {
      all: nonArchived.length,
      today,
      needsAttention,
      upcoming,
      completed,
    };
  }, [nonArchived, effectiveAnchorStr, realTodayStr, currentTimeStr, isPreview]);

  const filteredTasks = useMemo(() => {
    let list = [...nonArchived];

    if (selectedDateStr) {
      list = list.filter((t) => t.dueDate === selectedDateStr);
    } else if (statusFilter === 'today') {
      list = list.filter(
        (t) =>
          t.state === 'active' &&
          (t.dueDate === effectiveAnchorStr || t.dueDate === realTodayStr)
      );
    } else if (statusFilter === 'needsAttention') {
      list = list.filter((t) => isOverdue(t));
    } else if (statusFilter === 'upcoming') {
      list = list.filter(
        (t) =>
          t.state === 'active' &&
          t.dueDate > effectiveAnchorStr &&
          t.dueDate !== realTodayStr
      );
    } else if (statusFilter === 'completed') {
      list = list.filter((t) => t.state === 'completed');
    }

    if (selectedCategory !== 'all') {
      const selectedCatObj = categories.find(
        (c) =>
          c.id.toLowerCase() === selectedCategory.toLowerCase() ||
          c.name.toLowerCase() === selectedCategory.toLowerCase()
      );
      list = list.filter((t) => {
        const taskCat = t.category.toLowerCase();
        if (selectedCatObj) {
          return (
            taskCat === selectedCatObj.id.toLowerCase() ||
            taskCat === selectedCatObj.name.toLowerCase()
          );
        }
        return taskCat === selectedCategory.toLowerCase();
      });
    }

    if (priorityFilter !== 'all') {
      list = list.filter((t) => (t.priority || 'none') === priorityFilter);
    }

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          (t.description || '').toLowerCase().includes(q) ||
          t.category.toLowerCase().includes(q)
      );
    }

    const priorityRank: Record<string, number> = { high: 0, medium: 1, low: 2, none: 3 };
    if (sortMode === 'alpha') {
      list.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortMode === 'priority') {
      list.sort(
        (a, b) =>
          (priorityRank[a.priority || 'none'] ?? 3) -
          (priorityRank[b.priority || 'none'] ?? 3)
      );
    }

    return list;
  }, [
    nonArchived,
    selectedDateStr,
    statusFilter,
    selectedCategory,
    categories,
    priorityFilter,
    searchQuery,
    sortMode,
    effectiveAnchorStr,
    realTodayStr,
    currentTimeStr,
    isPreview,
  ]);

  const selectedTask =
    nonArchived.find((t) => t.id === selectedTaskId) ?? null;

  // Quick-add
  const handleQuickAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title || !onCreateTask) return;

    const targetDate =
      selectedDateStr || (isPreview ? BENCHMARK_DATE_STR : realTodayStr);
    const newTask: SampleTask = {
      id: `task-quick-${Date.now()}`,
      title,
      dueDate: targetDate,
      dueTime: getDefaultDueTime(),
      priority: 'medium',
      category: selectedCategory !== 'all' ? selectedCategory : 'personal',
      state: 'active',
      createdAt: new Date().toISOString(),
      checkpoints: [
        {
          id: `cp-init-${Date.now()}`,
          timestamp: new Date().toISOString(),
          note: 'Task initialized in workspace.',
        },
      ],
    };
    onCreateTask(newTask);
    setQuickTitle('');
    setSelectedTaskId(newTask.id);
    setInspectorOpen(true);
  };

  const weekDays = useMemo(() => buildWeekStrip(effectiveAnchorStr), [effectiveAnchorStr]);
  const monthLabel = useMemo(() => {
    const [y, m, d] = effectiveAnchorStr.split('-').map(Number);
    return new Date(y, m - 1, d).toLocaleDateString('en-US', {
      month: 'short',
      year: 'numeric',
    });
  }, [effectiveAnchorStr]);

  const dateEyebrow = useMemo(() => {
    const [y, m, d] = effectiveAnchorStr.split('-').map(Number);
    return new Date(y, m - 1, d)
      .toLocaleDateString('en-US', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
      })
      .toUpperCase();
  }, [effectiveAnchorStr]);

  const heroHeadline =
    completionPct === 100 && todayTotalCount > 0
      ? 'All clear for today.'
      : todayDoneCount > 0
        ? 'You’re on a roll.'
        : 'Ready to begin.';

  const sectionHeading = selectedDateStr
    ? `Tasks for ${formatShortDate(selectedDateStr)}`
    : statusFilter === 'today'
      ? 'Today’s Tasks'
      : statusFilter === 'needsAttention'
        ? 'Needs Attention'
        : statusFilter === 'upcoming'
          ? 'Upcoming'
          : statusFilter === 'completed'
            ? 'Completed'
            : 'All Tasks';

  const statusTabs: Array<{ id: StatusFilter; label: string; count: number }> = [
    { id: 'all', label: 'All tasks', count: counts.all },
    { id: 'today', label: 'Today', count: counts.today },
    { id: 'needsAttention', label: 'Overdue', count: counts.needsAttention },
    { id: 'upcoming', label: 'Upcoming', count: counts.upcoming },
    { id: 'completed', label: 'Completed', count: counts.completed },
  ];

  const cycleSort = () => {
    setSortMode((prev) =>
      prev === 'default' ? 'alpha' : prev === 'alpha' ? 'priority' : 'default'
    );
  };

  const isTasksWorkbench = initialTab === 'tasks';

  const categoryFilterControl = (
    <div className="flex items-center gap-1.5">
      <div className="w-[185px]">
        <Select
          id="home-category-filter"
          ariaLabel="Filter by category"
          size="sm"
          value={selectedCategory}
          onChange={setSelectedCategory}
          leadingIcon={<Tag className="w-3.5 h-3.5" aria-hidden="true" />}
          searchable={categories.length > 5}
          searchPlaceholder="Search categories..."
          options={[
            {
              value: 'all',
              label: 'All categories',
              suffix: `${nonArchived.length}`,
            },
            ...categories.map((cat) => {
              const count = nonArchived.filter((t) => {
                const tc = t.category.toLowerCase();
                return tc === cat.id.toLowerCase() || tc === cat.name.toLowerCase();
              }).length;
              return {
                value: cat.id,
                label: cat.name,
                dotColor: cat.color || getCategoryDotColor(cat.name),
                suffix: `${count}`,
              };
            }),
          ]}
        />
      </div>
      {selectedCategory !== 'all' && (
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          aria-label="Clear category filter"
          title="Clear category filter"
          className="p-1.5 rounded-lg border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] transition-colors cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      )}
    </div>
  );

  const taskTabsBar = (
    <div
      role="tablist"
      aria-label="Filter tasks by status"
      className="inline-flex flex-wrap items-center gap-1 p-1 rounded-[12px] bg-[var(--pill-track)]"
    >
      {statusTabs.map((tab) => {
        const active = !selectedDateStr && statusFilter === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => {
              setSelectedDateStr(null);
              setStatusFilter(tab.id);
            }}
            className={`px-3 py-1.5 rounded-[9px] text-[13px] font-semibold transition-all cursor-pointer ${
              active
                ? 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] shadow-[0_2px_3px_rgba(0,0,0,0.04)]'
                : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] border border-transparent'
            }`}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );

  const sortButton = (
    <button
      type="button"
      onClick={cycleSort}
      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[9px] text-[13px] font-semibold bg-[var(--surface)] border border-[var(--line)] text-[var(--muted)] hover:border-[var(--line-strong)] hover:text-[var(--ink)] cursor-pointer"
    >
      <ArrowUpDown className="w-3.5 h-3.5" />
      <span>
        {sortMode === 'default'
          ? 'Sort'
          : sortMode === 'alpha'
            ? 'A–Z'
            : 'Priority'}
      </span>
    </button>
  );

  const getCategoryDisplayName = (raw: string) => {
    const match = categories.find(
      (c) =>
        c.id.toLowerCase() === raw.toLowerCase() ||
        c.name.toLowerCase() === raw.toLowerCase()
    );
    return match ? match.name : raw;
  };

  return (
    <div className="flex-1 bg-[var(--canvas)]">
      {isTasksWorkbench ? (
        /* ---------- ALL TASKS: Full-Width Backlog Workbench ---------- */
        <div className="max-w-[1360px] mx-auto px-5 sm:px-8 py-6 sm:py-7 space-y-5">
          {/* Compact Workbench Header */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] font-bold uppercase tracking-[1.2px] text-[var(--faint)]">
                Task Backlog
              </p>
              <h1 className="font-display font-extrabold text-[28px] sm:text-[32px] leading-[1.15] tracking-[-1px] text-[var(--ink)] mt-0.5">
                All your tasks
                <span className="text-[var(--dot-olive)]">.</span>
              </h1>
              <p className="text-[13.5px] text-[var(--muted)] mt-1 tabular-nums">
                {counts.all} total · {counts.today} due today · {counts.needsAttention} overdue · {counts.completed} completed
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {onImportCsv && (
                <>
                  <input
                    ref={csvInputRef}
                    type="file"
                    accept=".csv,text/csv"
                    className="hidden"
                    aria-label="Choose CSV file to import"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) onImportCsv(file);
                      // Reset so choosing the same file again re-triggers the import
                      e.target.value = '';
                    }}
                  />
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => csvInputRef.current?.click()}
                    disabled={isImportingCsv}
                    title="Import tasks from a CSV file"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    {isImportingCsv ? 'Importing…' : 'Import CSV'}
                  </Button>
                </>
              )}
              {onExportCsv && (
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={onExportCsv}
                  title="Download all tasks as a CSV file"
                >
                  <Download className="w-3.5 h-3.5" />
                  Export CSV
                </Button>
              )}
              {onNewTaskClick && (
                <button
                  type="button"
                  onClick={onNewTaskClick}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] text-[13.5px] font-bold bg-[var(--lime)] text-[var(--lime-ink)] hover:bg-[var(--lime-hover)] transition-colors cursor-pointer shrink-0"
                >
                  <Plus className="w-4 h-4 stroke-[2.5]" />
                  New Task
                </button>
              )}
            </div>
          </div>

          {/* Clickable KPI Bucket Strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {([
              { id: 'all' as StatusFilter, label: 'All Tasks', value: counts.all, tone: 'var(--ink)' },
              { id: 'today' as StatusFilter, label: 'Due Today', value: counts.today, tone: 'var(--accent)' },
              { id: 'needsAttention' as StatusFilter, label: 'Overdue', value: counts.needsAttention, tone: 'var(--red)' },
              { id: 'completed' as StatusFilter, label: 'Completed', value: counts.completed, tone: 'var(--green)' },
            ]).map((stat) => {
              const active = !selectedDateStr && statusFilter === stat.id;
              return (
                <button
                  key={stat.id}
                  type="button"
                  onClick={() => {
                    setSelectedDateStr(null);
                    setStatusFilter(stat.id);
                  }}
                  className={`text-left px-4 py-3 rounded-[14px] bg-[var(--surface)] border transition-all cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]/20'
                      : 'border-[var(--line)] hover:border-[var(--line-strong)]'
                  }`}
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--faint)]">
                    {stat.label}
                  </p>
                  <p
                    className="font-display font-extrabold text-[24px] leading-tight tabular-nums mt-1"
                    style={{ color: stat.tone }}
                  >
                    {stat.value}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Full-Width Structured Task Table Card */}
          <section className="rounded-[19px] bg-[var(--surface)] border border-[var(--line)] overflow-hidden">
            {/* Toolbar Header */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-[var(--line)] bg-[var(--rail)]/45 flex flex-wrap items-center justify-between gap-3">
              {taskTabsBar}
              <div className="flex flex-wrap items-center gap-2">
                {categoryFilterControl}
                {(searchQuery || priorityFilter !== 'all') && onClearGlobalFilters && (
                  <button
                    type="button"
                    onClick={onClearGlobalFilters}
                    className="px-2.5 py-1.5 rounded-[9px] text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent-ink)] hover:brightness-95 cursor-pointer"
                  >
                    Clear filters
                  </button>
                )}
                {sortButton}
              </div>
            </div>

            {/* Table Column Header (desktop) */}
            <div className="hidden md:grid md:grid-cols-[minmax(0,1fr)_140px_135px_96px_68px] items-center gap-3 px-5 py-2.5 border-b border-[var(--line)] bg-[var(--canvas)]/60 text-[11px] font-bold uppercase tracking-wider text-[var(--faint)]">
              <span>Task</span>
              <span>Category</span>
              <span>Due</span>
              <span>Priority</span>
              <span className="text-right">Log</span>
            </div>

            {/* Table Rows */}
            {filteredTasks.length === 0 ? (
              <div className="py-14 px-6 text-center space-y-2">
                <Inbox className="w-8 h-8 mx-auto text-[var(--faint)]" />
                <p className="text-sm font-semibold text-[var(--ink)]">
                  No tasks match these filters.
                </p>
                <p className="text-xs text-[var(--muted)]">
                  Switch buckets, clear filters, or add a new task below.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--line)]">
                {filteredTasks.map((task) => {
                  const isCompleted = task.state === 'completed';
                  const overdue = isOverdue(task);
                  const isSelected = inspectorOpen && selectedTask?.id === task.id;
                  const logCount = task.checkpoints?.length ?? 0;
                  return (
                    <div
                      key={task.id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Select task: ${task.title}`}
                      onClick={() => {
                        setSelectedTaskId(task.id);
                        setInspectorOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedTaskId(task.id);
                          setInspectorOpen(true);
                        }
                      }}
                      className={`group grid grid-cols-1 md:grid-cols-[minmax(0,1fr)_140px_135px_96px_68px] items-center gap-2 md:gap-3 px-4 sm:px-5 py-3 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-[var(--accent-soft)]/50'
                          : 'hover:bg-[var(--surface-hover)]'
                      }`}
                    >
                      {/* Task Title + Checkbox */}
                      <div className="flex items-center gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleTask?.(task);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                          aria-label={
                            isCompleted
                              ? `Mark "${task.title}" as active`
                              : `Mark "${task.title}" as completed`
                          }
                          aria-pressed={isCompleted}
                          className={`w-[21px] h-[21px] rounded-[6px] shrink-0 flex items-center justify-center transition-all cursor-pointer ${
                            isCompleted
                              ? 'bg-[var(--done-fill)] text-[var(--lime-ink)]'
                              : 'border-[1.6px] border-[var(--line-strong)] hover:border-[var(--ring-fill)] hover:bg-[var(--ring-center)]'
                          }`}
                        >
                          {isCompleted && <Check className="w-3 h-3 stroke-[3]" />}
                        </button>
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-[14px] font-semibold leading-snug truncate ${
                              isCompleted
                                ? 'line-through text-[var(--faint)]'
                                : 'text-[var(--ink)]'
                            }`}
                          >
                            {task.title}
                          </div>
                          {task.description && (
                            <p className="text-[12px] text-[var(--faint)] truncate hidden md:block">
                              {task.description}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Category */}
                      <div className="flex items-center gap-1.5 text-[12.5px] text-[var(--muted)] pl-[33px] md:pl-0 capitalize truncate">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: getCategoryDotColor(task.category) }}
                          aria-hidden="true"
                        />
                        <span className="truncate">{getCategoryDisplayName(task.category)}</span>
                      </div>

                      {/* Due Date */}
                      <div
                        className={`text-[12.5px] tabular-nums pl-[33px] md:pl-0 ${
                          overdue && !isCompleted
                            ? 'text-[var(--red)] font-semibold'
                            : 'text-[var(--muted)]'
                        }`}
                      >
                        {formatShortDate(task.dueDate)}
                        {task.dueTime ? ` · ${task.dueTime}` : ''}
                      </div>

                      {/* Priority */}
                      <div className="pl-[33px] md:pl-0">
                        {task.priority === 'high' ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-[6px] bg-[var(--amber-soft)] text-[var(--amber)]">
                            High
                          </span>
                        ) : task.priority === 'medium' ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-[6px] bg-[var(--accent-soft)] text-[var(--accent-ink)]">
                            Medium
                          </span>
                        ) : task.priority === 'low' ? (
                          <span className="text-[11px] font-bold px-2 py-0.5 rounded-[6px] bg-[var(--green-soft)] text-[var(--green)]">
                            Low
                          </span>
                        ) : (
                          <span className="text-xs text-[var(--faint)]">—</span>
                        )}
                      </div>

                      {/* Log Count */}
                      <div className="hidden md:flex items-center justify-end gap-1 text-[12px] text-[var(--faint)] tabular-nums">
                        <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{logCount}</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick-Add Footer */}
            {onCreateTask && statusFilter !== 'completed' && (
              <form
                onSubmit={handleQuickAdd}
                className="flex items-center gap-2.5 px-4 sm:px-5 py-3 border-t border-[var(--line)] bg-[var(--canvas)]/45"
              >
                <Plus className="w-4 h-4 text-[var(--faint)] shrink-0" />
                <input
                  type="text"
                  value={quickTitle}
                  onChange={(e) => setQuickTitle(e.target.value)}
                  placeholder="Quick add a task to your backlog..."
                  aria-label="Quick add task"
                  className="flex-1 min-w-0 bg-transparent text-[13.5px] text-[var(--ink)] placeholder-[var(--faint)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!quickTitle.trim()}
                  className="px-3 py-1 rounded-[8px] text-[12.5px] font-bold bg-[var(--lime)] text-[var(--lime-ink)] hover:bg-[var(--lime-hover)] disabled:opacity-40 cursor-pointer transition-colors"
                >
                  Add
                </button>
              </form>
            )}
          </section>
        </div>
      ) : (
        /* ---------- DASHBOARD: Daily Focus Overview ---------- */
        <div className="max-w-[1280px] mx-auto px-5 sm:px-9 py-7 sm:py-9">
          {/* Greeting Row (Momentum .greeting) */}
          <div className="flex items-start justify-between gap-6 mb-7">
            <div className="min-w-0">
              <p className="text-[12px] sm:text-[13px] font-bold uppercase tracking-[1px] text-[var(--muted)]">
                {dateEyebrow}
              </p>
              <h1 className="font-display font-extrabold text-[clamp(30px,3.5vw,42px)] leading-[1.12] tracking-[-1.8px] text-[var(--ink)] mt-1">
                Make today count
                <span className="text-[var(--dot-olive)]">.</span>
              </h1>
              <p className="text-[14.5px] text-[var(--muted)] mt-1.5">
                {todayActiveCount > 0
                  ? `${todayActiveCount} active ${todayActiveCount === 1 ? 'task' : 'tasks'} queued for today · ${dashboard.needsAttention.totalCount} needing attention.`
                  : 'A clean slate — plan what matters most today.'}
              </p>
            </div>
            <span
              aria-hidden="true"
              className="hidden sm:inline-block text-[46px] leading-none text-[var(--star-tint)] select-none shrink-0 mt-1"
            >
              ✳
            </span>
          </div>

          {/* 2-Column Momentum Grid: Primary Column + 290px Right Rail */}
          <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_290px] gap-6 items-start">
            {/* LEFT PRIMARY COLUMN */}
            <div className="min-w-0 space-y-7">
              {/* Hero Daily Progress Card */}
              {!selectedDateStr && (
                <section
                  aria-label="Daily progress summary"
                  className="relative overflow-hidden rounded-[19px] bg-[var(--hero)] px-7 py-6 sm:px-8 sm:py-7 flex flex-col sm:flex-row sm:items-center justify-between gap-6"
                >
                  <div className="space-y-3 max-w-md relative z-10">
                    <div className="inline-flex items-center gap-2 text-[11px] font-extrabold uppercase tracking-[1.5px] text-[var(--hero-body)]">
                      <span className="w-2 h-2 rounded-full bg-[var(--dot-olive)]" aria-hidden="true" />
                      Daily Progress
                    </div>
                    <div>
                      <h2 className="font-display font-bold text-[26px] sm:text-[28px] leading-[1.12] tracking-[-1px] text-[var(--hero-ink)]">
                        {heroHeadline}
                      </h2>
                      <p className="text-[14px] text-[var(--hero-body)] mt-1.5">
                        Steady focus beats rushing. Log checkpoints as you move.
                      </p>
                    </div>
                    <div className="pt-1 space-y-1.5">
                      <div className="flex items-center justify-between text-[12px] font-semibold text-[var(--hero-ink)] tabular-nums">
                        <span>
                          {todayDoneCount} of {todayTotalCount} tasks complete
                        </span>
                        <span>{completionPct}%</span>
                      </div>
                      <div className="w-full h-2 rounded-[8px] bg-[var(--ring-track)] overflow-hidden">
                        <div
                          className="h-full rounded-[8px] bg-[var(--accent)] transition-[width] duration-500 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
                          style={{ width: `${completionPct}%` }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Conic-Gradient Progress Ring with Orbit Rings */}
                  <div className="relative flex items-center justify-center shrink-0 self-center sm:self-auto w-[170px] h-[170px]">
                    <span
                      className="w-[166px] h-[166px] rounded-full border border-[var(--ring-orbit)] absolute pointer-events-none"
                      aria-hidden="true"
                    />
                    <span
                      className="w-[196px] h-[196px] rounded-full border border-[var(--ring-orbit)]/55 absolute pointer-events-none hidden sm:block"
                      aria-hidden="true"
                    />
                    <span
                      className="text-[var(--dot-olive)] text-sm absolute top-1 right-4 pointer-events-none"
                      aria-hidden="true"
                    >
                      ✦
                    </span>
                    <span
                      className="text-[var(--accent)] text-xs absolute bottom-2 left-3 pointer-events-none"
                      aria-hidden="true"
                    >
                      ✧
                    </span>
                    <div
                      className="w-[128px] h-[128px] rounded-full flex items-center justify-center shadow-[0_8px_18px_rgba(86,127,35,0.125)]"
                      style={{
                        background: `conic-gradient(var(--ring-fill) ${completionPct}%, var(--ring-track) 0)`,
                      }}
                    >
                      <div className="w-[104px] h-[104px] rounded-full bg-[var(--ring-center)] flex flex-col items-center justify-center">
                        <strong className="font-display font-bold text-[30px] leading-none tracking-[-1.2px] text-[var(--hero-ink)] tabular-nums">
                          {completionPct}%
                        </strong>
                        <small className="text-[11px] font-semibold text-[var(--hero-body)] mt-1">
                          done today
                        </small>
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* Tasks Section */}
              <section className="space-y-4">
                {/* Section Heading + Sort */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <h2 className="font-display font-bold text-[22px] tracking-[-0.6px] text-[var(--ink)]">
                      {sectionHeading}
                    </h2>
                    <span className="text-[12px] font-bold tabular-nums px-2 py-0.5 rounded-[7px] bg-[var(--badge-muted)] text-[var(--muted)]">
                      {filteredTasks.length}
                    </span>
                    {selectedDateStr && (
                      <button
                        type="button"
                        onClick={() => setSelectedDateStr(null)}
                        className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Clear date
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {(searchQuery || priorityFilter !== 'all') && onClearGlobalFilters && (
                      <button
                        type="button"
                        onClick={onClearGlobalFilters}
                        className="px-2.5 py-1.5 rounded-[9px] text-xs font-semibold bg-[var(--accent-soft)] text-[var(--accent-ink)] hover:brightness-95 cursor-pointer"
                      >
                        Clear filters
                      </button>
                    )}
                    {sortButton}
                  </div>
                </div>

                {/* Filter Tabs + Category Dropdown */}
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {taskTabsBar}
                  {categoryFilterControl}
                </div>

              {/* Momentum Task Rows */}
              {filteredTasks.length === 0 ? (
                <div className="py-12 px-6 text-center rounded-[13px] border border-dashed border-[var(--line-strong)] bg-[var(--surface)]/60 space-y-2">
                  <Inbox className="w-8 h-8 mx-auto text-[var(--faint)]" />
                  <p className="text-sm font-semibold text-[var(--ink)]">
                    No tasks here yet.
                  </p>
                  <p className="text-xs text-[var(--muted)]">
                    Add a quick task below or switch filters to see more.
                  </p>
                  {onNewTaskClick && (
                    <button
                      type="button"
                      onClick={onNewTaskClick}
                      className="text-xs font-bold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      + Create a task
                    </button>
                  )}
                </div>
              ) : (
                <div className="space-y-[9px]">
                  {filteredTasks.map((task) => {
                    const isCompleted = task.state === 'completed';
                    const overdue = isOverdue(task);
                    const isSelected = inspectorOpen && selectedTask?.id === task.id;
                    return (
                      <div
                        key={task.id}
                        role="button"
                        tabIndex={0}
                        aria-label={`Select task: ${task.title}`}
                        onClick={() => {
                          setSelectedTaskId(task.id);
                          setInspectorOpen(true);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            setSelectedTaskId(task.id);
                            setInspectorOpen(true);
                          }
                        }}
                        className={`group flex items-center gap-3.5 min-h-[72px] px-4 py-3 rounded-[13px] bg-[var(--surface)] border transition-all duration-150 cursor-pointer hover:shadow-[0_4px_14px_rgba(43,64,30,0.03)] ${
                          isSelected
                            ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/25'
                            : 'border-[var(--line)] hover:border-[var(--ring-orbit)]'
                        }`}
                      >
                        {/* Rounded-Square Checkbox (Momentum .check) */}
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleTask?.(task);
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                          aria-label={
                            isCompleted
                              ? `Mark "${task.title}" as active`
                              : `Mark "${task.title}" as completed`
                          }
                          aria-pressed={isCompleted}
                          className={`w-[25px] h-[25px] rounded-[8px] shrink-0 flex items-center justify-center transition-all cursor-pointer ${
                            isCompleted
                              ? 'bg-[var(--done-fill)] text-[var(--lime-ink)] animate-momentum-pop'
                              : 'border-[1.7px] border-[var(--line-strong)] hover:border-[var(--ring-fill)] hover:bg-[var(--ring-center)]'
                          }`}
                        >
                          {isCompleted && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                        </button>

                        {/* Task Title + Meta */}
                        <div className="min-w-0 flex-1">
                          <div
                            className={`text-[15px] font-bold leading-snug truncate ${
                              isCompleted
                                ? 'line-through text-[var(--faint)]'
                                : 'text-[var(--ink)]'
                            }`}
                          >
                            {task.title}
                          </div>
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[var(--faint)] mt-1 tabular-nums">
                            <span className="inline-flex items-center gap-1.5 capitalize">
                              <span
                                className="w-[7px] h-[7px] rounded-full shrink-0"
                                style={{ backgroundColor: getCategoryDotColor(task.category) }}
                                aria-hidden="true"
                              />
                              {task.category}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span className={overdue ? 'text-[var(--red)] font-semibold' : ''}>
                              {formatShortDate(task.dueDate)}
                              {task.dueTime ? ` · ${task.dueTime}` : ''}
                            </span>
                            {task.checkpoints && task.checkpoints.length > 0 && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="inline-flex items-center gap-1">
                                  <MessageSquare className="w-3 h-3" />
                                  {task.checkpoints.length}
                                </span>
                              </>
                            )}
                          </div>
                        </div>

                        {/* Priority Pill (Momentum High/Low) */}
                        <div className="flex items-center gap-2 shrink-0">
                          {task.priority === 'high' && !isCompleted && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-[6px] bg-[var(--amber-soft)] text-[var(--amber)]">
                              High
                            </span>
                          )}
                          {task.priority === 'low' && !isCompleted && (
                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-[6px] bg-[var(--green-soft)] text-[var(--green)]">
                              Low
                            </span>
                          )}
                          <span
                            className="text-[var(--faint)] group-hover:text-[var(--ink)] px-1 text-base leading-none"
                            aria-hidden="true"
                          >
                            ···
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Dashed Inline Quick-Add Row (Momentum .quick-add) */}
              {onCreateTask && statusFilter !== 'completed' && (
                <form
                  onSubmit={handleQuickAdd}
                  className="flex items-center gap-2.5 px-4 py-2.5 rounded-[12px] border-[1.5px] border-dashed border-[var(--line-strong)] focus-within:border-[var(--accent)] bg-transparent transition-colors mt-3"
                >
                  <Plus className="w-4 h-4 text-[var(--faint)] shrink-0" />
                  <input
                    type="text"
                    value={quickTitle}
                    onChange={(e) => setQuickTitle(e.target.value)}
                    placeholder="Add a quick task for today..."
                    aria-label="Quick add task"
                    className="flex-1 min-w-0 bg-transparent text-[14px] text-[var(--ink)] placeholder-[var(--faint)] focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!quickTitle.trim()}
                    className="px-3 py-1 rounded-[8px] text-[13px] font-bold bg-[var(--lime)] text-[var(--lime-ink)] hover:bg-[var(--lime-hover)] disabled:opacity-40 cursor-pointer transition-colors"
                  >
                    Add
                  </button>
                </form>
              )}
            </section>
          </div>

          {/* RIGHT RAIL (290px Momentum Panels) */}
          <aside className="space-y-[18px] w-full xl:sticky xl:top-[96px]">
            {/* 1. This Week Mini Calendar */}
            <div className="rounded-[19px] bg-[var(--surface)] border border-[var(--line)] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-[16px] tracking-[-0.25px] text-[var(--ink)]">
                  This week
                </h3>
                <span className="text-[12px] font-medium text-[var(--muted)]">
                  {monthLabel}
                </span>
              </div>

              <div className="grid grid-cols-7 gap-1 text-center">
                {weekDays.map((wd) => {
                  const isToday = wd.dateStr === effectiveAnchorStr;
                  const isActive =
                    selectedDateStr === wd.dateStr ||
                    (!selectedDateStr && isToday);
                  const hasTasks = nonArchived.some(
                    (t) => t.state === 'active' && t.dueDate === wd.dateStr
                  );
                  return (
                    <button
                      key={wd.dateStr}
                      type="button"
                      onClick={() =>
                        setSelectedDateStr((prev) =>
                          prev === wd.dateStr ? null : wd.dateStr
                        )
                      }
                      className={`flex flex-col items-center py-2 rounded-[9px] transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-[var(--lime)] text-[var(--lime-ink)]'
                          : isToday
                            ? 'text-[var(--ink)] shadow-[inset_0_0_0_1px_var(--cal-ring)] hover:bg-[var(--cal-hover)]'
                            : 'text-[var(--faint)] hover:bg-[var(--cal-hover)]'
                      }`}
                    >
                      <span className="text-[11px] font-semibold">{wd.dayLabel}</span>
                      <strong
                        className={`text-[13px] tabular-nums mt-0.5 ${
                          isActive ? 'text-[var(--lime-ink)]' : 'text-[var(--ink)]'
                        }`}
                      >
                        {wd.dayNum}
                      </strong>
                      <span
                        className={`w-1 h-1 rounded-full mt-1 ${
                          hasTasks
                            ? isActive
                              ? 'bg-[var(--lime-ink)]'
                              : 'bg-[var(--dot-olive)]'
                            : 'bg-transparent'
                        }`}
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>

              <div className="pt-3 border-t border-[var(--line)] flex items-center justify-between text-[11px]">
                <span className="text-[var(--muted)] tabular-nums">
                  {counts.today} active today
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDateStr(null);
                    setStatusFilter('today');
                  }}
                  className="font-bold text-[var(--accent)] hover:underline cursor-pointer"
                >
                  Today
                </button>
              </div>
            </div>

            {/* 2. Your Momentum Panel */}
            <div className="rounded-[19px] bg-[var(--surface)] border border-[var(--line)] p-5 space-y-4">
              <div>
                <h3 className="font-display font-bold text-[16px] tracking-[-0.25px] text-[var(--ink)]">
                  Your momentum
                </h3>
                <p className="text-[12px] text-[var(--muted)] mt-0.5">
                  Completed across your workspace
                </p>
              </div>

              <div className="flex items-baseline gap-2">
                <strong className="font-display font-extrabold text-[44px] leading-none tracking-[-2px] text-[var(--accent-ink)] tabular-nums">
                  {totalCompleted}
                </strong>
                <span className="text-xs font-semibold text-[var(--muted)]">
                  tasks finished
                </span>
              </div>

              {dailyGoal.enabled && (
                <div className="pt-3.5 border-t border-[var(--line)] space-y-2.5">
                  <div className="flex items-center gap-3">
                    <span className="w-[35px] h-[35px] rounded-[10px] bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                      <Check className="w-4 h-4 stroke-[2.5]" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[13px] font-bold text-[var(--ink)] tabular-nums">
                          {todayDoneCount} / {dailyGoalTarget}
                        </span>
                        <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-[5px] bg-[var(--accent-soft)] text-[var(--accent)]">
                          {dailyGoalPct >= 100 ? 'Goal met' : 'In progress'}
                        </span>
                      </div>
                      <p className="text-[11px] text-[var(--muted)]">Daily goal</p>
                    </div>
                  </div>
                  <div className="w-full h-1.5 rounded-[8px] bg-[var(--pill-track)] overflow-hidden">
                    <div
                      className="h-full rounded-[8px] bg-[var(--goal-fill)] transition-[width] duration-500"
                      style={{ width: `${dailyGoalPct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {/* 3. Soft Lavender Focus Tip Card (Momentum .focus) */}
            <div className="rounded-[19px] bg-[var(--lavender)] border border-[var(--lavender-line)] p-5 flex items-start gap-3">
              <span className="w-8 h-8 rounded-[9px] bg-[var(--lavender-icon)] text-[var(--lavender-ink)] flex items-center justify-center shrink-0">
                <Sparkles className="w-4 h-4" />
              </span>
              <div className="min-w-0">
                <h3 className="font-display font-bold text-[15px] text-[var(--lavender-ink)] leading-snug">
                  One thing at a time.
                </h3>
                <p className="text-[12px] text-[var(--lavender-body)] leading-relaxed mt-1">
                  Pick your top priority, leave a short checkpoint note, and protect your calm focus.
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
      )}

      {/* Right Slide-Over Task Inspector Drawer (keeps main canvas clean & Momentum-pure!) */}
      {inspectorOpen && selectedTask && (
        <div
          className="fixed inset-0 z-40 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Inspect task: ${selectedTask.title}`}
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[2px]"
            onClick={() => setInspectorOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 w-full max-w-[460px] h-full bg-[var(--surface)] border-l border-[var(--line)] shadow-[0_20px_80px_rgba(0,0,0,0.18)] flex flex-col">
            <div className="flex items-center justify-between px-5 py-2.5 border-b border-[var(--line)] bg-[var(--canvas)]/60">
              <span className="text-xs font-bold uppercase tracking-wider text-[var(--muted)]">
                Task Details
              </span>
              <button
                type="button"
                onClick={() => setInspectorOpen(false)}
                aria-label="Close inspector"
                className="p-1.5 rounded-[8px] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface)] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 min-h-0 overflow-hidden">
              <TaskInspectorPane
                task={selectedTask}
                categories={categories}
                isPreview={isPreview}
                onToggleTask={onToggleTask}
                onAddCheckpoint={onAddCheckpoint}
                onUpdateTask={onUpdateTask}
                onDeleteTask={
                  onDeleteTask
                    ? async (t) => {
                        await onDeleteTask(t);
                        setInspectorOpen(false);
                        setSelectedTaskId(null);
                      }
                    : undefined
                }
                onBack={() => setInspectorOpen(false)}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
