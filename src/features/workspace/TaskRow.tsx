import React from 'react';
import { SampleTask } from '../../data/sampleTasks';
import { Badge } from '../../components/ui';
import { Clock, AlertCircle, CheckCircle2, ChevronRight, MessageSquare } from 'lucide-react';
import { getTodayDateString, getCurrentTimeString } from '../../utils/dateUtils';

export interface TaskRowProps {
  task: SampleTask;
  onClick: (task: SampleTask) => void;
  onToggle?: (task: SampleTask) => void;
  isPreview?: boolean;
}

function formatShortDate(dateStr: string): string {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return dateStr;
  const date = new Date(parts[0], parts[1] - 1, parts[2]);
  return date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export const TaskRow: React.FC<TaskRowProps> = ({
  task,
  onClick,
  onToggle,
  isPreview = true,
}) => {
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
      role="button"
      tabIndex={0}
      onClick={() => onClick(task)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick(task);
        }
      }}
      aria-label={`Task: ${task.title}`}
      className="group flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 sm:px-5 py-3.5 hover:bg-[var(--surface-hover)] focus-visible:bg-[var(--surface-hover)] transition-colors cursor-pointer"
    >
      {/* Left: One-click Complete Toggle + Title + Metadata */}
      <div className="flex items-center gap-3.5 min-w-0">
        {onToggle ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onToggle(task);
            }}
            onKeyDown={(e) => e.stopPropagation()}
            aria-label={
              isCompleted
                ? `Mark "${task.title}" as active`
                : `Mark "${task.title}" as completed`
            }
            aria-pressed={isCompleted}
            className="shrink-0 w-6 h-6 rounded-full flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--rail)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
          >
            {isCompleted ? (
              <CheckCircle2 className="w-5 h-5 text-[var(--green)]" />
            ) : isOverdue ? (
              <span className="w-4.5 h-4.5 rounded-full border-2 border-[var(--red)]/70 group-hover:border-[var(--red)] flex items-center justify-center transition-colors" />
            ) : (
              <span className="w-4.5 h-4.5 rounded-full border-2 border-[var(--line-strong)] group-hover:border-[var(--accent)] transition-colors" />
            )}
          </button>
        ) : (
          <span className="shrink-0 w-6 h-6 flex items-center justify-center" aria-hidden="true">
            {isCompleted ? (
              <CheckCircle2 className="w-4.5 h-4.5 text-[var(--green)]" />
            ) : isOverdue ? (
              <AlertCircle className="w-4.5 h-4.5 text-[var(--red)]" />
            ) : (
              <span className="w-4 h-4 rounded-full border-2 border-[var(--line-strong)]" />
            )}
          </span>
        )}

        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            <span
              className={`text-sm font-semibold text-[var(--ink)] truncate group-hover:text-[var(--accent)] transition-colors ${
                isCompleted ? 'line-through text-[var(--faint)]' : ''
              }`}
            >
              {task.title}
            </span>

            {task.priority === 'high' && (
              <Badge size="sm" variant="danger" className="text-[11px] px-2 py-0">
                High
              </Badge>
            )}

            {task.priority === 'medium' && (
              <Badge size="sm" variant="warning" className="text-[11px] px-2 py-0">
                Med
              </Badge>
            )}
          </div>

          <div className="flex items-center gap-2 mt-0.5 text-xs text-[var(--faint)]">
            <span className="capitalize font-medium">{task.category}</span>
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
      </div>

      {/* Right: Scannable Deadline & Quick Open Affordance */}
      <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-9 sm:pl-0">
        <div className="text-xs tabular-nums">
          {isOverdue ? (
            <span className="text-[var(--red)] font-medium inline-flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" />
              Overdue · {formatShortDate(task.dueDate)}
            </span>
          ) : isDueToday ? (
            <span className="text-[var(--accent)] font-medium inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {task.dueTime ? `Today · ${task.dueTime}` : 'Today'}
            </span>
          ) : isCompleted ? (
            <span className="text-[var(--green)] font-medium inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Completed
            </span>
          ) : (
            <span className="text-[var(--muted)]">{formatShortDate(task.dueDate)}</span>
          )}
        </div>

        <ChevronRight className="w-4 h-4 text-[var(--faint)] group-hover:text-[var(--accent)] group-hover:translate-x-0.5 transition-all hidden sm:block" />
      </div>
    </div>
  );
};
