import { describe, it, expect, beforeEach, vi } from 'vitest';
import { MockTeamRepository } from './MockTeamRepository';

describe('MockTeamRepository', () => {
  let repo: MockTeamRepository;

  beforeEach(() => {
    localStorage.clear();
    repo = new MockTeamRepository();
  });

  it('loads default mock teams and filters by user ID', async () => {
    const teams = await repo.getTeams('demo-user-uid');
    expect(teams.length).toBeGreaterThan(0);
    expect(teams[0].name).toBe('Alpha Launch');
  });

  it('creates a new team and assigns creator as lead', async () => {
    const newTeam = await repo.createTeam('Sprint Team', 'Sprint project', {
      id: 'custom-user-1',
      email: 'custom@vido.app',
      name: 'Custom User',
    });

    expect(newTeam.name).toBe('Sprint Team');
    expect(newTeam.leadId).toBe('custom-user-1');
    expect(newTeam.members).toHaveLength(1);
    expect(newTeam.members[0].role).toBe('lead');

    const userTeams = await repo.getTeams('custom-user-1');
    expect(userTeams).toHaveLength(1);
    expect(userTeams[0].id).toBe(newTeam.id);
  });

  it('sends an invitation and retrieves it for the invitee email', async () => {
    const invite = await repo.sendInvitation(
      'team-alpha-launch',
      'Alpha Launch',
      { id: 'sarah-chen-uid', email: 'sarah@vido.app', name: 'Sarah Chen' },
      'newhire@vido.app'
    );

    expect(invite.status).toBe('pending');
    expect(invite.inviteeEmail).toBe('newhire@vido.app');

    const pending = await repo.getInvitations('newhire@vido.app');
    expect(pending.some((i) => i.id === invite.id)).toBe(true);
  });

  it('prevents sending duplicate invitations to the same email', async () => {
    await repo.sendInvitation(
      'team-alpha-launch',
      'Alpha Launch',
      { id: 'sarah-chen-uid', email: 'sarah@vido.app', name: 'Sarah Chen' },
      'duplicate@vido.app'
    );

    await expect(
      repo.sendInvitation(
        'team-alpha-launch',
        'Alpha Launch',
        { id: 'sarah-chen-uid', email: 'sarah@vido.app', name: 'Sarah Chen' },
        'duplicate@vido.app'
      )
    ).rejects.toThrow(/already been sent/);
  });

  it('adds user as team member upon accepting invitation', async () => {
    const invite = await repo.sendInvitation(
      'team-alpha-launch',
      'Alpha Launch',
      { id: 'sarah-chen-uid', email: 'sarah@vido.app', name: 'Sarah Chen' },
      'joiner@vido.app'
    );

    await repo.respondToInvitation(invite.id, true, {
      id: 'joiner-uid',
      email: 'joiner@vido.app',
      name: 'Joiner Person',
    });

    const team = await repo.getTeam('team-alpha-launch');
    expect(team?.members.some((m) => m.userId === 'joiner-uid')).toBe(true);

    const pendingAfter = await repo.getInvitations('joiner@vido.app');
    expect(pendingAfter.some((i) => i.id === invite.id)).toBe(false);
  });

  it('creates milestones and updates milestone status', async () => {
    const ms = await repo.createMilestone(
      'team-alpha-launch',
      'Phase 4: Optimization',
      '2026-12-25',
      4
    );

    expect(ms.title).toBe('Phase 4: Optimization');
    expect(ms.status).toBe('upcoming');

    const updated = await repo.updateMilestoneStatus(ms.id, 'active');
    expect(updated.status).toBe('active');
  });

  it('creates team tasks, updates progress, and adds checkpoints', async () => {
    const task = await repo.createTeamTask({
      teamId: 'team-alpha-launch',
      milestoneId: 'milestone-phase-2',
      title: 'Implement WebSocket tests',
      deadline: '2026-11-29T18:00:00Z',
      priority: 'high',
      status: 'active',
      progress: 0,
      assigneeId: 'demo-user-uid',
      assigneeName: 'Demo User',
      assigneeEmail: 'demo@vido.app',
      leadId: 'sarah-chen-uid',
    });

    expect(task.title).toBe('Implement WebSocket tests');

    const updated = await repo.updateTeamTaskProgress(
      task.id,
      100,
      'All tests passing cleanly',
      { id: 'demo-user-uid', email: 'demo@vido.app', name: 'Demo User' }
    );

    expect(updated.progress).toBe(100);
    expect(updated.status).toBe('completed');
    expect(updated.checkpoints).toHaveLength(1);
    expect(updated.checkpoints[0].note).toBe('All tests passing cleanly');
  });

  it('deletes a team and cascades removal of its invitations, milestones, and tasks', async () => {
    const team = await repo.createTeam('Temp Team', 'To be removed', {
      id: 'owner-1',
      email: 'owner@vido.app',
      name: 'Owner',
    });
    await repo.sendInvitation(
      team.id,
      team.name,
      { id: 'owner-1', email: 'owner@vido.app', name: 'Owner' },
      'guest@vido.app'
    );
    await repo.createMilestone(team.id, 'Phase 1', '2026-12-01', 0);
    await repo.createTeamTask({
      teamId: team.id,
      title: 'Cleanup task',
      description: 'Will be cascaded',
      deadline: '2026-12-02T18:00:00Z',
      priority: 'low',
      status: 'active',
      progress: 0,
      assigneeId: 'owner-1',
      assigneeName: 'Owner',
      assigneeEmail: 'owner@vido.app',
      leadId: 'owner-1',
    });

    await repo.deleteTeam(team.id);

    expect(await repo.getTeam(team.id)).toBeNull();
    expect(await repo.getTeams('owner-1')).toHaveLength(0);
    expect(await repo.getInvitations('guest@vido.app')).toHaveLength(0);
    expect(await repo.getMilestones(team.id)).toHaveLength(0);
    expect(await repo.getTeamTasks(team.id)).toHaveLength(0);
  });

  it('allows only the Team Lead to delete and restore a task within the undo window', async () => {
    const task = await repo.createTeamTask({
      teamId: 'team-alpha-launch',
      title: 'Task to delete',
      deadline: '2026-11-29',
      priority: 'medium',
      status: 'active',
      progress: 25,
      assigneeId: 'demo-user-uid',
      assigneeName: 'Demo User',
      assigneeEmail: 'demo@vido.app',
      leadId: 'sarah-chen-uid',
    });

    await expect(
      repo.deleteTeamTask(task.id, 'demo-user-uid')
    ).rejects.toThrow(/only the team lead/i);

    const deletion = await repo.deleteTeamTask(task.id, 'sarah-chen-uid');
    expect(Date.parse(deletion.undoExpiresAt) - Date.parse(deletion.deletedAt)).toBe(60_000);
    expect(await repo.getTeamTasks('team-alpha-launch')).not.toContainEqual(
      expect.objectContaining({ id: task.id })
    );
    expect(
      await repo.getPendingTeamTaskDeletions('team-alpha-launch', 'sarah-chen-uid')
    ).toContainEqual(expect.objectContaining({ task: expect.objectContaining({ id: task.id }) }));
    await expect(
      repo.getPendingTeamTaskDeletions('team-alpha-launch', 'demo-user-uid')
    ).rejects.toThrow(/only the team lead/i);
    await expect(
      repo.restoreTeamTask(task.id, 'invalid-token', 'sarah-chen-uid')
    ).rejects.toThrow(/invalid deletion token/i);

    const restored = await repo.restoreTeamTask(
      task.id,
      deletion.deletionToken,
      'sarah-chen-uid'
    );
    expect(restored.progress).toBe(25);
    expect((await repo.getTeamTasks('team-alpha-launch')).some((item) => item.id === task.id)).toBe(true);
  });

  it('rejects restoration after the one-minute undo window expires', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T12:00:00.000Z'));

    try {
      const task = await repo.createTeamTask({
        teamId: 'team-alpha-launch',
        title: 'Expired deletion',
        deadline: '2026-11-29',
        priority: 'low',
        status: 'active',
        progress: 0,
        leadId: 'sarah-chen-uid',
      });
      const deletion = await repo.deleteTeamTask(task.id, 'sarah-chen-uid');
      vi.advanceTimersByTime(60_001);

      await expect(
        repo.restoreTeamTask(task.id, deletion.deletionToken, 'sarah-chen-uid')
      ).rejects.toThrow(/undo window has expired/i);
      expect(await repo.getTeamTasks('team-alpha-launch')).not.toContainEqual(
        expect.objectContaining({ id: task.id })
      );
    } finally {
      vi.useRealTimers();
    }
  });
});
