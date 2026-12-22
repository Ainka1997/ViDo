import React, { useState } from 'react';
import { Badge, Button } from '../../components/ui';
import { CheckCircle2, Clock, AlertCircle, Plus, History } from 'lucide-react';

interface DemoItem {
  id: string;
  title: string;
  category: string;
  dueLabel: string;
  priority: 'high' | 'medium' | 'low';
  status: 'active' | 'overdue' | 'completed';
  description: string;
  checkpoints: { time: string; note: string }[];
}

const INITIAL_DEMO_ITEMS: DemoItem[] = [
  {
    id: 'd1',
    title: 'Review Q4 budget allocations',
    category: 'Work',
    dueLabel: 'Today 17:00',
    priority: 'high',
    status: 'active',
    description: 'Reconcile engineering and marketing forecasts ahead of Friday leadership review.',
    checkpoints: [
      { time: '17 Nov · 09:40', note: 'Exported department spend spreadsheets.' },
      { time: '17 Nov · 11:15', note: 'Flagged variance in cloud infrastructure line.' },
    ],
  },
  {
    id: 'd2',
    title: 'Submit property insurance declaration',
    category: 'Household',
    dueLabel: '15 Nov',
    priority: 'high',
    status: 'overdue',
    description: 'Upload updated appraisal PDF and verify automatic renewal coverage.',
    checkpoints: [{ time: '14 Nov · 18:20', note: 'Waiting on PDF scan from broker.' }],
  },
  {
    id: 'd3',
    title: 'Vehicle registration renewal',
    category: 'Personal',
    dueLabel: 'Completed',
    priority: 'medium',
    status: 'completed',
    description: 'Submitted payment receipt and saved digital certificate.',
    checkpoints: [{ time: '16 Nov · 14:05', note: 'Confirmed renewal — delivered on time.' }],
  },
];

export const LandingPreview: React.FC = () => {
  const [items, setItems] = useState<DemoItem[]>(INITIAL_DEMO_ITEMS);
  const [selectedId, setSelectedId] = useState<string>('d1');
  const [noteInput, setNoteInput] = useState('');

  const selected = items.find((i) => i.id === selectedId) ?? items[0];

  const handleToggle = (id: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              status: item.status === 'completed' ? 'active' : 'completed',
              dueLabel: item.status === 'completed' ? 'Today 17:00' : 'Completed',
            }
          : item
      )
    );
  };

  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteInput.trim()) return;
    setItems((prev) =>
      prev.map((item) =>
        item.id === selected.id
          ? {
              ...item,
              checkpoints: [
                ...item.checkpoints,
                { time: 'Just now', note: noteInput.trim() },
              ],
            }
          : item
      )
    );
    setNoteInput('');
  };

  return (
    <section
      id="preview"
      aria-label="Interactive Dashboard Overview"
      className="bg-[var(--rail)] border border-[var(--line)] rounded-2xl overflow-hidden flex flex-col"
    >
      {/* Quiet Top Meta Strip */}
      <div className="px-4 py-2.5 border-b border-[var(--line)] bg-[var(--surface)]/70 flex items-center justify-between text-xs">
        <span className="font-semibold text-[var(--ink)]">Dashboard Overview</span>
        <span className="tabular-nums text-[var(--faint)]">17 Nov 2026 · Interactive sample</span>
      </div>

      {/* Live 2-Pane Interactive Workbench */}
      <div className="grid grid-cols-1 sm:grid-cols-12 flex-1 min-h-[380px]">
        {/* Left Master List */}
        <div className="sm:col-span-5 border-b sm:border-b-0 sm:border-r border-[var(--line)] divide-y divide-[var(--line)] bg-[var(--canvas)]">
          {items.map((item) => {
            const isSelected = item.id === selected.id;
            const isDone = item.status === 'completed';
            return (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => setSelectedId(item.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    setSelectedId(item.id);
                  }
                }}
                className={`p-3.5 flex items-start gap-2.5 cursor-pointer transition-colors ${
                  isSelected
                    ? 'bg-[var(--accent-soft)]/80'
                    : 'hover:bg-[var(--surface)]/80'
                }`}
              >
                <button
                  type="button"
                  aria-label={`Toggle ${item.title}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleToggle(item.id);
                  }}
                  className="mt-0.5 shrink-0 cursor-pointer"
                >
                  {isDone ? (
                    <CheckCircle2 className="w-4 h-4 text-[var(--green)]" />
                  ) : item.status === 'overdue' ? (
                    <AlertCircle className="w-4 h-4 text-[var(--red)]" />
                  ) : (
                    <span className="w-4 h-4 rounded-full border-2 border-[var(--line-strong)] block hover:border-[var(--accent)]" />
                  )}
                </button>
                <div className="min-w-0 flex-1">
                  <p
                    className={`text-xs font-semibold leading-snug ${
                      isDone ? 'line-through text-[var(--faint)]' : 'text-[var(--ink)]'
                    }`}
                  >
                    {item.title}
                  </p>
                  <p className="text-[11px] text-[var(--faint)] mt-0.5 tabular-nums flex items-center gap-1">
                    <span>{item.category}</span>
                    <span>·</span>
                    <span
                      className={
                        item.status === 'overdue'
                          ? 'text-[var(--red)] font-medium'
                          : isDone
                          ? 'text-[var(--green)] font-medium'
                          : 'text-[var(--accent)] font-medium'
                      }
                    >
                      {item.dueLabel}
                    </span>
                  </p>
                </div>
              </div>
            );
          })}
          <div className="px-3.5 py-2.5 text-[11px] text-[var(--faint)]">
            Try clicking a task or checking it off.
          </div>
        </div>

        {/* Right Live Checkpoint Inspector */}
        <div className="sm:col-span-7 p-4 sm:p-5 bg-[var(--surface)] flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant="neutral" size="sm" className="text-[11px] px-2 py-0">
                {selected.category}
              </Badge>
              <Badge
                variant={selected.priority === 'high' ? 'danger' : 'warning'}
                size="sm"
                className="capitalize text-[11px] px-2 py-0"
              >
                {selected.priority}
              </Badge>
              <span className="text-[11px] text-[var(--muted)] inline-flex items-center gap-1 tabular-nums ml-auto">
                <Clock className="w-3 h-3" /> {selected.dueLabel}
              </span>
            </div>

            <h3 className="font-display text-base font-bold text-[var(--ink)] leading-snug">
              {selected.title}
            </h3>
            <p className="text-xs text-[var(--muted)] leading-relaxed">
              {selected.description}
            </p>

            <div className="pt-3 border-t border-[var(--line)] space-y-2.5">
              <p className="text-[11px] font-bold uppercase tracking-wider text-[var(--faint)] flex items-center gap-1">
                <History className="w-3 h-3 text-[var(--accent)]" /> Checkpoint Log
              </p>
              <form onSubmit={handleAddNote} className="flex items-center gap-2">
                <input
                  type="text"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Add a checkpoint note..."
                  aria-label="Try adding a checkpoint note"
                  className="flex-1 min-w-0 px-2.5 py-1.5 text-xs bg-[var(--canvas)] border border-[var(--line)] rounded-lg text-[var(--ink)] placeholder-[var(--faint)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                />
                <Button type="submit" variant="primary" size="sm" disabled={!noteInput.trim()}>
                  <Plus className="w-3 h-3" /> Log
                </Button>
              </form>
              <ol className="space-y-2 pt-2.5">
                {(() => {
                  const ordered = [...selected.checkpoints].reverse();
                  return ordered.map((cp, idx) => {
                    const isFirst = idx === 0;
                    const isLast = idx === ordered.length - 1;
                    return (
                      <li key={idx} className="pl-4 relative">
                        {isFirst && (
                          <span
                            className="w-px bg-gradient-to-t from-[var(--line-strong)] to-transparent absolute left-[4.5px] -top-2.5 h-3"
                            aria-hidden="true"
                          />
                        )}
                        {!isLast && (
                          <span
                            className="w-px bg-[var(--line)] absolute left-[4.5px] top-[14px] -bottom-3"
                            aria-hidden="true"
                          />
                        )}
                        <span
                          className={`w-2.5 h-2.5 rounded-full absolute left-0 top-1 ${
                            isFirst
                              ? 'bg-[var(--accent)] ring-2 ring-[var(--accent-soft)]'
                              : isLast
                                ? 'bg-[var(--line-strong)]'
                                : 'bg-[var(--surface)] border-2 border-[var(--line-strong)]'
                          }`}
                          aria-hidden="true"
                        />
                        <span className="text-[10px] text-[var(--faint)] tabular-nums block">
                          {cp.time}
                        </span>
                        <span className="text-xs text-[var(--ink)]">{cp.note}</span>
                      </li>
                    );
                  });
                })()}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
