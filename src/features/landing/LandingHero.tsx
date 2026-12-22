import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../auth';

export interface LandingHeroProps {
  onGoogleSignInClick?: () => void;
}

export const LandingHero: React.FC<LandingHeroProps> = ({ onGoogleSignInClick }) => {
  const { user, signInWithGoogle } = useAuth();

  const handleSignIn = () => {
    if (onGoogleSignInClick) {
      onGoogleSignInClick();
    } else {
      void signInWithGoogle();
    }
  };

  return (
    <div className="flex flex-col justify-center py-10 lg:py-16 pr-0 lg:pr-10">
      <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-[var(--accent-soft)] text-[var(--accent-ink)] text-[11px] font-extrabold uppercase tracking-[1.2px] mb-5">
        <span className="w-1.5 h-1.5 rounded-full bg-[var(--dot-olive)]" aria-hidden="true" />
        Calm Daily Momentum
      </div>

      <h1 className="font-display text-4xl sm:text-5xl xl:text-[54px] font-extrabold tracking-[-0.035em] text-[var(--ink)] leading-[1.06]">
        Make today count<span className="text-[var(--dot-olive)]">.</span>{' '}
        <span className="block text-[#50673e] mt-1 font-bold text-3xl sm:text-4xl xl:text-[38px] tracking-[-0.025em]">
          Simple enough for anyone. Structured enough for serious work.
        </span>
      </h1>

      <p className="mt-5 text-base sm:text-[17px] text-[var(--muted)] max-w-[52ch] leading-relaxed">
        Track real progress with timestamped checkpoint notes instead of chasing status updates. One sunlit workspace for daily habits, household errands, and shared team delivery.
      </p>

      <div className="mt-8 flex flex-wrap items-center gap-3">
        {user ? (
          <Link to="/workspace">
            <Button variant="primary" size="lg">
              Go to Workspace <ArrowRight className="w-4 h-4" />
            </Button>
          </Link>
        ) : (
          <Button variant="primary" size="lg" onClick={handleSignIn}>
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            Continue with Google
          </Button>
        )}

        <Link to="/preview">
          <Button variant="secondary" size="lg">
            Live Preview <ArrowRight className="w-4 h-4" />
          </Button>
        </Link>
      </div>

      <dl className="mt-10 pt-6 border-t border-[var(--line)] grid grid-cols-3 gap-4 max-w-md text-xs">
        <div>
          <dt className="text-[var(--faint)] font-medium">Workflow</dt>
          <dd className="text-[var(--ink)] font-bold mt-0.5">Daily Momentum</dd>
        </div>
        <div>
          <dt className="text-[var(--faint)] font-medium">Accountability</dt>
          <dd className="text-[var(--ink)] font-bold mt-0.5">Checkpoint Logs</dd>
        </div>
        <div>
          <dt className="text-[var(--faint)] font-medium">Sync</dt>
          <dd className="text-[var(--ink)] font-bold mt-0.5">Private by Default</dd>
        </div>
      </dl>
    </div>
  );
};
