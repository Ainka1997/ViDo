import type { SampleTask } from './sampleTasks';

export interface ParsedTaskQuery {
  kind: 'range' | 'overdue' | 'upcoming' | 'all';
  label: string;
  startDate?: string;
  endDate?: string;
  monthIndex?: number;
  year?: number;
  yearExplicit?: boolean;
  stateFilter?: 'active' | 'completed' | 'archived' | 'all';
  priorityFilter?: 'high' | 'medium' | 'low';
  countOnly: boolean;
}

export interface TaskQueryResult {
  query: ParsedTaskQuery;
  tasks: SampleTask[];
  text: string;
}

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

const MONTH_MAP: Record<string, number> = {
  jan: 0, january: 0,
  feb: 1, february: 1,
  mar: 2, march: 2,
  apr: 3, april: 3,
  may: 4,
  jun: 5, june: 5,
  jul: 6, july: 6,
  aug: 7, august: 7,
  sep: 8, sept: 8, september: 8,
  oct: 9, october: 9,
  nov: 10, november: 10,
  dec: 11, december: 11,
};

const WEEKDAY_MAP: Record<string, number> = {
  sun: 0, sunday: 0,
  mon: 1, monday: 1,
  tue: 2, tues: 2, tuesday: 2,
  wed: 3, wednesday: 3,
  thu: 4, thur: 4, thurs: 4, thursday: 4,
  fri: 5, friday: 5,
  sat: 6, saturday: 6,
};

const NUMBER_WORDS: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5,
  six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};

const MONTH_TOKEN =
  '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';

const WEEKDAY_TOKEN =
  '(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thurs?|fri|sat|sun)';

const COUNT_TOKEN = '(\\d+|a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)';

function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function addDays(iso: string, delta: number): string {
  const dt = parseLocalDate(iso);
  dt.setDate(dt.getDate() + delta);
  return toIsoDate(dt);
}

function addMonths(iso: string, delta: number): string {
  const dt = parseLocalDate(iso);
  const originalDay = dt.getDate();
  dt.setDate(1);
  dt.setMonth(dt.getMonth() + delta);
  const lastDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(originalDay, lastDay));
  return toIsoDate(dt);
}

function monthBounds(year: number, monthIndex: number): { startDate: string; endDate: string } {
  const start = new Date(year, monthIndex, 1);
  const end = new Date(year, monthIndex + 1, 0);
  return { startDate: toIsoDate(start), endDate: toIsoDate(end) };
}

function weekBounds(iso: string, offsetWeeks = 0): { startDate: string; endDate: string } {
  const dt = parseLocalDate(iso);
  const day = dt.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  dt.setDate(dt.getDate() + diffToMonday + offsetWeeks * 7);
  const start = toIsoDate(dt);
  dt.setDate(dt.getDate() + 6);
  const end = toIsoDate(dt);
  return { startDate: start, endDate: end };
}

function parseCountToken(raw: string | undefined): number {
  if (!raw) return 1;
  const lower = raw.toLowerCase();
  if (lower in NUMBER_WORDS) return NUMBER_WORDS[lower];
  const n = Number(lower);
  return Number.isFinite(n) && n > 0 ? n : 1;
}

function formatReadableDate(iso: string): string {
  const dt = parseLocalDate(iso);
  return dt.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric' });
}

function parseSingleExplicitDate(raw: string, defaultYear: number): string | undefined {
  const text = raw.trim();
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (iso) {
    const dt = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (!Number.isNaN(dt.getTime()) && dt.getMonth() === Number(iso[2]) - 1) return toIsoDate(dt);
    return undefined;
  }

  const slash = text.match(/^(\d{1,2})[/-](\d{1,2})[/-](20\d{2})$/);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    const y = Number(slash[3]);
    const mm = a > 12 ? b : a;
    const dd = a > 12 ? a : b;
    const dt = new Date(y, mm - 1, dd);
    if (!Number.isNaN(dt.getTime()) && dt.getMonth() === mm - 1) return toIsoDate(dt);
    return undefined;
  }

  const dmy = text.match(new RegExp(`^(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_TOKEN}(?:,?\\s*(20\\d{2}))?$`, 'i'));
  if (dmy) {
    const day = Number(dmy[1]);
    const monthIndex = MONTH_MAP[dmy[2].toLowerCase()];
    const year = dmy[3] ? Number(dmy[3]) : defaultYear;
    const dt = new Date(year, monthIndex, day);
    if (!Number.isNaN(dt.getTime()) && dt.getMonth() === monthIndex) return toIsoDate(dt);
    return undefined;
  }

  const mdy = text.match(new RegExp(`^${MONTH_TOKEN}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(20\\d{2}))?$`, 'i'));
  if (mdy) {
    const monthIndex = MONTH_MAP[mdy[1].toLowerCase()];
    const day = Number(mdy[2]);
    const year = mdy[3] ? Number(mdy[3]) : defaultYear;
    const dt = new Date(year, monthIndex, day);
    if (!Number.isNaN(dt.getTime()) && dt.getMonth() === monthIndex) return toIsoDate(dt);
    return undefined;
  }

  return undefined;
}

function getTaskDate(task: SampleTask): string {
  if (task.dueDate) return task.dueDate;
  if (task.completedAt) return task.completedAt.slice(0, 10);
  return '';
}

function detectFilters(lower: string): Pick<ParsedTaskQuery, 'stateFilter' | 'priorityFilter' | 'countOnly'> {
  let stateFilter: ParsedTaskQuery['stateFilter'];
  if (/\barchived\b/.test(lower)) {
    stateFilter = 'archived';
  } else if (/\b(completed|finished|done)\b/.test(lower) && /\b(active|pending|open|incomplete)\b/.test(lower)) {
    stateFilter = 'all';
  } else if (/\b(completed|finished|done)\b/.test(lower)) {
    stateFilter = 'completed';
  } else if (/\b(active|pending|open|incomplete|remaining|left)\b/.test(lower)) {
    stateFilter = 'active';
  }

  let priorityFilter: ParsedTaskQuery['priorityFilter'];
  if (/\b(high|urgent|critical|important)\b/.test(lower)) priorityFilter = 'high';
  else if (/\bmedium\b/.test(lower)) priorityFilter = 'medium';
  else if (/\blow\b/.test(lower)) priorityFilter = 'low';

  const countOnly = /\b(how many|total|count|number of)\b/.test(lower);
  return { stateFilter, priorityFilter, countOnly };
}

function plural(count: number, word: string): string {
  return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function parseTaskQuery(text: string, todayStr: string): ParsedTaskQuery | null {
  const lower = text.toLowerCase().replace(/\s+/g, ' ').trim();
  if (!lower) return null;

  const filters = detectFilters(lower);
  const currentYear = Number(todayStr.slice(0, 4));
  const currentMonth = Number(todayStr.slice(5, 7)) - 1;

  // 1. Explicit date range: "between X and Y" / "from X to Y"
  const betweenMatch = lower.match(/\b(?:between|from)\s+(.+?)\s+(?:and|to|-)\s+([a-z0-9,/\-\s]+?)(?:[?.!]|$)/i);
  if (betweenMatch) {
    const startRaw = betweenMatch[1].replace(/\b(tasks?|for|on)\b/g, '').trim();
    const endRaw = betweenMatch[2].replace(/\b(tasks?|for|on|please)\b.*$/g, '').trim();
    const d1 = parseSingleExplicitDate(startRaw, currentYear);
    const d2 = parseSingleExplicitDate(endRaw, currentYear);
    if (d1 && d2) {
      const [startDate, endDate] = d1 <= d2 ? [d1, d2] : [d2, d1];
      return {
        kind: 'range',
        label: `${formatReadableDate(startDate)} to ${formatReadableDate(endDate)}`,
        startDate,
        endDate,
        ...filters,
      };
    }
  }

  // 2. Relative day phrases (order matters: check multi-word before single-word)
  if (/\bday after tomorrow\b|\bday after tommorow\b/.test(lower)) {
    const d = addDays(todayStr, 2);
    return { kind: 'range', label: 'Day after tomorrow', startDate: d, endDate: d, ...filters };
  }
  if (/\bday before yesterday\b/.test(lower)) {
    const d = addDays(todayStr, -2);
    return { kind: 'range', label: 'Day before yesterday', startDate: d, endDate: d, ...filters };
  }
  if (/\b(tomorrow|tommorow|tomorow|tmrw|tmr)\b/.test(lower)) {
    const d = addDays(todayStr, 1);
    return { kind: 'range', label: 'Tomorrow', startDate: d, endDate: d, ...filters };
  }
  if (/\byesterday\b/.test(lower)) {
    const d = addDays(todayStr, -1);
    return { kind: 'range', label: 'Yesterday', startDate: d, endDate: d, ...filters };
  }
  if (/\b(today|tonight)\b/.test(lower)) {
    return { kind: 'range', label: 'Today', startDate: todayStr, endDate: todayStr, ...filters };
  }

  // 3. Explicit single date in text (ISO, slash, "18 Nov", "November 18")
  const isoMatch = lower.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) {
    const d = parseSingleExplicitDate(isoMatch[1], currentYear);
    if (d) return { kind: 'range', label: formatReadableDate(d), startDate: d, endDate: d, ...filters };
  }

  const slashMatch = lower.match(/\b(\d{1,2}[/-]\d{1,2}[/-]20\d{2})\b/);
  if (slashMatch) {
    const d = parseSingleExplicitDate(slashMatch[1], currentYear);
    if (d) return { kind: 'range', label: formatReadableDate(d), startDate: d, endDate: d, ...filters };
  }

  const dmyMatch = lower.match(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_TOKEN}(?:,?\\s*(20\\d{2}))?\\b`, 'i'));
  if (dmyMatch) {
    const d = parseSingleExplicitDate(dmyMatch[0], currentYear);
    if (d) return { kind: 'range', label: formatReadableDate(d), startDate: d, endDate: d, ...filters };
  }

  const mdyMatch = lower.match(new RegExp(`\\b${MONTH_TOKEN}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:,?\\s*(20\\d{2}))?\\b`, 'i'));
  if (mdyMatch) {
    const d = parseSingleExplicitDate(mdyMatch[0], currentYear);
    if (d) return { kind: 'range', label: formatReadableDate(d), startDate: d, endDate: d, ...filters };
  }

  // 4. Rolling relative windows: "a month back", "2 months ago", "past 7 days", "last 2 weeks", etc.
  const monthsBack = lower.match(new RegExp(`\\b(?:${COUNT_TOKEN}\\s+)?months?\\s+(?:back|ago)\\b`, 'i'));
  if (monthsBack) {
    const n = parseCountToken(monthsBack[1]);
    return {
      kind: 'range',
      label: n === 1 ? 'Past month' : `Past ${n} months`,
      startDate: addMonths(todayStr, -n),
      endDate: todayStr,
      ...filters,
    };
  }

  const lastMonths = lower.match(new RegExp(`\\b(?:last|past)\\s+${COUNT_TOKEN}\\s+months?\\b`, 'i'));
  if (lastMonths) {
    const n = parseCountToken(lastMonths[1]);
    return {
      kind: 'range',
      label: n === 1 ? 'Past month' : `Past ${n} months`,
      startDate: addMonths(todayStr, -n),
      endDate: todayStr,
      ...filters,
    };
  }

  const nextMonths = lower.match(new RegExp(`\\b(?:next|coming)\\s+${COUNT_TOKEN}\\s+months?\\b`, 'i'));
  if (nextMonths) {
    const n = parseCountToken(nextMonths[1]);
    return {
      kind: 'range',
      label: `Next ${n} ${n === 1 ? 'month' : 'months'}`,
      startDate: todayStr,
      endDate: addMonths(todayStr, n),
      ...filters,
    };
  }

  const weeksBack = lower.match(new RegExp(`\\b(?:${COUNT_TOKEN}\\s+)?weeks?\\s+(?:back|ago)\\b`, 'i'));
  if (weeksBack) {
    const n = parseCountToken(weeksBack[1]);
    return {
      kind: 'range',
      label: n === 1 ? 'Past week' : `Past ${n} weeks`,
      startDate: addDays(todayStr, -7 * n),
      endDate: todayStr,
      ...filters,
    };
  }

  const lastWeeks = lower.match(new RegExp(`\\b(?:last|past)\\s+${COUNT_TOKEN}\\s+weeks?\\b`, 'i'));
  if (lastWeeks) {
    const n = parseCountToken(lastWeeks[1]);
    return {
      kind: 'range',
      label: n === 1 ? 'Past week' : `Past ${n} weeks`,
      startDate: addDays(todayStr, -7 * n),
      endDate: todayStr,
      ...filters,
    };
  }

  const nextWeeks = lower.match(new RegExp(`\\b(?:next|coming)\\s+${COUNT_TOKEN}\\s+weeks?\\b`, 'i'));
  if (nextWeeks) {
    const n = parseCountToken(nextWeeks[1]);
    return {
      kind: 'range',
      label: `Next ${n} ${n === 1 ? 'week' : 'weeks'}`,
      startDate: todayStr,
      endDate: addDays(todayStr, 7 * n),
      ...filters,
    };
  }

  const daysBack = lower.match(new RegExp(`\\b${COUNT_TOKEN}\\s+days?\\s+(?:back|ago)\\b`, 'i'));
  if (daysBack) {
    const n = parseCountToken(daysBack[1]);
    const d = addDays(todayStr, -n);
    return {
      kind: 'range',
      label: `${plural(n, 'day')} ago`,
      startDate: d,
      endDate: d,
      ...filters,
    };
  }

  const daysAhead = lower.match(new RegExp(`\\bin\\s+${COUNT_TOKEN}\\s+days?\\b|\\b${COUNT_TOKEN}\\s+days?\\s+from\\s+now\\b`, 'i'));
  if (daysAhead) {
    const n = parseCountToken(daysAhead[1] || daysAhead[2]);
    const d = addDays(todayStr, n);
    return {
      kind: 'range',
      label: `In ${plural(n, 'day')}`,
      startDate: d,
      endDate: d,
      ...filters,
    };
  }

  const lastDays = lower.match(new RegExp(`\\b(?:last|past)\\s+${COUNT_TOKEN}\\s+days?\\b`, 'i'));
  if (lastDays) {
    const n = parseCountToken(lastDays[1]);
    return {
      kind: 'range',
      label: `Past ${plural(n, 'day')}`,
      startDate: addDays(todayStr, -(n - 1)),
      endDate: todayStr,
      ...filters,
    };
  }

  const nextDays = lower.match(new RegExp(`\\b(?:next|coming)\\s+${COUNT_TOKEN}\\s+days?\\b`, 'i'));
  if (nextDays) {
    const n = parseCountToken(nextDays[1]);
    return {
      kind: 'range',
      label: `Next ${plural(n, 'day')}`,
      startDate: todayStr,
      endDate: addDays(todayStr, n),
      ...filters,
    };
  }

  // 5. Calendar periods: this/last/next week, weekend, month, year
  if (/\bthis weekend\b/.test(lower)) {
    const wb = weekBounds(todayStr, 0);
    const sat = addDays(wb.startDate, 5);
    return { kind: 'range', label: 'This weekend', startDate: sat, endDate: wb.endDate, ...filters };
  }
  if (/\b(last|previous|prev|past)\s+week\b/.test(lower)) {
    const bounds = weekBounds(todayStr, -1);
    return { kind: 'range', label: 'Last week', ...bounds, ...filters };
  }
  if (/\bthis\s+week\b/.test(lower)) {
    const bounds = weekBounds(todayStr, 0);
    return { kind: 'range', label: 'This week', ...bounds, ...filters };
  }
  if (/\b(next|coming)\s+week\b/.test(lower)) {
    const bounds = weekBounds(todayStr, 1);
    return { kind: 'range', label: 'Next week', ...bounds, ...filters };
  }

  if (/\b(last|previous|prev)\s+month\b/.test(lower)) {
    const target = new Date(currentYear, currentMonth - 1, 1);
    const bounds = monthBounds(target.getFullYear(), target.getMonth());
    return {
      kind: 'range',
      label: `${MONTH_NAMES[target.getMonth()]} ${target.getFullYear()} (last month)`,
      monthIndex: target.getMonth(),
      year: target.getFullYear(),
      yearExplicit: true,
      ...bounds,
      ...filters,
    };
  }
  if (/\bpast\s+month\b/.test(lower)) {
    return {
      kind: 'range',
      label: 'Past month',
      startDate: addMonths(todayStr, -1),
      endDate: todayStr,
      ...filters,
    };
  }
  if (/\bthis\s+month\b/.test(lower)) {
    const bounds = monthBounds(currentYear, currentMonth);
    return {
      kind: 'range',
      label: `${MONTH_NAMES[currentMonth]} ${currentYear} (this month)`,
      monthIndex: currentMonth,
      year: currentYear,
      yearExplicit: true,
      ...bounds,
      ...filters,
    };
  }
  if (/\b(next|coming)\s+month\b/.test(lower)) {
    const target = new Date(currentYear, currentMonth + 1, 1);
    const bounds = monthBounds(target.getFullYear(), target.getMonth());
    return {
      kind: 'range',
      label: `${MONTH_NAMES[target.getMonth()]} ${target.getFullYear()} (next month)`,
      monthIndex: target.getMonth(),
      year: target.getFullYear(),
      yearExplicit: true,
      ...bounds,
      ...filters,
    };
  }

  if (/\b(last|previous|prev)\s+year\b/.test(lower)) {
    const y = currentYear - 1;
    return { kind: 'range', label: `${y} (last year)`, startDate: `${y}-01-01`, endDate: `${y}-12-31`, year: y, yearExplicit: true, ...filters };
  }
  if (/\bthis\s+year\b/.test(lower)) {
    return { kind: 'range', label: `${currentYear} (this year)`, startDate: `${currentYear}-01-01`, endDate: `${currentYear}-12-31`, year: currentYear, yearExplicit: true, ...filters };
  }
  if (/\b(next|coming)\s+year\b/.test(lower)) {
    const y = currentYear + 1;
    return { kind: 'range', label: `${y} (next year)`, startDate: `${y}-01-01`, endDate: `${y}-12-31`, year: y, yearExplicit: true, ...filters };
  }

  // 6. Named months (with safe guard for the word "may")
  const monthRegex = new RegExp(`\\b(?:(in|during|for|of|from)\\s+)?${MONTH_TOKEN}(?:\\s+(20\\d{2}))?\\b`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = monthRegex.exec(lower)) !== null) {
    const prep = m[1];
    const token = m[2].toLowerCase();
    const yearRaw = m[3];
    if (token === 'may' && !prep && !yearRaw) {
      // Avoid matching the modal verb "may" (e.g. "may I see tasks?").
      continue;
    }
    const monthIndex = MONTH_MAP[token];
    const year = yearRaw ? Number(yearRaw) : currentYear;
    const bounds = monthBounds(year, monthIndex);
    return {
      kind: 'range',
      label: `${MONTH_NAMES[monthIndex]} ${year}`,
      monthIndex,
      year,
      yearExplicit: Boolean(yearRaw),
      ...bounds,
      ...filters,
    };
  }

  // 7. Weekday names (e.g. "last friday", "next monday", "on tuesday")
  const weekdayMatch = lower.match(new RegExp(`\\b(?:(last|next|this)\\s+)?${WEEKDAY_TOKEN}\\b`, 'i'));
  if (weekdayMatch) {
    const modifier = weekdayMatch[1]?.toLowerCase();
    const targetDay = WEEKDAY_MAP[weekdayMatch[2].toLowerCase()];
    const todayDate = parseLocalDate(todayStr);
    const todayDay = todayDate.getDay();
    let delta = targetDay - todayDay;
    if (modifier === 'last') {
      if (delta >= 0) delta -= 7;
    } else if (modifier === 'next') {
      if (delta <= 0) delta += 7;
    } else if (!modifier) {
      if (delta < 0) delta += 7;
    }
    const d = addDays(todayStr, delta);
    const dayName = parseLocalDate(d).toLocaleDateString('en-US', { weekday: 'long' });
    return { kind: 'range', label: `${dayName} (${formatReadableDate(d)})`, startDate: d, endDate: d, ...filters };
  }

  // 8. Standalone year: "tasks in 2026"
  const yearMatch = lower.match(/\b(?:in|for|during|of)\s+(20\d{2})\b/);
  if (yearMatch) {
    const y = Number(yearMatch[1]);
    return { kind: 'range', label: String(y), startDate: `${y}-01-01`, endDate: `${y}-12-31`, year: y, yearExplicit: true, ...filters };
  }

  // 9. Special task buckets
  if (/\b(overdue|missed|past due|late)\b/.test(lower)) {
    return { kind: 'overdue', label: 'Overdue', stateFilter: filters.stateFilter ?? 'active', priorityFilter: filters.priorityFilter, countOnly: filters.countOnly };
  }
  if (/\b(upcoming|future)\b/.test(lower)) {
    return { kind: 'upcoming', label: 'Upcoming', stateFilter: filters.stateFilter ?? 'active', priorityFilter: filters.priorityFilter, countOnly: filters.countOnly };
  }
  if (/\b(all time|ever|overall)\b/.test(lower)) {
    return { kind: 'all', label: 'All time', ...filters };
  }
  if (filters.priorityFilter && /\btasks?\b/.test(lower)) {
    return { kind: 'all', label: `${filters.priorityFilter} priority`, ...filters };
  }

  return null;
}

export function runTaskQuery(tasks: SampleTask[], query: ParsedTaskQuery, todayStr: string): TaskQueryResult {
  const effectiveState = query.stateFilter ?? 'all';
  const matches = tasks
    .filter((task) => {
      if (effectiveState === 'archived') {
        if (!task.isArchived) return false;
      } else {
        if (task.isArchived) return false;
        if (effectiveState !== 'all' && task.state !== effectiveState) return false;
      }

      if (query.priorityFilter && task.priority !== query.priorityFilter) return false;

      const date = getTaskDate(task);
      if (query.kind === 'overdue') return Boolean(date && date < todayStr);
      if (query.kind === 'upcoming') return Boolean(date && date > todayStr);
      if (query.kind === 'range') {
        if (!date) return false;
        if (query.startDate && date < query.startDate) return false;
        if (query.endDate && date > query.endDate) return false;
        return true;
      }
      return true;
    })
    .sort((a, b) => {
      const da = getTaskDate(a);
      const db = getTaskDate(b);
      return da.localeCompare(db) || (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99') || a.title.localeCompare(b.title);
    });

  const rangeDetail =
    query.kind === 'range' && query.startDate && query.endDate
      ? query.startDate === query.endDate
        ? ` (${query.startDate})`
        : ` (${query.startDate} to ${query.endDate})`
      : '';

  const qualifiers = [
    query.stateFilter && query.stateFilter !== 'all' ? query.stateFilter : null,
    query.priorityFilter ? `${query.priorityFilter}-priority` : null,
  ].filter(Boolean);
  const qualifierText = qualifiers.length ? `${qualifiers.join(' ')} ` : '';

  if (matches.length === 0) {
    const lines = [`You have no ${qualifierText}tasks for ${query.label}${rangeDetail}.`];

    // If the user asked for a month without specifying a year, helpfully check other years.
    if (query.monthIndex !== undefined && !query.yearExplicit) {
      const otherYears = new Map<number, number>();
      for (const task of tasks) {
        if (task.isArchived) continue;
        const date = getTaskDate(task);
        if (!date) continue;
        const [yStr, mStr] = date.split('-');
        const y = Number(yStr);
        const mIdx = Number(mStr) - 1;
        if (mIdx === query.monthIndex && y !== query.year) {
          otherYears.set(y, (otherYears.get(y) ?? 0) + 1);
        }
      }
      if (otherYears.size > 0) {
        const sorted = Array.from(otherYears.entries()).sort((a, b) => b[0] - a[0]);
        const hints = sorted.map(([y, count]) => `${plural(count, 'task')} in ${MONTH_NAMES[query.monthIndex!]} ${y}`);
        lines.push(`Tip: I found ${hints.join(', ')}. Try asking "tasks in ${MONTH_NAMES[query.monthIndex]} ${sorted[0][0]}".`);
      }
    }

    return { query, tasks: matches, text: lines.join('\n') };
  }

  const activeCount = matches.filter((t) => t.state === 'active' && !t.isArchived).length;
  const completedCount = matches.filter((t) => t.state === 'completed' && !t.isArchived).length;
  const breakdown =
    effectiveState === 'all' && (activeCount > 0 || completedCount > 0)
      ? ` (${activeCount} active, ${completedCount} completed)`
      : '';

  const header = `${query.label}${rangeDetail}: ${plural(matches.length, `${qualifierText}task`)}${breakdown}.`;
  const maxShown = query.countOnly ? 10 : 20;
  const visible = matches.slice(0, maxShown);
  const lines = [
    header,
    ...visible.map((task, index) => {
      const when = [getTaskDate(task), task.dueTime].filter(Boolean).join(' ');
      const priority = task.priority ? ` [${task.priority}]` : '';
      return `${index + 1}. ${task.title} — ${task.state}${priority}${when ? ` | ${when}` : ''}`;
    }),
  ];

  if (matches.length > maxShown) {
    lines.push(`...and ${matches.length - maxShown} more.`);
  }
  lines.push('To open one, please say "edit task 1".');

  return { query, tasks: matches, text: lines.join('\n') };
}

export function answerTaskQuery(tasks: SampleTask[], text: string, todayStr: string): TaskQueryResult | null {
  const query = parseTaskQuery(text, todayStr);
  if (!query) return null;
  return runTaskQuery(tasks, query, todayStr);
}
