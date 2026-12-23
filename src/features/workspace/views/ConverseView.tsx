import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarClock, FileText, Mic, MicOff, Send, Sparkles, Volume2, VolumeX } from 'lucide-react';
import { Badge, Button } from '../../../components/ui';
import type { SampleTask } from '../../../data/sampleTasks';
import { answerTaskQuery, parseTaskQuery } from '../../../data/taskQuery';
import { getTodayDateString } from '../../../utils/dateUtils';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

type Role = 'user' | 'assistant';

interface ChatMessage {
  id: string;
  role: Role;
  liveTaskList?: boolean;
  text: string;
  createdAt: string;
}

interface DocNode {
  id: string;
  kind: 'sentence' | 'task' | 'date' | 'time' | 'person';
  label: string;
  source: string;
}

interface DocEdge {
  from: string;
  to: string;
  kind: 'mentions' | 'has_date' | 'has_time' | 'has_owner';
}

interface DocGraph {
  name: string;
  text: string;
  nodes: DocNode[];
  edges: DocEdge[];
}

interface BookingDraft {
  title: string;
  dueDate: string;
  dueTime?: string;
  description?: string;
  confidence: number;
  source: string;
}

export interface ConverseViewProps {
  tasks: SampleTask[];
  onEditTask?: (task: SampleTask) => void;
  dashboardTasks?: SampleTask[];
  onCreateTask: (task: SampleTask) => Promise<void>;
  isPreview?: boolean;
}

const TASK_WORDS = [
  'task', 'tasks', 'todo', 'to-do', 'book', 'booking', 'schedule', 'plan', 'remind',
  'reminder', 'deadline', 'due', 'meeting', 'appointment', 'follow up', 'follow-up',
  'today', 'tomorrow', 'tommorow', 'tmrw', 'yesterday', 'upcoming', 'overdue', 'complete',
  'pending', 'assign', 'calendar', 'week', 'month', 'year', 'back', 'ago',
  'january', 'february', 'march', 'april', 'june', 'july', 'august', 'september', 'october', 'november', 'december',
  'jan', 'feb', 'mar', 'apr', 'jun', 'jul', 'aug', 'sep', 'sept', 'oct', 'nov', 'dec',
];

const ACTION_WORDS = ['book', 'schedule', 'add', 'create', 'remind', 'set', 'plan', 'assign', 'follow up', 'follow-up'];

function uid(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function isTaskRelated(text: string): boolean {
  const lower = text.toLowerCase();
  return TASK_WORDS.some((w) => lower.includes(w));
}

function isBookingIntent(text: string): boolean {
  const lower = text.toLowerCase();
  return ACTION_WORDS.some((w) => lower.includes(w));
}

function normalizeSpace(value: string): string {
  return value.replace(/\s+/g, ' ').trim();
}

async function readPdfText(file: File): Promise<string> {
  const data = new Uint8Array(await file.arrayBuffer());
  const pdf = await pdfjsLib.getDocument({ data }).promise;
  const parts: string[] = [];
  const maxPages = Math.min(pdf.numPages, 20);
  for (let pageNum = 1; pageNum <= maxPages; pageNum += 1) {
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const cells = content.items.filter(item => 'str' in item).filter(item => item.str.trim());
    const column = (label: string) => cells.find(item => item.str.trim().toLowerCase() === label)?.transform[4];
    const dateX = column('date'), timeX = column('time'), titleX = column('task title'), detailsX = column('details');
    if (dateX !== undefined && timeX !== undefined && titleX !== undefined && detailsX !== undefined) {
      const dates = cells.filter(item => Math.abs(item.transform[4] - dateX) < 3 &&
        /^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+)?(?:\d{1,2}\s+[a-z]{3,9}|20\d\d-\d\d-\d\d)$/i.test(item.str.trim()));
      if (dates.length) {
        for (const date of dates) {
          const nearby = cells.filter(item => Math.abs(item.transform[5] - date.transform[5]) < 12);
          const time = nearby.find(item => Math.abs(item.transform[4] - timeX) < 3)?.str.match(/\b\d{1,2}:\d{2}(?:\s*[ap]m)?\b/i)?.[0];
          const title = nearby.filter(item => item.transform[4] >= titleX - 2 && item.transform[4] < detailsX - 2)
            .sort((a, b) => b.transform[5] - a.transform[5] || a.transform[4] - b.transform[4])
            .map(item => item.str.trim()).join(' ');
          if (time && title) parts.push([date.str.trim(), time, title].join('\t'));
        }
        continue;
      }
    }
    const rows: string[] = [];
    let previousY = NaN;
    let right = 0;
    for (const item of content.items) {
      if (!('str' in item) || !item.str.trim()) continue;
      const [, , , , x, y] = item.transform;
      if (!rows.length || Math.abs(y - previousY) > 3) rows.push('');
      const row = rows.length - 1;
      rows[row] += (rows[row] ? (x - right > 8 ? '\t' : ' ') : '') + item.str.trim();
      previousY = y;
      right = x + item.width;
    }
    const text = rows.join('\n');
    if (text.trim()) parts.push(text);
  }
  return parts.join('\n');
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateFromText(text: string, todayStr: string): string | undefined {
  const lower = text.toLowerCase();
  if (lower.includes('tomorrow')) {
    const t = new Date(`${todayStr}T00:00:00`);
    t.setDate(t.getDate() + 1);
    return toIsoDate(t);
  }
  if (lower.includes('today')) return todayStr;

  const iso = text.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return iso[0];

  const slash = text.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})\b/);
  if (slash) {
    const a = Number(slash[1]);
    const b = Number(slash[2]);
    const y = Number(slash[3]);
    const mm = a > 12 ? b : a;
    const dd = a > 12 ? a : b;
    const dt = new Date(y, mm - 1, dd);
    if (!Number.isNaN(dt.getTime())) return toIsoDate(dt);
  }

  const month = text.match(
    /\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s*(20\d{2})?\b/i,
  );
  if (month) {
    const day = Number(month[1]);
    const name = month[2].toLowerCase().slice(0, 3);
    const map: Record<string, number> = { jan:0,feb:1,mar:2,apr:3,may:4,jun:5,jul:6,aug:7,sep:8,oct:9,nov:10,dec:11 };
    const year = month[3] ? Number(month[3]) : Number(todayStr.slice(0, 4));
    const dt = new Date(year, map[name], day);
    if (!Number.isNaN(dt.getTime())) return toIsoDate(dt);
  }
  return undefined;
}

function parseTimeFromText(text: string): string | undefined {
  const m = text.match(/\b([01]?\d|2[0-3])[:.]([0-5]\d)\s*(am|pm)?\b/i) || text.match(/\b(\d{1,2})\s*(am|pm)\b/i);
  if (!m) return undefined;
  if (m[2] && /am|pm/i.test(m[3] || '')) {
    let h = Number(m[1]);
    const min = Number(m[2]);
    const ap = (m[3] || '').toLowerCase();
    if (ap === 'pm' && h < 12) h += 12;
    if (ap === 'am' && h === 12) h = 0;
    return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  if (m[2] && !/am|pm/i.test(m[2])) {
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h >= 0 && h <= 23 && min >= 0 && min <= 59) return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  }
  let h = Number(m[1]);
  const ap = (m[2] || '').toLowerCase();
  if (ap === 'pm' && h < 12) h += 12;
  if (ap === 'am' && h === 12) h = 0;
  if (h >= 0 && h <= 23) return `${String(h).padStart(2, '0')}:00`;
  return undefined;
}

function extractTitle(text: string): string {
  let cleaned = normalizeSpace(text);
  cleaned = cleaned.replace(/^(hey|hi|hello|ok|okay|please|can you|could you|would you|i want to|i need to|let's|lets)\b[\s,!.-]*/i, '');
  cleaned = cleaned.replace(/^(please\s+)?(can you\s+)?(could you\s+)?(book|schedule|add|create|remind me to|remind me|remind|set up|set|plan)\s+/i, '');
  cleaned = cleaned.replace(/^(a\s+)?(new\s+)?(task|booking|reminder|meeting|appointment)\s*/i, '');
  cleaned = cleaned.replace(/^(to|for|about)\s+/i, '');
  cleaned = cleaned.replace(/\b(by|on|at|before|due)\s+(today|tomorrow)\b/gi, ' ');
  cleaned = cleaned.replace(/\b(today|tomorrow)\b/gi, ' ');
  cleaned = cleaned.replace(/\b(on\s+)?\d{1,2}[\/\-]\d{1,2}[\/\-]20\d{2}\b/gi, ' ');
  cleaned = cleaned.replace(/\b(on\s+)?20\d{2}-\d{2}-\d{2}\b/gi, ' ');
  cleaned = cleaned.replace(/\b(at\s+)?\d{1,2}([:.]\d{2})?\s*(am|pm)\b/gi, ' ');
  cleaned = cleaned.replace(/\b(at\s+)?([01]?\d|2[0-3])[:.][0-5]\d\b/gi, ' ');
  cleaned = normalizeSpace(cleaned.replace(/[.?!]+$/g, '').replace(/^(to|for|about)\s+/i, ''));
  if (cleaned.length >= 3) return cleaned.slice(0, 80);
  return '';
}

function buildGraph(name: string, text: string): DocGraph {
  const documentYear = (name + ' ' + text.slice(0, 200)).match(/\b(20\d{2})\b|_(20\d{2})(?=\D|$)/);
  const calendar = documentYear ? (documentYear[1] || documentYear[2]) + '-01-01' : getTodayDateString();
  const datedRow = /^(?:(?:mon|tue|wed|thu|fri|sat|sun)[a-z]*,?\s+)?(\d{1,2}\s+[a-z]{3,9}(?:\s+20\d{2})?|20\d{2}-\d{2}-\d{2})\s+(\d{1,2}:\d{2}(?:\s*[ap]m)?)\s+(.+)$/i;
  const sentences = text
    .split(/\n+|(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 8)
    .slice(0, 120);

  const nodes: DocNode[] = [];
  const edges: DocEdge[] = [];
  const seen = new Set<string>();
  const addNode = (node: DocNode) => {
    if (node.kind === 'task') { nodes.push(node); return node; }
    const key = `${node.kind}:${node.label.toLowerCase()}`;
    if (seen.has(key)) return nodes.find((n) => `${n.kind}:${n.label.toLowerCase()}` === key)!;
    seen.add(key);
    nodes.push(node);
    return node;
  };

  sentences.forEach((sentence, index) => {
    if (/^(?:week\s+\d+\s*[:\-]|monthly task planner\b|date\s+time\s+task\b)/i.test(sentence)) return;
    const row = sentence.match(datedRow);
    const title = row ? row[3].split(/\t+/)[0].trim() : extractTitle(sentence);
    const sNode = addNode({ id: `s-${index}`, kind: 'sentence', label: sentence.slice(0, 140), source: sentence });
    const date = parseDateFromText(row ? row[1] : sentence, calendar);
    const time = parseTimeFromText(sentence);
    const bookingLike = !!row || isTaskRelated(sentence) || /\b(meet|submit|review|call|pay|send|prepare|finish|complete|deliver|exam|assignment)\b/i.test(sentence);

    if (date) {
      const dNode = addNode({ id: uid('date'), kind: 'date', label: date, source: sentence });
      edges.push({ from: sNode.id, to: dNode.id, kind: 'has_date' });
    }
    if (time) {
      const tNode = addNode({ id: uid('time'), kind: 'time', label: time, source: sentence });
      edges.push({ from: sNode.id, to: tNode.id, kind: 'has_time' });
    }
    if (bookingLike && title) {
      const taskNode = addNode({ id: uid('task'), kind: 'task', label: title, source: sentence });
      edges.push({ from: sNode.id, to: taskNode.id, kind: 'mentions' });
      if (date) {
        const dNode = nodes.find((n) => n.kind === 'date' && n.label === date)!;
        edges.push({ from: taskNode.id, to: dNode.id, kind: 'has_date' });
      }
      if (time) {
        const tNode = nodes.find((n) => n.kind === 'time' && n.label === time)!;
        edges.push({ from: taskNode.id, to: tNode.id, kind: 'has_time' });
      }
    }
  });

  return { name, text, nodes, edges };
}

function graphToDrafts(graph: DocGraph, todayStr: string): BookingDraft[] {
  const tasks = graph.nodes.filter((n) => n.kind === 'task');
  return tasks.map((task) => {
    const linked = new Set(graph.edges.filter((e) => e.from === task.id).map((e) => e.to));
    const date = graph.nodes.find((n) => linked.has(n.id) && n.kind === 'date')?.label || parseDateFromText(task.source, todayStr) || '';
    const time = graph.nodes.find((n) => linked.has(n.id) && n.kind === 'time')?.label || parseTimeFromText(task.source);
    let confidence = 0.55;
    if (date) confidence += 0.2;
    if (time) confidence += 0.15;
    if (isBookingIntent(task.source) || isTaskRelated(task.source)) confidence += 0.1;
    return { title: task.label, dueDate: date, dueTime: time, description: `From document: ${task.source}`.slice(0, 220), confidence: Math.min(0.99, confidence), source: task.source };
  });
}

function retrieveGraphAnswer(graph: DocGraph, question: string, todayStr: string): string {
  const q = question.toLowerCase();
  const words = q.split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !['what','when','which','task','tasks','document','from','the','and','for','with','this','that'].includes(w));
  const scored = graph.nodes
    .filter((n) => n.kind === 'sentence' || n.kind === 'task')
    .map((n) => {
      const hay = n.source.toLowerCase();
      const score = words.reduce((acc, w) => acc + (hay.includes(w) ? 1 : 0), 0) + (isTaskRelated(hay) ? 0.25 : 0);
      return { node: n, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);

  if (scored.length === 0) {
    const drafts = graphToDrafts(graph, todayStr);
    if (drafts.length === 0) return `I read "${graph.name}", but I couldn't find task/booking items. Ask me to "book ..." with a date/time, or upload a document that contains tasks.`;
    return `I found ${drafts.length} task/booking item(s) in "${graph.name}". Top one: "${drafts[0].title}"${drafts[0].dueDate ? ` on ${drafts[0].dueDate}` : ''}${drafts[0].dueTime ? ` at ${drafts[0].dueTime}` : ''}. Say "book it" to add it.`;
  }

  const lines = scored.map((s, i) => `${i + 1}. ${s.node.source}`);
  return `From "${graph.name}" (graph-matched):\n${lines.join('\n')}\n\nIf you want, say "book task 1" (or give a task name/date/time) and I'll add it.`;
}
function makeTaskFromDraft(draft: BookingDraft): SampleTask {
  const now = new Date().toISOString();
  return { id: uid('task'), title: draft.title, description: draft.description, dueDate: draft.dueDate, dueTime: draft.dueTime, priority: 'medium', state: 'active', category: 'personal', createdAt: now };
}

function summarizeTasks(tasks: SampleTask[], todayStr: string): string {
  const active = tasks.filter((t) => t.state === 'active' && !t.isArchived);
  const today = active.filter((t) => t.dueDate === todayStr);
  const overdue = active.filter((t) => t.dueDate < todayStr);
  const upcoming = active.filter((t) => t.dueDate > todayStr).slice(0, 5);
  const lines = [
    `Active tasks: ${active.length}.`,
    `Due today (${todayStr}): ${today.length}${today.length ? ` - ${today.slice(0, 3).map((t) => t.title).join('; ')}` : ''}.`,
    `Overdue: ${overdue.length}${overdue.length ? ` - ${overdue.slice(0, 3).map((t) => t.title).join('; ')}` : ''}.`,
  ];
  if (upcoming.length) lines.push(`Upcoming next: ${upcoming.map((t) => `${t.title} (${t.dueDate}${t.dueTime ? ` ${t.dueTime}` : ''})`).join('; ')}.`);
  return lines.join('\n');
}

function detectBookingDraft(text: string, todayStr: string, graph: DocGraph | null): BookingDraft | null {
  const lower = text.toLowerCase();
  const date = parseDateFromText(text, todayStr);
  const time = parseTimeFromText(text);
  const explicit = isBookingIntent(lower) || /^(book|schedule|add|create|remind)\b/i.test(text.trim());
  const bookIndex = lower.match(/\bbook\s+(task\s+)?(\d+)\b/);
  if (bookIndex && graph) {
    const idx = Number(bookIndex[2]) - 1;
    const ds = graphToDrafts(graph, todayStr);
    if (ds[idx]) return { ...ds[idx], confidence: 0.99 };
  }
  if (!explicit && !date && !time) return null;
  if (!explicit && graph) {
    const ds = graphToDrafts(graph, todayStr);
    const match = ds.find((d) => (date ? d.dueDate === date : true) && (time ? d.dueTime === time : true));
    if (match) return match;
  }
  if (!explicit) return null;
  const title = extractTitle(text);
  if (!title || title.length < 2) return null;
  return { title, dueDate: date || todayStr, dueTime: time, description: graph ? `Booked via Converse using document context: ${graph.name}` : 'Booked via Converse', confidence: 0.7 + (date ? 0.15 : 0) + (time ? 0.1 : 0), source: text };
}
export const ConverseView: React.FC<ConverseViewProps> = ({ tasks, dashboardTasks = tasks, onEditTask, onCreateTask, isPreview = false }) => {
  const todayStr = getTodayDateString();
  const [messages, setMessages] = useState<ChatMessage[]>([{ id: uid('m'), role: 'assistant', createdAt: new Date().toISOString(), text: "I'm Converse. I can help with task and task-booking only. You can type, use voice, or upload a document (PDF/.txt/.md/.csv) and I'll extract booking items using an in-browser graph." }]);
  const [input, setInput] = useState('');
  const [listening, setListening] = useState(false);
  const [speakingEnabled, setSpeakingEnabled] = useState(false);
  const [graph, setGraph] = useState<DocGraph | null>(null);
  const [pendingDraft, setPendingDraft] = useState<BookingDraft | null>(null);
  const [pendingSlot, setPendingSlot] = useState<{ dueDate?: string; dueTime?: string; title?: string } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<any>(null);
  const answerRef = useRef<(text: string) => void>(() => {});
  const speakingRef = useRef(false);
  const voiceBufferRef = useRef('');
  const voiceTimerRef = useRef<number | null>(null);
  useEffect(() => { speakingRef.current = speakingEnabled; }, [speakingEnabled]);
  const drafts = useMemo(() => (graph ? graphToDrafts(graph, todayStr) : []), [graph, todayStr]);

  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [messages]);
  useEffect(() => () => { clearVoiceTimer(); try { recognitionRef.current?.stop?.(); } catch { /* ignore */ } }, []);

  const speak = (text: string) => {
    if (!speakingRef.current) return;
    const synth = (window as any).speechSynthesis;
    if (!synth || typeof synth.speak !== 'function') return;
    synth.cancel();
    const utter = new SpeechSynthesisUtterance(text.slice(0, 500));
    synth.speak(utter);
  };

  const push = (role: Role, text: string, liveTaskList = false) => {
    setMessages((prev) => [...prev, { id: uid('m'), role, text, liveTaskList, createdAt: new Date().toISOString() }]);
    if (role === 'assistant') speak(text);
  };

  const [offeredAll, setOfferedAll] = useState(false);
  const saving = useRef(false);
  const handleCreate = async (selection: BookingDraft[]) => {
    if (saving.current) return;
    saving.current = true;
    setPendingDraft(null);
    setPendingSlot(null);
    setOfferedAll(false);
    const key = (t: Pick<SampleTask, 'title' | 'dueDate' | 'dueTime'>) =>
      JSON.stringify([normalizeSpace(t.title).toLowerCase(), t.dueDate, t.dueTime || '']);
    const existing = new Set(tasks.map(key));
    let added = 0;
    let duplicates = 0;
    let incomplete = 0;
    let failed = 0;
    try {
      for (const draft of selection) {
        if (!draft.dueDate || !draft.dueTime) { incomplete++; continue; }
        if (existing.has(key(draft))) { duplicates++; continue; }
        try {
          await onCreateTask(makeTaskFromDraft(draft));
          existing.add(key(draft));
          added++;
        } catch { failed++; }
      }
      const result = [added === 1 && selection.length === 1 ? `Booked "${selection[0].title}".` : `Booked ${added} tasks.`];
      if (duplicates) result.push(`${duplicates} already scheduled.`);
      if (incomplete) result.push(`${incomplete} need a date or time. Choose one to fill in the details.`);
      if (failed) result.push(`${failed} could not be saved. You can retry.`);
      push('assistant', result.join(' '));
    } finally { saving.current = false; }
  };

  type ListScope = 'active' | 'completed' | 'all';
  const [scope, setScope] = useState<ListScope | null>(null);
  const [lastShownTasks, setLastShownTasks] = useState<SampleTask[] | null>(null);
  const [choosingScope, setChoosingScope] = useState(false);
  const listFor = (choice: ListScope) => dashboardTasks.filter(task =>
    !task.isArchived && (choice === 'all' || task.state === choice)
  ).sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));
  const formatList = (choice: ListScope) => {
    const items = listFor(choice);
    return [`${choice === 'all' ? 'All' : choice === 'active' ? 'Active' : 'Completed'} tasks (${items.length})`,
      ...items.map((task, index) => `${index + 1}. ${task.title} - ${task.state} | ${task.dueDate} ${task.dueTime || ''}`.trim()),
      ...(items.length ? ['Say "edit task 1" to open its details.'] : [])].join('\n');
  };
  const liveList = formatList(scope || 'active');
  const showList = (choice: ListScope) => {
    setMessages(previous => previous.map(message => message.liveTaskList
      ? { ...message, text: liveList, liveTaskList: false } : message));
    setScope(choice);
    setLastShownTasks(null);
    setChoosingScope(false);
    push('assistant', formatList(choice), true);
  };

  const answer = (raw: string) => {
    const text = normalizeSpace(raw);
    if (!text) return;
    push('user', text);
    const lower = text.toLowerCase();
    const yes = /^(yes|yep|sure|confirm|ok|okay|book it|do it)\b/i.test(lower);
    const no = /^(no|cancel|stop|dont|don't)\b/i.test(lower);
    const edit = lower.match(/^edit\s+(?:(?:task|s\.?\s*no\.?)\s*)?#?(\d+)[.!]?$/);
    if (edit) {
      const sourceList = lastShownTasks ?? (scope ? listFor(scope) : []);
      const item = sourceList[Number(edit[1]) - 1];
      if (!item) push('assistant', 'Choose a number from the latest workspace task list. Say "show all tasks" to see it.');
      else { onEditTask?.(item); push('assistant', `Opened "${item.title}". Choose Edit to make changes.`); }
      return;
    }
    const parsedQuery = !isBookingIntent(lower) ? parseTaskQuery(text, todayStr) : null;
    if (parsedQuery && !pendingSlot && !pendingDraft && !offeredAll && !choosingScope) {
      const isDocQuery = Boolean(graph && /\b(document|file|from doc|from file|extract)\b/.test(lower));
      if (!isDocQuery) {
        const result = answerTaskQuery(dashboardTasks, text, todayStr);
        if (result) {
          setLastShownTasks(result.tasks);
          push('assistant', result.text);
          return;
        }
      }
    }
    const listQuery = /\btasks?\b/.test(lower) && /\b(show|list|all|every|how many|count|total)\b/.test(lower)
      && !/\b(book|schedule|create|document|file|today|tomorrow|tommorow|tmrw|yesterday|overdue|upcoming|archived|week|month|year|back|ago)\b/.test(lower)
      && !parsedQuery;
    if (listQuery || choosingScope) {
      const active = /\b(active|pending)\b/.test(lower);
      const completed = /\b(completed|finished)\b/.test(lower);
      if (listQuery) { setOfferedAll(false); setPendingDraft(null); setPendingSlot(null); }
      if ((active && completed) || /\b(both|including completed)\b/.test(lower) || (choosingScope && /^(no|all|everything)\b/.test(lower))) showList('all');
      else if (active || (choosingScope && yes)) showList('active');
      else if (completed) showList('completed');
      else if (listQuery && scope) showList(scope);
      else if (listQuery) { setChoosingScope(true); push('assistant', 'Do you mean active tasks only? Say "yes" for active, "completed" for completed tasks, or "both" for all non-archived tasks.'); }
      else if (/^(cancel|stop)$/.test(lower)) { setChoosingScope(false); push('assistant', 'Cancelled.'); }
      else { setChoosingScope(false); }
      if (listQuery || active || completed || yes || /^(no|both|all|everything|cancel|stop)\b/.test(lower)) return;
    }
    const bookAll = /^(?:(?:yes|ok|okay)[, ]+)?(?:please\s+)?(?:book|schedule|add)\s+(?:them\s+)?all(?:\s+(?:of (?:them|these)|(?:the )?tasks))?[.!]?$/i.test(lower);
    const confirmAll = offeredAll && /^(yes|yep|sure|confirm|ok|okay|do it)(?:[, ]+all(?: of them)?)?[.!]?$/i.test(lower);
    if (bookAll || confirmAll) {
      if (!drafts.length) push('assistant', 'Upload a task document first.');
      else void handleCreate(drafts);
      return;
    }
    if (offeredAll && no) { setOfferedAll(false); push('assistant', 'Okay, nothing booked.'); return; }
    if (offeredAll && isBookingIntent(lower)) setOfferedAll(false);
    const numbered = lower.match(/^book\s+(?:task\s+)?(\d+)[.!]?$/);
    if (numbered && !drafts[Number(numbered[1]) - 1]) {
      push('assistant', 'Choose a task number from the document list.');
      return;
    }
    if (pendingDraft && yes) { void handleCreate([pendingDraft]); return; }
    if (pendingDraft && no) { setPendingDraft(null); push('assistant', 'Okay, cancelled that booking draft.'); return; }

    if (pendingSlot) {
      if (no) { setPendingSlot(null); push('assistant', 'Okay, cancelled that booking.'); return; }
      const newIntent = isBookingIntent(lower) || /^(book|schedule|add|create|remind)\b/i.test(text.trim());
      if (!newIntent) {
        const slotDate = parseDateFromText(text, todayStr) || pendingSlot.dueDate;
        const slotTime = parseTimeFromText(text) || pendingSlot.dueTime;
        const title = pendingSlot.title || extractTitle(text) || normalizeSpace(text).slice(0, 80);
        const missingNow: string[] = [];
        if (!title || title.length < 3) missingNow.push('task/topic');
        if (!slotDate) missingNow.push('date (e.g. tomorrow or 2026-12-24)');
        if (!slotTime) missingNow.push('time (e.g. 10:15 AM)');
        if (missingNow.length > 0) {
          setPendingSlot({ dueDate: slotDate, dueTime: slotTime, title: title && title.length >= 3 ? title : pendingSlot.title });
          const have = [title && title.length >= 3 ? `topic: "${title}"` : null, slotDate ? `date: ${slotDate}` : null, slotTime ? `time: ${slotTime}` : null].filter(Boolean);
          push('assistant', `I still need: ${missingNow.join(', ')}.${have.length ? `\nI got: ${have.join(', ')}.` : ''}\nPlease reply with the missing details.`);
          return;
        }
        const draft: BookingDraft = { title, dueDate: slotDate || todayStr, dueTime: slotTime, description: 'Booked via Converse', confidence: 0.9, source: text };
        setPendingSlot(null);
        setPendingDraft(draft);
        push('assistant', `I can book this task:\n- Title: ${draft.title}\n- Due: ${draft.dueDate}${draft.dueTime ? ` ${draft.dueTime}` : ''}\n- Source: your message\n\nReply "yes" to confirm, or "no" to cancel.`);
        return;
      }
      setPendingSlot(null);
    }

    if (parsedQuery && !isBookingIntent(lower)) {
      const result = answerTaskQuery(dashboardTasks, text, todayStr);
      if (result) {
        setLastShownTasks(result.tasks);
        push('assistant', result.text);
        return;
      }
    }
    if (/\btasks?\b/i.test(text) && !/\b(document|file|today|tomorrow|tommorow|tmrw|yesterday|overdue|upcoming|completed|pending|archived|week|month|year|back|ago)\b/i.test(text)
        && !parsedQuery && !isBookingIntent(text) && /\b(all|every|list|show|many|count|total|what|which)\b/i.test(text)) {
      if (scope) showList(scope);
      else { setChoosingScope(true); push('assistant', 'Active tasks only? Reply yes, completed, or both.'); }
      return;
    }
    if (!isTaskRelated(text) && !pendingSlot) {
      push('assistant', 'I can help with tasks and task booking only. Try: "show my today tasks", "book a task to call mom tomorrow at 5pm", or upload a task document.');
      return;
    }
    if (/\b(show|list|what|which|summary|today|tomorrow|upcoming|overdue|pending|completed?)\b/i.test(lower) && !isBookingIntent(lower)) {
      push('assistant', summarizeTasks(tasks, todayStr));
      return;
    }
    if (graph && (lower.includes('document') || lower.includes('from file') || lower.includes('from doc') || lower.includes('what did') || lower.includes('extract'))) {
      push('assistant', retrieveGraphAnswer(graph, text, todayStr));
      return;
    }
    const draft = detectBookingDraft(text, todayStr, graph);
    if (draft) {
      const explicitDate = draft.source === text ? parseDateFromText(text, todayStr) : draft.dueDate;
      const explicitTime = draft.source === text ? parseTimeFromText(text) : draft.dueTime;
      const missing: string[] = [];
      if (!draft.title || draft.title.trim().length < 3) missing.push('task/topic');
      if (!explicitDate) missing.push('date (e.g. tomorrow or 2026-12-24)');
      if (!explicitTime) missing.push('time (e.g. 10:15 AM)');
      if (missing.length > 0) {
        setPendingSlot({ dueDate: explicitDate, dueTime: explicitTime, title: draft.title || undefined });
        const have = [
          draft.title ? `topic: "${draft.title}"` : null,
          explicitDate ? `date: ${explicitDate}` : null,
          explicitTime ? `time: ${explicitTime}` : null,
        ].filter(Boolean);
        push('assistant', `I can help book that, but I still need: ${missing.join(', ')}.${have.length ? `\nI got: ${have.join(', ')}.` : ''}\nPlease reply with the missing details.`);
        return;
      }
      setPendingSlot(null);
      setPendingDraft(draft);
      push('assistant', `I can book this task:\n- Title: ${draft.title}\n- Due: ${draft.dueDate}${draft.dueTime ? ` ${draft.dueTime}` : ''}\n- Source: ${draft.source === text ? 'your message' : 'document graph'}\n\nReply "yes" to confirm, or "no" to cancel.`);
      return;
    }
    const hasIntent = isBookingIntent(lower) || /^(book|schedule|add|create|remind)\b/i.test(text.trim());
    if (hasIntent) {
      const date = parseDateFromText(text, todayStr);
      const time = parseTimeFromText(text);
      setPendingSlot({ dueDate: date, dueTime: time });
      const missing: string[] = [];
      if (!date) missing.push('date');
      if (!time) missing.push('time');
      const when = `${date ? ` for ${date}` : ''}${time ? ` at ${time}` : ''}`;
      push('assistant', `Sure — what task should I book${when}? Please tell me the task/topic${missing.length ? ` and ${missing.join(' and ')}` : ''}.`);
      return;
    }
    if (graph) { push('assistant', retrieveGraphAnswer(graph, text, todayStr)); return; }
    push('assistant', "I can book tasks. Tell me what to book and when, for example: \"Book a task to submit report tomorrow at 10:00\". You can also upload a document and I'll extract task bookings from it.");
  };
  answerRef.current = answer;
  const clearVoiceTimer = () => {
    if (voiceTimerRef.current) { window.clearTimeout(voiceTimerRef.current); voiceTimerRef.current = null; }
  };

  const finalizeVoice = () => {
    clearVoiceTimer();
    const transcript = normalizeSpace(voiceBufferRef.current);
    voiceBufferRef.current = '';
    try { recognitionRef.current?.stop?.(); } catch { /* ignore */ }
    setListening(false);
    setInput('');
    if (transcript) answerRef.current(transcript);
  };

  const scheduleVoiceFinalize = () => {
    clearVoiceTimer();
    // Wait for a long pause (12s) before sending, so the user can continue speaking.
    voiceTimerRef.current = window.setTimeout(() => {
      finalizeVoice();
    }, 12000);
  };

  const startVoice = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { push('assistant', 'Voice input is not supported in this browser. You can still type your task request.'); return; }
    const rec = new SR();
    recognitionRef.current = rec;
    voiceBufferRef.current = '';
    rec.lang = 'en-US';
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.onresult = (e: any) => {
      let finalText = '';
      for (let i = e.resultIndex; i < e.results.length; i += 1) {
        const res = e.results[i];
        if (res?.isFinal) finalText += `${res[0]?.transcript || ''} `;
      }
      if (finalText.trim()) {
        voiceBufferRef.current = normalizeSpace(`${voiceBufferRef.current} ${finalText}`);
        setInput(voiceBufferRef.current);
      }
      // Restart silence timer on any speech activity/result.
      scheduleVoiceFinalize();
    };
    rec.onerror = () => { clearVoiceTimer(); setListening(false); };
    rec.onend = () => {
      // If we still have buffered text and timer already handled it, nothing to do.
      if (listening) {
        // Some browsers end unexpectedly; keep listening state consistent.
        setListening(false);
      }
    };
    setListening(true);
    rec.start();
    scheduleVoiceFinalize();
  };

  const stopVoice = () => {
    // Manual stop sends what we have immediately.
    finalizeVoice();
  };

  const handleDocUpload = async (file: File | null) => {
    if (!file) return;
    const name = file.name || 'document';
    const lower = name.toLowerCase();
    const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
    const isText = /(\.txt|\.md|\.csv|\.log|\.json)$/i.test(lower) || (file.type || '').startsWith('text/') || file.type === 'application/json';
    if (!isPdf && !isText) {
      push('assistant', `I can read PDF and plain text documents (.pdf, .txt, .md, .csv, .json). "${name}" is not supported.`);
      return;
    }
    try {
      const text = isPdf ? await readPdfText(file) : await file.text();
      if (!normalizeSpace(text)) { push('assistant', `Document "${name}" has no readable text.`); return; }
      const g = buildGraph(name, text.slice(0, 30000));
      setGraph(g);
      setPendingDraft(null);
      setPendingSlot(null);
      const found = graphToDrafts(g, todayStr);
      setOfferedAll(found.length > 0);
      push('assistant', found.length
        ? `I found ${found.length} ${found.length === 1 ? 'task' : 'tasks'} in "${name}".\n${found.map((d, i) => `${i + 1}. ${d.title} — ${d.dueDate || 'date needed'}, ${d.dueTime || 'time needed'}`).join('\n')}\nBook all tasks that have a date and time? Reply "yes", "book task 1", or "no".`
        : `Loaded "${name}" into the in-browser task graph (${g.nodes.length} nodes, ${g.edges.length} links), but no clear task/booking items were found. Ask a task question about it or say "book ..." with details.`);
    } catch {
      push('assistant', `I couldn't read "${name}". Please try another PDF/text document.`);
    }
  };

  const send = () => { const v = input; setInput(''); answer(v); };

  return (
    <div className={`grid grid-cols-1 lg:grid-cols-12 lg:overflow-hidden ${isPreview ? 'lg:h-[calc(100vh-114px)]' : 'lg:h-[calc(100vh-72px)]'}`}>
      <div className="lg:col-span-8 xl:col-span-9 flex flex-col min-w-0 min-h-0 border-r border-[var(--line)]">
        <div className="px-6 sm:px-8 pt-6 pb-4 border-b border-[var(--line)] bg-[var(--surface)] shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="min-w-0">
              <p className="text-[11px] font-bold tracking-[0.14em] uppercase text-[var(--accent)] mb-1.5">Workspace</p>
              <h1 className="font-display font-bold text-[clamp(26px,3.2vw,36px)] tracking-[-0.03em] text-[var(--ink)] leading-[1.1]">Converse</h1>
              <p className="text-[13px] text-[var(--muted)] mt-1.5">Voice + chat for task and task booking. Upload a PDF/text document to extract bookings with an in-browser graph.</p>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Button variant="ghost" size="sm" onClick={() => setSpeakingEnabled((v) => !v)} aria-label={speakingEnabled ? 'Disable voice replies' : 'Enable voice replies'}>
                {speakingEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span className="hidden sm:inline">{speakingEnabled ? 'Voice on' : 'Voice off'}</span>
              </Button>
              <Badge variant={graph ? 'accent' : 'neutral'}>{graph ? `Graph: ${graph.name}` : 'No document'}</Badge>
            </div>
          </div>
        </div>

        <div ref={listRef} className="flex-1 min-h-0 overflow-y-auto px-6 sm:px-8 py-5 space-y-4 bg-[var(--canvas)]">
          {messages.map((m) => (
            <div key={m.id} className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-2xl px-4 py-3 text-[14px] leading-relaxed whitespace-pre-wrap border ${m.role === 'user' ? 'bg-[var(--accent-soft)] text-[var(--ink)] border-[var(--line)]' : 'bg-[var(--surface)] text-[var(--ink)] border-[var(--line)]'}`}>
                {m.liveTaskList ? liveList : m.text}
              </div>
            </div>
          ))}
        </div>

        <div className="px-6 sm:px-8 py-4 border-t border-[var(--line)] bg-[var(--surface)] shrink-0 space-y-3">
          {pendingDraft && (
            <div className="flex flex-wrap items-center gap-2 text-[13px]">
              <span className="text-[var(--muted)]">Pending booking:</span>
              <span className="font-semibold text-[var(--ink)]">{pendingDraft.title}</span>
              <Button size="sm" variant="primary" onClick={() => handleCreate([pendingDraft])}>Confirm</Button>
              <Button size="sm" variant="ghost" onClick={() => { setPendingDraft(null); push('assistant', 'Okay, cancelled that booking draft.'); }}>Cancel</Button>
            </div>
          )}
          <div className="flex items-end gap-2">
            <label className="inline-flex items-center justify-center h-10 w-10 rounded-[10px] border border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer shrink-0" title="Upload document">
              <FileText className="w-4 h-4" />
              <input type="file" className="hidden" accept=".pdf,.txt,.md,.csv,.log,.json,text/plain,text/markdown,text/csv,application/json,application/pdf" onChange={(e) => { const f = e.target.files?.[0] || null; void handleDocUpload(f); e.currentTarget.value = ''; }} />
            </label>
            <button type="button" onClick={listening ? stopVoice : startVoice} className={`inline-flex items-center justify-center h-10 w-10 rounded-[10px] border shrink-0 cursor-pointer ${listening ? 'bg-[var(--red-soft)] text-[var(--red)] border-[var(--red)]/30' : 'border-[var(--line)] bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)]'}`} aria-label={listening ? 'Stop voice input' : 'Start voice input'} title={listening ? 'Stop listening' : 'Voice input'}>
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
            <textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
              placeholder='Ask about tasks or say "Book a task..."'
              rows={2}
              className="flex-1 min-w-0 rounded-[12px] border border-[var(--line-strong)] bg-[var(--input-bg)] px-3.5 py-2.5 text-[14px] text-[var(--ink)] placeholder:text-[var(--faint)] outline-none focus:border-[var(--focus-ring)] resize-none"
            />
            <Button variant="primary" size="md" onClick={send} aria-label="Send message" className="shrink-0">
              <Send className="w-4 h-4" />
              <span className="hidden sm:inline">Send</span>
            </Button>
          </div>
          <p className="text-[11px] text-[var(--faint)]">Task/booking only. Voice uses browser speech APIs. Document graph is built locally in your browser; no files are saved.</p>
        </div>
      </div>

      <div className="lg:col-span-4 xl:col-span-3 min-h-0 overflow-y-auto bg-[var(--surface)]">
        <div className="px-5 py-5 border-b border-[var(--line)]">
          <div className="flex items-center gap-2 mb-2">
            <Sparkles className="w-4 h-4 text-[var(--accent)]" />
            <h2 className="text-[14px] font-bold text-[var(--ink)]">Document Graph</h2>
          </div>
          <p className="text-[12px] text-[var(--muted)] leading-relaxed">
            {graph ? `Loaded "${graph.name}". Nodes: ${graph.nodes.length}, links: ${graph.edges.length}.` : 'Upload a text document to build a local task graph (sentences, dates, times, task candidates).'}
          </p>
        </div>
        <div className="px-5 py-4 border-b border-[var(--line)]">
          <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-[var(--faint)] mb-3">Booking candidates</p>
          {drafts.length === 0 ? (
            <p className="text-[13px] text-[var(--muted)]">No document booking candidates yet.</p>
          ) : (
            <div className="space-y-2">
              {drafts.map((d, i) => (
                <button key={`${d.title}-${i}`} type="button" onClick={() => answer(`book task ${i + 1}`)} className="w-full text-left rounded-[12px] border border-[var(--line)] bg-[var(--canvas)] px-3 py-2.5 hover:bg-[var(--surface-hover)] cursor-pointer">
                  <p className="text-[13px] font-semibold text-[var(--ink)] truncate">{i + 1}. {d.title}</p>
                  <p className="text-[11px] text-[var(--muted)] mt-0.5 flex items-center gap-1"><CalendarClock className="w-3 h-3" />{d.dueDate}{d.dueTime ? ` ${d.dueTime}` : ''}</p>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="px-5 py-4">
          <p className="text-[11px] font-bold tracking-[0.12em] uppercase text-[var(--faint)] mb-3">Try asking</p>
          <div className="space-y-2">
            {['What tasks do I have tomorrow?', 'Total tasks in January', 'Tasks from a month back', 'Show my today tasks', 'What tasks are overdue?', 'Book a task to review PR tomorrow at 10:00', 'Book task 1'].map((q) => (
              <button key={q} type="button" onClick={() => { setInput(q); }} className="w-full text-left rounded-[10px] border border-[var(--line)] bg-[var(--canvas)] px-3 py-2 text-[12px] text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)] cursor-pointer">
                {q}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
