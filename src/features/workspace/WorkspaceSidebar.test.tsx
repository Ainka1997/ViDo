import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { WorkspaceSidebar } from './WorkspaceSidebar';

const defaultCounts = {
  total: 12,
  today: 4,
  needsAttention: 2,
  upcoming: 5,
  completed: 3,
  archived: 1,
};

describe('WorkspaceSidebar', () => {
  it('renders Momentum brand mark, workspace nav links, and live counts', () => {
    render(
      <MemoryRouter initialEntries={['/preview/today']}>
        <WorkspaceSidebar
          isPreview
          basePath="/preview"
          user={{ id: 'demo-user-uid', name: 'Demo User', email: 'demo@vido.app' }}
          counts={defaultCounts}
          onOpenSettings={vi.fn()}
        />
      </MemoryRouter>
    );

    expect(screen.getByText('Demo User')).toBeInTheDocument();
    const dashboardLink = screen.getByRole('link', { name: /dashboard/i });
    const allTasksLink = screen.getByRole('link', { name: /all tasks/i });
    const todayLink = screen.getByRole('link', { name: /today/i });
    expect(dashboardLink).toBeInTheDocument();
    expect(allTasksLink).toBeInTheDocument();
    expect(todayLink).toBeInTheDocument();
    expect(dashboardLink.compareDocumentPosition(allTasksLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(allTasksLink.compareDocumentPosition(todayLink) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(screen.getByRole('link', { name: /upcoming/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /needs attention/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /completed/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /archived/i })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: /calendar/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /analytics/i })).toBeInTheDocument();
    expect(screen.getByText('Small steps, big things.')).toBeInTheDocument();
  });

  it('renders a single Settings button showing the user name', () => {
    const onOpenSettings = vi.fn();
    render(
      <MemoryRouter>
        <WorkspaceSidebar
          isPreview
          basePath="/preview"
          user={{ id: 'demo-user-uid', name: 'Demo User' }}
          counts={defaultCounts}
          onOpenSettings={onOpenSettings}
        />
      </MemoryRouter>
    );

    const settingsButtons = screen.getAllByRole('button', { name: /demo user settings/i });
    expect(settingsButtons).toHaveLength(1);
    fireEvent.click(settingsButtons[0]);
    expect(onOpenSettings).toHaveBeenCalledTimes(1);
  });

  it('renders teams and triggers create team callback', () => {
    const onCreateTeamClick = vi.fn();
    render(
      <MemoryRouter>
        <WorkspaceSidebar
          isPreview
          basePath="/preview"
          counts={defaultCounts}
          teams={[
            {
              id: 'team-alpha',
              name: 'Alpha Launch',
              description: 'Core team',
              leadId: 'lead-1',
              leadEmail: 'lead@vido.app',
              members: [],
              createdAt: '2026-11-01T00:00:00Z',
            },
          ]}
          onCreateTeamClick={onCreateTeamClick}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('link', { name: /alpha launch/i })).toHaveAttribute(
      'href',
      '/preview/team/team-alpha'
    );
    fireEvent.click(screen.getByRole('button', { name: /create team/i }));
    expect(onCreateTeamClick).toHaveBeenCalledTimes(1);
  });

  it('toggles desktop rail collapse mode', () => {
    render(
      <MemoryRouter>
        <WorkspaceSidebar
          isPreview
          basePath="/preview"
          user={{ name: 'Demo User' }}
          counts={defaultCounts}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /collapse sidebar/i }));
    expect(screen.getByRole('button', { name: /expand sidebar/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /vido/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /expand sidebar/i }));
    expect(screen.getByRole('link', { name: /vido/i })).toBeInTheDocument();
  });

  it('renders Sign Out in live mode only', () => {
    const onSignOut = vi.fn();
    const { rerender } = render(
      <MemoryRouter>
        <WorkspaceSidebar
          isPreview={true}
          basePath="/preview"
          counts={defaultCounts}
          onSignOut={onSignOut}
        />
      </MemoryRouter>
    );
    expect(screen.queryByRole('button', { name: /sign out/i })).not.toBeInTheDocument();

    rerender(
      <MemoryRouter>
        <WorkspaceSidebar
          isPreview={false}
          basePath="/workspace"
          counts={defaultCounts}
          onSignOut={onSignOut}
        />
      </MemoryRouter>
    );
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }));
    expect(onSignOut).toHaveBeenCalledTimes(1);
  });

  it('renders mobile drawer and closes on Escape or close button', () => {
    const onCloseMobile = vi.fn();
    render(
      <MemoryRouter>
        <WorkspaceSidebar
          isPreview
          basePath="/preview"
          counts={defaultCounts}
          isMobileOpen
          onCloseMobile={onCloseMobile}
        />
      </MemoryRouter>
    );

    expect(
      screen.getByRole('dialog', { name: /workspace navigation drawer/i })
    ).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onCloseMobile).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /close navigation menu/i }));
    expect(onCloseMobile).toHaveBeenCalledTimes(2);
  });
});
