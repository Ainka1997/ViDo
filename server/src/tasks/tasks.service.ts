import {
  ForbiddenException,
  GoneException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { EventsService } from '../events/events.service';
import { AuthenticatedUser } from '../auth/firebase-admin.service';

const TEAM_TASK_UNDO_WINDOW_MS = 60_000;

export interface CreateTaskDto {
  title: string;
  description?: string;
  deadline: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  milestoneId?: string;
  assignee: {
    userId: string;
    name: string;
    email: string;
  };
}

@Injectable()
export class TasksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly events: EventsService
  ) {}

  async getTeamTasks(teamId: string, user: AuthenticatedUser) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: { members: true },
    });

    if (!team) {
      throw new NotFoundException('Team workspace not found');
    }

    const isMember = team.leadId === user.uid || team.members.some((m) => m.userId === user.uid);
    if (!isMember) {
      throw new ForbiddenException('Access denied');
    }

    await this.purgeExpiredTasks(teamId);
    return this.prisma.teamTask.findMany({
      where: { teamId, deletedAt: null },
      include: {
        checkpoints: { orderBy: { timestamp: 'desc' } },
        milestone: true,
      },
      orderBy: { createdAt: 'desc' },
    });
  }

  async createTeamTask(teamId: string, dto: CreateTaskDto, user: AuthenticatedUser) {
    const team = await this.prisma.team.findUnique({
      where: { id: teamId },
      include: { members: true },
    });

    if (!team) {
      throw new NotFoundException('Team workspace not found');
    }

    if (team.leadId !== user.uid) {
      throw new ForbiddenException('Permission denied: Only the Team Lead can assign tasks');
    }

    const task = await this.prisma.teamTask.create({
      data: {
        teamId,
        title: dto.title.trim(),
        description: dto.description?.trim() || '',
        deadline: dto.deadline,
        priority: dto.priority,
        milestoneId: dto.milestoneId || null,
        assigneeId: dto.assignee.userId,
        assigneeName: dto.assignee.name,
        assigneeEmail: dto.assignee.email,
        leadId: team.leadId,
        status: 'active',
        progress: 0,
      },
      include: {
        checkpoints: true,
        milestone: true,
      },
    });

    this.events.broadcast({
      type: 'task.created',
      payload: task,
    });

    return task;
  }

  async updateTaskProgress(
    taskId: string,
    progress: number,
    checkpointNote: string | undefined,
    user: AuthenticatedUser
  ) {
    const task = await this.prisma.teamTask.findUnique({
      where: { id: taskId },
      include: { team: true },
    });

    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (task.deletedAt) {
      throw new NotFoundException('Task not found');
    }

    const isAssignee = task.assigneeId === user.uid;
    const isLead = task.leadId === user.uid || task.team.leadId === user.uid;

    if (!isAssignee && !isLead) {
      throw new ForbiddenException('Permission denied: Only the assigned member or Team Lead can update task progress');
    }

    const clampedProgress = Math.max(0, Math.min(100, Math.round(progress)));
    const isNowCompleted = clampedProgress === 100;

    const updated = await this.prisma.teamTask.update({
      where: { id: taskId },
      data: {
        progress: clampedProgress,
        status: isNowCompleted ? 'completed' : 'active',
        completedAt: isNowCompleted ? new Date() : null,
        ...(checkpointNote && checkpointNote.trim()
          ? {
              checkpoints: {
                create: {
                  authorId: user.uid,
                  authorName: user.name,
                  progress: clampedProgress,
                  note: checkpointNote.trim(),
                },
              },
            }
          : {}),
      },
      include: {
        checkpoints: { orderBy: { timestamp: 'desc' } },
        milestone: true,
      },
    });

    this.events.broadcast({
      type: 'task.updated',
      payload: updated,
    });

    return updated;
  }

  async getPendingTaskDeletions(
    teamId: string,
    user: AuthenticatedUser
  ) {
    const team = await this.prisma.team.findUnique({ where: { id: teamId } });
    if (!team) {
      throw new NotFoundException('Team workspace not found');
    }
    if (team.leadId !== user.uid) {
      throw new ForbiddenException('Permission denied: Only the Team Lead can restore tasks');
    }

    await this.purgeExpiredTasks(teamId);
    const cutoff = new Date(Date.now() - TEAM_TASK_UNDO_WINDOW_MS);
    const tasks = await this.prisma.teamTask.findMany({
      where: {
        teamId,
        deletedAt: { gt: cutoff },
        deletionToken: { not: null },
      },
      include: {
        checkpoints: { orderBy: { timestamp: 'desc' } },
        milestone: true,
      },
      orderBy: { deletedAt: 'desc' },
    });

    return tasks.map((task) => this.toPendingDeletion(task));
  }

  async deleteTeamTask(taskId: string, user: AuthenticatedUser) {
    const task = await this.prisma.teamTask.findUnique({
      where: { id: taskId },
      include: { team: true },
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (task.team.leadId !== user.uid) {
      throw new ForbiddenException('Permission denied: Only the Team Lead can delete tasks');
    }
    await this.purgeExpiredTasks(task.teamId);
    if (task.deletedAt && task.deletionToken) {
      if (Date.now() >= task.deletedAt.getTime() + TEAM_TASK_UNDO_WINDOW_MS) {
        throw new GoneException('The undo window has expired');
      }
      return this.toPendingDeletion(task);
    }

    const deletedAt = new Date();
    const deletionToken = randomUUID();
    await this.prisma.teamTask.updateMany({
      where: { id: taskId, deletedAt: null },
      data: { deletedAt, deletionToken },
    });
    const deletedTask = await this.prisma.teamTask.findUnique({
      where: { id: taskId },
      include: {
        team: true,
        checkpoints: { orderBy: { timestamp: 'desc' } },
        milestone: true,
      },
    });
    if (!deletedTask || !deletedTask.deletedAt || !deletedTask.deletionToken) {
      throw new NotFoundException('Task not found');
    }
    if (
      Date.now() >=
      deletedTask.deletedAt.getTime() + TEAM_TASK_UNDO_WINDOW_MS
    ) {
      throw new GoneException('The undo window has expired');
    }
    return this.toPendingDeletion(deletedTask);
  }

  async restoreTeamTask(
    taskId: string,
    deletionToken: string,
    user: AuthenticatedUser
  ) {
    const task = await this.prisma.teamTask.findUnique({
      where: { id: taskId },
      include: { team: true },
    });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    if (task.team.leadId !== user.uid) {
      throw new ForbiddenException('Permission denied: Only the Team Lead can restore tasks');
    }
    if (!task.deletedAt || task.deletionToken !== deletionToken) {
      throw new ForbiddenException('Invalid deletion token');
    }
    const cutoff = new Date(Date.now() - TEAM_TASK_UNDO_WINDOW_MS);
    if (task.deletedAt <= cutoff) {
      throw new GoneException('The undo window has expired');
    }

    const restored = await this.prisma.teamTask.updateMany({
      where: {
        id: taskId,
        deletionToken,
        deletedAt: { gt: cutoff },
      },
      data: { deletedAt: null, deletionToken: null },
    });
    if (restored.count !== 1) {
      throw new GoneException('Task is no longer available to restore');
    }
    const restoredTask = await this.prisma.teamTask.findUnique({
      where: { id: taskId },
      include: {
        checkpoints: { orderBy: { timestamp: 'desc' } },
        milestone: true,
      },
    });
    if (!restoredTask) {
      throw new NotFoundException('Task not found');
    }
    return restoredTask;
  }

  private async purgeExpiredTasks(teamId?: string): Promise<void> {
    await this.prisma.teamTask.deleteMany({
      where: {
        ...(teamId ? { teamId } : {}),
        deletedAt: {
          lte: new Date(Date.now() - TEAM_TASK_UNDO_WINDOW_MS),
        },
      },
    });
  }

  private toPendingDeletion<
    T extends { deletedAt: Date | null; deletionToken: string | null },
  >(task: T) {
    if (!task.deletedAt || !task.deletionToken) {
      throw new NotFoundException('Task is not pending deletion');
    }
    const deletedAt = task.deletedAt;
    return {
      task,
      deletedAt: deletedAt.toISOString(),
      undoExpiresAt: new Date(
        deletedAt.getTime() + TEAM_TASK_UNDO_WINDOW_MS
      ).toISOString(),
      deletionToken: task.deletionToken,
    };
  }
}
