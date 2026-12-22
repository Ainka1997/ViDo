import React from 'react';
import { Link } from 'react-router-dom';

export const LandingFooter: React.FC = () => {
  return (
    <footer className="border-t border-[var(--line)] bg-[var(--surface)] py-10 px-5 sm:px-8">
      <div className="max-w-[1400px] mx-auto flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <div className="w-6 h-6 rounded-md bg-[var(--accent)] text-white flex items-center justify-center font-display font-bold text-xs">
              V
            </div>
            <span className="font-display font-bold text-base text-[var(--ink)]">ViDo</span>
          </div>
          <p className="text-xs text-[var(--muted)]">
            Simple enough for anyone. Structured enough for serious work.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-6 text-xs text-[var(--muted)] font-medium">
          <Link to="/preview" className="hover:text-[var(--ink)] transition-colors">
            Live Preview
          </Link>
          <Link to="/style-lab" className="hover:text-[var(--ink)] transition-colors">
            Themes
          </Link>
          <a
            href="https://github.com/vicharanashala/ViDo"
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-[var(--ink)] transition-colors"
          >
            GitHub Repository
          </a>
        </div>
      </div>

      <div className="max-w-[1400px] mx-auto mt-6 pt-5 border-t border-[var(--line)] text-xs text-[var(--faint)]">
        &copy; 2026 ViDo. All rights reserved.
      </div>
    </footer>
  );
};
