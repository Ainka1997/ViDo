import React, { useMemo, useState } from 'react';
import { SampleTask } from '../../../data/sampleTasks';
import { DEFAULT_CATEGORIES, type UserCategory } from '../../../data/categories';
import { TaskInspectorPane } from '../TaskInspectorPane';
import { Badge, Button, Select } from '../../../components/ui';
import { AlertCircle, CheckCircle2, Clock, Inbox, MessageSquare, Plus, Tag, X } from 'lucide-react';
import { getTodayDateString, getCurrentTimeString } from '../../../utils/dateUtils';

export interface ListViewProps {
  title: string;
  description: string;
  tasks: SampleTask[];
  onTaskClick: (task: SampleTask) => void;
  onToggleTask?: (task: SampleTask) => void;
  onAddCheckpoint?: (task: SampleTask, note: string) => Promise<SampleTask> | SampleTask;
  onUpdateTask?: (taskId: string, updates: Partial<SampleTask>) => Promise<SampleTask>;
  onDeleteTask?: (task: SampleTask) => Promise<void>;
  onNewTaskClick?: () => void;
  categories?: UserCategory[];
  isPreview?: boolean;
}

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  return new Date(parts[0], parts[1] - 1, parts[2]).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
  });
}

export const ListView: React.FC<ListViewProps> = ({
  title,
  description,
  tasks,
  onToggleTask,
  onAddCheckpoint,
  onUpdateTask,
  onDeleteTask,
  onNewTaskClick,
  categories: userCategories = DEFAULT_CATEGORIES,
  isPreview = true,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [showMobileInspector, setShowMobileInspector] = useState(false);

  const filteredTasks = useMemo(
    () =>
      selectedCategory === 'all'
        ? tasks
        : tasks.filter((t) => t.category === selectedCategory),
    [selectedCategory, tasks]
  );

  const activeTask = useMemo(() => {
    if (selectedTaskId) {
      const match = filteredTasks.find((t) => t.id === selectedTaskId);
      if (match) return match;
    }
    return filteredTasks[0] ?? null;
  }, [selectedTaskId, filteredTasks]);

  const categories = [
    { id: 'all', label: 'All categories', count: tasks.length, color: undefined },
    ...userCategories.map((c) => ({
      id: c.id,
      label: c.name,
      count: tasks.filter((t) => t.category === c.id).length,
      color:
        c.color ||
        (c.id === 'work'
          ? 'var(--cat-work)'
          : c.id === 'personal'
            ? 'var(--cat-personal)'
            : c.id === 'learning'
              ? 'var(--cat-learning)'
              : c.id === 'wellness'
                ? 'var(--cat-wellness)'
                : 'var(--accent)'),
    })),
  ];

  const todayStr = getTodayDateString();
  const currentTimeStr = getCurrentTimeString();

  return (
    <div
      className={`grid grid-cols-1 lg:grid-cols-12 lg:overflow-hidden ${
        isPreview ? 'lg:h-[calc(100vh-114px)]' : 'lg:h-[calc(100vh-72px)]'
      }`}
    >
      {/* Left Master Pane */}
      <div
        className={`lg:col-span-5 border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--canvas)] flex flex-col min-h-0 ${
          showMobileInspector ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-[var(--line)] bg-[var(--surface)]/70 space-y-3 shrink-0">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-lg font-bold tracking-[-0.02em] text-[var(--ink)]">{title}</h1>
              <p className="text-xs text-[var(--muted)] mt-0.5">{description}</p>
            </div>
            {onNewTaskClick && (
              <Button variant="secondary" size="sm" onClick={onNewTaskClick} className="shrink-0">
                <Plus className="w-3.5 h-3.5" /> New
              </Button>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <div className="flex-1 min-w-0">
              <Select
                id="list-category-filter"
                ariaLabel="Filter by category"
                size="sm"
                value={selectedCategory}
                onChange={setSelectedCategory}
                leadingIcon={<Tag className="w-3.5 h-3.5" aria-hidden="true" />}
                searchable={userCategories.length > 5}
                searchPlaceholder="Search categories..."
                options={categories.map((cat) => ({
                  value: cat.id,
                  label: cat.label,
                  dotColor: cat.color,
                  suffix: `${cat.count}`,
                }))}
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
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-2 workspace-sidebar-scrollbar">
          {filteredTasks.length > 0 ? (
            filteredTasks.map((task) => {
              const isSelected = activeTask?.id === task.id;
              const isCompleted = task.state === 'completed';
              const isOverdue =
                task.state === 'active' &&
                ((task.dueDate < todayStr && (!isPreview || task.dueDate < '2026-11-17')) ||
                  (task.dueDate === todayStr && !!task.dueTime && task.dueTime < currentTimeStr));
              const isDueToday =
                task.state === 'active' &&
                (task.dueDate === todayStr || (isPreview && task.dueDate === '2026-11-17')) &&
                !isOverdue;

              return (
                <div
                  key={task.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    setSelectedTaskId(task.id);
                    setShowMobileInspector(true);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setSelectedTaskId(task.id);
                      setShowMobileInspector(true);
                    }
                  }}
                  aria-label={`Select task: ${task.title}`}
                  className={`flex items-start gap-3 px-3.5 py-3 rounded-[13px] bg-[var(--surface)] border transition-all cursor-pointer hover:shadow-[0_4px_14px_rgba(43,64,30,0.03)] ${
                    isSelected
                      ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/25'
                      : 'border-[var(--line)] hover:border-[var(--ring-orbit)]'
                  }`}
                >
                  {onToggleTask ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleTask(task);
                      }}
                      onKeyDown={(e) => e.stopPropagation()}
                      aria-label={
                        isCompleted
                          ? `Mark "${task.title}" as active`
                          : `Mark "${task.title}" as completed`
                      }
                      aria-pressed={isCompleted}
                      className={`mt-0.5 shrink-0 w-[22px] h-[22px] rounded-[7px] flex items-center justify-center transition-all cursor-pointer ${
                        isCompleted
                          ? 'bg-[var(--done-fill)] text-[var(--lime-ink)] animate-momentum-pop'
                          : isOverdue
                            ? 'border-[1.7px] border-[var(--red)]/70 hover:bg-[var(--red-soft)]'
                            : 'border-[1.7px] border-[var(--line-strong)] hover:border-[var(--ring-fill)] hover:bg-[var(--ring-center)]'
                      }`}
                    >
                      {isCompleted ? (
                        <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />
                      ) : null}
                    </button>
                  ) : null}

                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <span
                        className={`text-sm font-semibold leading-snug ${
                          isCompleted
                            ? 'line-through text-[var(--faint)]'
                            : isSelected
                            ? 'text-[var(--accent)]'
                            : 'text-[var(--ink)]'
                        }`}
                      >
                        {task.title}
                      </span>
                      {task.priority === 'high' && (
                        <Badge variant="danger" size="sm" className="text-[10px] px-1.5 py-0 shrink-0">
                          High
                        </Badge>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-2 mt-1 text-xs tabular-nums">
                      <span className="capitalize text-[var(--faint)]">{task.category}</span>
                      <span className="text-[var(--line-strong)]" aria-hidden="true">·</span>
                      {isOverdue ? (
                        <span className="text-[var(--red)] font-medium inline-flex items-center gap-1">
                          <AlertCircle className="w-3 h-3" /> {formatShortDate(task.dueDate)}
                        </span>
                      ) : isDueToday ? (
                        <span className="text-[var(--accent)] font-medium inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" /> Today{task.dueTime ? ` ${task.dueTime}` : ''}
                        </span>
                      ) : (
                        <span className="text-[var(--muted)]">{formatShortDate(task.dueDate)}</span>
                      )}
                      {task.checkpoints && task.checkpoints.length > 0 && (
                        <>
                          <span className="text-[var(--line-strong)]" aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-1 text-[var(--faint)]">
                            <MessageSquare className="w-3 h-3" /> {task.checkpoints.length}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="p-10 text-center space-y-2.5">
              <div className="w-10 h-10 rounded-lg bg-[var(--rail)] text-[var(--faint)] flex items-center justify-center mx-auto">
                <Inbox className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-[var(--ink)]">No tasks in this view</p>
              <p className="text-xs text-[var(--muted)]">
                Switch categories or create a new task to get started.
              </p>
              {onNewTaskClick && (
                <div className="pt-1">
                  <Button variant="secondary" size="sm" onClick={onNewTaskClick}>
                    <Plus className="w-3.5 h-3.5" /> Create New Task
                  </Button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Right Live Inspector Pane */}
      <div
        className={`lg:col-span-7 bg-[var(--surface)] min-h-[420px] lg:min-h-0 flex flex-col overflow-hidden ${
          showMobileInspector ? 'flex' : 'hidden lg:flex'
        }`}
      >
        <TaskInspectorPane
          task={activeTask}
          categories={userCategories}
          isPreview={isPreview}
          onBack={() => setShowMobileInspector(false)}
          onToggleTask={onToggleTask}
          onAddCheckpoint={onAddCheckpoint}
          onUpdateTask={onUpdateTask}
          onDeleteTask={onDeleteTask}
        />
      </div>
    </div>
  );
};
