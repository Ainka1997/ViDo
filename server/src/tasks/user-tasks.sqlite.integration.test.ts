import { HttpException } from '@nestjs/common';
import { Prisma, PrismaClient } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { rm } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { AuthenticatedUser } from '../auth/firebase-admin.service';
import type { PrismaService } from '../prisma/prisma.service';
import { UserTasksService } from './user-tasks.service';

const user: AuthenticatedUser = {
  uid: 'sqlite-race-user',
  email: 'sqlite@example.com',
  name: 'SQLite User',
};

type TestHooks = {
  beforeTaskUpdate?: (args: Prisma.UserTaskUpdateArgs) => Promise<void>;
  beforeRawQuery?: (query: string) => Promise<void>;
};

function makePrismaFacade(client: PrismaClient, hooks: TestHooks = {}) {
  return {
    userTask: {
      findMany: client.userTask.findMany.bind(client.userTask),
      findFirst: client.userTask.findFirst.bind(client.userTask),
      update: async (args: Prisma.UserTaskUpdateArgs) => {
        await hooks.beforeTaskUpdate?.(args);
        return client.userTask.update(args);
      },
      deleteMany: client.userTask.deleteMany.bind(client.userTask),
    },
    userCalendarEvent: {
      updateMany: client.userCalendarEvent.updateMany.bind(client.userCalendarEvent),
    },
    $transaction: client.$transaction.bind(client),
    $queryRaw: async <T>(
      query: TemplateStringsArray,
      ...values: unknown[]
    ): Promise<T> => {
      await hooks.beforeRawQuery?.(query.join('?'));
      return client.$queryRaw<T>(query, ...values);
    },
  } as unknown as PrismaService;
}

function createBarrier(parties = 1) {
  let markEntered!: () => void;
  let release!: () => void;
  let arrivals = 0;
  const entered = new Promise<void>((resolve) => {
    markEntered = resolve;
  });
  const blocked = new Promise<void>((resolve) => {
    release = resolve;
  });

  return {
    entered,
    release,
    pause: async () => {
      arrivals += 1;
      if (arrivals === parties) {
        markEntered();
      }
      await blocked;
    },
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

describe('UserTasksService SQLite interleavings', () => {
  let client: PrismaClient;
  let databasePath: string;

  beforeAll(async () => {
    databasePath = join(
      process.cwd(),
      'server',
      'prisma',
      `.phase2-race-${randomUUID()}.db`
    );
    client = new PrismaClient({
      datasources: { db: { url: `file:./${basename(databasePath)}` } },
    });
    await client.$connect();
    await client.$executeRawUnsafe(`
      CREATE TABLE "UserTask" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "description" TEXT,
        "startDate" TEXT,
        "dueDate" TEXT NOT NULL,
        "dueTime" TEXT,
        "priority" TEXT NOT NULL DEFAULT 'medium',
        "category" TEXT NOT NULL DEFAULT 'personal',
        "state" TEXT NOT NULL DEFAULT 'active',
        "completedAt" DATETIME,
        "deletedAt" DATETIME,
        "deletionToken" TEXT,
        "checkpoints" TEXT,
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL
      )
    `);
    await client.$executeRawUnsafe(`
      CREATE TABLE "UserCalendarEvent" (
        "id" TEXT NOT NULL PRIMARY KEY,
        "userId" TEXT NOT NULL,
        "title" TEXT NOT NULL,
        "description" TEXT,
        "date" TEXT NOT NULL,
        "time" TEXT,
        "endTime" TEXT,
        "linkedTaskId" TEXT,
        "source" TEXT NOT NULL DEFAULT 'calendar',
        "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        "updatedAt" DATETIME NOT NULL
      )
    `);
  }, 20_000);

  afterAll(async () => {
    await client?.$disconnect();
    if (databasePath) {
      await rm(databasePath, { force: true });
    }
  });

  it('uses one deletion token and deadline when two DELETE requests observe an active task', async () => {
    const taskId = 'simultaneous-delete';
    await client.userTask.create({
      data: {
        id: taskId,
        userId: user.uid,
        title: 'Concurrent delete task',
        dueDate: '2026-12-10',
      },
    });

    const barrier = createBarrier(2);
    const service = new UserTasksService(
      makePrismaFacade(client, { beforeTaskUpdate: () => barrier.pause() })
    );
    const first = service.deleteUserTask(taskId, user);
    const second = service.deleteUserTask(taskId, user);
    await barrier.entered;
    barrier.release();
    const results = await Promise.all([first, second]);

    expect(results[0].deletionToken).toBe(results[1].deletionToken);
    expect(results[0].deletedAt).toBe(results[1].deletedAt);
    expect(results[0].deletionToken).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
    );
    expect(results.filter((result) => result.alreadyPending)).toHaveLength(1);
    const stored = await client.userTask.findUnique({ where: { id: taskId } });
    expect(stored?.deletionToken).toBe(results[0].deletionToken);
    expect(stored?.deletedAt?.toISOString()).toBe(results[0].deletedAt);
  }, 20_000);

  it('allows exactly one of two concurrent RESTORE requests to succeed', async () => {
    const taskId = 'simultaneous-restore';
    const deletionToken = randomUUID();
    await client.userTask.create({
      data: {
        id: taskId,
        userId: user.uid,
        title: 'Concurrent restore task',
        dueDate: '2026-12-10',
        deletedAt: new Date(Date.now() - 10_000),
        deletionToken,
      },
    });

    const barrier = createBarrier(2);
    const service = new UserTasksService(
      makePrismaFacade(client, {
        beforeRawQuery: (query) =>
          query.includes('UPDATE "UserTask"') ? barrier.pause() : Promise.resolve(),
      })
    );
    const first = service.restoreUserTask(taskId, { deletionToken }, user);
    const second = service.restoreUserTask(taskId, { deletionToken }, user);
    await barrier.entered;
    barrier.release();

    const results = await Promise.allSettled([first, second]);
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find(
      (result): result is PromiseRejectedResult => result.status === 'rejected'
    );
    expect(rejected).toBeDefined();
    await expectHttpError(
      Promise.reject(rejected!.reason),
      409,
      'NOT_PENDING_DELETION'
    );
    const current = await client.userTask.findUnique({ where: { id: taskId } });
    expect(current).toMatchObject({ deletedAt: null, deletionToken: null });
  }, 20_000);

  it('returns the original token and expiry for repeated DELETE requests', async () => {
    const taskId = 'repeated-delete';
    const deletionToken = randomUUID();
    const deletedAt = new Date(Date.now() - 10_000);
    await client.userTask.create({
      data: {
        id: taskId,
        userId: user.uid,
        title: 'Repeated delete task',
        dueDate: '2026-12-10',
        deletedAt,
        deletionToken,
      },
    });

    const service = new UserTasksService(makePrismaFacade(client));
    const first = await service.deleteUserTask(taskId, user);
    const second = await service.deleteUserTask(taskId, user);

    expect(first).toMatchObject({
      deletionToken,
      deletedAt: deletedAt.toISOString(),
      undoExpiresAt: new Date(deletedAt.getTime() + 60_000).toISOString(),
      alreadyPending: true,
    });
    expect(second).toEqual(first);
    expect(await client.userTask.findUnique({ where: { id: taskId } })).toMatchObject({
      deletionToken,
      deletedAt,
    });
  }, 20_000);

  it('rejects repeated DELETE at the SQLite expiry boundary', async () => {
    const taskId = 'repeated-delete-expired';
    const deletionToken = randomUUID();
    await client.userTask.create({
      data: {
        id: taskId,
        userId: user.uid,
        title: 'Expired repeated delete task',
        dueDate: '2026-12-10',
        deletedAt: new Date(Date.now() - 60_000),
        deletionToken,
      },
    });
    await client.$executeRaw`
      UPDATE "UserTask"
      SET "deletedAt" = CAST(
        (julianday('now') - 2440587.5) * 86400000.0 - 60000
        AS INTEGER
      )
      WHERE "id" = ${taskId}
    `;

    const service = new UserTasksService(makePrismaFacade(client));
    await expectHttpError(
      service.deleteUserTask(taskId, user),
      410,
      'UNDO_EXPIRED'
    );
  }, 20_000);

  it('does not confirm repeated DELETE if the database transition is delayed past expiry', async () => {
    const taskId = 'delayed-repeated-delete';
    const deletionToken = randomUUID();
    await client.userTask.create({
      data: {
        id: taskId,
        userId: user.uid,
        title: 'Delayed repeated delete task',
        dueDate: '2026-12-10',
        deletedAt: new Date(Date.now() - 59_000),
        deletionToken,
      },
    });

    const barrier = createBarrier();
    const service = new UserTasksService(
      makePrismaFacade(client, {
        beforeRawQuery: (query) =>
          query.includes('UPDATE "UserTask"') ? barrier.pause() : Promise.resolve(),
      })
    );
    const deletion = service.deleteUserTask(taskId, user);
    await barrier.entered;
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    barrier.release();

    await expectHttpError(deletion, 410, 'UNDO_EXPIRED');
    expect(await client.userTask.findUnique({ where: { id: taskId } })).toBeNull();
  }, 20_000);

  it('restores a task shortly before SQLite’s undo deadline', async () => {
    const taskId = 'before-expiry-restore';
    const deletionToken = randomUUID();
    await client.userTask.create({
      data: {
        id: taskId,
        userId: user.uid,
        title: 'Almost expired task',
        dueDate: '2026-12-10',
        deletedAt: new Date(Date.now() - 59_000),
        deletionToken,
      },
    });

    const service = new UserTasksService(makePrismaFacade(client));
    const restored = await service.restoreUserTask(
      taskId,
      { deletionToken },
      user
    );

    expect(restored.id).toBe(taskId);
    expect(await client.userTask.findUnique({ where: { id: taskId } })).toMatchObject({
      deletedAt: null,
      deletionToken: null,
    });
  }, 20_000);

  it('rejects a restore exactly at SQLite’s 60-second deadline', async () => {
    const taskId = 'expired-restore';
    const deletionToken = randomUUID();
    await client.userTask.create({
      data: {
        id: taskId,
        userId: user.uid,
        title: 'Expired restore task',
        dueDate: '2026-12-10',
        deletedAt: new Date(Date.now() - 60_000),
        deletionToken,
      },
    });
    await client.$executeRaw`
      UPDATE "UserTask"
      SET "deletedAt" = CAST(
        (julianday('now') - 2440587.5) * 86400000.0 - 60000
        AS INTEGER
      )
      WHERE "id" = ${taskId}
    `;

    const service = new UserTasksService(makePrismaFacade(client));
    await expectHttpError(
      service.restoreUserTask(taskId, { deletionToken }, user),
      410,
      'UNDO_EXPIRED'
    );
  }, 20_000);

  it('rejects a restore after SQLite’s undo deadline', async () => {
    const taskId = 'after-expiry-restore';
    const deletionToken = randomUUID();
    await client.userTask.create({
      data: {
        id: taskId,
        userId: user.uid,
        title: 'Expired task',
        dueDate: '2026-12-10',
        deletedAt: new Date(Date.now() - 61_000),
        deletionToken,
      },
    });

    const service = new UserTasksService(makePrismaFacade(client));
    await expectHttpError(
      service.restoreUserTask(taskId, { deletionToken }, user),
      410,
      'UNDO_EXPIRED'
    );
    expect(await client.userTask.findUnique({ where: { id: taskId } })).toBeNull();
  }, 20_000);

  it('rejects a restore whose SQLite transition is delayed until after expiry', async () => {
    const taskId = 'delayed-expiry-restore';
    const deletionToken = randomUUID();
    await client.userTask.create({
      data: {
        id: taskId,
        userId: user.uid,
        title: 'Delayed restore task',
        dueDate: '2026-12-10',
        deletedAt: new Date(Date.now() - 59_000),
        deletionToken,
      },
    });

    const barrier = createBarrier();
    const service = new UserTasksService(
      makePrismaFacade(client, {
        beforeRawQuery: (query) =>
          query.includes('UPDATE "UserTask"') ? barrier.pause() : Promise.resolve(),
      })
    );
    const restore = service.restoreUserTask(taskId, { deletionToken }, user);
    await barrier.entered;
    await new Promise((resolve) => setTimeout(resolve, 1_500));
    barrier.release();

    await expectHttpError(restore, 410, 'UNDO_EXPIRED');
    const current = await client.userTask.findUnique({ where: { id: taskId } });
    expect(current).toBeNull();
  }, 20_000);

  it('does not return a pending token when RESTORE wins after DELETE observed it', async () => {
    const taskId = 'delete-restore-race';
    const deletionToken = randomUUID();
    await client.userTask.create({
      data: {
        id: taskId,
        userId: user.uid,
        title: 'Race task',
        dueDate: '2026-12-10',
        deletedAt: new Date(Date.now() - 10_000),
        deletionToken,
      },
    });

    const barrier = createBarrier();
    const deleteService = new UserTasksService(
      makePrismaFacade(client, {
        beforeRawQuery: (query) =>
          query.includes('UPDATE "UserTask"') ? barrier.pause() : Promise.resolve(),
      })
    );
    const restoreService = new UserTasksService(makePrismaFacade(client));
    const deleteResult = deleteService.deleteUserTask(taskId, user);
    await barrier.entered;

    try {
      await restoreService.restoreUserTask(taskId, { deletionToken }, user);
    } finally {
      barrier.release();
    }

    await expectHttpError(deleteResult, 409, 'TASK_STATE_CHANGED');
    const current = await client.userTask.findUnique({ where: { id: taskId } });
    expect(current).toMatchObject({ deletedAt: null, deletionToken: null });
  }, 20_000);

  it('does not restore a task removed by concurrent expiry cleanup', async () => {
    const taskId = 'cleanup-restore-race';
    const deletionToken = randomUUID();
    const initialTime = Date.now();
    const deletedAt = new Date(initialTime - 59_000);
    await client.userTask.create({
      data: {
        id: taskId,
        userId: user.uid,
        title: 'Expiring task',
        dueDate: '2026-12-10',
        deletedAt,
        deletionToken,
      },
    });
    await client.userCalendarEvent.create({
      data: {
        id: 'same-user-linked-event',
        userId: user.uid,
        title: 'Keep this event',
        date: '2026-12-02',
        description: 'Preserve event data',
        linkedTaskId: taskId,
      },
    });
    await client.userCalendarEvent.create({
      data: {
        id: 'other-user-linked-event',
        userId: 'another-user',
        title: 'Do not unlink another user',
        date: '2026-12-02',
        linkedTaskId: taskId,
      },
    });

    let serviceTime = initialTime;
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => serviceTime);
    const barrier = createBarrier();
    const restoreService = new UserTasksService(
      makePrismaFacade(client, {
        beforeRawQuery: (query) =>
          query.includes('UPDATE "UserTask"') ? barrier.pause() : Promise.resolve(),
      })
    );
    const cleanupService = new UserTasksService(makePrismaFacade(client));
    const restoreResult = restoreService.restoreUserTask(taskId, { deletionToken }, user);
    await barrier.entered;

    try {
      serviceTime += 2_000;
      await cleanupService.getUserTasks(user);
    } finally {
      barrier.release();
      nowSpy.mockRestore();
    }

    await expectHttpError(restoreResult, 404, 'TASK_NOT_FOUND');
    expect(await client.userTask.findUnique({ where: { id: taskId } })).toBeNull();
    expect(await client.userCalendarEvent.findUnique({
      where: { id: 'same-user-linked-event' },
    })).toMatchObject({
      title: 'Keep this event',
      description: 'Preserve event data',
      linkedTaskId: null,
    });
    expect(await client.userCalendarEvent.findUnique({
      where: { id: 'other-user-linked-event' },
    })).toMatchObject({ linkedTaskId: taskId });
  }, 20_000);

  it('bounds cleanup to 50 tasks and continues on a later invocation', async () => {
    const now = Date.now();
    const expiredTaskIds = Array.from({ length: 51 }, (_, index) =>
      `cleanup-batch-${index}`
    );
    for (const [index, taskId] of expiredTaskIds.entries()) {
      await client.userTask.create({
        data: {
          id: taskId,
          userId: user.uid,
          title: `Expired task ${index}`,
          dueDate: '2026-12-10',
          deletedAt: new Date(now - 120_000 - (50 - index) * 1_000),
          deletionToken: randomUUID(),
        },
      });
    }

    const stillPendingId = 'cleanup-batch-still-pending';
    await client.userTask.create({
      data: {
        id: stillPendingId,
        userId: user.uid,
        title: 'Not expired',
        dueDate: '2026-12-10',
        deletedAt: new Date(now - 10_000),
        deletionToken: randomUUID(),
      },
    });
    const otherUserTaskId = 'cleanup-batch-other-user';
    await client.userTask.create({
      data: {
        id: otherUserTaskId,
        userId: 'another-user',
        title: 'Other user expired task',
        dueDate: '2026-12-10',
        deletedAt: new Date(now - 120_000),
        deletionToken: randomUUID(),
      },
    });
    await client.userCalendarEvent.create({
      data: {
        id: 'cleanup-batch-event',
        userId: user.uid,
        title: 'Preserved calendar event',
        date: '2026-12-02',
        linkedTaskId: expiredTaskIds[0],
      },
    });
    await client.userCalendarEvent.create({
      data: {
        id: 'cleanup-batch-other-user-event',
        userId: 'another-user',
        title: 'Other user link remains',
        date: '2026-12-02',
        linkedTaskId: expiredTaskIds[0],
      },
    });

    const service = new UserTasksService(makePrismaFacade(client));
    await service.getUserTasks(user);

    const remainingExpired = await client.userTask.findMany({
      where: {
        userId: user.uid,
        deletedAt: { lte: new Date(now - 60_000) },
      },
      select: { id: true },
    });
    expect(remainingExpired).toHaveLength(1);
    expect(remainingExpired[0].id).toBe(expiredTaskIds[50]);
    expect(await client.userTask.findUnique({ where: { id: stillPendingId } })).not.toBeNull();
    expect(await client.userTask.findUnique({ where: { id: otherUserTaskId } })).not.toBeNull();
    expect(await client.userCalendarEvent.findUnique({
      where: { id: 'cleanup-batch-event' },
    })).toMatchObject({ title: 'Preserved calendar event', linkedTaskId: null });
    expect(await client.userCalendarEvent.findUnique({
      where: { id: 'cleanup-batch-other-user-event' },
    })).toMatchObject({ linkedTaskId: expiredTaskIds[0] });

    await service.getUserTasks(user);

    expect(await client.userTask.findUnique({
      where: { id: expiredTaskIds[50] },
    })).toBeNull();
    expect(await client.userTask.findUnique({ where: { id: stillPendingId } })).not.toBeNull();
    expect(await client.userTask.findUnique({ where: { id: otherUserTaskId } })).not.toBeNull();
  }, 20_000);
});
