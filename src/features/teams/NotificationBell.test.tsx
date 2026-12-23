import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { NotificationBell } from './NotificationBell';
import { TeamInvitation } from './types';

const sampleInvitations: TeamInvitation[] = [
  {
    id: 'invite-1',
    teamId: 'team-1',
    teamName: 'Mobile MVP',
    inviterId: 'user-1',
    inviterName: 'Sarah Chen',
    inviterEmail: 'sarah@vido.app',
    inviteeEmail: 'alex@vido.app',
    status: 'pending',
    createdAt: '2026-11-18T10:00:00Z',
  },
];

describe('NotificationBell', () => {
  it('shows a Converse booking and later edit as separate task activity entries', () => {
    render(<NotificationBell invitations={[]} onRespond={vi.fn()} activity={[
      { title: 'Call Alex', action: 'Edited', at: '2026-12-23T11:00:00Z' },
      { title: 'Call team', action: 'Created in Converse', at: '2026-12-23T10:00:00Z' },
    ]} />);
    fireEvent.click(screen.getByRole('button', { name: /2 task updates/i }));
    expect(screen.getByText(/Created in Converse.*Call team/)).toBeVisible();
    expect(screen.getByText(/Edited.*Call Alex/)).toBeVisible();
  });

  it('opens a task reminder and updates the badge when the reminder clears', () => {
    const task = { id: 'walk', category: 'personal', createdAt: '2026-12-23', title: 'Morning walk', dueDate: '2026-12-23', priority: 'medium', state: 'active' } as const;
    const props = { invitations: sampleInvitations, onRespond: vi.fn(), onOpenReminder: vi.fn() };
    const { rerender } = render(<NotificationBell {...props} reminders={[{ task, label: 'Due today' }]} />);
    expect(screen.getByTestId('notification-badge')).toHaveTextContent('2');
    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    fireEvent.click(screen.getByRole('button', { name: /morning walk/i }));
    expect(props.onOpenReminder).toHaveBeenCalledWith(task);
    rerender(<NotificationBell {...props} reminders={[]} />);
    expect(screen.getByTestId('notification-badge')).toHaveTextContent('1');
  });

  it('renders bell button and badge with pending count', () => {
    render(<NotificationBell invitations={sampleInvitations} onRespond={vi.fn()} />);

    expect(screen.getByRole('button', { name: /notifications/i })).toBeInTheDocument();
    expect(screen.getByTestId('notification-badge')).toHaveTextContent('1');
  });

  it('does not render count badge when invitations are empty', () => {
    render(<NotificationBell invitations={[]} onRespond={vi.fn()} />);

    expect(screen.queryByTestId('notification-badge')).not.toBeInTheDocument();
  });

  it('opens dropdown on click showing invitation details', () => {
    render(<NotificationBell invitations={sampleInvitations} onRespond={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));

    expect(screen.getByTestId('notification-dropdown')).toBeInTheDocument();
    expect(screen.getByText('Mobile MVP')).toBeInTheDocument();
    expect(screen.getByText(/Sarah Chen/)).toBeInTheDocument();
  });

  it('calls onRespond with true when Accept is clicked', async () => {
    const handleRespond = vi.fn().mockResolvedValue(undefined);
    render(<NotificationBell invitations={sampleInvitations} onRespond={handleRespond} />);

    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /accept/i }));
    });

    expect(handleRespond).toHaveBeenCalledWith('invite-1', true);
  });

  it('calls onRespond with false when Reject is clicked', async () => {
    const handleRespond = vi.fn().mockResolvedValue(undefined);
    render(<NotificationBell invitations={sampleInvitations} onRespond={handleRespond} />);

    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /reject/i }));
    });

    expect(handleRespond).toHaveBeenCalledWith('invite-1', false);
  });

  it('marks all notifications as read, clears activity and reminders, and preserves pending invitations', () => {
    const task = { id: 'walk', category: 'personal', createdAt: '2026-12-23', title: 'Morning walk', dueDate: '2026-12-23', priority: 'medium', state: 'active' } as const;
    const onClearActivity = vi.fn();
    render(
      <NotificationBell
        invitations={sampleInvitations}
        onRespond={vi.fn()}
        onClearActivity={onClearActivity}
        reminders={[{ task, label: 'Due today' }]}
        activity={[{ title: 'Call team', action: 'Created', at: '2026-12-23T10:00:00Z' }]}
      />
    );

    expect(screen.getByTestId('notification-badge')).toHaveTextContent('3');
    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    fireEvent.click(screen.getByRole('button', { name: /mark all read/i }));

    expect(onClearActivity).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId('notification-badge')).not.toBeInTheDocument();
    expect(screen.queryByText(/Created.*Call team/)).not.toBeInTheDocument();
    expect(screen.queryByText('Morning walk')).not.toBeInTheDocument();
    expect(screen.getByText('Mobile MVP')).toBeVisible();
    expect(screen.getByRole('button', { name: /accept/i })).toBeVisible();
  });

  it('dismisses an individual reminder and clears only task activity', () => {
    const taskA = { id: 'a', category: 'personal', createdAt: '2026-12-23', title: 'Pay rent', dueDate: '2026-12-23', priority: 'high', state: 'active' } as const;
    const taskB = { id: 'b', category: 'personal', createdAt: '2026-12-23', title: 'Buy milk', dueDate: '2026-12-23', priority: 'low', state: 'active' } as const;
    const onClearActivity = vi.fn();

    render(
      <NotificationBell
        invitations={[]}
        onRespond={vi.fn()}
        onClearActivity={onClearActivity}
        reminders={[
          { task: taskA, label: 'Due today' },
          { task: taskB, label: 'Due today' },
        ]}
        activity={[{ title: 'Call team', action: 'Created', at: '2026-12-23T10:00:00Z' }]}
      />
    );

    expect(screen.getByTestId('notification-badge')).toHaveTextContent('3');
    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    fireEvent.click(screen.getAllByRole('button', { name: /dismiss reminder/i })[0]);

    expect(screen.getByTestId('notification-badge')).toHaveTextContent('2');
    expect(screen.queryByText('Pay rent')).not.toBeInTheDocument();
    expect(screen.getByText('Buy milk')).toBeVisible();

    fireEvent.click(screen.getByRole('button', { name: /^clear$/i }));
    expect(onClearActivity).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('notification-badge')).toHaveTextContent('1');
    expect(screen.queryByText(/Created.*Call team/)).not.toBeInTheDocument();
  });

  it('persists dismissed reminders across remounts when storageKey is provided', () => {
    const storageKey = 'test.notifications.read';
    localStorage.removeItem(storageKey);
    const task = { id: 'walk', category: 'personal', createdAt: '2026-12-23', title: 'Morning walk', dueDate: '2026-12-23', priority: 'medium', state: 'active' } as const;

    const { unmount } = render(
      <NotificationBell
        storageKey={storageKey}
        invitations={[]}
        onRespond={vi.fn()}
        reminders={[{ task, label: 'Due today' }]}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    fireEvent.click(screen.getByRole('button', { name: /mark all read/i }));
    expect(screen.queryByTestId('notification-badge')).not.toBeInTheDocument();
    unmount();

    render(
      <NotificationBell
        storageKey={storageKey}
        invitations={[]}
        onRespond={vi.fn()}
        reminders={[{ task, label: 'Due today' }]}
      />
    );

    expect(screen.queryByTestId('notification-badge')).not.toBeInTheDocument();
    localStorage.removeItem(storageKey);
  });

  it('shows badge again when a new notification arrives after marking all read', () => {
    const inv2: TeamInvitation = { ...sampleInvitations[0], id: 'invite-2', teamName: 'Launch Ops' };
    const { rerender } = render(<NotificationBell invitations={sampleInvitations} onRespond={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: /notifications/i }));
    fireEvent.click(screen.getByRole('button', { name: /mark all read/i }));
    expect(screen.queryByTestId('notification-badge')).not.toBeInTheDocument();

    rerender(<NotificationBell invitations={[...sampleInvitations, inv2]} onRespond={vi.fn()} />);
    expect(screen.getByTestId('notification-badge')).toHaveTextContent('1');
  });
});

