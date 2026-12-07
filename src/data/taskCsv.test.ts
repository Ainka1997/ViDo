import { describe, it, expect } from 'vitest';
import { SAMPLE_TASKS, SampleTask } from './sampleTasks';
import {
  TASK_CSV_COLUMNS,
  buildTaskCsvFilename,
  mergeImportedTasks,
  parseCsvRows,
  parseTasksCsv,
  tasksToCsv,
} from './taskCsv';

const NOW = '2026-11-17T12:00:00Z';
const opts = { now: NOW, generateId: (i: number) => `gen-${i}` };

describe('taskCsv', () => {
  describe('tasksToCsv', () => {
    it('writes a header row with every column', () => {
      const csv = tasksToCsv([]);
      expect(csv).toBe(TASK_CSV_COLUMNS.join(',') + '\r\n');
    });

    it('quotes commas, quotes and newlines', () => {
      const task: SampleTask = {
        id: 't1',
        title: 'Call "Sam", then email',
        description: 'Line one\nLine two',
        dueDate: '2026-11-20',
        state: 'active',
        category: 'work',
        createdAt: NOW,
      };
      const csv = tasksToCsv([task]);
      expect(csv).toContain('"Call ""Sam"", then email"');
      expect(csv).toContain('"Line one\nLine two"');
    });

    it('neutralises spreadsheet formulas', () => {
      const task: SampleTask = {
        id: 't1',
        title: '=HYPERLINK("http://evil")',
        dueDate: '2026-11-20',
        state: 'active',
        category: 'work',
        createdAt: NOW,
      };
      const csv = tasksToCsv([task]);
      expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
      expect(parseTasksCsv(csv, opts).tasks[0].title).toBe('=HYPERLINK("http://evil")');
    });
  });

  it('round-trips the full sample dataset without loss', () => {
    const { tasks, errors } = parseTasksCsv(tasksToCsv(SAMPLE_TASKS), opts);
    expect(errors).toEqual([]);
    expect(tasks).toEqual(SAMPLE_TASKS);
  });

  describe('parseCsvRows', () => {
    it('handles BOM, CRLF, quoted newlines and blank lines', () => {
      const rows = parseCsvRows('﻿a,b\r\n"x\r\ny",2\r\n\r\n3,"q""q"');
      expect(rows).toEqual([
        ['a', 'b'],
        ['x\r\ny', '2'],
        ['3', 'q"q'],
      ]);
    });
  });

  describe('parseTasksCsv', () => {
    it('accepts a minimal hand-written file with any column order and case', () => {
      const csv = 'Category,Title,DueDate\nhome,Fix sink,2026-11-20\nWORK,Ship it,2026-11-21';
      const { tasks, errors } = parseTasksCsv(csv, opts);
      expect(errors).toEqual([]);
      expect(tasks).toEqual([
        { id: 'gen-0', title: 'Fix sink', dueDate: '2026-11-20', state: 'active', category: 'home', createdAt: NOW },
        { id: 'gen-1', title: 'Ship it', dueDate: '2026-11-21', state: 'active', category: 'work', createdAt: NOW },
      ]);
    });

    it('reports missing required columns', () => {
      const { tasks, errors } = parseTasksCsv('title,dueDate\nA,2026-11-20', opts);
      expect(tasks).toEqual([]);
      expect(errors[0].message).toMatch(/category/);
    });

    it('reports an empty file', () => {
      expect(parseTasksCsv('', opts).errors[0].message).toMatch(/empty/i);
    });

    it('skips invalid rows and reports their spreadsheet row numbers', () => {
      const csv = [
        'id,title,dueDate,dueTime,priority,state,category,isArchived,checkpoints',
        'a,Good,2026-11-20,09:30,high,active,work,false,',
        'b,,2026-11-20,,,,work,,',
        'c,Bad date,20/11/2026,,,,work,,',
        'd,Bad time,2026-11-20,25:00,,,work,,',
        'e,Bad priority,2026-11-20,,urgent,,work,,',
        'f,Bad state,2026-11-20,,,doing,work,,',
        'g,Bad category,2026-11-20,,,,school,,',
        'h,Bad archived,2026-11-20,,,,work,maybe,',
        'i,Bad checkpoints,2026-11-20,,,,work,,not-json',
        'a,Duplicate,2026-11-20,,,,work,,',
      ].join('\n');
      const { tasks, errors } = parseTasksCsv(csv, opts);
      expect(tasks.map((t) => t.id)).toEqual(['a']);
      expect(errors.map((e) => e.row)).toEqual([3, 4, 5, 6, 7, 8, 9, 10, 11]);
    });

    it('accepts category display names and custom categories', () => {
      const csv = [
        'title,dueDate,category',
        'Laundry,2026-11-20,Household',
        'Practice scales,2026-11-21,Music Practice',
        'Unknown,2026-11-22,school',
      ].join('\n');
      const { tasks, errors } = parseTasksCsv(csv, {
        ...opts,
        categories: [
          { id: 'home', name: 'Household' },
          { id: 'music-practice', name: 'Music Practice' },
        ],
      });
      expect(tasks.map((t) => t.category)).toEqual(['home', 'music-practice']);
      expect(errors).toEqual([
        { row: 4, message: 'Unknown category "school" (expected one of: home, music-practice).' },
      ]);
    });

    it('reads and validates startDate', () => {
      const csv = [
        'title,startDate,dueDate,category',
        'Planned,2026-11-18,2026-11-20,work',
        'Bad start,18-11-2026,2026-11-20,work',
      ].join('\n');
      const { tasks, errors } = parseTasksCsv(csv, opts);
      expect(tasks[0].startDate).toBe('2026-11-18');
      expect(errors.map((e) => e.row)).toEqual([3]);
    });

    it('defaults completedAt for completed tasks without one', () => {
      const csv = 'title,dueDate,category,state\nDone,2026-11-10,home,completed';
      expect(parseTasksCsv(csv, opts).tasks[0].completedAt).toBe(NOW);
    });
  });

  describe('mergeImportedTasks', () => {
    it('updates tasks with matching ids and prepends new ones', () => {
      const existing = SAMPLE_TASKS.slice(0, 2);
      const updatedTask = { ...existing[1], title: 'Renamed' };
      const newTask: SampleTask = {
        id: 'new-1',
        title: 'Brand new',
        dueDate: '2026-11-25',
        state: 'active',
        category: 'personal',
        createdAt: NOW,
      };

      const result = mergeImportedTasks(existing, [updatedTask, newTask]);
      expect(result.added).toBe(1);
      expect(result.updated).toBe(1);
      expect(result.tasks.map((t) => t.id)).toEqual(['new-1', existing[0].id, existing[1].id]);
      expect(result.tasks[2].title).toBe('Renamed');
    });
  });

  it('builds a dated filename', () => {
    expect(buildTaskCsvFilename('2026-11-17')).toBe('vido-tasks-2026-11-17.csv');
  });
});
