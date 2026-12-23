import React, { useState, useEffect, useRef, useMemo } from 'react';
import { Button, Input, DatePicker, TimePicker, Select, useFocusTrap } from '../../components/ui';
import { SampleTask } from '../../data/sampleTasks';
import { DEFAULT_CATEGORIES, type UserCategory } from '../../data/categories';
import { X, Tag, CheckCircle2, AlertCircle, Plus, Sparkles } from 'lucide-react';
import {
  getTodayDateString,
  getSevenDaysAgoDateString,
  getCurrentTimeString,
  getDefaultDueTime,
  validateChronologicalDeadline,
} from '../../utils/dateUtils';
import { detectConflicts, findDuplicateTasks, getDeadlineWarnings, isVagueTitle, suggestCheckpoints, suggestPriority } from '../../data/taskIntelligence';

export interface TaskCreateModalProps {
  isOpen: boolean;
  onClose: () => void;
  onCreateTask?: (task: SampleTask) => void;
  now?: Date;
  categories?: UserCategory[];
  onAddCategory?: (category: { name: string; color?: string }) => Promise<UserCategory> | UserCategory;
  initialStartDate?: string;
  initialDueDate?: string;
  initialDueTime?: string;
  existingTasks?: SampleTask[];
}

function addDaysToIso(baseDateStr: string, offsetDays: number): string {
  const [y, m, d] = baseDateStr.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() + offsetDays);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const TaskCreateModal: React.FC<TaskCreateModalProps> = ({
  isOpen,
  onClose,
  onCreateTask,
  now: nowProp,
  categories = DEFAULT_CATEGORIES,
  onAddCategory,
  initialStartDate,
  initialDueDate,
  initialDueTime,
  existingTasks = [],
}) => {
  const now = nowProp ?? new Date();
  const todayStr = getTodayDateString(now);
  const sevenDaysAgoStr = getSevenDaysAgoDateString(now);
  const currentTimeStr = getCurrentTimeString(now);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [startDate, setStartDate] = useState(() => initialStartDate || '');
  const [dueDate, setDueDate] = useState(() => initialDueDate || todayStr);
  const [dueTime, setDueTime] = useState(() => initialDueTime ?? getDefaultDueTime());
  const [priority, setPriority] = useState<'high' | 'medium' | 'low' | ''>('medium');
  const [category, setCategory] = useState<string>('personal');
  const [isAddingCategory, setIsAddingCategory] = useState(false);
  const [newCategoryName, setNewCategoryName] = useState('');
  const [submittedNotice, setSubmittedNotice] = useState(false);

  const titleInputRef = useRef<HTMLInputElement>(null);
  const dialogRef = useFocusTrap<HTMLDivElement>({
    isOpen,
    onEscape: onClose,
    initialFocusRef: titleInputRef,
  });

  const validation = useMemo(() => {
    return validateChronologicalDeadline({
      startDate: startDate || undefined,
      dueDate,
      dueTime,
      now,
    });
  }, [startDate, dueDate, dueTime, now]);

  const prioritySuggestion = useMemo(() => suggestPriority({ title, description, dueDate, now }), [title, description, dueDate, now]);
  const deadlineWarnings = useMemo(() => getDeadlineWarnings({ startDate, dueDate, dueTime, now }), [startDate, dueDate, dueTime, now]);
  const duplicates = useMemo(() => findDuplicateTasks(title, existingTasks, dueDate), [title, existingTasks, dueDate]);
  const conflicts = useMemo(() => detectConflicts({ id: '__new__', dueDate, dueTime, state: 'active', isArchived: false }, existingTasks), [dueDate, dueTime, existingTasks]);
  const vague = useMemo(() => (title.trim() ? isVagueTitle(title) : false), [title]);
  const checkpoints = useMemo(() => suggestCheckpoints(title || 'task'), [title]);

  const isFormValid = Boolean(title.trim()) && validation.isValid;
  const isSelectedDateToday = dueDate === todayStr;

  useEffect(() => {
    if (isOpen) {
      setSubmittedNotice(false);
      if (!dueDate) {
        setDueDate(todayStr);
      }
    }
  }, [isOpen, todayStr, dueDate]);

  if (!isOpen) return null;

  const tomorrowStr = addDaysToIso(todayStr, 1);
  const nextWeekStr = addDaysToIso(todayStr, 7);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !validation.isValid) return;

    const newTask: SampleTask = {
      id: `task-${Date.now()}`,
      title: title.trim(),
      description: description.trim() || undefined,
      startDate: startDate || undefined,
      dueDate: validation.effectiveDueDate,
      dueTime: validation.effectiveDueTime,
      priority: (priority as 'high' | 'medium' | 'low') || undefined,
      state: 'active',
      category,
      createdAt: validation.effectiveCreatedAt,
      checkpoints: [
        {
          id: `cp-${Date.now()}`,
          timestamp: validation.effectiveCreatedAt,
          note: 'Task initialized in workspace.',
        },
      ],
    };

    setSubmittedNotice(true);
    onCreateTask?.(newTask);

    setTitle('');
    setDescription('');
    setStartDate('');
    setDueDate(todayStr);
    setDueTime(getDefaultDueTime());
    setPriority('medium');
    setCategory('personal');

    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-task-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/35 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        tabIndex={-1}
        className="w-full max-w-lg bg-[var(--surface)] border border-[var(--line)] rounded-2xl p-6 shadow-xl relative max-h-[92vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={onClose}
          aria-label="Close create task modal"
          className="absolute top-5 right-5 text-[var(--faint)] hover:text-[var(--ink)] p-1.5 rounded-lg hover:bg-[var(--rail)] transition-colors cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        <h2 id="create-task-title" className="text-xl font-bold tracking-tight text-[var(--ink)]">
          Create New Task
        </h2>
        <p className="text-sm text-[var(--muted)] mt-1 mb-5">
          Add a clear title, deadline, and priority for your next responsibility.
        </p>

        {submittedNotice && (
          <div className="mb-4 p-3 rounded-xl bg-[var(--green-soft)] border border-[var(--green)]/30 text-sm text-[var(--green)] flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <p className="font-semibold">Task successfully saved to your workspace.</p>
          </div>
        )}

        {validation.generalError && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-xl bg-[var(--red-soft)] border border-[var(--red)]/30 text-sm text-[var(--red)] flex items-start gap-2"
          >
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold text-xs">Invalid Chronological Combination</p>
              <p className="mt-0.5 text-xs opacity-90">{validation.generalError}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <Input
            ref={titleInputRef}
            label="Task Title *"
            required
            placeholder="e.g., Finalize customer onboarding slide deck"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
          />

          <div>
            <label
              htmlFor="create-task-description"
              className="block text-xs font-semibold text-[var(--muted)] mb-1.5"
            >
              Description (Optional)
            </label>
            <textarea
              id="create-task-description"
              rows={2}
              placeholder="Add key context, requirements, or links..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-sm bg-[var(--surface)] text-[var(--ink)] placeholder-[var(--faint)] border border-[var(--line)] rounded-lg transition-colors hover:border-[var(--line-strong)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] resize-none"
            />
          </div>

          {/* Quick Deadline Presets */}
          <div className="space-y-1.5">
            <span className="text-xs font-semibold text-[var(--muted)] block">
              Quick presets
            </span>
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setDueDate(todayStr)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                  dueDate === todayStr
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/35 font-semibold'
                    : 'bg-[var(--canvas)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)]'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setDueDate(tomorrowStr)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                  dueDate === tomorrowStr
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/35 font-semibold'
                    : 'bg-[var(--canvas)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)]'
                }`}
              >
                Tomorrow
              </button>
              <button
                type="button"
                onClick={() => setDueDate(nextWeekStr)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                  dueDate === nextWeekStr
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/35 font-semibold'
                    : 'bg-[var(--canvas)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)]'
                }`}
              >
                Next week
              </button>
              <button
                type="button"
                onClick={() => setDueTime('23:59')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer ${
                  dueTime === '23:59'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)] border-[var(--accent)]/35 font-semibold'
                    : 'bg-[var(--canvas)] text-[var(--muted)] border-[var(--line)] hover:text-[var(--ink)]'
                }`}
              >
                End of day
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <DatePicker
              label="Target Due Date *"
              required
              value={dueDate}
              onChange={setDueDate}
              min={sevenDaysAgoStr}
              today={todayStr}
              error={validation.dateError}
              helperText="Up to 7 days back for active work"
            />

            <TimePicker
              label="Due Time (Optional)"
              value={dueTime}
              onChange={setDueTime}
              minTime={isSelectedDateToday ? currentTimeStr : undefined}
              error={validation.timeError}
              helperText={
                isSelectedDateToday
                  ? `After ${currentTimeStr} (defaults to 23:59)`
                  : 'Defaults to 23:59 if omitted'
              }
            />
          </div>

          <DatePicker
            label="Start Date (Optional)"
            value={startDate}
            onChange={setStartDate}
            today={todayStr}
            error={validation.startError}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="create-task-category"
                  className="block text-xs font-semibold text-[var(--muted)] flex items-center gap-1"
                >
                  <Tag className="w-3 h-3 text-[var(--faint)]" /> Category
                </label>
                {onAddCategory && !isAddingCategory && (
                  <button
                    type="button"
                    onClick={() => setIsAddingCategory(true)}
                    className="text-xs font-semibold text-[var(--accent)] hover:underline inline-flex items-center gap-0.5 cursor-pointer"
                  >
                    <Plus className="w-3 h-3" /> New
                  </button>
                )}
              </div>

              {isAddingCategory ? (
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={newCategoryName}
                    placeholder="e.g., Fitness"
                    aria-label="New category name"
                    onChange={(e) => setNewCategoryName(e.target.value)}
                    className="flex-1 min-w-0 px-2.5 py-2 text-sm bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)] rounded-lg focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                  />
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={!newCategoryName.trim()}
                    onClick={async () => {
                      if (!newCategoryName.trim() || !onAddCategory) return;
                      try {
                        const created = await onAddCategory({ name: newCategoryName.trim() });
                        setCategory(created.id);
                        setNewCategoryName('');
                        setIsAddingCategory(false);
                      } catch {
                        // ignore
                      }
                    }}
                  >
                    Add
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setIsAddingCategory(false);
                      setNewCategoryName('');
                    }}
                  >
                    Cancel
                  </Button>
                </div>
              ) : (
                <Select
                  id="create-task-category"
                  value={category}
                  onChange={setCategory}
                  options={categories.map((cat) => ({
                    value: cat.id,
                    label: cat.name,
                    dotColor:
                      cat.color ||
                      (cat.id === 'work'
                        ? 'var(--cat-work)'
                        : cat.id === 'personal'
                          ? 'var(--cat-personal)'
                          : cat.id === 'learning'
                            ? 'var(--cat-learning)'
                            : cat.id === 'wellness'
                              ? 'var(--cat-wellness)'
                              : 'var(--accent)'),
                    suffix: cat.isCustom ? '★' : undefined,
                  }))}
                />
              )}
            </div>

            <div>
              <Select<'high' | 'medium' | 'low' | ''>
                id="create-task-priority"
                label="Priority Level"
                value={priority}
                onChange={setPriority}
                options={[
                  { value: '', label: 'None', dotColor: 'var(--faint)' },
                  { value: 'low', label: 'Low', dotColor: 'var(--accent)' },
                  { value: 'medium', label: 'Medium', dotColor: 'var(--amber)' },
                  { value: 'high', label: 'High', dotColor: 'var(--red)' },
                ]}
              />
            </div>
          </div>

          <div className="rounded-xl border border-[var(--line)] bg-[var(--canvas)] p-3 space-y-2">
            <div className="flex items-center gap-2 text-[12px] font-semibold text-[var(--ink)]">
              <Sparkles className="w-3.5 h-3.5 text-[var(--accent)]" />
              Smart suggestions (rules)
            </div>
            {title.trim() && (
              <div className="text-[12px] text-[var(--muted)] flex flex-wrap items-center gap-2">
                <span>Suggested priority: <strong className="text-[var(--ink)]">{prioritySuggestion.priority}</strong> ({prioritySuggestion.reason})</span>
                {priority !== prioritySuggestion.priority && (
                  <button type="button" className="text-[var(--accent)] font-semibold hover:underline cursor-pointer" onClick={() => setPriority(prioritySuggestion.priority)}>Apply</button>
                )}
              </div>
            )}
            {vague && <p className="text-[12px] text-[var(--amber)]">Title looks vague. Add an action + object (e.g., “Call dentist to reschedule appointment”).</p>}
            {deadlineWarnings.map((w) => <p key={w} className="text-[12px] text-[var(--amber)]">{w}</p>)}
            {conflicts.length > 0 && <p className="text-[12px] text-[var(--amber)]">Time conflict: another active task is already due at {dueTime} on {dueDate} ({conflicts[0].title}{conflicts.length > 1 ? ` +${conflicts.length - 1} more` : ''}).</p>}
            {duplicates.length > 0 && <p className="text-[12px] text-[var(--amber)]">Possible duplicate: {duplicates.map((d) => `"${d.title}"`).join(', ')}.</p>}
            {title.trim() && (
              <p className="text-[12px] text-[var(--muted)]">Checkpoint ideas: {checkpoints.join(' · ')}.</p>
            )}
          </div>

          <div className="pt-4 border-t border-[var(--line)] flex items-center justify-end gap-2.5">
            <Button type="button" variant="secondary" size="md" onClick={onClose}>
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={!isFormValid}
              aria-label="Create Task"
            >
              Create Task
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
