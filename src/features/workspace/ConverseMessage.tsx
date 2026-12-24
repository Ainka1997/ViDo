import React from 'react';
import { CalendarClock, CheckCircle2, Circle, Sparkles } from 'lucide-react';

const AGENT_COLORS: Record<string, string> = {
  Ananya: 'bg-[var(--lavender-icon)] text-[var(--lavender-ink)]',
  Aarav: 'bg-[var(--amber-soft)] text-[var(--amber)]',
};

const TASK_LINE = /^(\d+)\. (.+) (?:—|-) (active|completed|archived)(?: \[(low|medium|high)\])?(?: \| (.+))?$/;

/** Shows stored dates and times ("2026-12-24 17:30") the way people write them. */
export function formatDates(text: string): string {
  return text
    .replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (whole, year, month, day) => {
      const date = new Date(Number(year), Number(month) - 1, Number(day));
      return Number.isNaN(date.getTime())
        ? whole
        : `${date.getDate()} ${date.toLocaleDateString('en-US', { month: 'short' })} ${year}`;
    })
    .replace(/(\d{4})( at|,)? ([01]\d|2[0-3]):([0-5]\d)\b/g, (_whole, year, joiner, hour, minute) =>
      `${year}${joiner ?? ','} ${Number(hour) % 12 || 12}:${minute} ${Number(hour) < 12 ? 'AM' : 'PM'}`);
}

export const AgentAvatar: React.FC<{ name?: string; className?: string }> = ({ name, className = 'h-8 w-8' }) => (
  <span
    aria-hidden="true"
    className={`inline-flex items-center justify-center rounded-full shrink-0 text-[13px] font-bold ${AGENT_COLORS[name ?? ''] ?? 'bg-[var(--accent-soft)] text-[var(--accent)]'} ${className}`}
  >
    {name ? name.slice(0, 2) : <Sparkles className="w-4 h-4" />}
  </span>
);

const TaskLine: React.FC<{ match: RegExpMatchArray }> = ({ match: [, number, title, state, priority, when] }) => {
  const done = state === 'completed';
  const StateIcon = done ? CheckCircle2 : Circle;
  return (
    <li className="flex items-start gap-3 px-3.5 py-2.5">
      <span className="w-4 pt-0.5 text-right text-[12px] tabular-nums text-[var(--muted)] shrink-0">{number}</span>
      <StateIcon aria-label={state} className={`w-4 h-4 mt-[3px] shrink-0 ${done ? 'text-[var(--green)]' : 'text-[var(--muted)]'}`} />
      <div className="min-w-0 flex-1">
        <p className={`text-[14px] font-semibold leading-snug break-words ${done ? 'text-[var(--muted)] line-through' : 'text-[var(--ink)]'}`}>{title}</p>
        {when && (
          <p className="mt-0.5 flex items-center gap-1.5 text-[12px] text-[var(--muted)]">
            <CalendarClock aria-hidden="true" className="w-3 h-3" />
            {formatDates(when)}
          </p>
        )}
      </div>
      {priority === 'high' && (
        <span className="rounded-full bg-[var(--red-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--red)] shrink-0">High priority</span>
      )}
    </li>
  );
};

/** Shows runs of task lines as a list, and everything else as text. */
const MessageBody: React.FC<{ text: string }> = ({ text }) => {
  const blocks: (string[] | RegExpMatchArray[])[] = [];
  let lastWasTask: boolean | undefined;
  for (const line of text.split('\n')) {
    const match = line.match(TASK_LINE);
    if (Boolean(match) !== lastWasTask) blocks.push([]);
    lastWasTask = Boolean(match);
    (blocks[blocks.length - 1] as (string | RegExpMatchArray)[]).push(match ?? line);
  }
  return (
    <div className="space-y-2.5">
      {blocks.map((block, index) => (typeof block[0] === 'string' ? (
        <p key={index} className="whitespace-pre-wrap break-words">{formatDates(block.join('\n').trim())}</p>
      ) : (
        <ol key={index} className="rounded-[12px] border border-[var(--line)] bg-[var(--canvas)] divide-y divide-[var(--line)]">
          {(block as RegExpMatchArray[]).map((match) => <TaskLine key={match[1]} match={match} />)}
        </ol>
      )))}
    </div>
  );
};

export interface ConverseMessageProps {
  role: 'user' | 'assistant';
  text: string;
  /** The voice agent that gave this reply, if any. */
  agent?: string;
}

export const ConverseMessage: React.FC<ConverseMessageProps> = ({ role, text, agent }) => {
  if (role === 'user') {
    return (
      <div className="converse-message flex justify-end">
        <p className="max-w-[80%] rounded-[18px] rounded-br-[6px] bg-[var(--hero)] px-4 py-2.5 text-[14px] leading-relaxed text-[var(--hero-ink)] whitespace-pre-wrap break-words">{text}</p>
      </div>
    );
  }
  return (
    <div className="converse-message flex items-start gap-3">
      <AgentAvatar name={agent} />
      <div className="min-w-0 max-w-[85%]">
        <p className="mb-1 text-[12px] font-semibold text-[var(--muted)]">{agent ?? 'Converse'}</p>
        <div className="rounded-[18px] rounded-tl-[6px] border border-[var(--line)] bg-[var(--surface)] px-4 py-3 text-[14px] leading-relaxed text-[var(--ink)]">
          <MessageBody text={text} />
        </div>
      </div>
    </div>
  );
};
