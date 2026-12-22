import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import App from './App';

let authStateCallback: ((user: unknown) => void) | null = null;
const mockSignInWithPopup = vi.fn();
const mockSignOut = vi.fn();

vi.mock('firebase/auth', () => {
  return {
    getAuth: vi.fn(() => ({ currentUser: null })),
    connectAuthEmulator: vi.fn(),
    GoogleAuthProvider: class MockGoogleAuthProvider {},
    onAuthStateChanged: vi.fn((_auth, callback) => {
      authStateCallback = callback;
      callback(null);
      return vi.fn();
    }),
    signInWithPopup: (...args: unknown[]) => mockSignInWithPopup(...args),
    signOut: (...args: unknown[]) => mockSignOut(...args),
  };
});

describe('LandingPage Integration', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    window.history.pushState({}, '', '/');
    if (authStateCallback) {
      authStateCallback(null);
    }
  });

  it('renders landing page with headline, preview, benefits, and footer', () => {
    render(<App />);

    expect(screen.getAllByText('ViDo')[0]).toBeInTheDocument();
    expect(
      screen.getByRole('heading', {
        name: /simple enough for anyone\. structured enough for serious work\./i,
      })
    ).toBeInTheDocument();

    expect(screen.getByText('Personal Tasks')).toBeInTheDocument();
    expect(screen.getByText('Household & Living')).toBeInTheDocument();
    expect(screen.getByText('Work & Projects')).toBeInTheDocument();
    expect(screen.getByText('Clarity over complexity')).toBeInTheDocument();
    expect(screen.getByText('History over guesswork')).toBeInTheDocument();
    expect(screen.getByText(/All rights reserved/i)).toBeInTheDocument();
  });

  it('navigates directly to /preview when Live Preview is clicked', () => {
    render(<App />);

    const livePreviewLink = screen.getAllByRole('link', { name: /live preview/i })[0];
    fireEvent.click(livePreviewLink);

    expect(screen.getByText('Demo Preview')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /back to landing page/i })).toBeInTheDocument();
    expect(screen.queryByText('Interactive Preview')).not.toBeInTheDocument();
  });

  it('launches Google sign-in directly without intermediate modal and signs out cleanly', async () => {
    mockSignInWithPopup.mockImplementationOnce(async () => {
      const mockUser = {
        uid: 'user-alex',
        displayName: 'Alex Morgan',
        email: 'alex.morgan@gmail.com',
      };
      if (authStateCallback) {
        authStateCallback(mockUser);
      }
      return { user: mockUser };
    });

    render(<App />);

    const signInBtn = screen.getByRole('button', { name: /continue with google/i });
    fireEvent.click(signInBtn);

    await waitFor(() => {
      expect(mockSignInWithPopup).toHaveBeenCalledTimes(1);
      expect(screen.queryByText('Demo Preview')).not.toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /back to landing page/i })).not.toBeInTheDocument();
      expect(screen.getByText('Alex Morgan')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: /make today count/i })).toBeInTheDocument();
    });

    expect(screen.getByRole('link', { name: /dashboard/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /all tasks/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));

    await waitFor(() => {
      expect(
        screen.getByRole('heading', {
          name: /make today count/i,
        })
      ).toBeInTheDocument();
    });
  });

  it('displays emulator offline error directly on landing page when emulator is offline', async () => {
    mockSignInWithPopup.mockRejectedValueOnce({
      code: 'auth/network-request-failed',
      message: 'Failed to fetch',
    });

    render(<App />);

    fireEvent.click(screen.getByRole('button', { name: /continue with google/i }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toBeInTheDocument();
      expect(screen.getByText(/firebase auth emulator is offline on localhost:9099/i)).toBeInTheDocument();
    });

    expect(screen.queryByRole('link', { name: /^dashboard$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /make today count/i })).toBeInTheDocument();
  });

  it('renders standalone not-found view when navigating to an unmapped root route', () => {
    window.history.pushState({}, '', '/non-existent-page');
    render(<App />);

    expect(
      screen.getByRole('heading', { name: /you've wandered off the scheduled horizon/i })
    ).toBeInTheDocument();
    expect(screen.getByTestId('animated-character')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /workspace navigation/i })).not.toBeInTheDocument();
  });

  it('renders standalone not-found view when navigating to an unmapped workspace sub-endpoint', () => {
    window.history.pushState({}, '', '/preview/tasks/wrong-sub-endpoint');
    render(<App />);

    expect(
      screen.getByRole('heading', { name: /you've wandered off the scheduled horizon/i })
    ).toBeInTheDocument();
    expect(screen.getByTestId('animated-character')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: /workspace navigation/i })).not.toBeInTheDocument();
    expect(screen.queryByText('Demo Preview')).not.toBeInTheDocument();
  });
});
