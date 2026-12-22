import React, { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  CheckCircle2,
  Clock,
  AlertCircle,
  History,
  Tag,
  Plus,
  Pencil,
  Trash2,
  ArrowLeft,
  Compass,
} from 'lucide-react';
import { SampleTask } from '../../data/sampleTasks';
import { sortCheckpointsNewestFirst } from '../../data/taskFilters';
import { DEFAULT_CATEGORIES, type UserCategory } from '../../data/categories';
import { Badge, Button, Input, DatePicker, TimePicker } from '../../components/ui';
import {
  getTodayDateString,
  getCurrentTimeString,
  validateChronologicalDeadline,
} from '../../utils/dateUtils';

export interface TaskInspectorPaneProps {
  task: SampleTask | null;
  categories?: UserCategory[];
  isPreview?: boolean;
  onBack?: () => void;
  onToggleTask?: (task: SampleTask) => void;
  onAddCheckpoint?: (task: SampleTask, note: string) => Promise<SampleTask> | SampleTask;
  onUpdateTask?: (
    taskId: string,
    updates: Partial<SampleTask>
  ) => Promise<SampleTask>;
  onDeleteTask?: (task: SampleTask) => Promise<void>;
}

function formatReadableTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const datePart = date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const timePart = date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${datePart} · ${timePart}`;
}

export const TaskInspectorPane: React.FC<TaskInspectorPaneProps> = ({
  task,
  categories = DEFAULT_CATEGORIES,
  isPreview = true,
  onBack,
  onToggleTask,
  onAddCheckpoint,
  onUpdateTask,
  onDeleteTask,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [checkpointNote, setCheckpointNote] = useState('');
  const [isAddingCheckpoint, setIsAddingCheckpoint] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [category, setCategory] = useState('personal');

  useEffect(() => {
    setIsEditing(false);
    setIsConfirmingDelete(false);
    setErrorMessage(null);
    setCheckpointNote('');
    if (!task) return;
    setTitle(task.title);
    setDescription(task.description || '');
    setStartDate(task.startDate || '');
    setDueDate(task.dueDate);
    setDueTime(task.dueTime || '');
    setPriority(task.priority || 'medium');
    setCategory(task.category);
  }, [task?.id]);

  const dateFieldsChanged = Boolean(
    task &&
      (startDate !== (task.startDate || '') ||
        dueDate !== task.dueDate ||
        dueTime !== (task.dueTime || ''))
  );
  const dateValidation = useMemo(
    () =>
      dateFieldsChanged
        ? validateChronologicalDeadline({ startDate, dueDate, dueTime })
        : {
            isValid: true,
            effectiveCreatedAt: '',
            effectiveDueDate: dueDate,
            effectiveDueTime: dueTime,
          },
    [dateFieldsChanged, startDate, dueDate, dueTime]
  );
  const isFormValid = Boolean(title.trim()) && dateValidation.isValid;

  if (!task) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-10 text-center bg-[var(--surface)]">
        <div className="w-12 h-12 rounded-xl bg-[var(--rail)] text-[var(--muted)] flex items-center justify-center mb-3">
          <Compass className="w-6 h-6" />
        </div>
        <h2 className="text-base font-bold text-[var(--ink)]">Select a task to inspect</h2>
        <p className="text-sm text-[var(--muted)] mt-1 max-w-xs">
          Click any task in the list to review details, update status, or log a checkpoint note inline.
        </p>
      </div>
    );
  }

  const todayStr = getTodayDateString();
  const currentTimeStr = getCurrentTimeString();
  const isCompleted = task.state === 'completed';
  const isDueToday =
    task.state === 'active' &&
    (task.dueDate === todayStr || (isPreview && task.dueDate === '2026-11-17')) &&
    (!task.dueTime || task.dueDate !== todayStr || task.dueTime >= currentTimeStr);
  const isOverdue =
    task.state === 'active' &&
    ((task.dueDate < todayStr && (!isPreview || task.dueDate < '2026-11-17')) ||
      (task.dueDate === todayStr && !!task.dueTime && task.dueTime < currentTimeStr));

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateTask || !isFormValid) return;
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await onUpdateTask(task.id, {
        title: title.trim(),
        description: description.trim(),
        startDate,
        dueDate,
        dueTime,
        priority,
        category,
      });
      setIsEditing(false);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to save task changes.');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!onDeleteTask) return;
    setIsDeleting(true);
    setErrorMessage(null);
    try {
      await onDeleteTask(task);
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to delete task.');
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCheckpointSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onAddCheckpoint || !checkpointNote.trim()) return;
    setIsAddingCheckpoint(true);
    setErrorMessage(null);
    try {
      await onAddCheckpoint(task, checkpointNote.trim());
      setCheckpointNote('');
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : 'Unable to add checkpoint note.');
    } finally {
      setIsAddingCheckpoint(false);
    }
  };

  return (
    <section
      aria-label={`Task inspector: ${task.title}`}
      className="h-full flex flex-col bg-[var(--surface)]"
    >
      {/* Top Action Bar */}
      <div className="px-5 py-3 border-b border-[var(--line)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="lg:hidden inline-flex items-center gap-1 text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] mr-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> List
            </button>
          )}
          {onToggleTask && (
            <Button
              variant={isCompleted ? 'secondary' : 'primary'}
              size="sm"
              onClick={() => onToggleTask(task)}
              disabled={isDeleting}
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isCompleted ? 'Reopen Task' : 'Mark Complete'}
            </Button>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {onUpdateTask && !isEditing && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setErrorMessage(null);
                setIsConfirmingDelete(false);
                setIsEditing(true);
              }}
              aria-label="Edit task"
            >
              <Pencil className="w-3.5 h-3.5" /> Edit
            </Button>
          )}
          {onDeleteTask && !isEditing && !isConfirmingDelete && (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setErrorMessage(null);
                setIsConfirmingDelete(true);
              }}
              aria-label="Delete task"
              className="text-[var(--red)] hover:bg-[var(--red-soft)] hover:text-[var(--red)]"
            >
              <Trash2 className="w-3.5 h-3.5" /> Delete
            </Button>
          )}
        </div>
      </div>

      {/* Scrollable Inspector Body */}
      <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6 workspace-sidebar-scrollbar">
        {isConfirmingDelete && (
          <div
            role="alert"
            className="rounded-xl border border-[var(--red)]/30 bg-[var(--red-soft)] p-3.5 text-sm text-[var(--red)]"
          >
            <p className="font-semibold">Delete “{task.title}”?</p>
            <p className="text-xs mt-0.5">You can restore it within 10 seconds.</p>
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="secondary" size="sm" onClick={() => setIsConfirmingDelete(false)} disabled={isDeleting}>
                Cancel
              </Button>
              <Button variant="danger" size="sm" onClick={() => void handleDelete()} disabled={isDeleting}>
                {isDeleting ? 'Deleting…' : 'Delete task'}
              </Button>
            </div>
          </div>
        )}

        {errorMessage && (
          <p role="alert" className="text-sm text-[var(--red)] bg-[var(--red-soft)] border border-[var(--red)]/25 rounded-lg px-3 py-2">
            {errorMessage}
          </p>
        )}

        {isEditing ? (
          <form onSubmit={handleSave} className="space-y-4">
            <Input
              label="Task title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
            <div>
              <label htmlFor="inspector-desc" className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
                Description
              </label>
              <textarea
                id="inspector-desc"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--accent)] resize-none"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <DatePicker
                label="Start date"
                value={startDate}
                error={dateValidation.startError}
                onChange={setStartDate}
              />
              <DatePicker
                label="Due date"
                value={dueDate}
                error={dateValidation.dateError}
                onChange={setDueDate}
              />
              <TimePicker
                label="Due time"
                value={dueTime}
                error={dateValidation.timeError}
                onChange={setDueTime}
              />
              <div>
                <label htmlFor="inspector-priority" className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
                  Priority
                </label>
                <select
                  id="inspector-priority"
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as 'high' | 'medium' | 'low')}
                  className="w-full px-3 py-2 text-sm bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] rounded-lg"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="inspector-category" className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
                  Category
                </label>
                <select
                  id="inspector-category"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] rounded-lg"
                >
                  {!categories.some((item) => item.id === category) && (
                    <option value={category}>{category}</option>
                  )}
                  {categories.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => setIsEditing(false)} disabled={isSaving}>
                Cancel
              </Button>
              <Button type="submit" size="sm" disabled={!isFormValid || isSaving}>
                {isSaving ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          </form>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="neutral" size="sm" className="capitalize">
                <Tag className="w-3 h-3" /> {task.category}
              </Badge>
              {task.priority && (
                <Badge
                  size="sm"
                  className="capitalize"
                  variant={
                    task.priority === 'high'
                      ? 'danger'
                      : task.priority === 'medium'
                      ? 'warning'
                      : 'neutral'
                  }
                >
                  Priority: {task.priority}
                </Badge>
              )}
              {isCompleted ? (
                <Badge size="sm" variant="success">
                  <CheckCircle2 className="w-3 h-3" /> Completed
                </Badge>
              ) : isOverdue ? (
                <Badge size="sm" variant="danger">
                  <AlertCircle className="w-3 h-3" /> Overdue
                </Badge>
              ) : isDueToday ? (
                <Badge size="sm" variant="accent">
                  <Clock className="w-3 h-3" /> Due Today
                </Badge>
              ) : (
                <Badge size="sm" variant="neutral">
                  <Calendar className="w-3 h-3" /> Upcoming
                </Badge>
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[var(--ink)] leading-snug">
              {task.title}
            </h2>

            {task.description && (
              <p className="text-sm text-[var(--muted)] leading-relaxed max-w-[65ch]">
                {task.description}
              </p>
            )}

            {/* Quiet key-value ledger (no heavy nested boxes) */}
            <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 py-4 border-y border-[var(--line)] text-sm">
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">
                  Due Date
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--ink)] tabular-nums">
                  {task.dueDate}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">
                  Due Time
                </dt>
                <dd className="mt-0.5 font-semibold text-[var(--ink)] tabular-nums">
                  {task.dueTime || '23:59 (EOD)'}
                </dd>
              </div>
              <div className="col-span-2 sm:col-span-1">
                <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">
                  Created
                </dt>
                <dd className="mt-0.5 font-medium text-[var(--muted)] tabular-nums text-xs">
                  {formatReadableTimestamp(task.createdAt)}
                </dd>
              </div>
            </dl>
          </div>
        )}

        {/* Live Checkpoint Timeline */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[var(--accent)]" /> Checkpoint Log ({task.checkpoints?.length || 0})
          </h3>

          {/* Inline Checkpoint Composer (directly above newest-first log) */}
          {onAddCheckpoint && !isEditing && (
            <form
              onSubmit={handleCheckpointSubmit}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={checkpointNote}
                onChange={(e) => setCheckpointNote(e.target.value)}
                placeholder="Log a progress update or checkpoint..."
                aria-label="Log checkpoint note"
                disabled={isAddingCheckpoint}
                className="flex-1 min-w-0 px-3 py-2 text-sm bg-[var(--canvas)] text-[var(--ink)] placeholder-[var(--faint)] border border-[var(--line)] rounded-lg hover:border-[var(--line-strong)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!checkpointNote.trim() || isAddingCheckpoint}
                className="py-2 px-3.5 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {isAddingCheckpoint ? 'Saving…' : 'Log Note'}
              </Button>
            </form>
          )}

          {task.checkpoints && task.checkpoints.length > 0 ? (
            <ol className="space-y-3 pt-3">
              {(() => {
                const ordered = sortCheckpointsNewestFirst(task.checkpoints);
                return ordered.map((cp, idx) => {
                  const isFirst = idx === 0;
                  const isLast = idx === ordered.length - 1;
                  return (
                    <li key={cp.id} className="relative pl-6">
                      {isFirst && (
                        <span
                          className="w-px bg-gradient-to-t from-[var(--line-strong)] to-transparent absolute left-[6.5px] -top-3 h-3"
                          aria-hidden="true"
                        />
                      )}
                      {!isLast && (
                        <span
                          className="w-px bg-[var(--line)] absolute left-[6.5px] top-[18px] -bottom-4"
                          aria-hidden="true"
                        />
                      )}
                      <span
                        className={`w-3.5 h-3.5 rounded-full absolute left-0 top-1 ${
                          isFirst
                            ? 'bg-[var(--accent)] ring-4 ring-[var(--accent-soft)]'
                            : isLast
                              ? 'bg-[var(--line-strong)]'
                              : 'bg-[var(--surface)] border-2 border-[var(--line-strong)]'
                        }`}
                        aria-hidden="true"
                      />
                      <div className="text-[11px] font-medium text-[var(--faint)] tabular-nums">
                        {formatReadableTimestamp(cp.timestamp)}
                      </div>
                      <p className="text-sm text-[var(--ink)] leading-relaxed mt-0.5">{cp.note}</p>
                    </li>
                  );
                });
              })()}
            </ol>
          ) : (
            <p className="text-sm text-[var(--faint)] italic">
              No progress notes logged yet.
            </p>
          )}
        </div>
      </div>
    </section>
  );
};
