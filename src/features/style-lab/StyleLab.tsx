import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Button, Badge, Card, Input } from '../../components/ui';
import { CheckCircle2, Clock, AlertCircle, ArrowLeft, ChevronRight, Sun, Moon } from 'lucide-react';

export type AccentCandidate = 'blue' | 'indigo' | 'green' | 'ocean' | 'obsidian';

const VALID_ACCENT_IDS = new Set<AccentCandidate>(['blue', 'indigo', 'green', 'ocean', 'obsidian']);

export const ACCENTS: {
  id: AccentCandidate;
  name: string;
  mode: 'Light' | 'Dark';
  hex: string;
  bgHex: string;
  canvasHex: string;
  surfaceHex: string;
  desc: string;
}[] = [
  {
    id: 'blue',
    name: 'Chartreuse Sage',
    mode: 'Light',
    hex: '#cef66c',
    bgHex: '#dff2b1',
    canvasHex: '#f7f8f2',
    surfaceHex: '#ffffff',
    desc: 'Sunlit ivory-sage canvas, crisp white cards, matcha hero, and chartreuse CTAs.',
  },
  {
    id: 'indigo',
    name: 'Midnight Lavender',
    mode: 'Light',
    hex: '#cfc6ff',
    bgHex: '#dfd9fe',
    canvasHex: '#f1eff8',
    surfaceHex: '#fdfcff',
    desc: 'Cool twilight-mist canvas, violet hero wash, and butter-cream focus card.',
  },
  {
    id: 'green',
    name: 'Terracotta Linen',
    mode: 'Light',
    hex: '#ffc799',
    bgHex: '#f9e1ca',
    canvasHex: '#f8f2e9',
    surfaceHex: '#fffdf9',
    desc: 'Warm biscuit-linen ground, espresso ink, clay hero, and dusty sage accents.',
  },
  {
    id: 'ocean',
    name: 'Coastal Mist',
    mode: 'Light',
    hex: '#92eae1',
    bgHex: '#d0f2ee',
    canvasHex: '#edf5f5',
    surfaceHex: '#fbffff',
    desc: 'Airy Scandinavian sea-glass ground, deep slate ink, and lagoon-aqua accents.',
  },
  {
    id: 'obsidian',
    name: 'Forest Night',
    mode: 'Dark',
    hex: '#c8f366',
    bgHex: '#202e1a',
    canvasHex: '#111510',
    surfaceHex: '#1b2219',
    desc: 'Calm botanical dark mode with pine-charcoal surfaces and luminous lime accents.',
  },
];

const SURFACE_TOKENS = [
  { token: '--canvas', label: 'Canvas', desc: 'Main page ground & topbar' },
  { token: '--rail', label: 'Inset Rail', desc: 'Workspace & inset surfaces' },
  { token: '--surface', label: 'Card Surface', desc: 'Sidebar, cards & task rows' },
  { token: '--hero', label: 'Hero Wash', desc: 'Daily progress spotlight' },
];

export const StyleLab: React.FC = () => {
  const [activeAccent, setActiveAccent] = useState<AccentCandidate>(() => {
    try {
      const saved = localStorage.getItem('vido_accent') as AccentCandidate;
      if (saved && VALID_ACCENT_IDS.has(saved)) return saved;
    } catch {
      // Ignore storage errors
    }
    const attr = document.documentElement.getAttribute('data-accent') as AccentCandidate;
    return attr && VALID_ACCENT_IDS.has(attr) ? attr : 'blue';
  });

  useEffect(() => {
    document.documentElement.setAttribute('data-accent', activeAccent);
    try {
      localStorage.setItem('vido_accent', activeAccent);
    } catch {
      // Ignore storage errors
    }
  }, [activeAccent]);

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] p-6 md:p-10">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[var(--line)]">
          <div>
            <div className="flex items-center gap-2 mb-2">
              <Link
                to="/"
                className="inline-flex items-center text-xs font-semibold text-[var(--muted)] hover:text-[var(--ink)] gap-1"
              >
                <ArrowLeft className="w-3.5 h-3.5" /> Back to Landing Page
              </Link>
              <span className="text-xs text-[var(--faint)]">·</span>
              <Link
                to="/preview"
                className="text-xs font-semibold text-[var(--accent)] hover:underline"
              >
                Open Workbench Preview
              </Link>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em]">
              ViDo Theme & Accent Lab
            </h1>
            <p className="text-sm text-[var(--muted)] mt-1">
              Momentum sunlit surfaces with swappable chartreuse, lavender, and apricot accents (Inter).
            </p>
          </div>
        </div>

        <section className="space-y-5">
          <h2 className="font-display text-base font-semibold flex items-center gap-2">
            <span>Accent Palette</span>
            <Badge variant="accent" size="sm">Theme Switcher</Badge>
          </h2>
          {([
            { mode: 'Light' as const, label: 'Light Themes', Icon: Sun },
            { mode: 'Dark' as const, label: 'Dark Themes', Icon: Moon },
          ]).map(({ mode, label, Icon }) => {
            const group = ACCENTS.filter((accent) => accent.mode === mode);
            return (
              <div key={mode} className="space-y-3" data-testid={`theme-group-${mode.toLowerCase()}`}>
                <div className="flex items-center justify-between gap-2 pb-1 border-b border-[var(--line)]">
                  <div className="flex items-center gap-2">
                    <Icon className="w-4 h-4 text-[var(--muted)]" aria-hidden="true" />
                    <h3 className="text-sm font-semibold text-[var(--ink)]">{label}</h3>
                  </div>
                  <span className="text-[11px] font-mono text-[var(--faint)]">
                    {group.length} {group.length === 1 ? 'theme' : 'themes'}
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
                  {group.map((accent) => {
                    const isSelected = activeAccent === accent.id;
                    return (
                      <button
                        key={accent.id}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => setActiveAccent(accent.id)}
                        className={`text-left p-4 rounded-xl border bg-[var(--surface)] cursor-pointer transition-all ${
                          isSelected
                            ? 'border-[var(--accent)] ring-2 ring-[var(--accent)] ring-offset-2 ring-offset-[var(--canvas)]'
                            : 'border-[var(--line)] hover:border-[var(--line-strong)]'
                        }`}
                        data-testid={`accent-card-${accent.id}`}
                      >
                        <div className="flex items-center justify-between mb-2.5">
                          <span className="font-semibold text-sm text-[var(--ink)]">{accent.name}</span>
                          <span
                            className="w-5 h-5 rounded-full border border-black/15"
                            style={{ backgroundColor: accent.hex }}
                          />
                        </div>
                        <p className="text-xs text-[var(--muted)] mb-3 leading-relaxed">{accent.desc}</p>
                        <div className="flex items-center justify-between text-xs font-mono text-[var(--faint)] border-t border-[var(--line)] pt-2">
                          <span>{accent.hex}</span>
                          <span className="text-[10px] uppercase font-bold">{isSelected ? 'Active' : 'Select'}</span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold">Momentum Surface Ladder</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {SURFACE_TOKENS.map((item) => (
              <div
                key={item.token}
                className="p-3 rounded-xl border border-[var(--line)] bg-[var(--surface)]"
              >
                <div
                  className="h-10 rounded-lg border border-[var(--line-strong)] mb-2.5"
                  style={{ backgroundColor: `var(${item.token})` }}
                />
                <p className="text-xs font-semibold text-[var(--ink)]">{item.label}</p>
                <p className="text-[11px] font-mono text-[var(--faint)]">{item.token}</p>
                <p className="text-[11px] text-[var(--muted)] mt-0.5">{item.desc}</p>
              </div>
            ))}
          </div>
        </section>

        <section className="space-y-3">
          <h2 className="font-display text-base font-semibold">Live Component Preview</h2>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <Card>
              <h3 className="text-xs font-semibold mb-3.5 text-[var(--muted)] uppercase tracking-wider">
                Buttons
              </h3>
              <div className="flex flex-wrap gap-2.5 mb-3">
                <Button variant="primary">Primary Button</Button>
                <Button variant="secondary">Secondary Button</Button>
                <Button variant="ghost">Ghost Action</Button>
                <Button variant="danger">Danger</Button>
              </div>
              <div className="flex flex-wrap gap-2.5">
                <Button variant="primary" disabled>
                  Disabled
                </Button>
                <Button variant="secondary" size="sm">
                  Small Secondary
                </Button>
                <Button variant="primary" size="lg">
                  Large Primary
                </Button>
              </div>
            </Card>

            <Card>
              <h3 className="text-xs font-semibold mb-3.5 text-[var(--muted)] uppercase tracking-wider">
                Badges & Statuses
              </h3>
              <div className="flex flex-wrap gap-2">
                <Badge variant="accent">In Progress</Badge>
                <Badge variant="success">Completed</Badge>
                <Badge variant="warning">Needs Attention</Badge>
                <Badge variant="danger">Overdue</Badge>
                <Badge variant="neutral">Draft</Badge>
              </div>
            </Card>

            <Card>
              <h3 className="text-xs font-semibold mb-3.5 text-[var(--muted)] uppercase tracking-wider">
                Form Inputs
              </h3>
              <div className="space-y-3">
                <Input label="Task Title" placeholder="e.g., Prepare quarterly budget review" />
                <Input
                  label="Target Deadline"
                  defaultValue="17 November 2026, 17:00"
                  helperText="Exact date and time format"
                />
                <Input label="Invalid Field Example" error="Title cannot be empty" />
              </div>
            </Card>

            <div className="bg-[var(--surface)] border border-[var(--line)] rounded-xl divide-y divide-[var(--line)] overflow-hidden self-start">
              <div className="px-4 py-3 flex items-center justify-between gap-2 bg-[var(--accent-soft)]/70">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-4 h-4 rounded-full border-2 border-[var(--accent)] shrink-0" />
                  <span className="text-sm font-semibold text-[var(--accent)] truncate">
                    Prepare Q4 product roadmap
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs tabular-nums text-[var(--accent)] inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" /> Today
                  </span>
                  <ChevronRight className="w-4 h-4 text-[var(--accent)]" />
                </div>
              </div>
              <div className="px-4 py-3 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <CheckCircle2 className="w-4 h-4 text-[var(--green)] shrink-0" />
                  <span className="text-sm line-through text-[var(--faint)] truncate">
                    Finalize mineral palette contrast
                  </span>
                </div>
                <Badge variant="success" size="sm">Done</Badge>
              </div>
            </div>
          </div>
        </section>

        <section className="p-4 rounded-xl border border-[var(--line)] bg-[var(--surface)]">
          <div className="flex items-start gap-3">
            <AlertCircle className="w-5 h-5 text-[var(--accent)] shrink-0 mt-0.5" />
            <div>
              <h3 className="text-sm font-semibold">Keyboard Focus Accessibility</h3>
              <p className="text-xs text-[var(--muted)] mt-1">
                Press <kbd className="px-1.5 py-0.5 bg-[var(--canvas)] border border-[var(--line-strong)] rounded text-[10px] font-mono">Tab</kbd> to navigate controls with a high-contrast 2px focus ring.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
