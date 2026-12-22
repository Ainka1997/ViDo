import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, X } from 'lucide-react';
import { LandingHeader } from './LandingHeader';
import { LandingHero } from './LandingHero';
import { LandingPreview } from './LandingPreview';
import { LandingUseCases } from './LandingUseCases';
import { LandingBenefits } from './LandingBenefits';
import { LandingFooter } from './LandingFooter';
import { useAuth } from '../auth';

export const LandingPage: React.FC = () => {
  const [authError, setAuthError] = useState<string | null>(null);
  const { user, signInWithGoogle } = useAuth();
  const navigate = useNavigate();

  const handleSignIn = async () => {
    setAuthError(null);
    if (user) {
      navigate('/workspace');
      return;
    }

    try {
      await signInWithGoogle();
      navigate('/workspace');
    } catch (err: unknown) {
      const errorObj = err as { code?: string; message?: string } | null;
      const isNetworkOrOffline =
        errorObj?.code === 'auth/network-request-failed' ||
        errorObj?.code === 'auth/operation-not-supported-in-this-environment' ||
        errorObj?.message?.includes('fetch') ||
        errorObj?.message?.includes('network') ||
        errorObj?.message?.includes('failed to fetch');

      if (isNetworkOrOffline) {
        setAuthError(
          'Firebase Auth Emulator is offline on localhost:9099. Start the emulator with "npm run emu" to sign in, or explore Live Preview.'
        );
      } else if (errorObj?.code === 'auth/popup-closed-by-user') {
        setAuthError('Sign-in was cancelled (popup was closed).');
      } else {
        setAuthError(
          errorObj?.message || 'Authentication failed. Please try again or explore Live Preview.'
        );
      }
    }
  };

  return (
    <div className="min-h-screen bg-[var(--canvas)] text-[var(--ink)] flex flex-col justify-between">
      <div>
        <LandingHeader onGoogleSignInClick={() => void handleSignIn()} />

        {authError && (
          <div role="alert" className="max-w-[1400px] mx-auto mt-4 px-5 sm:px-8">
            <div className="p-3.5 rounded-xl border border-[var(--red)]/30 bg-[var(--red-soft)] text-[var(--red)] text-xs sm:text-sm flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{authError}</span>
              </div>
              <button
                type="button"
                onClick={() => setAuthError(null)}
                className="p-0.5 rounded-md hover:bg-black/5 cursor-pointer shrink-0"
                aria-label="Dismiss error"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <main>
          {/* Full-Bleed Asymmetric 50/50 Split Hero + Live Interactive Workbench */}
          <section className="max-w-[1400px] mx-auto px-5 sm:px-8 py-10 lg:py-16 grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-6 items-center border-b border-[var(--line)]">
            <div className="lg:col-span-5">
              <LandingHero onGoogleSignInClick={() => void handleSignIn()} />
            </div>
            <div className="lg:col-span-7">
              <LandingPreview />
            </div>
          </section>

          <LandingUseCases />
          <LandingBenefits />
        </main>
      </div>

      <LandingFooter />
    </div>
  );
};
