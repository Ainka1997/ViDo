import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { TeamSpaceView } from './TeamSpaceView';
import { setTeamRepository } from './teamRepository';
import { MockTeamRepository } from './MockTeamRepository';
import { UserProfile } from './types';

describe('TeamSpaceView', () => {
  let mockRepo: MockTeamRepository;

  const leadUser: UserProfile = {
    id: 'sarah-chen-uid',
    name: 'Sarah Chen',
    email: 'sarah@vido.app',
  };

  const memberUser: UserProfile = {
    id: 'demo-user-uid',
    name: 'Demo User',
    email: 'demo@vido.app',
  };

  beforeEach(() => {
    localStorage.clear();
    mockRepo = new MockTeamRepository();
    setTeamRepository(mockRepo);
  });

  it('loads team details, milestones, and initial tasks', async () => {
    render(<TeamSpaceView teamId="team-alpha-launch" currentUser={leadUser} />);

    expect(screen.getByText(/loading team workspace/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /alpha launch/i })).toBeInTheDocument();
      expect(screen.getByText(/team lead/i)).toBeInTheDocument();
      expect(screen.getByText(/team tasks & deliverables/i)).toBeInTheDocument();
      // Milestones are tucked into their own section tab by default
      expect(screen.queryByText(/phased milestone roadmap/i)).not.toBeInTheDocument();
    });

    // Check preloaded tasks from MockTeamRepository
    expect(
      screen.getByRole('button', { name: /select team task: design google oauth identity flow/i })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: /select team task: build team space dashboard and milestone roadmap/i,
      })
    ).toBeInTheDocument();

    // Open the separate Milestones section
    fireEvent.click(screen.getByRole('tab', { name: /milestones/i }));
    expect(screen.getByText(/phased milestone roadmap/i)).toBeInTheDocument();
  });

  it('filters tasks by "Assigned to Me"', async () => {
    render(<TeamSpaceView teamId="team-alpha-launch" currentUser={memberUser} />);

    await waitFor(() => {
      expect(
        screen.getByRole('button', {
          name: /select team task: build team space dashboard and milestone roadmap/i,
        })
      ).toBeInTheDocument();
    });

    // Click "Assigned to Me"
    const assignedToMeBtn = screen.getByRole('button', { name: /assigned to me/i });
    fireEvent.click(assignedToMeBtn);

    // Member (demo-user-uid) is assigned to 'Build Team Space dashboard and milestone roadmap'
    expect(
      screen.getByRole('button', {
        name: /select team task: build team space dashboard and milestone roadmap/i,
      })
    ).toBeInTheDocument();
    // 'Design Google OAuth identity flow' is assigned to Sarah Chen, so it should not appear
    expect(
      screen.queryByRole('button', { name: /select team task: design google oauth identity flow/i })
    ).not.toBeInTheDocument();
  });

  it('filters tasks by selecting a milestone phase', async () => {
    render(<TeamSpaceView teamId="team-alpha-launch" currentUser={leadUser} />);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /select team task: design google oauth identity flow/i })
      ).toBeInTheDocument();
    });

    // Switch to the Milestones section and pick Phase 1
    fireEvent.click(screen.getByRole('tab', { name: /milestones/i }));
    const phase1Card = screen.getAllByText(/phase 1: foundation & specs/i)[0].closest('[tabIndex]')!;
    fireEvent.click(phase1Card);

    // Automatically returns to Deliverables filtered by Phase 1
    expect(screen.getByText(/showing tasks in/i)).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /select team task: design google oauth identity flow/i })
    ).toBeInTheDocument();

    // Clear filter
    const clearBtn = screen.getByRole('button', { name: /clear filter/i });
    fireEvent.click(clearBtn);

    expect(screen.queryByText(/showing tasks in/i)).not.toBeInTheDocument();
  });

  it('filters tasks using the search input', async () => {
    render(<TeamSpaceView teamId="team-alpha-launch" currentUser={leadUser} />);

    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: /select team task: design google oauth identity flow/i })
      ).toBeInTheDocument();
    });

    const searchInput = screen.getByPlaceholderText(/search team tasks/i);
    fireEvent.change(searchInput, { target: { value: 'Document' } });

    // Preloaded task has Document in title
    expect(
      screen.getByRole('button', {
        name: /select team task: document team invitations and testing workflow/i,
      })
    ).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /select team task: design google oauth identity flow/i })
    ).not.toBeInTheDocument();
  });

  it('hides create task and invite actions for non-lead members', async () => {
    render(<TeamSpaceView teamId="team-alpha-launch" currentUser={memberUser} />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /alpha launch/i })).toBeInTheDocument();
    });

    expect(screen.getByText(/^member$/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /invite member/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /create task/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: /settings/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /delete team/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^delete /i })).not.toBeInTheDocument();
  });

  it('lets the team lead delete a team from the Settings tab after confirmation', async () => {
    const onTeamDeleted = vi.fn();
    render(
      <TeamSpaceView
        teamId="team-alpha-launch"
        currentUser={leadUser}
        onTeamDeleted={onTeamDeleted}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /settings/i })).toBeInTheDocument();
    });

    // Not visible directly on the header / deliverables view
    expect(screen.queryByRole('button', { name: /delete team/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('tab', { name: /settings/i }));
    fireEvent.click(screen.getByRole('button', { name: /delete team/i }));
    expect(
      screen.getByRole('heading', { name: /delete team workspace\?/i })
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /confirm delete/i }));

    await waitFor(() => {
      expect(onTeamDeleted).toHaveBeenCalledWith('team-alpha-launch', 'Alpha Launch');
    });
    expect(await mockRepo.getTeam('team-alpha-launch')).toBeNull();
  });

  it('supports logging a checkpoint note in the inspector and switching teams', async () => {
    const secondTeam = await mockRepo.createTeam('Beta Ops', 'Ops workspace', leadUser);
    const teams = await mockRepo.getTeams(leadUser.id);
    const onSwitchTeam = vi.fn();

    render(
      <TeamSpaceView
        teamId="team-alpha-launch"
        currentUser={leadUser}
        teams={teams}
        onSwitchTeam={onSwitchTeam}
      />
    );

    await waitFor(() => {
      expect(screen.getByRole('combobox', { name: /switch team/i })).toBeInTheDocument();
    });

    fireEvent.change(screen.getByRole('combobox', { name: /switch team/i }), {
      target: { value: secondTeam.id },
    });
    expect(onSwitchTeam).toHaveBeenCalledWith(secondTeam.id);

    // Select an active deliverable in the left pane and log a note in the inspector
    fireEvent.click(
      screen.getByRole('button', {
        name: /select team task: build team space dashboard and milestone roadmap/i,
      })
    );

    const noteInput = screen.getByLabelText(/log team checkpoint note/i);
    fireEvent.change(noteInput, { target: { value: 'Reviewed layout with QA' } });
    fireEvent.click(screen.getByRole('button', { name: /log note/i }));

    await waitFor(() => {
      expect(screen.getByText('Reviewed layout with QA')).toBeInTheDocument();
    });
  });

  it('asks for confirmation before completing a team deliverable and supports Undo', async () => {
    render(<TeamSpaceView teamId="team-alpha-launch" currentUser={leadUser} />);

    const title = 'Build Team Space dashboard and milestone roadmap';
    const completeCircle = await screen.findByRole('button', {
      name: `Mark "${title}" as completed`,
    });
    fireEvent.click(completeCircle);

    // Confirm modal appears; cancel preserves 60% progress
    expect(
      await screen.findByRole('heading', { name: /mark deliverable as complete\?/i })
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));
    expect(
      screen.queryByRole('heading', { name: /mark deliverable as complete\?/i })
    ).not.toBeInTheDocument();

    // Confirm completion
    fireEvent.click(
      screen.getByRole('button', { name: `Mark "${title}" as completed` })
    );
    fireEvent.click(
      await screen.findByRole('button', { name: /confirm complete/i })
    );

    const undoBtn = await screen.findByRole('button', {
      name: `Undo completion of ${title}`,
    });
    fireEvent.click(undoBtn);

    await waitFor(() => {
      expect(
        screen.getByText(`Marked "${title}" active again.`)
      ).toBeInTheDocument();
    });
  });

  it('hides a deleted task and restores it using the Undo action', async () => {
    const taskTitle = 'Design Google OAuth identity flow';
    render(<TeamSpaceView teamId="team-alpha-launch" currentUser={leadUser} />);

    const taskRow = await screen.findByRole('button', {
      name: new RegExp(`select team task: ${taskTitle}`, 'i'),
    });
    fireEvent.click(taskRow);
    fireEvent.click(screen.getByRole('button', { name: `Delete ${taskTitle}` }));
    fireEvent.click(screen.getByRole('button', { name: /delete task/i }));

    await waitFor(() => {
      expect(
        screen.queryByRole('button', {
          name: new RegExp(`select team task: ${taskTitle}`, 'i'),
        })
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', { name: `Undo deletion of ${taskTitle}` })
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: `Undo deletion of ${taskTitle}` }));
    expect(
      await screen.findByRole('button', {
        name: new RegExp(`select team task: ${taskTitle}`, 'i'),
      })
    ).toBeInTheDocument();
  });
});
