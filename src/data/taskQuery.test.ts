import { describe, it, expect } from 'vitest';
import { answerTaskQuery, parseTaskQuery } from './taskQuery';
import type { SampleTask } from './sampleTasks';

const TODAY = '2026-12-23';

const TASKS: SampleTask[] = [
  {
    id: 't-jan-1',
    title: 'Kickoff planning',
    dueDate: '2026-01-10',
    dueTime: '09:00',
    priority: 'high',
    state: 'completed',
    category: 'work',
    createdAt: '2026-01-01T08:00:00Z',
  },
  {
    id: 't-jan-2',
    title: 'Renew gym pass',
    dueDate: '2026-01-22',
    priority: 'low',
    state: 'active',
    category: 'personal',
    createdAt: '2026-01-02T08:00:00Z',
  },
  {
    id: 't-jan-archived',
    title: 'Old archived task',
    dueDate: '2026-01-15',
    priority: 'low',
    state: 'completed',
    category: 'personal',
    isArchived: true,
    createdAt: '2026-01-02T08:00:00Z',
  },
  {
    id: 't-nov-1',
    title: 'Budget review',
    dueDate: '2026-11-28',
    dueTime: '14:00',
    priority: 'high',
    state: 'completed',
    category: 'work',
    createdAt: '2026-11-20T08:00:00Z',
  },
  {
    id: 't-dec-overdue',
    title: 'Submit tax form',
    dueDate: '2026-12-20',
    priority: 'high',
    state: 'active',
    category: 'personal',
    createdAt: '2026-12-10T08:00:00Z',
  },
  {
    id: 't-dec-today',
    title: 'Daily standup',
    dueDate: '2026-12-23',
    dueTime: '10:00',
    priority: 'medium',
    state: 'active',
    category: 'work',
    createdAt: '2026-12-20T08:00:00Z',
  },
  {
    id: 't-dec-tomorrow',
    title: 'Call dentist',
    dueDate: '2026-12-24',
    dueTime: '11:30',
    priority: 'medium',
    state: 'active',
    category: 'personal',
    createdAt: '2026-12-22T08:00:00Z',
  },
  {
    id: 't-next-jan',
    title: '2027 roadmap draft',
    dueDate: '2027-01-05',
    priority: 'high',
    state: 'active',
    category: 'work',
    createdAt: '2026-12-20T08:00:00Z',
  },
];

describe('taskQuery', () => {
  it('answers tomorrow queries including common typos', () => {
    const result = answerTaskQuery(TASKS, 'what are my tasks tommorow?', TODAY);
    expect(result).not.toBeNull();
    expect(result!.tasks.map((t) => t.title)).toEqual(['Call dentist']);
    expect(result!.text).toContain('Tomorrow (2026-12-24): 1 task');
  });

  it('counts and lists total non-archived tasks in a named month', () => {
    const result = answerTaskQuery(TASKS, 'total task in january', TODAY);
    expect(result).not.toBeNull();
    expect(result!.tasks.map((t) => t.id)).toEqual(['t-jan-1', 't-jan-2']);
    expect(result!.text).toContain('January 2026 (2026-01-01 to 2026-01-31): 2 tasks (1 active, 1 completed)');
    expect(result!.text).not.toContain('Old archived task');
  });

  it('supports explicit year for a month query', () => {
    const result = answerTaskQuery(TASKS, 'tasks in January 2027', TODAY);
    expect(result).not.toBeNull();
    expect(result!.tasks.map((t) => t.title)).toEqual(['2027 roadmap draft']);
  });

  it('suggests matching tasks from another year when current year month is empty', () => {
    const only2027 = TASKS.filter((t) => t.id === 't-next-jan');
    const result = answerTaskQuery(only2027, 'total tasks in January', TODAY);
    expect(result).not.toBeNull();
    expect(result!.tasks).toHaveLength(0);
    expect(result!.text).toContain('I found 1 task in January 2027');
  });

  it('handles "month back" as the rolling past month through today', () => {
    const result = answerTaskQuery(TASKS, 'show tasks from a month back', TODAY);
    expect(result).not.toBeNull();
    expect(result!.query.startDate).toBe('2026-11-23');
    expect(result!.query.endDate).toBe('2026-12-23');
    expect(result!.tasks.map((t) => t.id)).toEqual(['t-nov-1', 't-dec-overdue', 't-dec-today']);
  });

  it('distinguishes calendar "last month" from rolling "month back"', () => {
    const q = parseTaskQuery('completed tasks last month', TODAY);
    expect(q).toMatchObject({
      startDate: '2026-11-01',
      endDate: '2026-11-30',
      stateFilter: 'completed',
    });
    const result = answerTaskQuery(TASKS, 'completed tasks last month', TODAY);
    expect(result!.tasks.map((t) => t.title)).toEqual(['Budget review']);
  });

  it('does not confuse modal verb "may" with the month May', () => {
    expect(parseTaskQuery('may i see my tasks?', TODAY)).toBeNull();
    expect(parseTaskQuery('tasks in may', TODAY)).toMatchObject({
      startDate: '2026-05-01',
      endDate: '2026-05-31',
    });
  });

  it('handles overdue, next month, and explicit date ranges', () => {
    expect(answerTaskQuery(TASKS, 'what tasks are overdue?', TODAY)!.tasks.map((t) => t.title)).toEqual(['Renew gym pass', 'Submit tax form']);
    expect(answerTaskQuery(TASKS, 'tasks next month', TODAY)!.tasks.map((t) => t.title)).toEqual(['2027 roadmap draft']);
    expect(answerTaskQuery(TASKS, 'tasks between 2026-12-20 and 2026-12-24', TODAY)!.tasks.map((t) => t.id)).toEqual([
      't-dec-overdue',
      't-dec-today',
      't-dec-tomorrow',
    ]);
  });

  it('filters by priority combined with a time range', () => {
    const result = answerTaskQuery(TASKS, 'high priority tasks in january', TODAY);
    expect(result!.tasks.map((t) => t.title)).toEqual(['Kickoff planning']);
  });

  it('handles relative day offsets and weeks', () => {
    expect(parseTaskQuery('tasks 3 days ago', TODAY)).toMatchObject({
      startDate: '2026-12-20',
      endDate: '2026-12-20',
    });
    expect(parseTaskQuery('tasks in the last 7 days', TODAY)).toMatchObject({
      startDate: '2026-12-17',
      endDate: '2026-12-23',
    });
    expect(parseTaskQuery('tasks next week', TODAY)).toMatchObject({
      startDate: '2026-12-28',
      endDate: '2027-01-03',
    });
  });
});
