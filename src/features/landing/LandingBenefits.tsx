import React from 'react';
import { Eye, History, Shield, MessageSquareOff } from 'lucide-react';

export const LandingBenefits: React.FC = () => {
  const principles = [
    {
      icon: Eye,
      title: 'Clarity over complexity',
      desc: 'No endless configuration screens. See what matters now and open details inline without losing your place.',
    },
    {
      icon: History,
      title: 'History over guesswork',
      desc: 'Timestamped progress checkpoints replace vague "in progress" labels with verifiable delivery logs.',
    },
    {
      icon: Shield,
      title: 'Privacy by default',
      desc: 'Private tasks stay strictly yours. Collaboration happens only inside intentional team spaces.',
    },
    {
      icon: MessageSquareOff,
      title: 'Collaboration without noise',
      desc: 'Clear ownership and shared timelines answer "what is the status?" without another meeting.',
    },
  ];

  return (
    <section id="benefits" className="bg-[var(--rail)] border-t border-[var(--line)] py-16 lg:py-20 px-5 sm:px-8">
      <div className="max-w-[1400px] mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-4">
            <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-[-0.025em] text-[var(--ink)]">
              Principles that respect your attention
            </h2>
            <p className="text-sm sm:text-base text-[var(--muted)] mt-3 max-w-[38ch] leading-relaxed">
              ViDo removes guilt-driven streaks and noisy alerts so you can execute calmly.
            </p>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-x-10 gap-y-8">
            {principles.map((p) => {
              const Icon = p.icon;
              return (
                <div key={p.title} className="pt-4 border-t border-[var(--line-strong)]/60">
                  <Icon className="w-4.5 h-4.5 text-[var(--accent)] mb-2.5" />
                  <h3 className="font-display text-base font-bold text-[var(--ink)] mb-1">
                    {p.title}
                  </h3>
                  <p className="text-sm text-[var(--muted)] leading-relaxed">{p.desc}</p>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
