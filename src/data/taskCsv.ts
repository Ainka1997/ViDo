import type {
  SampleTask,
  TaskCategory,
  TaskCheckpoint,
  TaskPriority,
  TaskState,
} from './sampleTasks';
import { DEFAULT_CATEGORIES, type UserCategory } from './categories';

/**
 * Pure CSV serialization helpers for exporting and importing tasks.
 *
 * Format: RFC 4180 style (comma separated, double-quote escaping, CRLF rows).
 * Columns are matched by header name on import, so column order does not matter
 * and spreadsheet users may drop optional columns entirely.
 */

export const TASK_CSV_COLUMNS = [
  'id',
  'title',
  'description',
  'startDate',
  'dueDate',
  'dueTime',
  'priority',
  'state',
  'category',
  'createdAt',
  'completedAt',
  'isArchived',
  'checkpoints',
] as const;

export type TaskCsvColumn = (typeof TASK_CSV_COLUMNS)[number];

const REQUIRED_COLUMNS: TaskCsvColumn[] = ['title', 'dueDate', 'category'];

const PRIORITIES: TaskPriority[] = ['high', 'medium', 'low'];
const STATES: TaskState[] = ['active', 'completed'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;

// Cells starting with these characters are interpreted as formulas by
// spreadsheet apps (CSV injection). They are prefixed with a single quote on
// export and the quote is stripped again on import.
const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

const escapeCell = (raw: string): string => {
  const value = FORMULA_TRIGGER_RE.test(raw) ? `'${raw}` : raw;
  return /[",\r\n]/.test(value) || value !== value.trim()
    ? `"${value.replace(/"/g, '""')}"`
    : value;
};

const taskToCells = (task: SampleTask): Record<TaskCsvColumn, string> => ({
  id: task.id,
  title: task.title,
  description: task.description ?? '',
  startDate: task.startDate ?? '',
  dueDate: task.dueDate,
  dueTime: task.dueTime ?? '',
  priority: task.priority ?? '',
  state: task.state,
  category: task.category,
  createdAt: task.createdAt,
  completedAt: task.completedAt ?? '',
  isArchived: task.isArchived ? 'true' : 'false',
  checkpoints:
    task.checkpoints && task.checkpoints.length > 0 ? JSON.stringify(task.checkpoints) : '',
});

export const tasksToCsv = (tasks: SampleTask[]): string => {
  const header = TASK_CSV_COLUMNS.join(',');
  const rows = tasks.map((task) => {
    const cells = taskToCells(task);
    return TASK_CSV_COLUMNS.map((col) => escapeCell(cells[col])).join(',');
  });
  return [header, ...rows].join('\r\n') + '\r\n';
};

export const buildTaskCsvFilename = (dateStr: string): string => `vido-tasks-${dateStr}.csv`;

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

/** Parses CSV text into rows of raw string cells (RFC 4180). */
export const parseCsvRows = (text: string): string[][] => {
  const input = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < input.length; i++) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && input[i + 1] === '\n') i++;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  if (cell !== '' || row.length > 0) {
    row.push(cell);
    rows.push(row);
  }

  // Drop fully blank lines
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
};

// ---------------------------------------------------------------------------
// Import
// ---------------------------------------------------------------------------

export interface TaskCsvRowError {
  /** 1-based line number in the spreadsheet (header is row 1). */
  row: number;
  message: string;
}

export interface TaskCsvParseResult {
  tasks: SampleTask[];
  errors: TaskCsvRowError[];
}

export interface ParseTasksCsvOptions {
  /** Timestamp used for createdAt when the column is missing or empty. */
  now?: string;
  /** Generates ids for rows without one. */
  generateId?: (index: number) => string;
  /**
   * Categories a task may use. The category cell may hold a category id or its
   * display name (case-insensitive). Defaults to the built-in categories.
   */
  categories?: Pick<UserCategory, 'id' | 'name'>[];
}

const unescapeCell = (value: string): string =>
  value.startsWith("'") && FORMULA_TRIGGER_RE.test(value.slice(1)) ? value.slice(1) : value;

const parseCheckpoints = (raw: string): TaskCheckpoint[] | null => {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return null;
    const valid = parsed.every(
      (cp) =>
        cp !== null &&
        typeof cp === 'object' &&
        typeof (cp as TaskCheckpoint).id === 'string' &&
        typeof (cp as TaskCheckpoint).timestamp === 'string' &&
        typeof (cp as TaskCheckpoint).note === 'string'
    );
    if (!valid) return null;
    return (parsed as TaskCheckpoint[]).map(({ id, timestamp, note }) => ({ id, timestamp, note }));
  } catch {
    return null;
  }
};

const parseBoolean = (raw: string): boolean | null => {
  const v = raw.toLowerCase();
  if (v === '' || v === 'false' || v === 'no' || v === '0') return false;
  if (v === 'true' || v === 'yes' || v === '1') return true;
  return null;
};

export const parseTasksCsv = (
  text: string,
  options: ParseTasksCsvOptions = {}
): TaskCsvParseResult => {
  const now = options.now ?? new Date().toISOString();
  const stamp = Date.now().toString(36);
  const generateId = options.generateId ?? ((i: number) => `task-import-${stamp}-${i}`);
  const categories = options.categories ?? DEFAULT_CATEGORIES;
  const categoryLookup = new Map<string, TaskCategory>();
  categories.forEach((c) => {
    categoryLookup.set(c.name.trim().toLowerCase(), c.id);
  });
  // Ids win over display names when both match
  categories.forEach((c) => {
    categoryLookup.set(c.id.toLowerCase(), c.id);
  });

  const rows = parseCsvRows(text);
  if (rows.length === 0) {
    return { tasks: [], errors: [{ row: 1, message: 'The file is empty.' }] };
  }

  const header = rows[0].map((h) => h.trim().toLowerCase());
  const columnIndex = new Map<TaskCsvColumn, number>();
  TASK_CSV_COLUMNS.forEach((col) => {
    const idx = header.indexOf(col.toLowerCase());
    if (idx !== -1) columnIndex.set(col, idx);
  });

  const missing = REQUIRED_COLUMNS.filter((col) => !columnIndex.has(col));
  if (missing.length > 0) {
    return {
      tasks: [],
      errors: [{ row: 1, message: `Missing required column(s): ${missing.join(', ')}.` }],
    };
  }

  const tasks: SampleTask[] = [];
  const errors: TaskCsvRowError[] = [];
  const seenIds = new Set<string>();

  rows.slice(1).forEach((cells, i) => {
    const rowNumber = i + 2;
    const get = (col: TaskCsvColumn): string => {
      const idx = columnIndex.get(col);
      return idx === undefined ? '' : unescapeCell((cells[idx] ?? '').trim());
    };
    const fail = (message: string) => errors.push({ row: rowNumber, message });

    const title = get('title');
    if (!title) return fail('Title is required.');

    const dueDate = get('dueDate');
    if (!DATE_RE.test(dueDate) || Number.isNaN(Date.parse(dueDate))) {
      return fail(`Invalid dueDate "${dueDate}" (expected YYYY-MM-DD).`);
    }

    const dueTime = get('dueTime');
    if (dueTime && !TIME_RE.test(dueTime)) {
      return fail(`Invalid dueTime "${dueTime}" (expected HH:mm).`);
    }

    const startDate = get('startDate');
    if (startDate && (!DATE_RE.test(startDate) || Number.isNaN(Date.parse(startDate)))) {
      return fail(`Invalid startDate "${startDate}" (expected YYYY-MM-DD).`);
    }

    const category = categoryLookup.get(get('category').toLowerCase());
    if (!category) {
      return fail(
        `Unknown category "${get('category')}" (expected one of: ${categories
          .map((c) => c.id)
          .join(', ')}).`
      );
    }

    const priorityRaw = get('priority').toLowerCase();
    if (priorityRaw && !PRIORITIES.includes(priorityRaw as TaskPriority)) {
      return fail(`Invalid priority "${get('priority')}" (expected ${PRIORITIES.join(', ')}).`);
    }

    const stateRaw = get('state').toLowerCase() || 'active';
    if (!STATES.includes(stateRaw as TaskState)) {
      return fail(`Invalid state "${get('state')}" (expected ${STATES.join(', ')}).`);
    }
    const state = stateRaw as TaskState;

    const isArchived = parseBoolean(get('isArchived'));
    if (isArchived === null) {
      return fail(`Invalid isArchived "${get('isArchived')}" (expected true or false).`);
    }

    let checkpoints: TaskCheckpoint[] | undefined;
    const checkpointsRaw = get('checkpoints');
    if (checkpointsRaw) {
      const parsed = parseCheckpoints(checkpointsRaw);
      if (!parsed) return fail('Invalid checkpoints value (expected a JSON list of checkpoints).');
      checkpoints = parsed;
    }

    let id = get('id');
    if (id && seenIds.has(id)) {
      return fail(`Duplicate id "${id}" in file.`);
    }
    if (!id) id = generateId(i);
    seenIds.add(id);

    const completedAt = get('completedAt');
    const task: SampleTask = {
      id,
      title,
      dueDate,
      state,
      category,
      createdAt: get('createdAt') || now,
    };
    const description = get('description');
    if (description) task.description = description;
    if (startDate) task.startDate = startDate;
    if (dueTime) task.dueTime = dueTime;
    if (priorityRaw) task.priority = priorityRaw as TaskPriority;
    if (state === 'completed') task.completedAt = completedAt || now;
    if (isArchived) task.isArchived = true;
    if (checkpoints) task.checkpoints = checkpoints;

    tasks.push(task);
  });

  return { tasks, errors };
};

// ---------------------------------------------------------------------------
// Merge
// ---------------------------------------------------------------------------

export interface TaskMergeResult {
  tasks: SampleTask[];
  added: number;
  updated: number;
}

/**
 * Merges imported tasks into an existing list. Tasks whose id already exists
 * replace the existing entry in place; all others are prepended.
 */
export const mergeImportedTasks = (
  existing: SampleTask[],
  imported: SampleTask[]
): TaskMergeResult => {
  const importedById = new Map(imported.map((t) => [t.id, t]));
  const existingIds = new Set(existing.map((t) => t.id));

  let updated = 0;
  const merged = existing.map((t) => {
    const replacement = importedById.get(t.id);
    if (replacement) {
      updated++;
      return replacement;
    }
    return t;
  });

  const newTasks = imported.filter((t) => !existingIds.has(t.id));
  return { tasks: [...newTasks, ...merged], added: newTasks.length, updated };
};
