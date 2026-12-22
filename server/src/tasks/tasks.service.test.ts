import { ForbiddenException, GoneException } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthenticatedUser } from '../auth/firebase-admin.service';
import { EventsService } from '../events/events.service';
import { PrismaService } from '../prisma/prisma.service';
import { TasksService } from './tasks.service';

describe('TasksService Team Task deletion', () => {
  const lead: AuthenticatedUser = {
    uid: 'lead-1',
    email: 'lead@example.test',
    name: 'Team Lead',
  };
  const assignedMember: AuthenticatedUser = {
    uid: 'member-1',
    email: 'member@example.test',
    name: 'Assigned Member',
  };
  const task = {
    id: 'task-1',
    teamId: 'team-1',
    title: 'Shared task',
    leadId: 'lead-1',
    assigneeId: 'member-1',
    progress: 25,
    status: 'active',
    deletedAt: null,
    deletionToken: null,
    completedAt: null,
    team: { id: 'team-1', leadId: 'lead-1' },
    checkpoints: [],
    milestone: null,
  };

  let prisma: {
    team: { findUnique: ReturnType<typeof vi.fn> };
    teamTask: {
      findUnique: ReturnType<typeof vi.fn>;
      findMany: ReturnType<typeof vi.fn>;
      updateMany: ReturnType<typeof vi.fn>;
      deleteMany: ReturnType<typeof vi.fn>;
      update: ReturnType<typeof vi.fn>;
    };
  };
  let events: { broadcast: ReturnType<typeof vi.fn> };
  let service: TasksService;

  beforeEach(() => {
    prisma = {
      team: { findUnique: vi.fn() },
      teamTask: {
        findUnique: vi.fn(),
        findMany: vi.fn(),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        deleteMany: vi.fn().mockResolvedValue({ count: 0 }),
        update: vi.fn(),
      },
    };
    events = { broadcast: vi.fn() };
    service = new TasksService(
      prisma as unknown as PrismaService,
      events as unknown as EventsService
    );
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('rejects deletion by an assigned non-lead in the backend', async () => {
    prisma.teamTask.findUnique.mockResolvedValue(task);

    await expect(
      service.deleteTeamTask(task.id, assignedMember)
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.teamTask.updateMany).not.toHaveBeenCalled();
  });

  it('omits pending deletions from normal team task lists', async () => {
    prisma.team.findUnique.mockResolvedValue({
      id: 'team-1',
      leadId: lead.uid,
      members: [{ userId: assignedMember.uid }],
    });
    prisma.teamTask.findMany.mockResolvedValue([]);

    await service.getTeamTasks('team-1', assignedMember);

    expect(prisma.teamTask.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { teamId: 'team-1', deletedAt: null } })
    );
  });

  it('soft-deletes for the Team Lead and returns a one-minute Undo token', async () => {
    const deletedAt = new Date();
    prisma.teamTask.findUnique
      .mockResolvedValueOnce(task)
      .mockResolvedValueOnce({
        ...task,
        deletedAt,
        deletionToken: 'undo-token',
      });

    const deletion = await service.deleteTeamTask(task.id, lead);

    expect(prisma.teamTask.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: task.id, deletedAt: null },
        data: expect.objectContaining({
          deletedAt: expect.any(Date),
          deletionToken: expect.any(String),
        }),
      })
    );
    expect(deletion.deletionToken).toBe('undo-token');
    expect(deletion.task.progress).toBe(25);
    expect(deletion.task.status).toBe('active');
    expect(Date.parse(deletion.undoExpiresAt) - Date.parse(deletion.deletedAt)).toBe(60_000);
  });

  it('restores only when the Team Lead supplies the matching unexpired token', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T12:00:00.000Z'));
    const deletedTask = {
      ...task,
      deletedAt: new Date('2026-12-08T11:59:30.000Z'),
      deletionToken: 'valid-token',
    };
    prisma.teamTask.findUnique
      .mockResolvedValueOnce(deletedTask)
      .mockResolvedValueOnce({ ...task });

    const restored = await service.restoreTeamTask(
      task.id,
      'valid-token',
      lead
    );

    expect(prisma.teamTask.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: task.id,
          deletionToken: 'valid-token',
          deletedAt: { gt: new Date('2026-12-08T11:59:00.000Z') },
        }),
        data: { deletedAt: null, deletionToken: null },
      })
    );
    expect(restored.id).toBe(task.id);
  });

  it('rejects expired restore tokens', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-08T12:01:00.001Z'));
    prisma.teamTask.findUnique.mockResolvedValue({
      ...task,
      deletedAt: new Date('2026-12-08T12:00:00.000Z'),
      deletionToken: 'expired-token',
    });

    await expect(
      service.restoreTeamTask(task.id, 'expired-token', lead)
    ).rejects.toBeInstanceOf(GoneException);
    expect(prisma.teamTask.updateMany).not.toHaveBeenCalled();
  });

  it('preserves assigned-member progress updates while rejecting other members', async () => {
    prisma.teamTask.findUnique.mockResolvedValue(task);
    prisma.teamTask.update.mockResolvedValue({
      ...task,
      progress: 50,
    });

    const updated = await service.updateTaskProgress(
      task.id,
      50,
      undefined,
      assignedMember
    );
    expect(updated.progress).toBe(50);

    await expect(
      service.updateTaskProgress(task.id, 75, undefined, {
        ...assignedMember,
        uid: 'other-member',
      })
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});
