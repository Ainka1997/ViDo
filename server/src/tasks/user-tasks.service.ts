import { randomUUID } from 'node:crypto';
import {
  HttpException,
  Injectable,
  OnModuleInit,
} from '@nestjs/common';
import { Prisma, UserTask } from '@prisma/client';
import { AuthenticatedUser } from '../auth/firebase-admin.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  RestoreUserTaskDto,
  UpdateUserTaskDto,
} from './user-task.dto';

export interface CreateUserTaskDto {
  id?: string;
  title: string;
  description?: string;
  startDate?: string;
  dueDate: string;
  dueTime?: string;
  priority?: 'low' | 'medium' | 'high';
  category?: string;
  state?: 'active' | 'completed' | 'archived';
  completedAt?: string;
  checkpoints?: Array<{ id: string; timestamp: string; note: string }>;
}

const UNDO_WINDOW_MS = 10_000;
const CLEANUP_MAX_TASKS_PER_INVOCATION = 50;

function taskError(statusCode: number, code: string, message: string): never {
  throw new HttpException({ statusCode, code, message }, statusCode);
}

function isRecordNotFound(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2025'
  );
}

function parseCheckpoints(raw: string | null) {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatTask(task: UserTask) {
  return {
    id: task.id,
    title: task.title,
    description: task.description ?? undefined,
    startDate: task.startDate ?? undefined,
    dueDate: task.dueDate,
    dueTime: task.dueTime ?? undefined,
    priority: task.priority,
    category: task.category,
    state: task.state,
    completedAt: task.completedAt?.toISOString(),
    checkpoints: parseCheckpoints(task.checkpoints),
    createdAt: task.createdAt.toISOString(),
  };
}

@Injectable()
export class UserTasksService implements OnModuleInit {
  constructor(private readonly prisma: PrismaService) {}

  async onModuleInit() {
    await this.purgeExpiredTasks();
  }

  async getUserTasks(user: AuthenticatedUser) {
    await this.purgeExpiredTasks(user.uid);
    const tasks = await this.prisma.userTask.findMany({
      where: { userId: user.uid, deletedAt: null },
      orderBy: { createdAt: 'desc' },
    });
    return tasks.map(formatTask);
  }

  async getPendingDeletions(user: AuthenticatedUser) {
    await this.purgeExpiredTasks(user.uid);
    const cutoff = new Date(Date.now() - UNDO_WINDOW_MS);
    const tasks = await this.prisma.userTask.findMany({
      where: {
        userId: user.uid,
        deletedAt: { gt: cutoff },
        deletionToken: { not: null },
      },
      orderBy: { deletedAt: 'desc' },
    });

    return tasks.map((task) => ({
      task: formatTask(task),
      deletedAt: task.deletedAt!.toISOString(),
      undoExpiresAt: new Date(task.deletedAt!.getTime() + UNDO_WINDOW_MS).toISOString(),
      deletionToken: task.deletionToken!,
    }));
  }

  async createUserTask(dto: CreateUserTaskDto, user: AuthenticatedUser) {
    await this.purgeExpiredTasks(user.uid);
    const created = await this.prisma.userTask.create({
      data: {
        id: dto.id || undefined,
        userId: user.uid,
        title: dto.title,
        description: dto.description || null,
        startDate: dto.startDate || null,
        dueDate: dto.dueDate,
        dueTime: dto.dueTime || null,
        priority: dto.priority || 'medium',
        category: dto.category || 'personal',
        state: dto.state || 'active',
        completedAt: dto.completedAt ? new Date(dto.completedAt) : null,
        checkpoints: dto.checkpoints ? JSON.stringify(dto.checkpoints) : null,
      },
    });
    return formatTask(created);
  }

  async updateUserTask(id: string, dto: UpdateUserTaskDto, user: AuthenticatedUser) {
    await this.purgeExpiredTasks(user.uid);

    const editableFields: Array<keyof UpdateUserTaskDto> = [
      'title',
      'description',
      'startDate',
      'dueDate',
      'dueTime',
      'priority',
      'category',
    ];
    const lifecycleFields: Array<keyof UpdateUserTaskDto> = [
      'state',
      'completedAt',
      'checkpoints',
    ];
    const hasEditableFields = editableFields.some((field) => dto[field] !== undefined);
    const hasLifecycleFields = lifecycleFields.some((field) => dto[field] !== undefined);
    const isCheckpointsOnly =
      !hasEditableFields &&
      dto.checkpoints !== undefined &&
      dto.state === undefined &&
      dto.completedAt === undefined;

    if (
      (!hasEditableFields && !hasLifecycleFields) ||
      (hasEditableFields && hasLifecycleFields) ||
      (!isCheckpointsOnly &&
        hasLifecycleFields &&
        (dto.state === undefined ||
          (dto.state !== 'archived' && dto.checkpoints === undefined) ||
          (dto.state === 'completed' && dto.completedAt == null)))
    ) {
      taskError(400, 'VALIDATION_FAILED', 'Invalid task update payload');
    }

    const data: Prisma.UserTaskUpdateInput = {};
    if (isCheckpointsOnly) {
      data.checkpoints = JSON.stringify(dto.checkpoints);
    } else if (hasLifecycleFields) {
      data.state = dto.state!;
      if (dto.state === 'archived') {
        if (dto.completedAt !== undefined) {
          data.completedAt = dto.completedAt ? new Date(dto.completedAt) : null;
        }
        if (dto.checkpoints !== undefined) {
          data.checkpoints = JSON.stringify(dto.checkpoints);
        }
      } else {
        data.completedAt =
          dto.state === 'completed' && dto.completedAt
            ? new Date(dto.completedAt)
            : null;
        data.checkpoints = JSON.stringify(dto.checkpoints);
      }
    } else {
      if (dto.title !== undefined) data.title = dto.title.trim();
      if (dto.description !== undefined) data.description = dto.description || null;
      if (dto.startDate !== undefined) data.startDate = dto.startDate || null;
      if (dto.dueDate !== undefined) data.dueDate = dto.dueDate;
      if (dto.dueTime !== undefined) data.dueTime = dto.dueTime || null;
      if (dto.priority !== undefined) data.priority = dto.priority;
      if (dto.category !== undefined) data.category = dto.category;
    }

    try {
      const updated = await this.prisma.userTask.update({
        where: { id, userId: user.uid, deletedAt: null },
        data,
      });
      return formatTask(updated);
    } catch (error) {
      if (isRecordNotFound(error)) {
        taskError(404, 'TASK_NOT_FOUND', 'Task not found');
      }
      throw error;
    }
  }

  async deleteUserTask(id: string, user: AuthenticatedUser) {
    await this.purgeExpiredTasks(user.uid, id);

    const existing = await this.prisma.userTask.findFirst({
      where: { id, userId: user.uid },
    });
    if (!existing) {
      taskError(404, 'TASK_NOT_FOUND', 'Task not found');
    }

    if (existing.deletedAt) {
      return this.confirmPendingDeletion(existing, user.uid);
    }

    const deletedAt = new Date();
    const deletionToken = randomUUID();
    try {
      const deleted = await this.prisma.userTask.update({
        where: { id, userId: user.uid, deletedAt: null },
        data: { deletedAt, deletionToken },
      });
      return this.formatDeletion(deleted, false);
    } catch (error) {
      if (!isRecordNotFound(error)) {
        throw error;
      }

      const current = await this.prisma.userTask.findFirst({
        where: { id, userId: user.uid },
      });
      if (!current) {
        taskError(404, 'TASK_NOT_FOUND', 'Task not found');
      }
      if (current.deletedAt) {
        return this.confirmPendingDeletion(current, user.uid);
      }
      taskError(409, 'TASK_STATE_CHANGED', 'Task changed during deletion');
    }
  }

  async restoreUserTask(id: string, dto: RestoreUserTaskDto, user: AuthenticatedUser) {
    await this.purgeExpiredTasks(user.uid, id);

    const existing = await this.prisma.userTask.findFirst({
      where: { id, userId: user.uid },
    });
    if (!existing) {
      taskError(404, 'TASK_NOT_FOUND', 'Task not found');
    }
    if (!existing.deletedAt) {
      taskError(409, 'NOT_PENDING_DELETION', 'Task is not pending deletion');
    }
    if (existing.deletionToken !== dto.deletionToken) {
      taskError(409, 'STALE_DELETION_TOKEN', 'Deletion token is no longer current');
    }

    // SQLite stores Prisma DateTime values as epoch milliseconds.
    const restored = await this.prisma.$queryRaw<UserTask[]>`
      UPDATE "UserTask"
      SET
        "deletedAt" = NULL,
        "deletionToken" = NULL,
        "updatedAt" = CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)
      WHERE
        "id" = ${id}
        AND "userId" = ${user.uid}
        AND "deletionToken" = ${dto.deletionToken}
        AND "deletedAt" IS NOT NULL
        AND "deletedAt" + ${UNDO_WINDOW_MS} >
          (julianday('now') - 2440587.5) * 86400000.0
      RETURNING *
    `;
    if (restored.length === 1) {
      return formatTask(restored[0]);
    }

    const [current] = await this.prisma.$queryRaw<Array<{ failure: string }>>`
      SELECT CASE
        WHEN "deletedAt" IS NULL THEN 'NOT_PENDING'
        WHEN "deletionToken" IS NULL OR "deletionToken" <> ${dto.deletionToken} THEN 'STALE'
        WHEN "deletedAt" + ${UNDO_WINDOW_MS} <=
          (julianday('now') - 2440587.5) * 86400000.0 THEN 'EXPIRED'
        ELSE 'CHANGED'
      END AS "failure"
      FROM "UserTask"
      WHERE "id" = ${id} AND "userId" = ${user.uid}
      LIMIT 1
    `;
    if (!current) {
      taskError(404, 'TASK_NOT_FOUND', 'Task not found');
    }
    if (current.failure === 'NOT_PENDING') {
      taskError(409, 'NOT_PENDING_DELETION', 'Task is not pending deletion');
    }
    if (current.failure === 'STALE') {
      taskError(409, 'STALE_DELETION_TOKEN', 'Deletion token is no longer current');
    }
    if (current.failure === 'EXPIRED') {
      await this.purgeExpiredTasks(user.uid);
      taskError(410, 'UNDO_EXPIRED', 'The undo window has expired');
    }
    taskError(409, 'TASK_STATE_CHANGED', 'Task changed during restore');
  }

  private formatDeletion(task: UserTask, alreadyPending: boolean) {
    return {
      id: task.id,
      deletedAt: task.deletedAt!.toISOString(),
      undoExpiresAt: new Date(task.deletedAt!.getTime() + UNDO_WINDOW_MS).toISOString(),
      deletionToken: task.deletionToken!,
      alreadyPending,
    };
  }

  private async confirmPendingDeletion(initialTask: UserTask, userId: string) {
    let task = initialTask;

    for (let attempt = 0; attempt < 3; attempt += 1) {
      if (!task.deletedAt || !task.deletionToken) {
        taskError(409, 'TASK_STATE_CHANGED', 'Task changed during deletion');
      }

      const [confirmed] = await this.prisma.$queryRaw<UserTask[]>`
        UPDATE "UserTask"
        SET "deletedAt" = "deletedAt"
        WHERE
          "id" = ${task.id}
          AND "userId" = ${userId}
          AND "deletedAt" = ${task.deletedAt}
          AND "deletionToken" = ${task.deletionToken}
          AND "updatedAt" = ${task.updatedAt}
          AND "deletedAt" + ${UNDO_WINDOW_MS} >
            (julianday('now') - 2440587.5) * 86400000.0
        RETURNING *
      `;
      if (confirmed) {
        return this.formatDeletion(confirmed, true);
      }

      const current = await this.prisma.userTask.findFirst({
        where: { id: task.id, userId },
      });
      if (!current) {
        taskError(404, 'TASK_NOT_FOUND', 'Task not found');
      }
      if (!current.deletedAt || !current.deletionToken) {
        taskError(409, 'TASK_STATE_CHANGED', 'Task changed during deletion');
      }

      const [expiry] = await this.prisma.$queryRaw<Array<{ status: string }>>`
        SELECT CASE
          WHEN "deletedAt" + ${UNDO_WINDOW_MS} <=
            (julianday('now') - 2440587.5) * 86400000.0 THEN 'EXPIRED'
          ELSE 'VALID'
        END AS "status"
        FROM "UserTask"
        WHERE
          "id" = ${current.id}
          AND "userId" = ${userId}
          AND "deletedAt" = ${current.deletedAt}
          AND "deletionToken" = ${current.deletionToken}
        LIMIT 1
      `;
      if (expiry?.status === 'EXPIRED') {
        await this.purgeExpiredTasks(userId);
        taskError(410, 'UNDO_EXPIRED', 'The undo window has expired');
      }

      task = current;
    }

    taskError(409, 'TASK_STATE_CHANGED', 'Task changed during deletion');
  }

  private async purgeExpiredTasks(userId?: string, excludedTaskId?: string) {
    const cutoff = new Date(Date.now() - UNDO_WINDOW_MS);

    const where: Prisma.UserTaskWhereInput = {
      deletedAt: { lte: cutoff },
      ...(userId !== undefined ? { userId } : {}),
      ...(excludedTaskId ? { id: { not: excludedTaskId } } : {}),
    };
    // Bound synchronous startup/request cleanup; later invocations continue the backlog.
    const expiredTasks = await this.prisma.userTask.findMany({
      where,
      select: { id: true, userId: true },
      orderBy: { deletedAt: 'asc' },
      take: CLEANUP_MAX_TASKS_PER_INVOCATION,
    });

    for (const task of expiredTasks) {
      await this.prisma.$transaction(async (transaction) => {
        const deletion = await transaction.userTask.deleteMany({
          where: {
            id: task.id,
            userId: task.userId,
            deletedAt: { lte: cutoff },
          },
        });
        if (deletion.count === 1) {
          await transaction.userCalendarEvent.updateMany({
            where: { userId: task.userId, linkedTaskId: task.id },
            data: { linkedTaskId: null },
          });
        }
      });
    }
  }
}
