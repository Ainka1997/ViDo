import React from 'react';
import { User, Home, Briefcase } from 'lucide-react';

const CASES = [
  {
    icon: User,
    title: 'Personal Tasks',
    lead: 'Private errands, study deadlines, and self-directed commitments kept strictly in your own lane.',
    examples: ['Renew driver’s license · Due Fri', 'Finish Chapter 4 notes · 2 checkpoints'],
  },
  {
    icon: Home,
    title: 'Household & Living',
    lead: 'Shared bills, maintenance windows, and property renewals surfaced before they become urgent.',
    examples: ['HVAC winter servicing · Upcoming', 'Electricity bill · Due 17 Nov'],
  },
  {
    icon: Briefcase,
    title: 'Work & Projects',
    lead: 'Explicit owners, milestone sequences, and chronological checkpoints so progress stays verifiable without meetings.',
    examples: ['Prepare Q4 budget · High priority', 'Deploy v1.2 release · Team Lead'],
  },
];

export const LandingUseCases: React.FC = () => {
  return (
    <section id="use-cases" className="max-w-[1400px] mx-auto px-5 sm:px-8 py-16 lg:py-20">
      <div className="max-w-xl mb-10">
        <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--ink)]">
          One structured desk for every area of life
        </h2>
        <p className="text-sm sm:text-base text-[var(--muted)] mt-2">
          Move between private responsibilities and team deliverables without switching tools.
        </p>
      </div>

      {/* Alternating full-width editorial rows (no 3-column card grid) */}
      <div className="border-t border-[var(--line)] divide-y divide-[var(--line)]">
        {CASES.map((item) => {
          const Icon = item.icon;
          return (
            <div
              key={item.title}
              className="py-8 grid grid-cols-1 md:grid-cols-12 gap-5 items-center"
            >
              <div className="md:col-span-4 flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                  <Icon className="w-4.5 h-4.5" />
                </div>
                <h3 className="font-display text-lg font-bold text-[var(--ink)]">
                  {item.title}
                </h3>
              </div>

              <p className="md:col-span-5 text-sm text-[var(--muted)] leading-relaxed max-w-[52ch]">
                {item.lead}
              </p>

              <div className="md:col-span-3 space-y-1.5">
                {item.examples.map((ex) => (
                  <div
                    key={ex}
                    className="text-xs font-medium text-[var(--ink)] bg-[var(--surface)] border border-[var(--line)] rounded-lg px-3 py-2"
                  >
                    {ex}
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
