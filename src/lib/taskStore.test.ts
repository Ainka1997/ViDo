import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { getAuthHeaders } from './apiHeaders';
import {
  deleteUserTask,
  fetchPendingDeletions,
  restoreUserTask,
  TaskStoreApiError,
  updateUserTask,
} from './taskStore';
import type { SampleTask } from '../data/sampleTasks';

vi.mock('./apiHeaders', () => ({
  getAuthHeaders: vi.fn(),
}));

const userId = 'authenticated-user';
const task: SampleTask = {
  id: 'task-1',
  title: 'Review project plan',
  dueDate: '2026-12-10',
  priority: 'medium',
  state: 'active',
  category: 'work',
  createdAt: '2026-12-01T10:00:00.000Z',
};

function makeResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(body),
  } as unknown as Response;
}

describe('taskStore personal task mutations', () => {
  let fetchMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    vi.mocked(getAuthHeaders).mockResolvedValue({
      Authorization: 'Bearer test-token',
      'Content-Type': 'application/json',
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it('updates a task through PATCH and returns the backend task', async () => {
    fetchMock.mockResolvedValue(makeResponse({ ...task, title: 'Updated title' }));

    const updated = await updateUserTask(
      task.id,
      { title: 'Updated title' },
      userId
    );

    expect(updated.title).toBe('Updated title');
    expect(fetchMock).toHaveBeenCalledWith('/api/user/tasks/task-1', {
      method: 'PATCH',
      headers: {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ title: 'Updated title' }),
    });
    expect(JSON.stringify(fetchMock.mock.calls[0][1].body)).not.toContain('userId');
  });

  it('returns server deletion metadata without sending a user ID', async () => {
    const deletion = {
      id: task.id,
      deletedAt: '2026-12-02T10:00:00.000Z',
      undoExpiresAt: '2026-12-02T10:01:00.000Z',
      deletionToken: 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4',
      alreadyPending: false,
    };
    fetchMock.mockResolvedValue(makeResponse(deletion));

    await expect(deleteUserTask(task.id, userId)).resolves.toEqual(deletion);
    expect(fetchMock).toHaveBeenCalledWith('/api/user/tasks/task-1', {
      method: 'DELETE',
      headers: {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
    });
  });

  it('surfaces deletion failures instead of treating 404 as success', async () => {
    fetchMock.mockResolvedValue(
      makeResponse({ code: 'TASK_NOT_FOUND', message: 'Task not found' }, 404)
    );

    await expect(deleteUserTask(task.id, userId)).rejects.toMatchObject({
      name: 'TaskStoreApiError',
      status: 404,
      code: 'TASK_NOT_FOUND',
      message: 'Task not found',
    });
  });

  it('loads pending deletion tokens from the authenticated deleted-task endpoint', async () => {
    const pending = {
      task,
      deletedAt: '2026-12-02T10:00:00.000Z',
      undoExpiresAt: '2026-12-02T10:01:00.000Z',
      deletionToken: 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4',
    };
    fetchMock.mockResolvedValue(makeResponse([pending]));

    await expect(fetchPendingDeletions(userId)).resolves.toEqual([pending]);
    expect(fetchMock).toHaveBeenCalledWith('/api/user/tasks/deleted', {
      headers: {
        Authorization: 'Bearer test-token',
        'Content-Type': 'application/json',
      },
    });
  });

  it('restores with only the backend deletion token and returns the restored task', async () => {
    fetchMock.mockResolvedValue(makeResponse(task));

    await expect(
      restoreUserTask(task.id, 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4', userId)
    ).resolves.toEqual(task);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/user/tasks/task-1/restore',
      {
        method: 'POST',
        headers: {
          Authorization: 'Bearer test-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          deletionToken: 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4',
        }),
      }
    );
  });

  it('preserves the backend expiry error code for the workspace to handle', async () => {
    fetchMock.mockResolvedValue(
      makeResponse(
        { code: 'UNDO_EXPIRED', message: 'The undo window has expired' },
        410
      )
    );

    await expect(
      restoreUserTask(task.id, 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4', userId)
    ).rejects.toBeInstanceOf(TaskStoreApiError);
    await expect(
      restoreUserTask(task.id, 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4', userId)
    ).rejects.toMatchObject({ status: 410, code: 'UNDO_EXPIRED' });
  });
});
