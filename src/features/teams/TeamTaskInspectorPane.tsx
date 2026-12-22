import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Compass,
  Flag,
  History,
  Lock,
  Plus,
  Trash2,
  Users,
  AlertCircle,
} from 'lucide-react';
import { TeamMilestone, TeamTask, UserProfile } from './types';
import { sortCheckpointsNewestFirst } from '../../data/taskFilters';
import { Badge, Button } from '../../components/ui';

export interface TeamTaskInspectorPaneProps {
  task: TeamTask | null;
  milestone?: TeamMilestone;
  currentUser: UserProfile;
  isLead: boolean;
  onUpdateProgress?: (taskId: string, progress: number, note?: string) => Promise<void>;
  onRequestComplete?: (task: TeamTask) => void;
  onDeleteTask?: (task: TeamTask) => Promise<void>;
  onBack?: () => void;
}

function formatReadableTimestamp(iso?: string): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const dayMonthYear = date.toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const time = date.toLocaleTimeString('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  return `${dayMonthYear} · ${time}`;
}

export const TeamTaskInspectorPane: React.FC<TeamTaskInspectorPaneProps> = ({
  task,
  milestone,
  currentUser,
  isLead,
  onUpdateProgress,
  onRequestComplete,
  onDeleteTask,
  onBack,
}) => {
  const [noteInput, setNoteInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    setNoteInput('');
    setIsConfirmingDelete(false);
    setErrorMessage(null);
  }, [task?.id]);

  if (!task) {
    return (
      <div className="h-full flex flex-col items-center justify-center p-8 text-center bg-[var(--surface)]">
        <div className="w-12 h-12 rounded-2xl bg-[var(--rail)] border border-[var(--line)] flex items-center justify-center mb-3 text-[var(--faint)]">
          <Compass className="w-6 h-6" />
        </div>
        <h3 className="font-display font-bold text-base text-[var(--ink)]">
          Select a team deliverable
        </h3>
        <p className="text-sm text-[var(--muted)] mt-1 max-w-xs">
          Inspect details, update status, or log checkpoint notes for your team.
        </p>
      </div>
    );
  }

  const canUpdate =
    isLead || (task.assigneeId !== undefined && task.assigneeId === currentUser.id);
  const isCompleted = task.status === 'completed' || task.progress === 100;

  const priorityMeta: Record<
    TeamTask['priority'],
    { label: string; variant: 'danger' | 'warning' | 'neutral' }
  > = {
    high: { label: 'High Priority', variant: 'danger' },
    medium: { label: 'Medium', variant: 'warning' },
    low: { label: 'Low', variant: 'neutral' },
    none: { label: 'No Priority', variant: 'neutral' },
  };
  const priorityInfo = priorityMeta[task.priority] ?? priorityMeta.medium;

  const handleToggleComplete = async () => {
    if (!onUpdateProgress) return;
    if (!isCompleted && onRequestComplete) {
      onRequestComplete(task);
      return;
    }

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await onUpdateProgress(
        task.id,
        isCompleted ? 0 : 100,
        isCompleted
          ? 'Deliverable reopened in workspace.'
          : 'Deliverable marked as completed.'
      );
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to update deliverable status.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleLogNoteSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateProgress || !noteInput.trim()) return;

    setIsSubmitting(true);
    setErrorMessage(null);
    try {
      await onUpdateProgress(task.id, task.progress, noteInput.trim());
      setNoteInput('');
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Unable to add checkpoint note.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const orderedCheckpoints = sortCheckpointsNewestFirst(task.checkpoints || []);

  return (
    <section
      aria-label={`Team task inspector: ${task.title}`}
      className="h-full flex flex-col bg-[var(--surface)]"
    >
      {/* Top Action Bar */}
      <div className="px-6 sm:px-8 py-3.5 border-b border-[var(--line)] bg-[var(--surface)] flex flex-wrap items-center justify-between gap-2 shrink-0">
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
          {canUpdate && onUpdateProgress ? (
            <Button
              type="button"
              variant={isCompleted ? 'secondary' : 'primary'}
              size="sm"
              disabled={isSubmitting}
              onClick={() => void handleToggleComplete()}
              className="gap-1.5"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              {isCompleted ? 'Reopen Deliverable' : 'Mark Complete'}
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[var(--muted)]">
              <Lock className="w-3.5 h-3.5" /> Read-only view
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-mono font-bold uppercase tracking-wider bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/25">
            <Users className="w-3 h-3" /> Team Deliverable
          </span>
          {isLead && onDeleteTask && (
            <button
              type="button"
              aria-label={`Delete ${task.title}`}
              title="Delete deliverable"
              onClick={() => setIsConfirmingDelete(true)}
              className="p-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--red)] hover:bg-[var(--red-soft)] transition-colors cursor-pointer"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto px-6 sm:px-8 py-6 space-y-6">
        {isConfirmingDelete && onDeleteTask && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-xl bg-[var(--red-soft)] border border-[var(--red)]/30 text-xs text-[var(--red)]"
          >
            <div>
              <p className="font-bold">Delete this deliverable?</p>
              <p className="opacity-90 mt-0.5">
                You can undo this action for 60 seconds after deletion.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isDeleting}
                onClick={() => setIsConfirmingDelete(false)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="danger"
                size="sm"
                disabled={isDeleting}
                onClick={async () => {
                  try {
                    setIsDeleting(true);
                    setErrorMessage(null);
                    await onDeleteTask(task);
                    setIsConfirmingDelete(false);
                  } catch (err: unknown) {
                    setErrorMessage(
                      err instanceof Error ? err.message : 'Failed to delete task.'
                    );
                  } finally {
                    setIsDeleting(false);
                  }
                }}
              >
                {isDeleting ? 'Deleting…' : 'Delete Task'}
              </Button>
            </div>
          </div>
        )}
        {errorMessage && (
          <div
            role="alert"
            className="flex items-center gap-2 px-3 py-2 rounded-lg bg-[var(--red-soft)] border border-[var(--red)]/25 text-xs text-[var(--red)]"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Badges + Heading */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            {milestone && (
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent)] bg-[var(--accent-soft)] border border-[var(--accent)]/20 px-2.5 py-0.5 rounded-full">
                <Flag className="w-3 h-3" />
                {milestone.title}
              </span>
            )}
            <Badge variant={priorityInfo.variant} size="sm">
              {priorityInfo.label}
            </Badge>
            {isCompleted && (
              <span className="inline-flex items-center gap-1 text-xs font-bold text-[var(--green)] bg-[var(--green-soft)] border border-[var(--green)]/25 px-2.5 py-0.5 rounded-full">
                <CheckCircle2 className="w-3 h-3" /> Completed
              </span>
            )}
          </div>

          <h2
            className={`font-display font-bold text-xl tracking-[-0.02em] leading-snug ${
              isCompleted ? 'line-through text-[var(--faint)]' : 'text-[var(--ink)]'
            }`}
          >
            {task.title}
          </h2>

          {task.description && (
            <p className="text-sm text-[var(--muted)] leading-relaxed">
              {task.description}
            </p>
          )}
        </div>

        {/* Open Hairline Metadata Row (no nested gray box) */}
        <dl className="grid grid-cols-2 sm:grid-cols-3 gap-6 py-4 border-y border-[var(--line)] text-sm">
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">
              Assignee
            </dt>
            <dd className="mt-1 flex items-center gap-2 font-semibold text-[var(--ink)] min-w-0">
              <span className="w-5 h-5 rounded-full bg-[var(--accent)] text-white text-[10px] font-bold flex items-center justify-center shrink-0 uppercase">
                {(task.assigneeName || 'U')
                  .split(' ')
                  .map((n) => n[0])
                  .join('')
                  .slice(0, 2)}
              </span>
              <span className="truncate">{task.assigneeName || 'Unassigned'}</span>
            </dd>
          </div>
          <div>
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">
              Due Date
            </dt>
            <dd className="mt-1 font-semibold text-[var(--ink)] tabular-nums flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[var(--faint)] shrink-0" />
              <span className="truncate">{task.deadline}</span>
            </dd>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">
              Created
            </dt>
            <dd className="mt-1 font-medium text-[var(--muted)] tabular-nums text-xs">
              {formatReadableTimestamp(task.createdAt)}
            </dd>
          </div>
        </dl>

        {/* Live Checkpoint Log (matches personal task timeline) */}
        <div className="space-y-3">
          <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--muted)] flex items-center gap-1.5">
            <History className="w-3.5 h-3.5 text-[var(--accent)]" /> Checkpoint Log ({orderedCheckpoints.length})
          </h3>

          {canUpdate && onUpdateProgress ? (
            <form onSubmit={handleLogNoteSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Log a progress update or checkpoint..."
                aria-label="Log team checkpoint note"
                disabled={isSubmitting}
                className="flex-1 min-w-0 px-3 py-2 text-sm bg-[var(--canvas)] text-[var(--ink)] placeholder-[var(--faint)] border border-[var(--line)] rounded-lg hover:border-[var(--line-strong)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              />
              <Button
                type="submit"
                variant="primary"
                size="sm"
                disabled={!noteInput.trim() || isSubmitting}
                className="py-2 px-3.5 shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                {isSubmitting ? 'Saving…' : 'Log Note'}
              </Button>
            </form>
          ) : (
            <p className="text-xs text-[var(--muted)]">
              Only the assignee or team lead can update status or log notes.
            </p>
          )}

          {orderedCheckpoints.length > 0 ? (
            <ol className="space-y-3 pt-3">
              {orderedCheckpoints.map((cp, idx) => {
                const isFirst = idx === 0;
                const isLast = idx === orderedCheckpoints.length - 1;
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
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-[var(--faint)] tabular-nums">
                      <span>{formatReadableTimestamp(cp.timestamp)}</span>
                      {cp.authorName && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[var(--muted)]">{cp.authorName}</span>
                        </>
                      )}
                    </div>
                    <p className="text-sm text-[var(--ink)] leading-relaxed mt-0.5">
                      {cp.note}
                    </p>
                  </li>
                );
              })}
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
