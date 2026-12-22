import React from 'react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui';
import { useAuth } from '../auth';

export interface LandingHeaderProps {
  onGoogleSignInClick?: () => void;
}

export const LandingHeader: React.FC<LandingHeaderProps> = ({ onGoogleSignInClick }) => {
  const { user, signInWithGoogle } = useAuth();

  const handleSignIn = () => {
    if (onGoogleSignInClick) {
      onGoogleSignInClick();
    } else {
      void signInWithGoogle();
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-[var(--canvas)]/95 backdrop-blur-xs border-b border-[var(--line)]">
      <div className="max-w-[1280px] mx-auto px-5 sm:px-8 h-[72px] flex items-center justify-between gap-4">
        <Link to="/" className="flex items-center gap-2.5 shrink-0 group">
          <span
            className="w-[34px] h-[34px] rounded-[11px] bg-[var(--lime)] text-[var(--lime-ink)] flex items-center justify-center font-black text-[17px] -rotate-[7deg] transition-transform group-hover:rotate-0"
            aria-hidden="true"
          >
            ✓
          </span>
          <span className="font-display font-extrabold text-[22px] tracking-[-0.04em] text-[#252f1e]">
            ViDo<span className="text-[var(--dot-olive)]">.</span>
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-7 text-[14px] font-semibold text-[#626b5d]">
          <a href="#preview" className="hover:text-[var(--ink)] transition-colors">
            How it works
          </a>
          <a href="#use-cases" className="hover:text-[var(--ink)] transition-colors">
            Use Cases
          </a>
          <a href="#benefits" className="hover:text-[var(--ink)] transition-colors">
            Principles
          </a>
          <Link to="/style-lab" className="hover:text-[var(--ink)] transition-colors">
            Themes
          </Link>
        </nav>

        <div className="flex items-center gap-2.5">
          <Link to="/preview">
            <Button variant="ghost" size="sm">
              Live Preview
            </Button>
          </Link>
          {user ? (
            <Link to="/workspace">
              <Button variant="primary" size="sm">
                Open Workspace
              </Button>
            </Link>
          ) : (
            <Button variant="secondary" size="sm" onClick={handleSignIn}>
              Sign In
            </Button>
          )}
        </div>
      </div>
    </header>
  );
};
