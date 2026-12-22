import React from 'react';
import { SampleTask } from '../../data/sampleTasks';
import { Badge, Card } from '../../components/ui';
import { Clock, AlertCircle, CheckCircle2, MessageSquare } from 'lucide-react';
import { getTodayDateString, getCurrentTimeString } from '../../utils/dateUtils';

export interface TaskCardProps {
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

export const TaskCard: React.FC<TaskCardProps> = ({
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
    <Card
      hoverable
      onClick={() => onClick(task)}
      className="p-4 flex flex-col justify-between group"
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onClick(task);
        }
      }}
      aria-label={`Task: ${task.title}`}
    >
      <div>
        <div className="flex items-center justify-between gap-2 mb-2.5">
          <div className="flex items-center gap-2 min-w-0">
            {onToggle && (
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
                className="shrink-0 w-5 h-5 rounded-full flex items-center justify-center cursor-pointer transition-colors hover:bg-[var(--rail)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              >
                {isCompleted ? (
                  <CheckCircle2 className="w-4.5 h-4.5 text-[var(--green)]" />
                ) : isOverdue ? (
                  <span className="w-4 h-4 rounded-full border-2 border-[var(--red)]/70 hover:border-[var(--red)] transition-colors" />
                ) : (
                  <span className="w-4 h-4 rounded-full border-2 border-[var(--line-strong)] hover:border-[var(--accent)] transition-colors" />
                )}
              </button>
            )}
            <Badge
              variant="neutral"
              size="sm"
              className="capitalize font-medium text-[11px] px-2 py-0"
            >
              {task.category}
            </Badge>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {task.priority && (
              <Badge
                size="sm"
                className="capitalize text-[11px] px-2 py-0"
                variant={
                  task.priority === 'high'
                    ? 'danger'
                    : task.priority === 'medium'
                    ? 'warning'
                    : 'neutral'
                }
              >
                {task.priority}
              </Badge>
            )}

            {isCompleted && (
              <Badge size="sm" variant="success" className="text-[11px] px-2 py-0">
                Done
              </Badge>
            )}
          </div>
        </div>

        <h4
          className={`text-sm font-semibold text-[var(--ink)] leading-snug group-hover:text-[var(--accent)] transition-colors ${
            isCompleted ? 'line-through text-[var(--faint)]' : ''
          }`}
        >
          {task.title}
        </h4>

        {task.description && (
          <p className="text-xs text-[var(--muted)] mt-1.5 line-clamp-2 leading-relaxed">
            {task.description}
          </p>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-[var(--line)] flex items-center justify-between text-xs">
        <div className="flex items-center gap-1 tabular-nums">
          {isOverdue ? (
            <span className="text-[var(--red)] font-medium inline-flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              Overdue · {formatShortDate(task.dueDate)}
            </span>
          ) : isDueToday ? (
            <span className="text-[var(--accent)] font-medium inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 shrink-0" />
              Today{task.dueTime ? ` · ${task.dueTime}` : ''}
            </span>
          ) : isCompleted ? (
            <span className="text-[var(--green)] font-medium inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
              Completed
            </span>
          ) : (
            <span className="text-[var(--muted)]">Due {formatShortDate(task.dueDate)}</span>
          )}
        </div>

        {task.checkpoints && task.checkpoints.length > 0 && (
          <span className="text-[var(--faint)] inline-flex items-center gap-1">
            <MessageSquare className="w-3 h-3" />
            {task.checkpoints.length}
          </span>
        )}
      </div>
    </Card>
  );
};
