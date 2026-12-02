import { getAuthHeaders } from './apiHeaders';
import type { SampleTask } from '../data/sampleTasks';

export interface TaskDeletionReceipt {
  id: string;
  deletedAt: string;
  undoExpiresAt: string;
  deletionToken: string;
  alreadyPending: boolean;
}

export interface PendingTaskDeletion {
  task: SampleTask;
  deletedAt: string;
  undoExpiresAt: string;
  deletionToken: string;
}

export class TaskStoreApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code?: string
  ) {
    super(message);
    this.name = 'TaskStoreApiError';
  }
}

// In-memory cache for offline/testing fallback
const memoryTaskCache = new Map<string, SampleTask[]>();

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isSampleTask(value: unknown): value is SampleTask {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.title === 'string' &&
    typeof value.dueDate === 'string' &&
    typeof value.category === 'string' &&
    typeof value.state === 'string' &&
    typeof value.createdAt === 'string'
  );
}

function isTaskDeletionReceipt(value: unknown): value is TaskDeletionReceipt {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.deletedAt === 'string' &&
    typeof value.undoExpiresAt === 'string' &&
    typeof value.deletionToken === 'string' &&
    typeof value.alreadyPending === 'boolean'
  );
}

function isPendingTaskDeletion(value: unknown): value is PendingTaskDeletion {
  return (
    isRecord(value) &&
    isSampleTask(value.task) &&
    typeof value.deletedAt === 'string' &&
    typeof value.undoExpiresAt === 'string' &&
    typeof value.deletionToken === 'string'
  );
}

async function throwResponseError(response: Response, action: string): Promise<never> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    payload = undefined;
  }

  const errorBody = isRecord(payload) ? payload : undefined;
  const message = errorBody?.message;
  const detail = Array.isArray(message)
    ? message.filter((part): part is string => typeof part === 'string').join(', ')
    : typeof message === 'string'
      ? message
      : '';
  throw new TaskStoreApiError(
    detail || `Failed to ${action} (${response.status})`,
    response.status,
    typeof errorBody?.code === 'string' ? errorBody.code : undefined
  );
}

async function readResponseJson(response: Response, action: string): Promise<unknown> {
  if (!response.ok) {
    return throwResponseError(response, action);
  }

  try {
    return await response.json();
  } catch {
    throw new TaskStoreApiError(
      `The server returned an invalid response while trying to ${action}`,
      response.status,
      'INVALID_RESPONSE'
    );
  }
}

export async function fetchUserTasks(uid?: string): Promise<SampleTask[]> {
  try {
    const headers = await getAuthHeaders(uid);
    const res = await fetch('/api/user/tasks', { headers });
    if (!res.ok) {
      throw new Error(`Failed to fetch tasks: ${res.statusText}`);
    }
    const data = await res.json();
    const tasks = Array.isArray(data) ? (data as SampleTask[]) : [];
    if (uid) memoryTaskCache.set(uid, tasks);
    return tasks;
  } catch (err) {
    if (uid && memoryTaskCache.has(uid)) {
      return memoryTaskCache.get(uid)!;
    }
    return [];
  }
}

export async function createUserTask(task: SampleTask, uid?: string): Promise<SampleTask> {
  try {
    const headers = await getAuthHeaders(uid);
    const res = await fetch('/api/user/tasks', {
      method: 'POST',
      headers,
      body: JSON.stringify(task),
    });
    if (!res.ok) {
      throw new Error(`Failed to create task: ${res.statusText}`);
    }
    const created = await res.json();
    if (uid) {
      const current = memoryTaskCache.get(uid) || [];
      memoryTaskCache.set(uid, [created, ...current]);
    }
    return created;
  } catch (err) {
    if (uid) {
      const current = memoryTaskCache.get(uid) || [];
      memoryTaskCache.set(uid, [task, ...current]);
    }
    return task;
  }
}

export async function updateUserTask(
  taskId: string,
  updates: Partial<SampleTask>,
  uid?: string
): Promise<SampleTask> {
  const headers = await getAuthHeaders(uid);
  const res = await fetch(`/api/user/tasks/${encodeURIComponent(taskId)}`, {
    method: 'PATCH',
    headers,
    body: JSON.stringify(updates),
  });
  const response = await readResponseJson(res, 'update the task');
  if (!isSampleTask(response)) {
    throw new TaskStoreApiError(
      'The server returned an invalid task while trying to update it',
      res.status,
      'INVALID_RESPONSE'
    );
  }
  if (uid && memoryTaskCache.has(uid)) {
    const current = memoryTaskCache.get(uid)!;
    memoryTaskCache.set(
      uid,
      current.map((task) => (task.id === taskId ? response : task))
    );
  }
  return response;
}

export async function deleteUserTask(
  taskId: string,
  uid?: string
): Promise<TaskDeletionReceipt> {
  const headers = await getAuthHeaders(uid);
  const res = await fetch(`/api/user/tasks/${encodeURIComponent(taskId)}`, {
    method: 'DELETE',
    headers,
  });
  const response = await readResponseJson(res, 'delete the task');
  if (!isTaskDeletionReceipt(response)) {
    throw new TaskStoreApiError(
      'The server returned invalid deletion details',
      res.status,
      'INVALID_RESPONSE'
    );
  }

  if (uid && memoryTaskCache.has(uid)) {
    const current = memoryTaskCache.get(uid)!;
    memoryTaskCache.set(uid, current.filter((task) => task.id !== taskId));
  }
  return response;
}

export async function fetchPendingDeletions(uid?: string): Promise<PendingTaskDeletion[]> {
  const headers = await getAuthHeaders(uid);
  const res = await fetch('/api/user/tasks/deleted', { headers });
  const response = await readResponseJson(res, 'load pending task deletions');
  if (!Array.isArray(response) || !response.every(isPendingTaskDeletion)) {
    throw new TaskStoreApiError(
      'The server returned invalid pending deletion details',
      res.status,
      'INVALID_RESPONSE'
    );
  }
  return response;
}

export async function restoreUserTask(
  taskId: string,
  deletionToken: string,
  uid?: string
): Promise<SampleTask> {
  const headers = await getAuthHeaders(uid);
  const res = await fetch(
    `/api/user/tasks/${encodeURIComponent(taskId)}/restore`,
    {
      method: 'POST',
      headers,
      body: JSON.stringify({ deletionToken }),
    }
  );
  const response = await readResponseJson(res, 'restore the task');
  if (!isSampleTask(response)) {
    throw new TaskStoreApiError(
      'The server returned an invalid task while trying to restore it',
      res.status,
      'INVALID_RESPONSE'
    );
  }

  if (uid && memoryTaskCache.has(uid)) {
    const current = memoryTaskCache.get(uid) || [];
    memoryTaskCache.set(
      uid,
      [response, ...current.filter((task) => task.id !== taskId)].sort(
        (left, right) =>
          new Date(right.createdAt).getTime() - new Date(left.createdAt).getTime()
      )
    );
  }
  return response;
}
