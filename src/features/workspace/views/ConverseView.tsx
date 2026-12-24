import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, CalendarClock, FileText, Mic, Paperclip, PhoneOff, Send } from 'lucide-react';
import { Button } from '../../../components/ui';
import type { SampleTask } from '../../../data/sampleTasks';
import { answerTaskQuery, parseTaskQuery } from '../../../data/taskQuery';
import { getTodayDateString } from '../../../utils/dateUtils';
import { AgentAvatar, ConverseMessage, formatDates } from '../ConverseMessage';
import { useAgentVoice, VOICE_AGENTS, type VoiceAgent } from '../useAgentVoice';
import { useSpeechInput } from '../useSpeechInput';
import * as pdfjsLib from 'pdfjs-dist';
import pdfjsWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfjsWorker;

type Role = 'user' | 'assistant';

interface ChatMessage {
  id: string;
  role: Role;
  liveTaskList?: boolean;
  /** The voice agent that gave this reply, if any. */
  agent?: string;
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
    if (drafts.length === 0) return `I read "${graph.name}", but I couldn't find any tasks in it. Tell me what to book and when, or upload a different document.`;
    return `I found ${drafts.length} ${drafts.length === 1 ? 'task' : 'tasks'} in "${graph.name}". The first is "${drafts[0].title}"${drafts[0].dueDate ? ` on ${drafts[0].dueDate}` : ''}${drafts[0].dueTime ? ` at ${drafts[0].dueTime}` : ''}. Say "book it" to add it.`;
  }

  const lines = scored.map((s, i) => `${i + 1}. ${s.node.source}`);
  return `I found this in "${graph.name}":\n${lines.join('\n')}\n\nIf you want, say "book task 1" (or tell me the task, date and time) and I'll add it.`;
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
  return { title, dueDate: date || todayStr, dueTime: time, description: graph ? `Added from Converse, using ${graph.name}` : 'Added from Converse', confidence: 0.7 + (date ? 0.15 : 0) + (time ? 0.1 : 0), source: text };
}
const confirmBooking = (draft: BookingDraft) =>
  `Certainly. I'll book "${draft.title}" for ${draft.dueDate}${draft.dueTime ? ` at ${draft.dueTime}` : ''}.\nShall I go ahead? Please say "yes" or "no".`;

const FAREWELL = "Thank you. It was a pleasure helping you. Have a lovely day!";

export const ConverseView: React.FC<ConverseViewProps> = ({ tasks, dashboardTasks = tasks, onEditTask, onCreateTask, isPreview = false }) => {
  const todayStr = getTodayDateString();
  const [messages, setMessages] = useState<ChatMessage[]>([{ id: uid('m'), role: 'assistant', createdAt: new Date().toISOString(), text: "Hello, I'm Converse. I'd be happy to help you find and add tasks. Please type, speak, or upload a document, and I'll look for tasks in it." }]);
  const [input, setInput] = useState('');
  const [agent, setAgent] = useState<VoiceAgent | null>(null);
  const [graph, setGraph] = useState<DocGraph | null>(null);
  const [pendingDraft, setPendingDraft] = useState<BookingDraft | null>(null);
  const [pendingSlot, setPendingSlot] = useState<{ dueDate?: string; dueTime?: string; title?: string } | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const typedBeforeVoiceRef = useRef('');
  const agentRef = useRef<VoiceAgent | null>(null);
  const agentVoice = useAgentVoice();
  const inputRef = useRef('');
  inputRef.current = input;
  const missedTurnsRef = useRef(0);
  const endAfterReplyRef = useRef(false);
  const drafts = useMemo(() => (graph ? graphToDrafts(graph, todayStr) : []), [graph, todayStr]);

  useEffect(() => {
    // Show the newest message from its first line; a long answer should not open at its end.
    const list = listRef.current;
    const newest = list?.querySelector<HTMLElement>('.converse-message:last-child');
    if (list && newest) list.scrollTo({ top: newest.offsetTop - 16, behavior: 'smooth' });
  }, [messages]);

  /** In a voice chat, reads the reply aloud and then listens for the next request. */
  const speak = (text: string) => {
    const current = agentRef.current;
    if (!current) return;
    voice.cancel();
    agentVoice.speak(text, current, () => {
      if (endAfterReplyRef.current) endVoiceChat();
      // Leave the microphone off while the user is typing.
      else if (!inputRef.current.trim()) listen();
    });
  };

  const push = (role: Role, text: string, liveTaskList = false) => {
    setMessages((prev) => [...prev, { id: uid('m'), role, text, liveTaskList, agent: role === 'assistant' ? agentRef.current?.name : undefined, createdAt: new Date().toISOString() }]);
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
      const result: string[] = [];
      if (added) result.push(added === 1 ? `I've booked ${selection.length === 1 ? `"${selection[0].title}"` : 'one task'} for you.` : `I've booked ${added} tasks for you.`);
      if (duplicates) result.push(duplicates === 1 ? 'One task was already scheduled, so I left it as it is.' : `${duplicates} tasks were already scheduled, so I left them as they are.`);
      if (incomplete) result.push(`${incomplete === 1 ? 'One task still needs' : `${incomplete} tasks still need`} a date or time. Please choose one so I can add the details.`);
      if (failed) result.push(`I'm sorry, ${failed === 1 ? 'one task' : `${failed} tasks`} could not be saved. Please try again.`);
      if (!failed && !incomplete) result.push('Is there anything else I can help you with?');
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
    const kind = choice === 'all' ? '' : `${choice} `;
    return [items.length ? `Of course. Here are ${choice === 'all' ? 'all ' : ''}your ${kind}tasks (${items.length}):` : `You have no ${kind}tasks at the moment.`,
      ...items.map((task, index) => `${index + 1}. ${task.title} - ${task.state} | ${task.dueDate} ${task.dueTime || ''}`.trim()),
      ...(items.length ? ['To open one, please say "edit task 1".'] : [])].join('\n');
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

  const politeResult = (result: { tasks: SampleTask[]; text: string }) =>
    `${result.tasks.length ? "Of course. Here's what I found." : "I've checked for you."}\n${result.text}`;

  const answer = (raw: string) => {
    const text = normalizeSpace(raw);
    if (!text) return;
    push('user', text);
    const lower = text.toLowerCase();
    const yes = /^(yes|yep|sure|confirm|ok|okay|book it|do it)\b/i.test(lower);
    const no = /^(no|cancel|stop|dont|don't)\b/i.test(lower);
    if (!pendingDraft && !pendingSlot && !offeredAll && !choosingScope) {
      const bare = lower.replace(/[.,!?]/g, '').trim();
      if (/^(no|nope|nothing)( (thanks|thank you|thats all|nothing|nothing else|else))*$|^(thats all|im done)( (thanks|thank you|for now))*$/.test(bare.replace(/'/g, ''))) {
        endAfterReplyRef.current = true;
        push('assistant', FAREWELL);
        return;
      }
      if (/^(thanks|thank you|thankyou)( (so|very) much| a lot)?$/.test(bare)) {
        push('assistant', "You're very welcome. Is there anything else I can help you with?");
        return;
      }
      if (/^(hello|hi|hey|namaste|good (morning|afternoon|evening))( there| ananya| aarav| converse)?$/.test(bare)) {
        push('assistant', 'Hello! How may I help you with your tasks?');
        return;
      }
      if (/^(yes|yep|sure|ok|okay)( please)?$/.test(bare)) {
        push('assistant', 'Of course. What would you like me to do?');
        return;
      }
    }
    const edit = lower.match(/^edit\s+(?:(?:task|s\.?\s*no\.?)\s*)?#?(\d+)[.!]?$/);
    if (edit) {
      const sourceList = lastShownTasks ?? (scope ? listFor(scope) : []);
      const item = sourceList[Number(edit[1]) - 1];
      if (!item) push('assistant', 'I\'m sorry, I couldn\'t find that number. Please say "show all tasks" to see the list, then choose one.');
      else { endAfterReplyRef.current = true; onEditTask?.(item); push('assistant', `Certainly. I've opened "${item.title}" for you. Please choose Edit to make changes.`); }
      return;
    }
    const parsedQuery = !isBookingIntent(lower) ? parseTaskQuery(text, todayStr) : null;
    if (parsedQuery && !pendingSlot && !pendingDraft && !offeredAll && !choosingScope) {
      const isDocQuery = Boolean(graph && /\b(document|file|from doc|from file|extract)\b/.test(lower));
      if (!isDocQuery) {
        const result = answerTaskQuery(dashboardTasks, text, todayStr);
        if (result) {
          setLastShownTasks(result.tasks);
          push('assistant', politeResult(result));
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
      else if (listQuery) { setChoosingScope(true); push('assistant', 'Certainly. Would you like to see active tasks only? Please say "yes" for active, "completed" for completed tasks, or "both" to see them together.'); }
      else if (/^(cancel|stop)$/.test(lower)) { setChoosingScope(false); push('assistant', 'No problem. I\'ve cancelled that.'); }
      else { setChoosingScope(false); }
      if (listQuery || active || completed || yes || /^(no|both|all|everything|cancel|stop)\b/.test(lower)) return;
    }
    const bookAll = /^(?:(?:yes|ok|okay)[, ]+)?(?:please\s+)?(?:book|schedule|add)\s+(?:them\s+)?all(?:\s+(?:of (?:them|these)|(?:the )?tasks))?[.!]?$/i.test(lower);
    const confirmAll = offeredAll && /^(yes|yep|sure|confirm|ok|okay|do it)(?:[, ]+all(?: of them)?)?(?:[, ]+please)?[.!]?$/i.test(lower);
    if (bookAll || confirmAll) {
      if (!drafts.length) push('assistant', 'Please upload a document with your tasks first, and I\'ll gladly add them.');
      else void handleCreate(drafts);
      return;
    }
    if (offeredAll && no) { setOfferedAll(false); push('assistant', 'No problem. I haven\'t booked anything.'); return; }
    if (offeredAll && isBookingIntent(lower)) setOfferedAll(false);
    const numbered = lower.match(/^book\s+(?:task\s+)?(\d+)[.!]?$/);
    if (numbered && !drafts[Number(numbered[1]) - 1]) {
      push('assistant', 'I\'m sorry, I couldn\'t find that number. Please choose a task from the document list.');
      return;
    }
    if (pendingDraft && yes) { void handleCreate([pendingDraft]); return; }
    if (pendingDraft && no) { setPendingDraft(null); push('assistant', 'No problem. I\'ve cancelled that booking.'); return; }

    if (pendingSlot) {
      if (no) { setPendingSlot(null); push('assistant', 'No problem. I\'ve cancelled that booking.'); return; }
      const newIntent = isBookingIntent(lower) || /^(book|schedule|add|create|remind)\b/i.test(text.trim());
      if (!newIntent) {
        const slotDate = parseDateFromText(text, todayStr) || pendingSlot.dueDate;
        const slotTime = parseTimeFromText(text) || pendingSlot.dueTime;
        const title = pendingSlot.title || extractTitle(text) || normalizeSpace(text).slice(0, 80);
        const missingNow: string[] = [];
        if (!title || title.length < 3) missingNow.push('task name');
        if (!slotDate) missingNow.push('date (e.g. tomorrow or 24 December)');
        if (!slotTime) missingNow.push('time (e.g. 10:15 AM)');
        if (missingNow.length > 0) {
          setPendingSlot({ dueDate: slotDate, dueTime: slotTime, title: title && title.length >= 3 ? title : pendingSlot.title });
          const have = [title && title.length >= 3 ? `task: "${title}"` : null, slotDate ? `date: ${slotDate}` : null, slotTime ? `time: ${slotTime}` : null].filter(Boolean);
          push('assistant', `Thank you. Could you please also tell me the ${missingNow.join(', and the ')}?${have.length ? `\nSo far I have ${have.join(', ')}.` : ''}`);
          return;
        }
        const draft: BookingDraft = { title, dueDate: slotDate || todayStr, dueTime: slotTime, description: 'Added from Converse', confidence: 0.9, source: text };
        setPendingSlot(null);
        setPendingDraft(draft);
        push('assistant', confirmBooking(draft));
        return;
      }
      setPendingSlot(null);
    }

    if (parsedQuery && !isBookingIntent(lower)) {
      const result = answerTaskQuery(dashboardTasks, text, todayStr);
      if (result) {
        setLastShownTasks(result.tasks);
        push('assistant', politeResult(result));
        return;
      }
    }
    if (/\btasks?\b/i.test(text) && !/\b(document|file|today|tomorrow|tommorow|tmrw|yesterday|overdue|upcoming|completed|pending|archived|week|month|year|back|ago)\b/i.test(text)
        && !parsedQuery && !isBookingIntent(text) && /\b(all|every|list|show|many|count|total|what|which)\b/i.test(text)) {
      if (scope) showList(scope);
      else { setChoosingScope(true); push('assistant', 'Would you like to see active tasks only? Please say "yes", "completed" or "both".'); }
      return;
    }
    if (!isTaskRelated(text) && !pendingSlot) {
      push('assistant', 'I\'m sorry, I can only help with tasks. You could try: "show my today tasks", "book a task to call mom tomorrow at 5pm", or upload a document with your tasks.');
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
      if (!draft.title || draft.title.trim().length < 3) missing.push('task name');
      if (!explicitDate) missing.push('date (e.g. tomorrow or 24 December)');
      if (!explicitTime) missing.push('time (e.g. 10:15 AM)');
      if (missing.length > 0) {
        setPendingSlot({ dueDate: explicitDate, dueTime: explicitTime, title: draft.title || undefined });
        const have = [
          draft.title ? `task: "${draft.title}"` : null,
          explicitDate ? `date: ${explicitDate}` : null,
          explicitTime ? `time: ${explicitTime}` : null,
        ].filter(Boolean);
        push('assistant', `I'd be happy to book that. Could you please tell me the ${missing.join(', and the ')}?${have.length ? `\nSo far I have ${have.join(', ')}.` : ''}`);
        return;
      }
      setPendingSlot(null);
      setPendingDraft(draft);
      push('assistant', confirmBooking(draft));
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
      push('assistant', `Certainly. What task would you like me to book${when}? Please tell me the task name${missing.length ? ` and ${missing.join(' and ')}` : ''}.`);
      return;
    }
    if (graph) { push('assistant', retrieveGraphAnswer(graph, text, todayStr)); return; }
    push('assistant', "I'd be glad to book a task for you. Please tell me what to book and when, for example: \"Book a task to submit report tomorrow at 10:00\". You can also upload a document and I'll look for tasks in it.");
  };

  const withTypedText = (spoken: string) => normalizeSpace(`${typedBeforeVoiceRef.current} ${spoken}`);
  const voice = useSpeechInput({
    onTranscript: (text) => setInput(withTypedText(text)),
    onComplete: (text) => {
      missedTurnsRef.current = 0;
      setInput('');
      const request = withTypedText(text);
      if (!agentRef.current) { answer(request); return; }
      if (/^(ok(ay)?\s+)?(good\s?bye|bye(\s+bye)?|hang up|(end|stop)\s+(the\s+)?(voice\s+)?chat)[.!]?$/i.test(request)) {
        push('user', request);
        endAfterReplyRef.current = true;
        push('assistant', FAREWELL);
        return;
      }
      // "Ananya, book a task..." should not put the agent's name in the task.
      answer(request.replace(/^((hey|hi|hello|ok|okay)\s+)?(ananya|aa?rav)\b[\s,.!]*(?=\S)/i, ''));
    },
    onError: (message, error) => {
      if (!agentRef.current) { push('assistant', message); return; }
      if (error === 'no-speech' && missedTurnsRef.current === 0) {
        missedTurnsRef.current += 1;
        push('assistant', "I'm sorry, I didn't hear anything. Are you still there?");
        return;
      }
      endVoiceChat();
      push('assistant', error === 'no-speech' ? 'I\'m sorry, I couldn\'t hear you, so I\'ve ended the voice chat. Please choose my name whenever you\'d like to talk again.' : message);
    },
  });
  const { listening } = voice;

  const listen = () => {
    // Otherwise the microphone picks up the reply being read aloud.
    agentVoice.cancel();
    typedBeforeVoiceRef.current = inputRef.current;
    voice.start();
  };

  const startVoiceChat = (next: VoiceAgent) => {
    agentRef.current = next;
    setAgent(next);
    missedTurnsRef.current = 0;
    endAfterReplyRef.current = false;
    if (listening) setInput(typedBeforeVoiceRef.current);
    push('assistant', `Hello, I'm ${next.name}. How may I help you with your tasks today?`);
  };

  const endVoiceChat = () => {
    agentRef.current = null;
    setAgent(null);
    endAfterReplyRef.current = false;
    if (listening) setInput(typedBeforeVoiceRef.current);
    agentVoice.cancel();
    voice.cancel();
  };

  const handleDocUpload = async (file: File | null) => {
    if (!file) return;
    const name = file.name || 'document';
    const lower = name.toLowerCase();
    const isPdf = lower.endsWith('.pdf') || file.type === 'application/pdf';
    const isText = /(\.txt|\.md|\.csv|\.log|\.json)$/i.test(lower) || (file.type || '').startsWith('text/') || file.type === 'application/json';
    if (!isPdf && !isText) {
      push('assistant', `I’m sorry, I can’t open "${name}". Please upload a PDF or a text file.`);
      return;
    }
    try {
      const text = isPdf ? await readPdfText(file) : await file.text();
      if (!normalizeSpace(text)) { push('assistant', `I'm sorry, I couldn't find any text in "${name}". Please try another file.`); return; }
      const g = buildGraph(name, text.slice(0, 30000));
      setGraph(g);
      setPendingDraft(null);
      setPendingSlot(null);
      const found = graphToDrafts(g, todayStr);
      setOfferedAll(found.length > 0);
      push('assistant', found.length
        ? `I found ${found.length} ${found.length === 1 ? 'task' : 'tasks'} in "${name}".\n${found.map((d, i) => `${i + 1}. ${d.title} — ${d.dueDate || 'date needed'}, ${d.dueTime || 'time needed'}`).join('\n')}\nWould you like me to book every task that has a date and time? Please say "yes", "book task 1" or "no".`
        : `I read "${name}", but I’m sorry, I couldn’t find any clear tasks in it. Please ask me a question about it, or tell me what to book and when.`);
    } catch {
      push('assistant', `I'm sorry, I couldn't read "${name}". Please try another PDF or text file.`);
    }
  };

  const send = () => { voice.cancel(); const v = input; setInput(''); answer(v); };

  const cancelDraft = () => { setPendingDraft(null); push('assistant', 'No problem. I\'ve cancelled that booking.'); };
  const suggestions = [
    ...(drafts.length ? ['Book task 1'] : []),
    'What tasks do I have tomorrow?', 'Show my today tasks', 'What tasks are overdue?',
    'Total tasks in January', 'Tasks from a month back', 'Book a task to review PR tomorrow at 10:00',
  ];
  const iconButton = 'inline-flex items-center justify-center h-10 w-10 rounded-full shrink-0 cursor-pointer transition-colors text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--surface-hover)]';

  return (
    <div className={`grid grid-cols-1 lg:grid-cols-12 lg:overflow-hidden ${isPreview ? 'lg:h-[calc(100vh-114px)]' : 'lg:h-[calc(100vh-72px)]'}`}>
      <div className="lg:col-span-8 xl:col-span-9 flex flex-col min-w-0 min-h-0 border-r border-[var(--line)] bg-[var(--canvas)]">
        <div className="px-6 sm:px-8 py-5 border-b border-[var(--line)] bg-[var(--surface)] shrink-0">
          <h1 className="font-display font-bold text-[28px] tracking-[-0.03em] text-[var(--ink)] leading-tight">Converse</h1>
          <p className="text-[14px] text-[var(--muted)] mt-1">Type or speak to find and add tasks.</p>
        </div>

        <div ref={listRef} className="relative flex-1 min-h-0 overflow-y-auto px-4 sm:px-8 py-6">
          <div className="mx-auto max-w-[760px] space-y-5">
            {messages.map((m) => (
              <ConverseMessage key={m.id} role={m.role} agent={m.agent} text={m.liveTaskList ? liveList : m.text} />
            ))}
          </div>
        </div>

        <div className="px-4 sm:px-8 pb-4 pt-2 shrink-0">
          <div className="mx-auto max-w-[760px] space-y-3">
            {pendingDraft && (
              <div className="flex flex-wrap items-center gap-3 rounded-[16px] bg-[var(--hero)] px-4 py-3">
                <CalendarClock aria-hidden="true" className="w-5 h-5 text-[var(--hero-ink)] shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-[var(--hero-ink)] truncate">{pendingDraft.title}</p>
                  <p className="text-[12px] text-[var(--hero-body)]">{formatDates(`${pendingDraft.dueDate} ${pendingDraft.dueTime ?? ''}`.trim())}</p>
                </div>
                <Button size="sm" variant="ghost" onClick={cancelDraft}>Cancel</Button>
                <Button size="sm" variant="primary" onClick={() => handleCreate([pendingDraft])}>Confirm</Button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2">
              {!agent && <span className="mr-1 text-[13px] text-[var(--muted)]">Start a voice chat with</span>}
              {VOICE_AGENTS.map((option) => {
                const active = agent?.name === option.name;
                return (
                  <button
                    key={option.name}
                    type="button"
                    onClick={() => { if (!active) startVoiceChat(option); }}
                    aria-pressed={active}
                    aria-label={`Voice chat with ${option.name}`}
                    className={`inline-flex items-center gap-2 h-10 pl-1 pr-4 rounded-full border text-[14px] font-semibold cursor-pointer transition-colors text-[var(--ink)] ${active ? 'bg-[var(--accent-soft)] border-[var(--accent)]' : 'bg-[var(--surface)] border-[var(--line-strong)] hover:bg-[var(--surface-hover)]'}`}
                  >
                    <span className="relative inline-flex">
                      {active && agentVoice.speaking && <span aria-hidden="true" className="absolute inset-0 rounded-full bg-[var(--accent)] opacity-30 animate-ping motion-reduce:hidden" />}
                      <AgentAvatar name={option.name} className="relative h-8 w-8" />
                    </span>
                    {option.name}
                  </button>
                );
              })}
              <p role="status" className={listening || agent ? `flex items-center gap-2 px-1 text-[13px] font-semibold ${listening ? 'text-[var(--red)]' : 'text-[var(--muted)]'}` : 'sr-only'}>
                {listening && <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[var(--red)] animate-pulse motion-reduce:animate-none" />}
                {listening
                  ? (agent ? `${agent.name} is listening…` : 'Listening… please speak')
                  : agent && (agentVoice.speaking ? `${agent.name} is speaking…` : 'Paused. Select the microphone to speak.')}
              </p>
              {agent && (
                <button type="button" onClick={endVoiceChat} className="ml-auto inline-flex items-center gap-2 h-10 px-4 rounded-full bg-[var(--red-soft)] text-[13px] font-semibold text-[var(--red)] cursor-pointer hover:bg-[var(--red)] hover:text-[var(--surface)] transition-colors">
                  <PhoneOff aria-hidden="true" className="w-4 h-4" />
                  End chat
                </button>
              )}
            </div>

            <div className={`rounded-[20px] border bg-[var(--surface)] transition-colors ${listening ? 'border-[var(--red)]' : 'border-[var(--line-strong)] focus-within:border-[var(--focus-ring)]'}`}>
              <textarea
                value={input}
                onChange={(e) => { voice.cancel(); setInput(e.target.value); }}
                onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); send(); } }}
                aria-label="Message Converse"
                placeholder={listening ? 'Pause, or select the red button, to send.' : 'Ask about your tasks, or say "Book a task…"'}
                rows={2}
                className="block w-full bg-transparent px-4 pt-3.5 pb-1 text-[15px] text-[var(--ink)] placeholder:text-[var(--muted)] outline-none focus-visible:outline-none resize-none"
              />
              <div className="flex items-center gap-1 px-2 pb-2">
                <label className={`${iconButton} focus-within:ring-2 focus-within:ring-[var(--focus-ring)]`} title="Upload a document">
                  <Paperclip aria-hidden="true" className="w-[18px] h-[18px]" />
                  <input ref={fileRef} type="file" aria-label="Upload a document" className="sr-only" accept=".pdf,.txt,.md,.csv,.log,.json,text/plain,text/markdown,text/csv,application/json,application/pdf" onChange={(e) => { const f = e.target.files?.[0] || null; void handleDocUpload(f); e.currentTarget.value = ''; }} />
                </label>
                <button
                  type="button"
                  onClick={listening ? voice.stop : listen}
                  className={listening ? 'relative inline-flex items-center justify-center h-10 w-10 rounded-full shrink-0 cursor-pointer bg-[var(--red)] text-[var(--surface)]' : iconButton}
                  aria-label={listening ? 'Stop voice input' : 'Start voice input'}
                  title={listening ? 'Listening. Select to stop and send.' : 'Speak instead of typing'}
                >
                  {listening ? (
                    <>
                      <span aria-hidden="true" className="absolute inset-0 rounded-full bg-[var(--red)] opacity-40 animate-ping motion-reduce:hidden" />
                      <span aria-hidden="true" data-testid="listening-bars" className="relative flex items-center gap-[3px] h-4">
                        {[0, 150, 300, 450].map((delay) => (
                          <span key={delay} className="listening-bar w-[3px] h-full rounded-full bg-current" style={{ animationDelay: `-${delay}ms` }} />
                        ))}
                      </span>
                    </>
                  ) : <Mic aria-hidden="true" className="w-[18px] h-[18px]" />}
                </button>
                <button
                  type="button"
                  onClick={send}
                  disabled={!input.trim()}
                  aria-label="Send message"
                  className="ml-auto inline-flex items-center gap-2 h-10 px-4 rounded-full bg-[var(--lime)] text-[14px] font-semibold text-[var(--lime-ink)] cursor-pointer transition-colors hover:bg-[var(--lime-hover)] disabled:bg-[var(--pill-track)] disabled:text-[var(--muted)] disabled:cursor-default"
                >
                  Send
                  <Send aria-hidden="true" className="w-4 h-4" />
                </button>
              </div>
            </div>

            <p className="text-[12px] leading-relaxed text-[var(--muted)]">
              {!agentVoice.hasNaturalVoices && 'For the most natural voices, open ViDo in Microsoft Edge. '}
              Your browser handles listening and speaking, and may use an online service for both. Documents are read on this device and are not uploaded.
            </p>
          </div>
        </div>
      </div>

      <div className="lg:col-span-4 xl:col-span-3 min-h-0 overflow-y-auto bg-[var(--surface)] px-5 py-6 space-y-8">
        <section>
          <h2 className="text-[15px] font-bold text-[var(--ink)] mb-3">Your document</h2>
          <button type="button" onClick={() => fileRef.current?.click()} className="w-full flex items-center gap-3 rounded-[16px] border border-dashed border-[var(--line-strong)] px-4 py-3.5 text-left cursor-pointer transition-colors hover:bg-[var(--surface-hover)] hover:border-[var(--accent)]">
            <FileText aria-hidden="true" className="w-5 h-5 text-[var(--accent)] shrink-0" />
            <span className="min-w-0">
              <span className="block text-[14px] font-semibold text-[var(--ink)] truncate">{graph ? graph.name : 'Add a document'}</span>
              <span className="block text-[12px] text-[var(--muted)]">{graph ? 'Select to use a different one' : 'PDF or text file'}</span>
            </span>
          </button>
          {graph && (
            <p className="mt-3 text-[13px] text-[var(--muted)]">
              {drafts.length ? `${drafts.length} ${drafts.length === 1 ? 'task' : 'tasks'} found. Choose one to add it.` : 'No tasks were found in it.'}
            </p>
          )}
          {drafts.length > 0 && (
            <div className="mt-3 space-y-2">
              {drafts.map((d, i) => (
                <button key={`${d.title}-${i}`} type="button" onClick={() => answer(`book task ${i + 1}`)} className="w-full text-left rounded-[14px] border border-[var(--line)] px-3.5 py-2.5 cursor-pointer transition-colors hover:bg-[var(--surface-hover)]">
                  <span className="block text-[14px] font-semibold text-[var(--ink)] truncate">{i + 1}. {d.title}</span>
                  <span className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[var(--muted)]">
                    <CalendarClock aria-hidden="true" className="w-3 h-3" />
                    {formatDates(`${d.dueDate} ${d.dueTime ?? ''}`.trim()) || 'Needs a date and time'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>

        <section>
          <h2 className="text-[15px] font-bold text-[var(--ink)] mb-2">Try asking</h2>
          <div className="-mx-2.5">
            {suggestions.map((q) => (
              <button key={q} type="button" onClick={() => { voice.cancel(); setInput(q); }} className="group w-full flex items-center justify-between gap-2 rounded-[10px] px-2.5 py-2 text-left text-[13px] text-[var(--muted)] cursor-pointer transition-colors hover:text-[var(--ink)] hover:bg-[var(--surface-hover)]">
                {q}
                <ArrowUpRight aria-hidden="true" className="w-4 h-4 shrink-0 opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100" />
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};
