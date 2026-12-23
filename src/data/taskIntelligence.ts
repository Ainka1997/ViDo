import type { SampleTask } from './sampleTasks';
import { getTodayDateString, getCurrentTimeString } from '../utils/dateUtils';

export type RiskLevel = 'low' | 'medium' | 'high';

export interface TaskSuggestion {
  kind: 'priority' | 'deadline' | 'duplicate' | 'stale' | 'schedule' | 'conflict' | 'quality' | 'checkpoints' | 'rollover' | 'next';
  level: 'info' | 'warning' | 'success';
  title: string;
  reason: string;
  actionLabel?: string;
}

export interface PrioritySuggestion {
  priority: 'high' | 'medium' | 'low';
  reason: string;
}

const IMPORTANT = ['exam', 'client', 'submit', 'payment', 'pay', 'invoice', 'interview', 'deadline', 'tax', 'doctor', 'medical', 'legal', 'passport'];

function norm(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9\s]/g, ' ').replace(/\s+/g, ' ').trim();
}

function daysBetween(a: string, b: string): number {
  const da = new Date(`${a}T00:00:00`);
  const db = new Date(`${b}T00:00:00`);
  return Math.round((db.getTime() - da.getTime()) / 86400000);
}

function tokenSet(text: string): Set<string> {
  return new Set(norm(text).split(' ').filter((t) => t.length > 2));
}

function similarity(a: string, b: string): number {
  const aa = tokenSet(a); const bb = tokenSet(b);
  if (aa.size === 0 || bb.size === 0) return 0;
  let inter = 0;
  for (const t of aa) if (bb.has(t)) inter++;
  return inter / Math.max(aa.size, bb.size);
}

export function suggestPriority(input: { title: string; description?: string; dueDate?: string; now?: Date }): PrioritySuggestion {
  const now = input.now ?? new Date();
  const today = getTodayDateString(now);
  const text = `${input.title} ${input.description || ''}`.toLowerCase();
  const important = IMPORTANT.some((k) => text.includes(k));
  if (input.dueDate) {
    const diff = daysBetween(today, input.dueDate);
    if (diff < 0 || diff === 0 || (important && diff <= 2)) {
      return { priority: 'high', reason: diff < 0 ? 'Overdue date selected.' : diff === 0 ? 'Due today.' : 'Important keyword and due very soon.' };
    }
    if (diff <= 3) return { priority: important ? 'high' : 'medium', reason: important ? 'Important keyword and due soon.' : 'Due within 3 days.' };
  }
  if (important) return { priority: 'high', reason: 'Contains an important keyword.' };
  return { priority: 'low', reason: 'No near deadline detected.' };
}

export function getDeadlineWarnings(input: { startDate?: string; dueDate?: string; dueTime?: string; now?: Date }): string[] {
  const now = input.now ?? new Date();
  const today = getTodayDateString(now);
  const current = getCurrentTimeString(now);
  const warnings: string[] = [];
  if (input.dueDate && input.dueDate < today) warnings.push('Due date is in the past.');
  if (input.dueDate === today && input.dueTime && input.dueTime < current) warnings.push('Due time has already passed today.');
  if (input.startDate && input.dueDate && input.startDate > input.dueDate) warnings.push('Start date is after due date.');
  if (input.dueDate) {
    const diff = daysBetween(today, input.dueDate);
    if (diff > 30) warnings.push('Due date is far away (more than 30 days). Consider a nearer checkpoint.');
  }
  return warnings;
}

export function isVagueTitle(title: string): boolean {
  const t = norm(title);
  if (!t) return true;
  const vague = new Set(['task', 'work', 'meeting', 'stuff', 'thing', 'todo', 'check', 'update', 'misc', 'new task']);
  return vague.has(t) || t.split(' ').length < 2;
}

export function suggestCheckpoints(title: string): string[] {
  const t = title.toLowerCase();
  if (/(report|doc|document|proposal|essay)/.test(t)) return ['Draft outline', 'Review/edit', 'Final submit'];
  if (/(email|mail|message)/.test(t)) return ['Draft message', 'Send', 'Follow up'];
  if (/(call|meeting)/.test(t)) return ['Prepare agenda', 'Attend', 'Write follow-up notes'];
  if (/(bug|fix|issue)/.test(t)) return ['Reproduce issue', 'Implement fix', 'Test and close'];
  if (/(study|learn|read)/.test(t)) return ['Start session', 'Practice', 'Summarize notes'];
  return ['Start', 'Mid checkpoint', 'Finish'];
}

export function findDuplicateTasks(title: string, tasks: SampleTask[], dueDate?: string): SampleTask[] {
  const n = norm(title);
  if (n.length < 3) return [];
  return tasks.filter((task) => {
    if (task.isArchived) return false;
    const sameDate = dueDate ? task.dueDate === dueDate : true;
    const sim = similarity(title, task.title);
    const exactish = norm(task.title) === n;
    return (exactish || (sim >= 0.6 && sameDate));
  }).slice(0, 3);
}

export function isStaleTask(task: SampleTask, now = new Date()): boolean {
  if (task.state !== 'active' || task.isArchived) return false;
  const today = getTodayDateString(now);
  const created = task.createdAt ? task.createdAt.slice(0, 10) : task.dueDate;
  const age = daysBetween(created, today);
  const dueSoonOrPast = daysBetween(today, task.dueDate) <= 2;
  const noCheckpoints = !task.checkpoints || task.checkpoints.length <= 1;
  return age >= 3 && dueSoonOrPast && noCheckpoints;
}

export function getTaskRisk(task: SampleTask, now = new Date()): { level: RiskLevel; reasons: string[] } {
  const reasons: string[] = [];
  const today = getTodayDateString(now);
  const current = getCurrentTimeString(now);
  if (task.state === 'completed' || task.isArchived) return { level: 'low', reasons };
  const dueDiff = daysBetween(today, task.dueDate);
  if (dueDiff < 0) reasons.push('Overdue');
  if (dueDiff === 0 && task.dueTime && task.dueTime < current) reasons.push('Due time passed');
  if (dueDiff === 0 && !reasons.includes('Due time passed')) reasons.push('Due today');
  if (task.priority === 'high' && dueDiff <= 2) reasons.push('High priority near deadline');
  if (isStaleTask(task, now)) reasons.push('Stale (no recent progress)');
  let level: RiskLevel = 'low';
  if (reasons.some((r) => /Overdue|passed/.test(r))) level = 'high';
  else if (reasons.length > 0) level = 'medium';
  return { level, reasons };
}

export function rankNextTasks(tasks: SampleTask[], now = new Date()): SampleTask[] {
  const today = getTodayDateString(now);
  const current = getCurrentTimeString(now);
  const score = (t: SampleTask) => {
    if (t.state !== 'active' || t.isArchived) return Infinity;
    const dueDiff = daysBetween(today, t.dueDate);
    const overdue = dueDiff < 0 ? 0 : dueDiff === 0 ? 1 : 2;
    const time = t.dueTime || '23:59';
    const overdueTime = (dueDiff === 0 && time < current) ? -1 : 0;
    const prio = t.priority === 'high' ? 0 : t.priority === 'medium' ? 1 : 2;
    return overdueTime * 1000 + overdue * 100 + prio * 10 + Math.max(dueDiff, -30);
  };
  return [...tasks].filter((t) => t.state === 'active' && !t.isArchived).sort((a, b) => score(a) - score(b) || (a.dueTime || '23:59').localeCompare(b.dueTime || '23:59'));
}

export function suggestReschedule(task: SampleTask, now = new Date()): string | null {
  const today = getTodayDateString(now);
  const current = getCurrentTimeString(now);
  if (task.state !== 'active' || task.isArchived) return null;
  if (task.dueDate < today) return `Overdue: reschedule to today (${today}) or tomorrow.`;
  if (task.dueDate === today && task.dueTime && task.dueTime < current) return 'Due time passed today: move to a later time or tomorrow.';
  return null;
}

export function detectConflicts(task: Pick<SampleTask, 'id' | 'dueDate' | 'dueTime' | 'state' | 'isArchived'>, tasks: SampleTask[]): SampleTask[] {
  if (!task.dueTime || task.state !== 'active') return [];
  return tasks.filter((t) => t.id !== task.id && t.state === 'active' && !t.isArchived && t.dueDate === task.dueDate && t.dueTime === task.dueTime);
}

export function getWorkloadLabel(tasks: SampleTask[], now = new Date()): { label: 'Light' | 'Balanced' | 'Overloaded'; reason: string } {
  const today = getTodayDateString(now);
  const active = tasks.filter((t) => t.state === 'active' && !t.isArchived);
  const overdue = active.filter((t) => t.dueDate < today).length;
  const dueToday = active.filter((t) => t.dueDate === today).length;
  const high = active.filter((t) => t.priority === 'high').length;
  const score = overdue * 2 + dueToday + Math.max(0, high - 2);
  if (score >= 7) return { label: 'Overloaded', reason: `${overdue} overdue, ${dueToday} due today, ${high} high priority.` };
  if (score >= 3) return { label: 'Balanced', reason: `${overdue} overdue, ${dueToday} due today, ${high} high priority.` };
  return { label: 'Light', reason: `${overdue} overdue, ${dueToday} due today, ${high} high priority.` };
}

export function rolloverSuggestions(tasks: SampleTask[], now = new Date()): SampleTask[] {
  const today = getTodayDateString(now);
  return tasks.filter((t) => t.state === 'active' && !t.isArchived && t.dueDate < today);
}

export function nextRecurringDueDate(dueDate: string, recurrence: 'daily' | 'weekly' | 'weekdays' | 'monthly'): string {
  const d = new Date(`${dueDate}T00:00:00`);
  const step = recurrence === 'daily' ? 1 : recurrence === 'weekly' ? 7 : 1;
  if (recurrence === 'weekdays') {
    do { d.setDate(d.getDate() + 1); } while ([0, 6].includes(d.getDay()));
  } else if (recurrence === 'monthly') {
    const day = d.getDate();
    d.setMonth(d.getMonth() + 1);
    if (d.getDate() !== day) d.setDate(0);
  } else {
    d.setDate(d.getDate() + step);
  }
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const da = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${da}`;
}

export function buildDailyPlan(tasks: SampleTask[], now = new Date(), limit = 5): SampleTask[] {
  return rankNextTasks(tasks, now).slice(0, limit);
}
