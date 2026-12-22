import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SampleTask } from '../../data/sampleTasks';
import { sortCheckpointsNewestFirst } from '../../data/taskFilters';
import { Badge, Button, Input, DatePicker, TimePicker, useFocusTrap } from '../../components/ui';
import { DEFAULT_CATEGORIES, type UserCategory } from '../../data/categories';
import { X, Clock, Calendar, CheckCircle2, AlertCircle, History, Tag, Plus } from 'lucide-react';
import {
  getTodayDateString,
  getCurrentTimeString,
  validateChronologicalDeadline,
} from '../../utils/dateUtils';

export interface TaskDetailModalProps {
  task: SampleTask | null;
  isOpen: boolean;
  onClose: () => void;
  onToggleTask?: (task: SampleTask) => void;
  onAddCheckpoint?: (task: SampleTask, note: string) => Promise<SampleTask> | SampleTask;
  onUpdateTask?: (
    taskId: string,
    updates: Partial<SampleTask>
  ) => Promise<SampleTask>;
  onDeleteTask?: (task: SampleTask) => Promise<void>;
  categories?: UserCategory[];
  isPreview?: boolean;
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

export const TaskDetailModal: React.FC<TaskDetailModalProps> = ({
  task,
  isOpen,
  onClose,
  onToggleTask,
  onAddCheckpoint,
  onUpdateTask,
  onDeleteTask,
  categories = DEFAULT_CATEGORIES,
  isPreview = true,
}) => {
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const mutationInProgressRef = useRef(false);
  const [isEditing, setIsEditing] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState('');
  const [dueDate, setDueDate] = useState('');
  const [dueTime, setDueTime] = useState('');
  const [priority, setPriority] = useState<'high' | 'medium' | 'low'>('medium');
  const [category, setCategory] = useState('personal');
  const [checkpointNote, setCheckpointNote] = useState('');
  const [isAddingCheckpoint, setIsAddingCheckpoint] = useState(false);

  const isMutationInProgress = isSaving || isDeleting || isAddingCheckpoint;
  mutationInProgressRef.current = isMutationInProgress;

  const handleDismiss = () => {
    if (!mutationInProgressRef.current) {
      onClose();
    }
  };

  const dialogRef = useFocusTrap<HTMLDivElement>({
    isOpen: isOpen && Boolean(task),
    onEscape: handleDismiss,
    initialFocusRef: closeBtnRef,
  });

  useEffect(() => {
    if (!isOpen || !task) return;
    setIsEditing(false);
    setIsConfirmingDelete(false);
    setErrorMessage(null);
    setCheckpointNote('');
    setTitle(task.title);
    setDescription(task.description || '');
    setStartDate(task.startDate || '');
    setDueDate(task.dueDate);
    setDueTime(task.dueTime || '');
    setPriority(task.priority || 'medium');
    setCategory(task.category);
  }, [isOpen, task]);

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

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!task || !onUpdateTask || !isFormValid) return;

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
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to save task changes.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!task || !onDeleteTask) return;
    setIsDeleting(true);
    setErrorMessage(null);
    try {
      await onDeleteTask(task);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to delete this task.'
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCheckpointSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!task || !onAddCheckpoint || !checkpointNote.trim()) return;
    setIsAddingCheckpoint(true);
    setErrorMessage(null);
    try {
      await onAddCheckpoint(task, checkpointNote.trim());
      setCheckpointNote('');
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to add checkpoint note.'
      );
    } finally {
      setIsAddingCheckpoint(false);
    }
  };

  if (!isOpen || !task) return null;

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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="task-detail-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[2px]"
      onClick={handleDismiss}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-xl bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-6 shadow-xl relative max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Close Button */}
        <button
          ref={closeBtnRef}
          type="button"
          onClick={handleDismiss}
          aria-label="Close task details"
          disabled={isMutationInProgress}
          className="absolute top-5 right-5 text-[var(--faint)] hover:text-[var(--ink)] p-1.5 rounded-lg hover:bg-[var(--rail)] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Header Badges */}
        <div className="flex flex-wrap items-center gap-1.5 mb-3 pr-8">
          <Badge variant="neutral" size="sm" className="capitalize font-medium">
            <Tag className="w-3 h-3" />
            {task.category}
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

        {isEditing ? (
          <form onSubmit={handleSave} className="space-y-4">
            <h2
              id="task-detail-title"
              className="text-xl font-bold text-[var(--ink)] leading-snug pr-8"
            >
              Edit task
            </h2>
            <Input
              label="Task title"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              required
              autoFocus
            />
            <div>
              <label
                htmlFor="task-description"
                className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
              >
                Description
              </label>
              <textarea
                id="task-description"
                rows={3}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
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
                <label
                  htmlFor="task-priority"
                  className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
                >
                  Priority
                </label>
                <select
                  id="task-priority"
                  value={priority}
                  onChange={(event) =>
                    setPriority(event.target.value as 'high' | 'medium' | 'low')
                  }
                  className="w-full px-3 py-2 text-sm bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label
                  htmlFor="task-category"
                  className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
                >
                  Category
                </label>
                <select
                  id="task-category"
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                  className="w-full px-3 py-2 text-sm bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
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
            {!title.trim() && (
              <p role="alert" className="text-xs text-[var(--red)]">
                A task title is required.
              </p>
            )}
            {dateValidation.generalError && (
              <p role="alert" className="text-xs text-[var(--red)]">
                {dateValidation.generalError}
              </p>
            )}
            {errorMessage && (
              <p role="alert" className="text-sm text-[var(--red)]">
                {errorMessage}
              </p>
            )}
            <div className="pt-4 border-t border-[var(--line)] flex justify-end gap-2">
              <Button
                type="button"
                variant="secondary"
                onClick={() => {
                  setIsEditing(false);
                  setErrorMessage(null);
                }}
                disabled={isSaving}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={!isFormValid || isSaving}>
                {isSaving ? 'Saving…' : 'Save Changes'}
              </Button>
            </div>
          </form>
        ) : (
          <>
            <h2 id="task-detail-title" className="text-xl font-bold text-[var(--ink)] leading-snug pr-8">
              {task.title}
            </h2>

            {task.description && (
              <p className="mt-3 text-sm text-[var(--muted)] leading-relaxed bg-[var(--canvas)] p-3.5 rounded-xl border border-[var(--line)]">
                {task.description}
              </p>
            )}
          </>
        )}

        {/* Metadata Details Grid */}
        <div className="mt-4 grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-sm">
          <div className="p-3 rounded-xl border border-[var(--line)] bg-[var(--canvas)]/60">
            <span className="text-[11px] uppercase font-semibold text-[var(--faint)] block mb-0.5">
              Due Date
            </span>
            <span className="font-semibold text-[var(--ink)] flex items-center gap-1.5 font-mono text-xs">
              <Calendar className="w-3.5 h-3.5 text-[var(--muted)]" />
              {task.dueDate}
            </span>
          </div>

          <div className="p-3 rounded-xl border border-[var(--line)] bg-[var(--canvas)]/60">
            <span className="text-[11px] uppercase font-semibold text-[var(--faint)] block mb-0.5">
              Due Time
            </span>
            <span className="font-semibold text-[var(--ink)] flex items-center gap-1.5 font-mono text-xs">
              <Clock className="w-3.5 h-3.5 text-[var(--muted)]" />
              {task.dueTime || '23:59 (End of day)'}
            </span>
          </div>

          <div className="p-3 rounded-xl border border-[var(--line)] bg-[var(--canvas)]/60 col-span-2 sm:col-span-1">
            <span className="text-[11px] uppercase font-semibold text-[var(--faint)] block mb-0.5">
              Created
            </span>
            <span className="font-semibold text-[var(--ink)] font-mono text-xs">
              {formatReadableTimestamp(task.createdAt)}
            </span>
          </div>
        </div>

        {/* Completed Timing Notice */}
        {task.completedAt && (
          <div className="mt-4 p-3 rounded-xl bg-[var(--green-soft)] border border-[var(--green)]/20 text-xs font-medium text-[var(--green)] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Completed {formatReadableTimestamp(task.completedAt)}{' '}
              {task.completedAt <= `${task.dueDate}T${task.dueTime || '23:59'}:00Z`
                ? '(On Time)'
                : '(After Deadline)'}
            </span>
          </div>
        )}

        {/* Checkpoint Updates Timeline + Composer */}
        <div className="mt-5 pt-4 border-t border-[var(--line)]">
          <h3 className="text-xs uppercase font-bold tracking-wider text-[var(--muted)] flex items-center gap-1.5 mb-3">
            <History className="w-3.5 h-3.5 text-[var(--accent)]" /> Progress Checkpoints & Updates
          </h3>

          {onAddCheckpoint && !isEditing && (
            <form onSubmit={handleCheckpointSubmit} className="flex items-center gap-2 mb-3">
              <input
                type="text"
                value={checkpointNote}
                onChange={(e) => setCheckpointNote(e.target.value)}
                placeholder="Add a progress note or checkpoint..."
                aria-label="Add checkpoint note"
                disabled={isAddingCheckpoint}
                className="flex-1 min-w-0 px-3 py-2 text-sm bg-[var(--surface)] text-[var(--ink)] placeholder-[var(--faint)] border border-[var(--line)] rounded-lg hover:border-[var(--line-strong)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              />
              <Button
                type="submit"
                variant="secondary"
                size="sm"
                disabled={!checkpointNote.trim() || isAddingCheckpoint}
                className="py-2 px-3 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {isAddingCheckpoint ? 'Adding…' : 'Add Note'}
              </Button>
            </form>
          )}

          {task.checkpoints && task.checkpoints.length > 0 ? (
            <div className="space-y-2">
              {sortCheckpointsNewestFirst(task.checkpoints).map((cp) => (
                <div
                  key={cp.id}
                  className="p-3 rounded-xl bg-[var(--canvas)] border border-[var(--line)] text-sm"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-[var(--faint)] mb-1">
                    <span className="font-semibold text-[var(--accent)]">Checkpoint Logged</span>
                    <span className="font-mono">{formatReadableTimestamp(cp.timestamp)}</span>
                  </div>
                  <p className="text-[var(--ink)] leading-relaxed text-sm">{cp.note}</p>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[var(--faint)] italic">
              No checkpoints recorded yet for this task.
            </p>
          )}
        </div>

        {!isEditing && (
          <>
            {errorMessage && (
              <p role="alert" className="mt-4 text-sm text-[var(--red)]">
                {errorMessage}
              </p>
            )}
            {isConfirmingDelete && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-[var(--red)]/30 bg-[var(--red-soft)] p-3.5 text-sm text-[var(--red)]"
              >
                <p className="font-semibold">Delete this task?</p>
                <p className="mt-0.5 text-xs">
                  The task can be restored for 10 seconds after deletion.
                </p>
                <div className="mt-3 flex justify-end gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setIsConfirmingDelete(false)}
                    disabled={isDeleting}
                  >
                    Cancel
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => void handleDelete()}
                    disabled={isDeleting}
                  >
                    {isDeleting ? 'Deleting…' : 'Delete task'}
                  </Button>
                </div>
              </div>
            )}
            <div className="mt-5 pt-4 border-t border-[var(--line)] flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2">
                {onToggleTask && (
                  <Button
                    variant={isCompleted ? 'secondary' : 'primary'}
                    size="md"
                    onClick={() => onToggleTask(task)}
                    disabled={isDeleting}
                  >
                    {isCompleted ? 'Reopen Task' : 'Mark as Complete'}
                  </Button>
                )}
                {onUpdateTask && (
                  <Button
                    variant="secondary"
                    size="md"
                    onClick={() => {
                      setErrorMessage(null);
                      setIsConfirmingDelete(false);
                      setIsEditing(true);
                    }}
                    disabled={isDeleting}
                  >
                    Edit
                  </Button>
                )}
                {onDeleteTask && !isConfirmingDelete && (
                  <Button
                    variant="danger"
                    size="md"
                    onClick={() => {
                      setErrorMessage(null);
                      setIsConfirmingDelete(true);
                    }}
                  >
                    Delete
                  </Button>
                )}
              </div>
              <Button
                variant="secondary"
                size="md"
                onClick={handleDismiss}
                disabled={isMutationInProgress}
              >
                Close
              </Button>
            </div>
          </>
        )}
      </div>
    </div>
  );
};
