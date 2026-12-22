import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { HttpException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UserTask } from '@prisma/client';
import type { AuthenticatedUser } from '../auth/firebase-admin.service';
import type { PrismaService } from '../prisma/prisma.service';
import {
  RestoreUserTaskDto,
  UpdateUserTaskDto,
} from './user-task.dto';
import { UserTasksService } from './user-tasks.service';

const user: AuthenticatedUser = {
  uid: 'user-1',
  email: 'user@example.com',
  name: 'User',
};

const fixedNow = new Date('2026-12-02T06:00:00.000Z');

function recordNotFoundError() {
  return new Prisma.PrismaClientKnownRequestError('Record not found', {
    code: 'P2025',
    clientVersion: 'test',
  });
}

function makeTask(overrides: Partial<UserTask> = {}): UserTask {
  return {
    id: 'task-1',
    userId: user.uid,
    title: 'Original task',
    description: null,
    startDate: null,
    dueDate: '2026-12-10',
    dueTime: null,
    priority: 'medium',
    category: 'personal',
    state: 'active',
    completedAt: null,
    deletedAt: null,
    deletionToken: null,
    checkpoints: null,
    createdAt: new Date('2026-12-01T12:00:00.000Z'),
    updatedAt: new Date('2026-12-01T12:00:00.000Z'),
    ...overrides,
  };
}

function makeHarness() {
  const taskRepo = {
    findMany: vi.fn(),
    findFirst: vi.fn(),
    create: vi.fn(),
    update: vi.fn(),
    updateMany: vi.fn(),
    deleteMany: vi.fn(),
  };
  const calendarRepo = { updateMany: vi.fn() };
  const transaction = { userTask: taskRepo, userCalendarEvent: calendarRepo };
  const prisma = {
    userTask: taskRepo,
    userCalendarEvent: calendarRepo,
    $transaction: vi.fn(async (callback: (tx: typeof transaction) => Promise<unknown>) =>
      callback(transaction)
    ),
    $queryRaw: vi.fn(),
  } as unknown as PrismaService;

  taskRepo.findMany.mockResolvedValue([]);
  calendarRepo.updateMany.mockResolvedValue({ count: 0 });

  return {
    service: new UserTasksService(prisma),
    taskRepo,
    calendarRepo,
    prisma,
    queryRaw: prisma.$queryRaw as unknown as ReturnType<typeof vi.fn>,
  };
}

async function expectHttpError(
  action: Promise<unknown>,
  statusCode: number,
  code: string
) {
  let caught: unknown;
  try {
    await action;
  } catch (error) {
    caught = error;
  }
  expect(caught).toBeInstanceOf(HttpException);
  expect((caught as HttpException).getStatus()).toBe(statusCode);
  expect((caught as HttpException).getResponse()).toMatchObject({ code });
}

afterEach(() => {
  vi.useRealTimers();
});

describe('UserTasksService', () => {
  it('lists only the authenticated user’s non-deleted tasks', async () => {
    const { service, taskRepo } = makeHarness();
    const task = makeTask();
    taskRepo.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([task]);

    const result = await service.getUserTasks(user);

    expect(result).toHaveLength(1);
    expect(taskRepo.findMany).toHaveBeenLastCalledWith({
      where: { userId: user.uid, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
  });

  it('updates only allowlisted editable fields on an owned, non-deleted task', async () => {
    const { service, taskRepo } = makeHarness();
    const updatedTask = makeTask({ title: 'Updated task' });
    taskRepo.update.mockResolvedValue(updatedTask);
    taskRepo.findFirst.mockResolvedValue(updatedTask);

    const result = await service.updateUserTask(
      'task-1',
      Object.assign(new UpdateUserTaskDto(), { title: 'Updated task' }),
      user
    );

    expect(result.title).toBe('Updated task');
    expect(taskRepo.update).toHaveBeenCalledWith({
      where: { id: 'task-1', userId: user.uid, deletedAt: null },
      data: { title: 'Updated task' },
    });
  });

  it('persists blank startDate as null on create and update while preserving valid dates', async () => {
    const { service, taskRepo } = makeHarness();
    const createDto = {
      title: 'Created task',
      startDate: '',
      dueDate: '2028-02-29',
    };
    const updateDto = plainToInstance(UpdateUserTaskDto, {
      startDate: '',
      dueDate: '2028-03-01',
    });
    taskRepo.create.mockResolvedValue(
      makeTask({ startDate: null, dueDate: '2028-02-29' })
    );
    taskRepo.update.mockResolvedValue(
      makeTask({ startDate: null, dueDate: '2028-03-01' })
    );

    await service.createUserTask(createDto, user);
    expect(taskRepo.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        startDate: null,
        dueDate: '2028-02-29',
      }),
    });

    expect(await validate(updateDto)).toHaveLength(0);
    await service.updateUserTask('task-1', updateDto, user);
    expect(taskRepo.update).toHaveBeenCalledWith({
      where: { id: 'task-1', userId: user.uid, deletedAt: null },
      data: { startDate: null, dueDate: '2028-03-01' },
    });
  });

  it('treats blank create completedAt as unset and keeps PATCH validation unchanged', async () => {
    const { service, taskRepo } = makeHarness();
    const createDto = {
      title: 'Created task',
      dueDate: '2026-12-10',
      completedAt: '',
    };
    taskRepo.create.mockResolvedValue(makeTask());

    await service.createUserTask(createDto, user);
    expect(taskRepo.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ completedAt: null }),
    });

    const updateDto = plainToInstance(UpdateUserTaskDto, {
      completedAt: '',
    });
    expect(await validate(updateDto)).not.toHaveLength(0);
  });

  it('does not edit a task that is not owned by the authenticated user', async () => {
    const { service, taskRepo } = makeHarness();
    taskRepo.update.mockRejectedValue(recordNotFoundError());

    await expectHttpError(
      service.updateUserTask(
        'other-user-task',
        Object.assign(new UpdateUserTaskDto(), { title: 'Updated task' }),
        user
      ),
      404,
      'TASK_NOT_FOUND'
    );
    expect(taskRepo.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'other-user-task', userId: user.uid, deletedAt: null },
      })
    );
  });

  it('does not delete a task that is not owned by the authenticated user', async () => {
    const { service, taskRepo } = makeHarness();
    taskRepo.findFirst.mockResolvedValue(null);

    await expectHttpError(
      service.deleteUserTask('other-user-task', user),
      404,
      'TASK_NOT_FOUND'
    );

    expect(taskRepo.findFirst).toHaveBeenCalledWith({
      where: { id: 'other-user-task', userId: user.uid },
    });
    expect(taskRepo.update).not.toHaveBeenCalled();
  });

  it('does not restore a task that is not owned by the authenticated user', async () => {
    const { service, taskRepo, queryRaw } = makeHarness();
    taskRepo.findFirst.mockResolvedValue(null);

    await expectHttpError(
      service.restoreUserTask(
        'other-user-task',
        { deletionToken: 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4' },
        user
      ),
      404,
      'TASK_NOT_FOUND'
    );

    expect(taskRepo.findFirst).toHaveBeenCalledWith({
      where: { id: 'other-user-task', userId: user.uid },
    });
    expect(queryRaw).not.toHaveBeenCalled();
  });

  it('lists only this user’s unexpired pending deletions with their restore token', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(fixedNow);
    const { service, taskRepo } = makeHarness();
    const deletionToken = 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4';
    const deletedAt = new Date(fixedNow.getTime() - 5_000);
    taskRepo.findMany
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([
        makeTask({ deletedAt, deletionToken }),
      ]);

    const result = await service.getPendingDeletions(user);

    expect(result[0]).toMatchObject({
      task: { id: 'task-1' },
      deletedAt: deletedAt.toISOString(),
      undoExpiresAt: new Date(deletedAt.getTime() + 10_000).toISOString(),
      deletionToken,
    });
    expect(taskRepo.findMany).toHaveBeenLastCalledWith({
      where: {
        userId: user.uid,
        deletedAt: { gt: new Date(fixedNow.getTime() - 10_000) },
        deletionToken: { not: null },
      },
      orderBy: { deletedAt: 'desc' },
    });
  });

  it('preserves completion and reopen PATCH payloads', async () => {
    const { service, taskRepo } = makeHarness();
    const completedAt = fixedNow.toISOString();
    const checkpoints = [{ id: 'cp-1', timestamp: completedAt, note: 'Completed' }];
    taskRepo.update
      .mockResolvedValueOnce(makeTask({ state: 'completed', completedAt: fixedNow }))
      .mockResolvedValueOnce(makeTask({ state: 'active', checkpoints: JSON.stringify(checkpoints) }));

    await service.updateUserTask(
      'task-1',
      Object.assign(new UpdateUserTaskDto(), {
        state: 'completed',
        completedAt,
        checkpoints,
      }),
      user
    );

    expect(taskRepo.update).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({
        where: { id: 'task-1', userId: user.uid, deletedAt: null },
        data: {
          state: 'completed',
          completedAt: fixedNow,
          checkpoints: JSON.stringify(checkpoints),
        },
      })
    );

    await service.updateUserTask(
      'task-1',
      Object.assign(new UpdateUserTaskDto(), {
        state: 'active',
        checkpoints,
      }),
      user
    );

    expect(taskRepo.update).toHaveBeenNthCalledWith(
      2,
      expect.objectContaining({
        data: {
          state: 'active',
          completedAt: null,
          checkpoints: JSON.stringify(checkpoints),
        },
      })
    );
  });

  it('preserves the prior narrow archived-state PATCH contract', async () => {
    const { service, taskRepo } = makeHarness();
    taskRepo.update.mockResolvedValue(makeTask({ state: 'archived' }));

    await service.updateUserTask(
      'task-1',
      Object.assign(new UpdateUserTaskDto(), { state: 'archived' }),
      user
    );

    expect(taskRepo.update).toHaveBeenCalledWith({
      where: { id: 'task-1', userId: user.uid, deletedAt: null },
      data: { state: 'archived' },
    });

    await expectHttpError(
      service.updateUserTask(
        'task-1',
        Object.assign(new UpdateUserTaskDto(), {
          state: 'archived',
          title: 'Mixed fields are rejected',
        }),
        user
      ),
      400,
      'VALIDATION_FAILED'
    );
    expect(taskRepo.update).toHaveBeenCalledTimes(1);
  });

  it('allows checkpoint-only PATCH payloads without overwriting state or completedAt', async () => {
    const { service, taskRepo } = makeHarness();
    const checkpoints = [
      { id: 'cp-1', timestamp: fixedNow.toISOString(), note: 'Called vendor for estimate' },
    ];
    taskRepo.update.mockResolvedValue(
      makeTask({ state: 'completed', completedAt: fixedNow, checkpoints: JSON.stringify(checkpoints) })
    );

    const updated = await service.updateUserTask(
      'task-1',
      Object.assign(new UpdateUserTaskDto(), { checkpoints }),
      user
    );

    expect(taskRepo.update).toHaveBeenCalledWith({
      where: { id: 'task-1', userId: user.uid, deletedAt: null },
      data: { checkpoints: JSON.stringify(checkpoints) },
    });
    expect(updated.checkpoints).toEqual(checkpoints);

    await expectHttpError(
      service.updateUserTask(
        'task-1',
        Object.assign(new UpdateUserTaskDto(), {
          checkpoints,
          title: 'Cannot mix notes and editable fields',
        }),
        user
      ),
      400,
      'VALIDATION_FAILED'
    );
    await expectHttpError(
      service.updateUserTask(
        'task-1',
        Object.assign(new UpdateUserTaskDto(), {
          completedAt: fixedNow.toISOString(),
        }),
        user
      ),
      400,
      'VALIDATION_FAILED'
    );
    expect(taskRepo.update).toHaveBeenCalledTimes(1);
  });

  it('soft-deletes once and returns the same token and expiry for repeated delete requests', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(fixedNow);
    const { service, taskRepo, queryRaw } = makeHarness();
    let storedTask = makeTask();

    taskRepo.findFirst.mockImplementation(async () => storedTask);
    taskRepo.update.mockImplementation(
      async ({ data }: { data: Partial<UserTask> }) => {
        storedTask = { ...storedTask, ...data, updatedAt: fixedNow };
        return storedTask;
      }
    );
    queryRaw.mockImplementation(async (strings: TemplateStringsArray) =>
      strings.join('').includes('UPDATE "UserTask"') ? [storedTask] : []
    );

    const first = await service.deleteUserTask('task-1', user);
    const second = await service.deleteUserTask('task-1', user);

    expect(first).toMatchObject({
      id: 'task-1',
      deletedAt: fixedNow.toISOString(),
      undoExpiresAt: new Date(fixedNow.getTime() + 10_000).toISOString(),
      alreadyPending: false,
    });
    expect(second).toMatchObject({ ...first, alreadyPending: true });
    expect(taskRepo.update).toHaveBeenCalledTimes(1);
    expect(second.deletionToken).toBe(first.deletionToken);
    expect(second.undoExpiresAt).toBe(first.undoExpiresAt);
    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(queryRaw.mock.calls[0][0].join('?')).toContain('"deletedAt" + ? >');
    expect(queryRaw.mock.calls[0][0].join('?')).toContain('"updatedAt" = ?');
  });

  it('returns UNDO_EXPIRED when a repeated DELETE reaches SQLite after the deadline', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(fixedNow);
    const { service, taskRepo, queryRaw } = makeHarness();
    const deletionToken = 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4';
    const pendingTask = makeTask({
      deletedAt: new Date(fixedNow.getTime() - 9_000),
      deletionToken,
    });
    taskRepo.findFirst.mockResolvedValue(pendingTask);
    queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ status: 'EXPIRED' }]);

    await expectHttpError(service.deleteUserTask('task-1', user), 410, 'UNDO_EXPIRED');

    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(queryRaw.mock.calls[0][0].join('?')).toContain('"deletedAt" + ? >');
    expect(queryRaw.mock.calls[1][0].join('?')).toContain('"deletedAt" + ? <=');
    expect(taskRepo.update).not.toHaveBeenCalled();
  });

  it('creates a fresh token and deadline when deleting after a restore', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(fixedNow);
    const { service, taskRepo, queryRaw } = makeHarness();
    let storedTask = makeTask();
    taskRepo.findFirst.mockImplementation(async () => storedTask);
    taskRepo.update.mockImplementation(
      async ({ data }: { data: Partial<UserTask> }) => {
        storedTask = { ...storedTask, ...data, updatedAt: new Date(Date.now()) };
        return storedTask;
      }
    );
    queryRaw.mockImplementation(async (strings: TemplateStringsArray) => {
      if (strings.join('').includes('UPDATE "UserTask"')) {
        storedTask = {
          ...storedTask,
          deletedAt: null,
          deletionToken: null,
          updatedAt: new Date(Date.now()),
        };
        return [storedTask];
      }
      return [];
    });

    const firstDeletion = await service.deleteUserTask('task-1', user);
    await service.restoreUserTask(
      'task-1',
      { deletionToken: firstDeletion.deletionToken },
      user
    );
    vi.setSystemTime(new Date(fixedNow.getTime() + 1_000));
    const secondDeletion = await service.deleteUserTask('task-1', user);

    expect(secondDeletion.deletionToken).not.toBe(firstDeletion.deletionToken);
    expect(secondDeletion.deletedAt).toBe(new Date(fixedNow.getTime() + 1_000).toISOString());
    expect(secondDeletion.undoExpiresAt).toBe(
      new Date(fixedNow.getTime() + 11_000).toISOString()
    );
  });

  it('restores shortly before expiry only when the current deletion token matches', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(fixedNow);
    const { service, taskRepo, queryRaw } = makeHarness();
    const deletionToken = 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4';
    const pendingTask = makeTask({
      deletedAt: new Date(fixedNow.getTime() - 5_000),
      deletionToken,
    });
    taskRepo.findFirst
      .mockResolvedValueOnce(pendingTask)
      .mockResolvedValueOnce(makeTask());
    queryRaw.mockResolvedValueOnce([makeTask()]);

    const result = await service.restoreUserTask(
      'task-1',
      { deletionToken },
      user
    );

    expect(result.id).toBe('task-1');
    const [restoreSql, ...parameters] = queryRaw.mock.calls[0];
    const restoreSqlText = restoreSql.join('?');
    expect(restoreSqlText).toContain('UPDATE "UserTask"');
    expect(restoreSqlText).toContain('"deletedAt" + ? >');
    expect(restoreSqlText).toContain("julianday('now')");
    expect(restoreSqlText).toContain('RETURNING *');
    expect(parameters).toEqual(
      expect.arrayContaining(['task-1', user.uid, deletionToken, 10_000])
    );

    await expectHttpError(
      service.restoreUserTask(
        'task-1',
        { deletionToken },
        user
      ),
      409,
      'NOT_PENDING_DELETION'
    );
    expect(queryRaw).toHaveBeenCalledTimes(1);
  });

  it('returns stale-token conflict before expiry for a newer expired deletion', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(fixedNow);
    const { service, taskRepo, queryRaw } = makeHarness();
    const oldToken = 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4';
    const newToken = 'd40ea3dc-86e7-4a2d-b1ab-97e164d01977';

    taskRepo.findFirst.mockResolvedValue(
      makeTask({
        deletedAt: new Date(fixedNow.getTime() - 11_000),
        deletionToken: newToken,
      })
    );
    await expectHttpError(
      service.restoreUserTask('task-1', { deletionToken: oldToken }, user),
      409,
      'STALE_DELETION_TOKEN'
    );

    queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ failure: 'EXPIRED' }]);
    await expectHttpError(
      service.restoreUserTask('task-1', { deletionToken: newToken }, user),
      410,
      'UNDO_EXPIRED'
    );
    expect(queryRaw).toHaveBeenCalledTimes(2);
  });

  it('rejects a matching token exactly at the expiry boundary', async () => {
    vi.useFakeTimers();
    vi.setSystemTime(fixedNow);
    const { service, taskRepo, queryRaw } = makeHarness();
    const deletionToken = 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4';
    taskRepo.findFirst.mockResolvedValue(
      makeTask({
        deletedAt: new Date(fixedNow.getTime() - 10_000),
        deletionToken,
      })
    );
    queryRaw
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ failure: 'EXPIRED' }]);

    await expectHttpError(
      service.restoreUserTask('task-1', { deletionToken }, user),
      410,
      'UNDO_EXPIRED'
    );
    expect(queryRaw).toHaveBeenCalledTimes(2);
    expect(queryRaw.mock.calls[0][0].join('?')).toContain('"deletedAt" + ? >');
    expect(queryRaw.mock.calls[1][0].join('?')).toContain('"deletedAt" + ? <=');
  });

  it('does not treat an arbitrary restore token as success for an active task', async () => {
    const { service, taskRepo } = makeHarness();
    taskRepo.findFirst.mockResolvedValue(makeTask());

    await expectHttpError(
      service.restoreUserTask(
        'task-1',
        { deletionToken: 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4' },
        user
      ),
      409,
      'NOT_PENDING_DELETION'
    );
    expect(taskRepo.update).not.toHaveBeenCalled();
  });

  it('purges expired tasks and clears only same-user calendar links transactionally', async () => {
    const { service, taskRepo, calendarRepo, prisma } = makeHarness();
    const expired = makeTask({
      deletedAt: new Date(Date.now() - 11_000),
      deletionToken: 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4',
    });
    taskRepo.findMany
      .mockResolvedValueOnce([{ id: expired.id, userId: expired.userId }])
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([]);
    taskRepo.deleteMany.mockResolvedValue({ count: 1 });

    await service.getUserTasks(user);

    expect(taskRepo.findMany.mock.calls[0][0]).toMatchObject({
      where: { userId: user.uid },
    });
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
    expect(taskRepo.deleteMany).toHaveBeenCalledWith({
      where: {
        id: expired.id,
        userId: expired.userId,
        deletedAt: { lte: expect.any(Date) },
      },
    });
    expect(calendarRepo.updateMany).toHaveBeenCalledWith({
      where: { userId: expired.userId, linkedTaskId: expired.id },
      data: { linkedTaskId: null },
    });
  });
});

describe('UserTask request DTOs', () => {
  it('accepts valid date-only fields and preserves blank optional start dates', async () => {
    const update = plainToInstance(UpdateUserTaskDto, {
      startDate: '2028-02-29',
      dueDate: '2026-12-02',
    });

    expect(await validate(update)).toHaveLength(0);
  });

  it('rejects invalid date-only shapes, impossible dates, and invalid leap days', async () => {
    const invalidDates = [
      '2026-12-02T10:30:00Z',
      '2026-02-31',
      '2026/12/02',
      '2026-02-29',
    ];

    for (const dueDate of invalidDates) {
      const update = plainToInstance(UpdateUserTaskDto, { dueDate });

      expect((await validate(update)).map((error) => error.property)).toContain(
        'dueDate'
      );
    }

    const invalidStartDate = plainToInstance(UpdateUserTaskDto, {
      startDate: '2026-02-31',
    });
    expect(
      (await validate(invalidStartDate)).map((error) => error.property)
    ).toContain('startDate');
  });

  it('accepts Z, positive, negative, and maximum-boundary timezone offsets', async () => {
    const validTimestamps = [
      '2026-12-02T06:00:00.000Z',
      '2026-12-02T11:30:00+05:30',
      '2026-12-02T11:30:00-05:30',
      '2026-12-02T11:30:00+14:00',
      '2026-12-02T11:30:00-14:00',
    ];

    for (const timestamp of validTimestamps) {
      const valid = plainToInstance(UpdateUserTaskDto, {
        completedAt: timestamp,
        checkpoints: [{ id: 'cp-1', timestamp, note: 'Completed' }],
      });
      expect(await validate(valid)).toHaveLength(0);
    }
  });

  it('rejects timezone-less, impossible, and out-of-range datetime offsets', async () => {
    const invalidValues = [
      '2026-12-02',
      '2026-12-02T11:30:00',
      '2026-02-31T06:00:00Z',
      '2026-12-02T11:30:00+14:01',
      '2026-12-02T11:30:00-14:01',
      '2026-12-02T11:30:00+15:00',
      '2026-12-02T11:30:00-15:00',
      '2026-12-02T11:30:00+05:60',
      '2026-12-02T11:30:00-05:60',
      '2026-12-02T11:30:00+25:99',
    ];
    for (const timestamp of invalidValues) {
      const invalidCompletion = plainToInstance(UpdateUserTaskDto, {
        completedAt: timestamp,
      });
      const invalidCheckpoint = plainToInstance(UpdateUserTaskDto, {
        checkpoints: [{ id: 'cp-1', timestamp, note: 'Invalid timestamp' }],
      });

      expect(
        (await validate(invalidCompletion)).map((error) => error.property)
      ).toContain('completedAt');
      expect(
        (await validate(invalidCheckpoint)).map((error) => error.property)
      ).toContain('checkpoints');
    }
  });

  it('accepts valid editable fields and rejects blank titles and invalid dates', async () => {
    const valid = plainToInstance(UpdateUserTaskDto, {
      title: 'Updated',
      dueDate: '2026-12-10',
      startDate: '',
    });
    const invalid = plainToInstance(UpdateUserTaskDto, {
      title: '   ',
      dueDate: '2026-02-31',
    });

    expect(await validate(valid)).toHaveLength(0);
    expect((await validate(invalid)).map((error) => error.property)).toEqual(
      expect.arrayContaining(['title', 'dueDate'])
    );
  });

  it('validates edit fields and rejects unknown ownership/deletion fields', async () => {
    const dto = plainToInstance(UpdateUserTaskDto, {
      title: 'Updated',
      dueDate: '2026-12-10',
      userId: 'other-user',
      deletedAt: '2026-12-02T06:00:00.000Z',
      deletionToken: 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4',
      undoExpiresAt: '2026-12-02T06:01:00.000Z',
    });
    const errors = await validate(dto, {
      whitelist: true,
      forbidNonWhitelisted: true,
    });

    expect(errors.map((error) => error.property)).toEqual(
      expect.arrayContaining(['userId', 'deletedAt', 'deletionToken', 'undoExpiresAt'])
    );
  });

  it('rejects impossible completion and checkpoint timestamps', async () => {
    const invalidTimestamps = [
      '2026-02-31T00:00:00Z',
      '2026-13-01T00:00:00Z',
    ];

    for (const timestamp of invalidTimestamps) {
      const completion = plainToInstance(UpdateUserTaskDto, {
        state: 'completed',
        completedAt: timestamp,
        checkpoints: [{ id: 'cp-1', timestamp: fixedNow.toISOString(), note: 'done' }],
      });
      const checkpoint = plainToInstance(UpdateUserTaskDto, {
        state: 'active',
        checkpoints: [{ id: 'cp-1', timestamp, note: 'reopened' }],
      });

      expect(await validate(completion)).not.toHaveLength(0);
      expect(await validate(checkpoint)).not.toHaveLength(0);
    }

    const validLifecycle = plainToInstance(UpdateUserTaskDto, {
      state: 'completed',
      completedAt: fixedNow.toISOString(),
      checkpoints: [{ id: 'cp-1', timestamp: fixedNow.toISOString(), note: 'done' }],
    });
    expect(await validate(validLifecycle)).toHaveLength(0);
  });

  it('validates 24-hour due times while allowing omitted time', async () => {
    const valid = plainToInstance(UpdateUserTaskDto, {
      dueDate: '2026-12-10',
      dueTime: '23:59',
    });
    const invalidTimes = ['24:00', '12:60', '9:30'];

    expect(await validate(valid)).toHaveLength(0);
    for (const dueTime of invalidTimes) {
      const invalid = plainToInstance(UpdateUserTaskDto, {
        dueDate: '2026-12-10',
        dueTime,
      });
      expect(await validate(invalid)).not.toHaveLength(0);
    }
    expect(
      await validate(plainToInstance(UpdateUserTaskDto, { dueDate: '2026-12-10' }))
    ).toHaveLength(0);
  });

  it('accepts a valid restore token and rejects malformed tokens', async () => {
    const valid = plainToInstance(RestoreUserTaskDto, {
      deletionToken: 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4',
    });
    const invalid = plainToInstance(RestoreUserTaskDto, { deletionToken: 'not-a-uuid' });

    expect(await validate(valid)).toHaveLength(0);
    expect(await validate(invalid)).not.toHaveLength(0);
  });
});
