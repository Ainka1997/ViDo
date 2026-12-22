import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { WorkspaceTopBar } from './WorkspaceTopBar';
import { setTeamRepository } from '../teams/teamRepository';
import { MockTeamRepository } from '../teams/MockTeamRepository';

describe('WorkspaceTopBar', () => {
  beforeEach(() => {
    localStorage.clear();
    setTeamRepository(new MockTeamRepository());
  });

  it('renders breadcrumb, live search, filter, and New Task button', () => {
    const onSearchChange = vi.fn();
    const onNewTaskClick = vi.fn();

    render(
      <MemoryRouter initialEntries={['/preview/today']}>
        <WorkspaceTopBar
          isPreview
          basePath="/preview"
          user={{ id: 'demo-user-uid', name: 'Demo User', email: 'demo@vido.app' }}
          searchQuery=""
          onSearchChange={onSearchChange}
          onNewTaskClick={onNewTaskClick}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('navigation', { name: /breadcrumb/i })).toHaveTextContent('Today');
    const search = screen.getByRole('searchbox', { name: /search tasks/i });
    fireEvent.change(search, { target: { value: 'budget' } });
    expect(onSearchChange).toHaveBeenCalledWith('budget');

    fireEvent.click(screen.getByRole('button', { name: /new task/i }));
    expect(onNewTaskClick).toHaveBeenCalledTimes(1);
  });

  it('opens priority filter menu and selects a priority option', () => {
    const onPriorityFilterChange = vi.fn();

    render(
      <MemoryRouter initialEntries={['/preview']}>
        <WorkspaceTopBar
          isPreview
          basePath="/preview"
          priorityFilter="all"
          onPriorityFilterChange={onPriorityFilterChange}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /filter by priority/i }));
    fireEvent.click(screen.getByRole('menuitemradio', { name: /high priority/i }));
    expect(onPriorityFilterChange).toHaveBeenCalledWith('high');
  });

  it('shows team breadcrumb when inside a team route', () => {
    render(
      <MemoryRouter initialEntries={['/preview/team/team-alpha-launch']}>
        <WorkspaceTopBar
          isPreview
          basePath="/preview"
          teams={[
            {
              id: 'team-alpha-launch',
              name: 'Alpha Launch',
              description: 'Launch team',
              leadId: 'lead-1',
              leadEmail: 'lead@vido.app',
              members: [],
              createdAt: '2026-11-01T00:00:00Z',
            },
          ]}
        />
      </MemoryRouter>
    );

    const breadcrumb = screen.getByRole('navigation', { name: /breadcrumb/i });
    expect(breadcrumb).toHaveTextContent('Teams');
    expect(breadcrumb).toHaveTextContent('Alpha Launch');
  });

  it('renders settings breadcrumb and notification bell', () => {
    render(
      <MemoryRouter initialEntries={['/preview/settings']}>
        <WorkspaceTopBar
          isPreview
          isSettings
          basePath="/preview"
          invitations={[]}
        />
      </MemoryRouter>
    );

    expect(screen.getByRole('navigation', { name: /breadcrumb/i })).toHaveTextContent('Settings');
    expect(screen.getByRole('button', { name: /notifications: 0 pending invitations/i })).toBeInTheDocument();
  });

  it('clears search when Clear search button is clicked', () => {
    const onSearchChange = vi.fn();
    render(
      <MemoryRouter initialEntries={['/preview']}>
        <WorkspaceTopBar
          isPreview
          basePath="/preview"
          searchQuery="groceries"
          onSearchChange={onSearchChange}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /clear search/i }));
    expect(onSearchChange).toHaveBeenCalledWith('');
  });

  it('shows mobile menu button and triggers callback', () => {
    const onOpenMobileMenu = vi.fn();
    render(
      <MemoryRouter initialEntries={['/preview']}>
        <WorkspaceTopBar
          isPreview
          basePath="/preview"
          onOpenMobileMenu={onOpenMobileMenu}
        />
      </MemoryRouter>
    );

    fireEvent.click(screen.getByRole('button', { name: /open navigation menu/i }));
    expect(onOpenMobileMenu).toHaveBeenCalledTimes(1);
  });
});
