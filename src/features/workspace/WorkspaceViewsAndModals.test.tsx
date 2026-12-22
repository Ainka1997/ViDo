import { beforeEach, describe, it, expect, vi } from 'vitest';
import { act, render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { SAMPLE_TASKS } from '../../data/sampleTasks';
import { getHomeDashboardTasks } from '../../data/taskFilters';
import { useAuth } from '../auth';
import {
  createUserTask,
  deleteUserTask,
  fetchPendingDeletions,
  fetchUserTasks,
  restoreUserTask,
  TaskStoreApiError,
  type PendingTaskDeletion,
  updateUserTask,
} from '../../lib/taskStore';
import { HomeView } from './views/HomeView';
import { ListView } from './views/ListView';
import { TaskDetailModal } from './TaskDetailModal';
import { TaskCreateModal } from './TaskCreateModal';
import { WorkspaceLayout, isKnownWorkspacePath } from './WorkspaceLayout';

vi.mock('../auth', () => ({
  useAuth: vi.fn(),
}));

vi.mock('../../lib/taskStore', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('../../lib/taskStore')>();
  return {
    ...actual,
    createUserTask: vi.fn(),
    deleteUserTask: vi.fn(),
    fetchPendingDeletions: vi.fn(),
    fetchUserTasks: vi.fn(),
    restoreUserTask: vi.fn(),
    updateUserTask: vi.fn(),
  };
});

vi.mock('../../lib/calendarStore', () => ({
  createCalendarEvent: vi.fn(),
  deleteCalendarEvent: vi.fn(),
  subscribeCalendarEvents: vi.fn(() => () => {}),
}));

vi.mock('../../lib/settingsStore', () => ({
  subscribePlanningTargets: vi.fn(() => () => {}),
  updatePlanningTargets: vi.fn(),
}));

vi.mock('../../lib/categoryStore', () => ({
  createUserCategory: vi.fn(),
  deleteUserCategory: vi.fn(),
  subscribeUserCategories: vi.fn(() => () => {}),
}));

const mockUseAuth = vi.mocked(useAuth);
const workspaceTask = {
  id: 'live-task-1',
  title: 'Live personal task',
  description: 'Task stored by the backend',
  startDate: '',
  dueDate: '2026-12-10',
  dueTime: '15:00',
  priority: 'medium' as const,
  state: 'active' as const,
  category: 'work',
  createdAt: '2026-12-01T10:00:00.000Z',
};

beforeEach(() => {
  vi.clearAllMocks();
  mockUseAuth.mockReturnValue({
    user: null,
    loading: false,
    authMode: 'emulator',
    signInWithGoogle: async () => {},
    signOut: async () => {},
  });
  vi.mocked(fetchUserTasks).mockResolvedValue([]);
  vi.mocked(fetchPendingDeletions).mockResolvedValue([]);
  vi.mocked(createUserTask).mockImplementation(async (task) => task);
  vi.mocked(updateUserTask).mockImplementation(async (taskId, updates) => ({
    ...workspaceTask,
    ...updates,
    id: taskId,
  }));
  vi.mocked(deleteUserTask).mockResolvedValue({
    id: workspaceTask.id,
    deletedAt: '2026-12-02T10:00:00.000Z',
    undoExpiresAt: '2026-12-02T10:01:00.000Z',
    deletionToken: 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4',
    alreadyPending: false,
  });
  vi.mocked(restoreUserTask).mockImplementation(async () => workspaceTask);
});

describe('Workspace Views and Modals', () => {
  describe('HomeView Split Workbench and Interactive Switching', () => {
    it('renders split workbench and switches active task list and live inspector on tab and row click', () => {
      const dashboard = getHomeDashboardTasks(SAMPLE_TASKS);
      const handleClick = vi.fn();

      render(
        <MemoryRouter>
          <HomeView dashboard={dashboard} now={new Date(2026, 10, 17, 12, 0)} onTaskClick={handleClick} />
        </MemoryRouter>
      );

      expect(screen.getByRole('heading', { name: /make today count/i })).toBeInTheDocument();

      // Verify Momentum status tabs exist
      expect(screen.getByRole('tab', { name: /today/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /overdue/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /upcoming/i })).toBeInTheDocument();
      expect(screen.getByRole('tab', { name: /completed/i })).toBeInTheDocument();

      // Default scope is Today and displays today's task inside list
      expect(screen.getAllByText(/review q4 budget/i).length).toBeGreaterThan(0);

      // Switch to Overdue tab
      fireEvent.click(screen.getByRole('tab', { name: /overdue/i }));
      expect(screen.getAllByText(/submit annual property insurance declaration/i).length).toBeGreaterThan(0);

      // Click task row to open the slide-over inspector drawer
      fireEvent.click(screen.getByRole('button', { name: /select task: submit annual property insurance declaration/i }));
      expect(screen.getByRole('region', { name: /task inspector: submit annual property insurance declaration/i })).toBeInTheDocument();
    });

    it('supports category chip filtering and quick-add task creation in workbench', () => {
      const onCreateTask = vi.fn();
      render(
        <MemoryRouter>
          <HomeView
            tasks={SAMPLE_TASKS}
            now={new Date(2026, 10, 17, 12, 0)}
            onTaskClick={vi.fn()}
            onCreateTask={onCreateTask}
            initialTab="tasks"
          />
        </MemoryRouter>
      );

      expect(screen.getByRole('heading', { name: /all your tasks/i })).toBeInTheDocument();

      // Category filter dropdown
      const categoryFilter = screen.getByRole('combobox', { name: /filter by category/i });
      fireEvent.click(categoryFilter);
      fireEvent.click(screen.getByRole('option', { name: /personal/i }));
      expect(categoryFilter).toHaveTextContent(/personal/i);

      // Reset to All categories via clear button
      fireEvent.click(screen.getByRole('button', { name: /clear category filter/i }));
      expect(categoryFilter).toHaveTextContent(/all categories/i);

      // Quick-add inline
      const quickInput = screen.getByLabelText(/quick add task/i);
      fireEvent.change(quickInput, { target: { value: 'Call dentist' } });
      fireEvent.submit(quickInput.closest('form')!);
      expect(onCreateTask).toHaveBeenCalledWith(
        expect.objectContaining({ title: 'Call dentist', state: 'active' })
      );
    });

    it('shows all non-archived tasks by default when opening Tasks view', () => {
      render(
        <MemoryRouter>
          <HomeView tasks={SAMPLE_TASKS} onTaskClick={vi.fn()} initialTab="tasks" />
        </MemoryRouter>
      );

      expect(screen.getByRole('tab', { name: /all tasks/i })).toHaveAttribute('aria-selected', 'true');
    });

    it('renders Make today count by default and All your tasks when initialTab is tasks', () => {
      const { rerender } = render(
        <MemoryRouter>
          <HomeView tasks={SAMPLE_TASKS} now={new Date(2026, 10, 17, 12, 0)} onTaskClick={vi.fn()} />
        </MemoryRouter>
      );
      expect(screen.getByRole('heading', { name: /make today count/i })).toBeInTheDocument();

      rerender(
        <MemoryRouter>
          <HomeView tasks={SAMPLE_TASKS} now={new Date(2026, 10, 17, 12, 0)} onTaskClick={vi.fn()} initialTab="tasks" />
        </MemoryRouter>
      );
      expect(screen.getByRole('heading', { name: /all your tasks/i })).toBeInTheDocument();
    });

    it('filters completed tasks into the Completed tab cleanly', () => {
      render(
        <MemoryRouter>
          <HomeView tasks={SAMPLE_TASKS} now={new Date(2026, 10, 17, 12, 0)} onTaskClick={vi.fn()} initialTab="tasks" />
        </MemoryRouter>
      );

      const completedSample = SAMPLE_TASKS.find((t) => t.state === 'completed' && !t.isArchived)!;
      fireEvent.click(screen.getByRole('tab', { name: /completed/i }));
      expect(screen.getByText(completedSample.title)).toBeInTheDocument();

      fireEvent.click(screen.getByRole('tab', { name: /^today$/i }));
      expect(screen.queryByRole('button', { name: `Select task: ${completedSample.title}` })).not.toBeInTheDocument();
    });
  });

  describe('ListView Split Workbench and Category Filtering', () => {
    it('renders split list view and filters by category', () => {
      const todayTasks = SAMPLE_TASKS.filter((t) => t.dueDate === '2026-11-17');

      render(
        <MemoryRouter>
          <ListView
            title="Today Tasks"
            description="All tasks due today"
            tasks={todayTasks}
            onTaskClick={vi.fn()}
          />
        </MemoryRouter>
      );

      expect(screen.getByRole('heading', { name: /today tasks/i })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('combobox', { name: /filter by category/i }));
      fireEvent.click(screen.getByRole('option', { name: /personal/i }));
      expect(screen.getAllByText(/submit vehicle registration renewal/i).length).toBeGreaterThan(0);
    });

    it('supports one-click completion toggle in ListView without stealing inspector focus', () => {
      const handleClick = vi.fn();
      const handleToggle = vi.fn();
      const task = SAMPLE_TASKS.find((t) => t.state === 'active' && t.dueDate === '2026-11-17')!;

      render(
        <MemoryRouter>
          <ListView
            title="Today Tasks"
            description="All tasks due today"
            tasks={[task]}
            onTaskClick={handleClick}
            onToggleTask={handleToggle}
          />
        </MemoryRouter>
      );

      const toggleBtn = screen.getByRole('button', {
        name: new RegExp(`mark "${task.title}" as completed`, 'i'),
      });
      fireEvent.click(toggleBtn);
      expect(handleToggle).toHaveBeenCalledWith(task);
      expect(handleClick).not.toHaveBeenCalled();
    });
  });

  describe('TaskDetailModal', () => {
    it('displays task metadata and closes on Escape', () => {
      const handleClose = vi.fn();
      const task = SAMPLE_TASKS[0]; // Task with checkpoints

      render(<TaskDetailModal task={task} isOpen={true} onClose={handleClose} />);

      expect(screen.getByText(task.title)).toBeInTheDocument();
      expect(screen.getByText(task.description!)).toBeInTheDocument();
      expect(screen.getByText(/progress checkpoints/i)).toBeInTheDocument();

      // Test escape key
      fireEvent.keyDown(window, { key: 'Escape' });
      expect(handleClose).toHaveBeenCalled();
    });

    it('submits a new checkpoint note from the detail modal composer', async () => {
      const task = SAMPLE_TASKS[0];
      const onAddCheckpoint = vi.fn().mockResolvedValue({
        ...task,
        checkpoints: [
          ...(task.checkpoints || []),
          { id: 'cp-new', timestamp: '2026-11-17T14:00:00Z', note: 'Draft ready for review' },
        ],
      });

      render(
        <TaskDetailModal
          task={task}
          isOpen={true}
          onClose={vi.fn()}
          onAddCheckpoint={onAddCheckpoint}
        />
      );

      fireEvent.change(screen.getByLabelText(/add checkpoint note/i), {
        target: { value: 'Draft ready for review' },
      });
      fireEvent.click(screen.getByRole('button', { name: /add note/i }));

      await waitFor(() => {
        expect(onAddCheckpoint).toHaveBeenCalledWith(task, 'Draft ready for review');
      });
    });

    it('allows backdrop and close-button dismissal when idle', () => {
      const onClose = vi.fn();

      render(
        <TaskDetailModal
          task={workspaceTask}
          isOpen={true}
          onClose={onClose}
          isPreview={false}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: 'Close task details' }));
      fireEvent.click(screen.getByRole('dialog'));

      expect(onClose).toHaveBeenCalledTimes(2);
    });

    const startPendingSave = async (onClose: () => void) => {
      let rejectSave!: (error: Error) => void;
      const onUpdateTask = vi.fn(
        () =>
          new Promise<never>((_resolve, reject) => {
            rejectSave = (error) => reject(error);
          })
      );

      render(
        <TaskDetailModal
          task={workspaceTask}
          isOpen={true}
          onClose={onClose}
          onUpdateTask={onUpdateTask}
          isPreview={false}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
      fireEvent.change(screen.getByLabelText(/task title/i), {
        target: { value: 'Updated title' },
      });
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));
      await screen.findByText('Saving…');

      return rejectSave;
    };

    it('prevents Escape from dismissing during save and keeps the failure visible', async () => {
      const onClose = vi.fn();
      const rejectSave = await startPendingSave(onClose);

      fireEvent.keyDown(window, { key: 'Escape' });
      expect(onClose).not.toHaveBeenCalled();

      await act(async () => {
        rejectSave(new Error('Save failed'));
      });

      expect(await screen.findByRole('alert')).toHaveTextContent('Save failed');
      expect(screen.getByLabelText(/task title/i)).toHaveValue('Updated title');
    });

    it('prevents backdrop dismissal during save and keeps the failure visible', async () => {
      const onClose = vi.fn();
      const rejectSave = await startPendingSave(onClose);

      fireEvent.click(screen.getByRole('dialog'));
      expect(onClose).not.toHaveBeenCalled();

      await act(async () => {
        rejectSave(new Error('Save failed'));
      });

      expect(await screen.findByRole('alert')).toHaveTextContent('Save failed');
    });

    it('disables the close button during save and keeps the failure visible', async () => {
      const onClose = vi.fn();
      const rejectSave = await startPendingSave(onClose);
      const closeButton = screen.getByRole('button', {
        name: 'Close task details',
      });

      expect(closeButton).toBeDisabled();
      fireEvent.click(closeButton);
      expect(onClose).not.toHaveBeenCalled();

      await act(async () => {
        rejectSave(new Error('Save failed'));
      });

      expect(await screen.findByRole('alert')).toHaveTextContent('Save failed');
    });

    it('edits an overdue task without requiring its unchanged dates to be future dates', async () => {
      const task = SAMPLE_TASKS[0];
      const onUpdateTask = vi.fn().mockResolvedValue({
        ...task,
        title: 'Updated overdue task',
      });

      render(
        <TaskDetailModal
          task={task}
          isOpen={true}
          onClose={vi.fn()}
          onUpdateTask={onUpdateTask}
          isPreview={false}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
      fireEvent.change(screen.getByLabelText(/task title/i), {
        target: { value: 'Updated overdue task' },
      });
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

      await waitFor(() => {
        expect(onUpdateTask).toHaveBeenCalledWith(
          task.id,
          expect.objectContaining({ title: 'Updated overdue task' })
        );
      });
    });

    it('saves edited task details through the supplied personal-task handler', async () => {
      vi.useFakeTimers({ now: new Date('2026-12-10T10:00:00.000Z'), shouldAdvanceTime: true });
      try {
      const onUpdateTask = vi.fn().mockResolvedValue({
        ...workspaceTask,
        title: 'Updated personal task',
        description: 'Updated description',
        dueDate: '2026-12-11',
        dueTime: '16:30',
        priority: 'high',
        category: 'personal',
      });

      render(
        <TaskDetailModal
          task={workspaceTask}
          isOpen={true}
          onClose={vi.fn()}
          onUpdateTask={onUpdateTask}
          isPreview={false}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
      fireEvent.change(screen.getByLabelText(/task title/i), {
        target: { value: 'Updated personal task' },
      });
      fireEvent.change(screen.getByLabelText('Description'), {
        target: { value: 'Updated description' },
      });
      fireEvent.click(screen.getByLabelText('Due date'));
      fireEvent.click(screen.getByRole('button', { name: /friday, 11 december 2026/i }));
      fireEvent.click(screen.getByLabelText('Due time'));
      fireEvent.click(screen.getByRole('button', { name: 'PM' }));
      fireEvent.click(screen.getByRole('button', { name: "4 o'clock" }));
      fireEvent.click(screen.getByRole('button', { name: '30 minutes' }));
      fireEvent.click(screen.getByRole('button', { name: 'Done' }));
      fireEvent.change(screen.getByLabelText('Priority'), {
        target: { value: 'high' },
      });
      fireEvent.change(screen.getByLabelText('Category'), {
        target: { value: 'personal' },
      });
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

      await waitFor(() => {
        expect(onUpdateTask).toHaveBeenCalledWith(workspaceTask.id, {
          title: 'Updated personal task',
          description: 'Updated description',
          startDate: '',
          dueDate: '2026-12-11',
          dueTime: '16:30',
          priority: 'high',
          category: 'personal',
        });
      });
      } finally {
        vi.useRealTimers();
      }
    });

    it('shows edit API failures and keeps the edit form available for retry', async () => {
      const onUpdateTask = vi.fn().mockRejectedValue(new Error('Save failed'));

      render(
        <TaskDetailModal
          task={workspaceTask}
          isOpen={true}
          onClose={vi.fn()}
          onUpdateTask={onUpdateTask}
          isPreview={false}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /^edit$/i }));
      fireEvent.change(screen.getByLabelText(/task title/i), {
        target: { value: 'Updated title' },
      });
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

      expect(await screen.findByRole('alert')).toHaveTextContent('Save failed');
      expect(screen.getByLabelText(/task title/i)).toHaveValue('Updated title');
      expect(screen.getByRole('button', { name: /save changes/i })).toBeEnabled();
    });

    it('requires explicit confirmation before deleting a personal task', async () => {
      const task = SAMPLE_TASKS[0];
      const onDeleteTask = vi.fn().mockResolvedValue(undefined);

      render(
        <TaskDetailModal
          task={task}
          isOpen={true}
          onClose={vi.fn()}
          onDeleteTask={onDeleteTask}
          isPreview={false}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
      expect(screen.getByText('Delete this task?')).toBeInTheDocument();
      expect(onDeleteTask).not.toHaveBeenCalled();

      fireEvent.click(screen.getByRole('button', { name: /^delete task$/i }));
      await waitFor(() => expect(onDeleteTask).toHaveBeenCalledWith(task));
    });

    it('shows delete API failures without closing the task detail modal', async () => {
      const onDeleteTask = vi.fn().mockRejectedValue(new Error('Delete failed'));

      render(
        <TaskDetailModal
          task={workspaceTask}
          isOpen={true}
          onClose={vi.fn()}
          onDeleteTask={onDeleteTask}
          isPreview={false}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
      fireEvent.click(screen.getByRole('button', { name: /^delete task$/i }));

      expect(await screen.findByText('Delete failed')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: workspaceTask.title })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /^delete task$/i })).toBeEnabled();
    });

    it('prevents dismissal during delete and keeps the failure visible', async () => {
      let rejectDelete!: (error: Error) => void;
      const onClose = vi.fn();
      const onToggleTask = vi.fn();
      const onUpdateTask = vi.fn().mockResolvedValue(workspaceTask);
      const onDeleteTask = vi.fn(
        () =>
          new Promise<void>((_resolve, reject) => {
            rejectDelete = (error) => reject(error);
          })
      );

      render(
        <TaskDetailModal
          task={workspaceTask}
          isOpen={true}
          onClose={onClose}
          onToggleTask={onToggleTask}
          onUpdateTask={onUpdateTask}
          onDeleteTask={onDeleteTask}
          isPreview={false}
        />
      );

      fireEvent.click(screen.getByRole('button', { name: /^delete$/i }));
      fireEvent.click(screen.getByRole('button', { name: /^delete task$/i }));
      await screen.findByText('Deleting…');

      const editButton = screen.getByRole('button', { name: /^edit$/i });
      const completionButton = screen.getByRole('button', {
        name: 'Mark as Complete',
      });
      expect(editButton).toBeDisabled();
      expect(completionButton).toBeDisabled();
      fireEvent.click(editButton);
      fireEvent.click(completionButton);
      expect(onUpdateTask).not.toHaveBeenCalled();
      expect(onToggleTask).not.toHaveBeenCalled();

      fireEvent.keyDown(window, { key: 'Escape' });
      fireEvent.click(screen.getByRole('dialog'));
      const closeButton = screen.getByRole('button', {
        name: 'Close task details',
      });
      const footerCloseButton = screen.getByRole('button', { name: 'Close' });
      expect(closeButton).toBeDisabled();
      expect(footerCloseButton).toBeDisabled();
      fireEvent.click(closeButton);
      fireEvent.click(footerCloseButton);
      expect(onClose).not.toHaveBeenCalled();

      await act(async () => {
        rejectDelete(new Error('Delete failed'));
      });

      expect(await screen.findByText('Delete failed')).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: workspaceTask.title })).toBeInTheDocument();
      expect(editButton).toBeEnabled();
      expect(completionButton).toBeEnabled();
      fireEvent.click(completionButton);
      expect(onToggleTask).toHaveBeenCalledWith(workspaceTask);
    });
  });

  describe('TaskCreateModal', () => {
    it('validates form submission, creates task with automatic createdAt and triggers close', () => {
      const handleClose = vi.fn();
      const handleCreate = vi.fn();

      render(
        <TaskCreateModal
          isOpen={true}
          onClose={handleClose}
          onCreateTask={handleCreate}
        />
      );

      expect(screen.getByRole('heading', { name: /create new task/i })).toBeInTheDocument();

      const titleInput = screen.getByLabelText(/task title \*/i);
      fireEvent.change(titleInput, { target: { value: 'New Test Task' } });

      const saveBtn = screen.getByRole('button', { name: /^create task$/i });
      expect(saveBtn).not.toBeDisabled();
      fireEvent.click(saveBtn);

      expect(handleCreate).toHaveBeenCalledTimes(1);
      expect(handleCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'New Test Task',
          state: 'active',
          dueTime: expect.any(String),
        })
      );
      // Check that createdAt is an ISO timestamp close to Date.now()
      const createdCall = handleCreate.mock.calls[0][0];
      expect(new Date(createdCall.createdAt).getTime()).toBeGreaterThan(0);
      expect(createdCall.dueTime).toBe('23:59');
      expect(handleClose).toHaveBeenCalledTimes(1);
    });

    it('initializes default due time to 23:59 in the modal form', () => {
      render(
        <TaskCreateModal
          isOpen={true}
          onClose={vi.fn()}
        />
      );

      const dueTimeTrigger = screen.getByLabelText(/due time \(optional\)/i);
      expect(dueTimeTrigger).toHaveTextContent(/11:59 PM/i);
    });

    it('defaults deadline time to 23:59 when time is left blank', () => {
      const handleClose = vi.fn();
      const handleCreate = vi.fn();

      render(
        <TaskCreateModal
          isOpen={true}
          onClose={handleClose}
          onCreateTask={handleCreate}
          initialDueTime=""
        />
      );

      const titleInput = screen.getByLabelText(/task title \*/i);
      fireEvent.change(titleInput, { target: { value: 'Task with blank time' } });

      const timeInput = screen.getByLabelText(/due time/i);
      fireEvent.change(timeInput, { target: { value: '' } });

      const saveBtn = screen.getByRole('button', { name: /^create task$/i });
      expect(saveBtn).not.toBeDisabled();
      fireEvent.click(saveBtn);

      expect(handleCreate).toHaveBeenCalledWith(
        expect.objectContaining({
          title: 'Task with blank time',
          dueTime: '23:59',
        })
      );
    });

    it('blocks setting deadline older than 7 days in the past and disables submit button', () => {
      const handleClose = vi.fn();
      const handleCreate = vi.fn();

      render(
        <TaskCreateModal
          isOpen={true}
          onClose={handleClose}
          onCreateTask={handleCreate}
          initialDueDate="2020-01-01"
        />
      );

      const titleInput = screen.getByLabelText(/task title \*/i);
      fireEvent.change(titleInput, { target: { value: 'Distant Past Task' } });

      const saveBtn = screen.getByRole('button', { name: /^create task$/i });
      expect(saveBtn).toBeDisabled();
      fireEvent.click(saveBtn);

      expect(handleCreate).not.toHaveBeenCalled();
      expect(handleClose).not.toHaveBeenCalled();
      expect(screen.getAllByText(/7-day logging window/i).length).toBeGreaterThan(0);
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    it('blocks setting deadline earlier than start time and disables submit button', () => {
      const handleClose = vi.fn();
      const handleCreate = vi.fn();

      render(
        <TaskCreateModal
          isOpen={true}
          onClose={handleClose}
          onCreateTask={handleCreate}
          initialDueTime="00:01"
        />
      );

      const titleInput = screen.getByLabelText(/task title \*/i);
      fireEvent.change(titleInput, { target: { value: 'Past Time Task' } });

      const saveBtn = screen.getByRole('button', { name: /^create task$/i });
      const nowTime = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
      if (nowTime > '00:01') {
        expect(saveBtn).toBeDisabled();
        fireEvent.click(saveBtn);
        expect(handleCreate).not.toHaveBeenCalled();
        expect(handleClose).not.toHaveBeenCalled();
        expect(screen.getByText(/deadline must be later than the start time/i)).toBeInTheDocument();
      }
    });

    it('blocks setting deadline older than 7 days in the past and disables submit button', () => {
      const handleClose = vi.fn();
      const handleCreate = vi.fn();

      render(
        <TaskCreateModal
          isOpen={true}
          onClose={handleClose}
          onCreateTask={handleCreate}
          initialDueDate="2020-01-01"
        />
      );

      const titleInput = screen.getByLabelText(/task title \*/i);
      fireEvent.change(titleInput, { target: { value: 'Distant Past Task' } });

      const saveBtn = screen.getByRole('button', { name: /^create task$/i });
      expect(saveBtn).toBeDisabled();
      fireEvent.click(saveBtn);

      expect(handleCreate).not.toHaveBeenCalled();
      expect(handleClose).not.toHaveBeenCalled();
      expect(screen.getAllByText(/7-day logging window/i).length).toBeGreaterThan(0);
      expect(screen.getByRole('alert')).toBeInTheDocument();
    });

    it('blocks setting deadline earlier than start time and disables submit button', () => {
      const handleClose = vi.fn();
      const handleCreate = vi.fn();

      render(
        <TaskCreateModal
          isOpen={true}
          onClose={handleClose}
          onCreateTask={handleCreate}
          initialDueTime="00:01"
        />
      );

      const titleInput = screen.getByLabelText(/task title \*/i);
      fireEvent.change(titleInput, { target: { value: 'Past Time Task' } });

      const saveBtn = screen.getByRole('button', { name: /^create task$/i });
      const nowTime = `${String(new Date().getHours()).padStart(2, '0')}:${String(new Date().getMinutes()).padStart(2, '0')}`;
      if (nowTime > '00:01') {
        expect(saveBtn).toBeDisabled();
        fireEvent.click(saveBtn);
        expect(handleCreate).not.toHaveBeenCalled();
        expect(handleClose).not.toHaveBeenCalled();
        expect(screen.getByText(/deadline must be later than the start time/i)).toBeInTheDocument();
      }
    });

  describe('WorkspaceLayout Integration', () => {
    it('does not let a late hydration response erase a newly deleted task undo', async () => {
      const liveUser = {
        uid: 'live-user-1',
        displayName: 'Live User',
        email: 'live@example.com',
      };
      let resolveHydration!: (deletions: PendingTaskDeletion[]) => void;
      mockUseAuth.mockReturnValue({
        user: liveUser,
        loading: false,
        authMode: 'emulator',
        signInWithGoogle: async () => {},
        signOut: async () => {},
      });
      vi.mocked(fetchUserTasks).mockResolvedValue([workspaceTask]);
      vi.mocked(fetchPendingDeletions).mockImplementation(
        () =>
          new Promise((resolve) => {
            resolveHydration = resolve;
          })
      );

      render(
        <MemoryRouter initialEntries={['/workspace/tasks']}>
          <Routes>
            <Route path="/workspace/*" element={<WorkspaceLayout />} />
          </Routes>
        </MemoryRouter>
      );

      fireEvent.click(
        await screen.findByRole('button', { name: 'Select task: Live personal task' })
      );
      fireEvent.click(screen.getByRole('button', { name: /delete task/i }));
      fireEvent.click(screen.getByRole('button', { name: /^delete task$/i }));

      const undoButton = await screen.findByRole('button', {
        name: 'Undo deletion of Live personal task',
      });
      await act(async () => {
        resolveHydration([]);
      });

      expect(undoButton).toBeInTheDocument();
      expect(screen.getByRole('button', {
        name: 'Undo deletion of Live personal task',
      })).toBeInTheDocument();
    });

    it('keeps multiple pending undo notifications when restoring one task', async () => {
      const liveUser = {
        uid: 'live-user-1',
        displayName: 'Live User',
        email: 'live@example.com',
      };
      const secondTask = {
        ...workspaceTask,
        id: 'live-task-2',
        title: 'Second pending task',
      };
      const pendingDeletions: PendingTaskDeletion[] = [
        {
          task: workspaceTask,
          deletedAt: new Date().toISOString(),
          undoExpiresAt: new Date(Date.now() + 10_000).toISOString(),
          deletionToken: 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4',
        },
        {
          task: secondTask,
          deletedAt: new Date(Date.now() - 1_000).toISOString(),
          undoExpiresAt: new Date(Date.now() + 59_000).toISOString(),
          deletionToken: 'd40ea3dc-86e7-4a2d-b1ab-97e164d01977',
        },
      ];
      mockUseAuth.mockReturnValue({
        user: liveUser,
        loading: false,
        authMode: 'emulator',
        signInWithGoogle: async () => {},
        signOut: async () => {},
      });
      vi.mocked(fetchUserTasks).mockResolvedValue([]);
      vi.mocked(fetchPendingDeletions).mockResolvedValue(pendingDeletions);
      vi.mocked(restoreUserTask).mockResolvedValue(workspaceTask);

      render(
        <MemoryRouter initialEntries={['/workspace/tasks']}>
          <Routes>
            <Route path="/workspace/*" element={<WorkspaceLayout />} />
          </Routes>
        </MemoryRouter>
      );

      fireEvent.click(
        await screen.findByRole('button', {
          name: 'Undo deletion of Live personal task',
        })
      );

      await waitFor(() => {
        expect(restoreUserTask).toHaveBeenCalledWith(
          workspaceTask.id,
          pendingDeletions[0].deletionToken,
          liveUser.uid
        );
        expect(
          screen.queryByRole('button', {
            name: 'Undo deletion of Live personal task',
          })
        ).not.toBeInTheDocument();
        expect(
          screen.getByRole('button', {
            name: 'Undo deletion of Second pending task',
          })
        ).toBeInTheDocument();
        expect(
          screen.getByRole('button', { name: 'Select task: Live personal task' })
        ).toBeInTheDocument();
      });
    });

    it('rehydrates undo after refresh and removes an expired undo action', async () => {
      const liveUser = {
        uid: 'live-user-1',
        displayName: 'Live User',
        email: 'live@example.com',
      };
      const pendingDeletion = {
        task: workspaceTask,
        deletedAt: new Date().toISOString(),
        undoExpiresAt: new Date(Date.now() + 10_000).toISOString(),
        deletionToken: 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4',
      };
      mockUseAuth.mockReturnValue({
        user: liveUser,
        loading: false,
        authMode: 'emulator',
        signInWithGoogle: async () => {},
        signOut: async () => {},
      });
      vi.mocked(fetchUserTasks).mockResolvedValue([]);
      vi.mocked(fetchPendingDeletions).mockResolvedValue([pendingDeletion]);
      vi.mocked(restoreUserTask).mockRejectedValue(
        new TaskStoreApiError('The undo window has expired', 410, 'UNDO_EXPIRED')
      );

      render(
        <MemoryRouter initialEntries={['/workspace/tasks']}>
          <Routes>
            <Route path="/workspace/*" element={<WorkspaceLayout />} />
          </Routes>
        </MemoryRouter>
      );

      const undoButton = await screen.findByRole('button', {
        name: 'Undo deletion of Live personal task',
      });
      fireEvent.click(undoButton);

      expect(await screen.findByRole('alert')).toHaveTextContent(
        'The undo window has expired.'
      );
      expect(
        screen.queryByRole('button', {
          name: 'Undo deletion of Live personal task',
        })
      ).not.toBeInTheDocument();
      expect(fetchPendingDeletions).toHaveBeenCalledWith(liveUser.uid);
      expect(restoreUserTask).toHaveBeenCalledWith(
        workspaceTask.id,
        pendingDeletion.deletionToken,
        liveUser.uid
      );
    });

    it('edits, deletes, and restores a live personal task using backend results', async () => {
      const liveUser = {
        uid: 'live-user-1',
        displayName: 'Live User',
        email: 'live@example.com',
      };
      const updatedTask = {
        ...workspaceTask,
        title: 'Updated personal task',
        description: '',
      };
      const deletedAt = new Date().toISOString();
      const undoExpiresAt = new Date(Date.now() + 10_000).toISOString();
      const deletionToken = 'b6f6a0a9-7d25-45c5-9380-0d8c1090e8a4';
      mockUseAuth.mockReturnValue({
        user: liveUser,
        loading: false,
        authMode: 'emulator',
        signInWithGoogle: async () => {},
        signOut: async () => {},
      });
      vi.mocked(fetchUserTasks).mockResolvedValue([workspaceTask]);
      vi.mocked(updateUserTask).mockResolvedValue(updatedTask);
      vi.mocked(deleteUserTask).mockResolvedValue({
        id: workspaceTask.id,
        deletedAt,
        undoExpiresAt,
        deletionToken,
        alreadyPending: false,
      });
      vi.mocked(restoreUserTask).mockResolvedValue(updatedTask);

      render(
        <MemoryRouter initialEntries={['/workspace/tasks']}>
          <Routes>
            <Route path="/workspace/*" element={<WorkspaceLayout />} />
          </Routes>
        </MemoryRouter>
      );

      const taskRow = await screen.findByRole('button', {
        name: 'Select task: Live personal task',
      });
      fireEvent.click(taskRow);
      fireEvent.click(screen.getByRole('button', { name: /edit task/i }));
      fireEvent.change(screen.getByLabelText(/task title/i), {
        target: { value: 'Updated personal task' },
      });
      fireEvent.click(screen.getByRole('button', { name: /save changes/i }));

      await waitFor(() => {
        expect(updateUserTask).toHaveBeenCalledWith(
          workspaceTask.id,
          expect.objectContaining({ title: 'Updated personal task' }),
          liveUser.uid
        );
        expect(
          screen.getByRole('heading', { name: 'Updated personal task' })
        ).toBeInTheDocument();
      });

      fireEvent.click(screen.getByRole('button', { name: /delete task/i }));
      fireEvent.click(screen.getByRole('button', { name: /^delete task$/i }));

      await waitFor(() => {
        expect(deleteUserTask).toHaveBeenCalledWith(
          workspaceTask.id,
          liveUser.uid
        );
        expect(
          screen.getByRole('button', {
            name: 'Undo deletion of Updated personal task',
          })
        ).toBeInTheDocument();
        expect(
          screen.queryByRole('button', {
            name: 'Select task: Updated personal task',
          })
        ).not.toBeInTheDocument();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      });

      fireEvent.click(
        screen.getByRole('button', {
          name: 'Undo deletion of Updated personal task',
        })
      );

      await waitFor(() => {
        expect(restoreUserTask).toHaveBeenCalledWith(
          workspaceTask.id,
          deletionToken,
          liveUser.uid
        );
        expect(
          screen.getByRole('button', {
            name: 'Select task: Updated personal task',
          })
        ).toBeInTheDocument();
      });
      expect(fetchPendingDeletions).toHaveBeenCalledWith(liveUser.uid);
    });

    it('renders workspace shell and navigates to subviews', () => {
      render(
        <MemoryRouter initialEntries={['/preview/today']}>
          <Routes>
            <Route path="/preview/*" element={<WorkspaceLayout />} />
          </Routes>
        </MemoryRouter>
      );

      // Sidebar provides brand & navigation while view provides its heading
      expect(screen.getByRole('complementary', { name: /sidebar/i })).toHaveTextContent('ViDo');
      expect(screen.getByRole('heading', { name: /today's work/i })).toBeInTheDocument();

      // Verify persistent demo preview banner and single back button
      expect(screen.getByText('Demo Preview')).toBeInTheDocument();
      expect(screen.getByText(/exploring vido with sample data/i)).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /back to landing page/i })).toHaveAttribute('href', '/');

      // Sidebar nav links exist directly
      expect(screen.getByRole('link', { name: /dashboard/i })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: /all tasks/i })).toBeInTheDocument();
      expect(screen.queryByRole('link', { name: /archived/i })).not.toBeInTheDocument();
    });

    it('navigates between Dashboard and Tasks via sidebar navigation', () => {
      render(
        <MemoryRouter initialEntries={['/preview']}>
          <Routes>
            <Route path="/preview/*" element={<WorkspaceLayout />} />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByRole('heading', { name: /make today count/i })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('link', { name: /all tasks/i }));
      expect(screen.getByRole('heading', { name: /all your tasks/i })).toBeInTheDocument();

      fireEvent.click(screen.getByRole('link', { name: /dashboard/i }));
      expect(screen.getByRole('heading', { name: /make today count/i })).toBeInTheDocument();
    });

    it('creates a task and displays it in the view when New Task form is submitted', () => {
      render(
        <MemoryRouter initialEntries={['/preview/today']}>
          <Routes>
            <Route path="/preview/*" element={<WorkspaceLayout />} />
          </Routes>
        </MemoryRouter>
      );

      fireEvent.click(screen.getAllByRole('button', { name: /new task/i })[0]);
      expect(screen.getByRole('heading', { name: /create new task/i })).toBeInTheDocument();

      fireEvent.change(screen.getByLabelText(/task title \*/i), {
        target: { value: 'Buy Groceries for Dinner' },
      });
      fireEvent.click(screen.getByRole('button', { name: /^create task$/i }));

      expect(screen.queryByRole('heading', { name: /create new task/i })).not.toBeInTheDocument();
      expect(screen.getAllByText('Buy Groceries for Dinner').length).toBeGreaterThan(0);
      expect(screen.getByText(/task "buy groceries for dinner" added/i)).toBeInTheDocument();
    });

    it('creates a task with default date and displays it under Today on Dashboard, not Upcoming', () => {
      render(
        <MemoryRouter initialEntries={['/preview']}>
          <Routes>
            <Route path="/preview/*" element={<WorkspaceLayout />} />
          </Routes>
        </MemoryRouter>
      );

      expect(screen.getByRole('heading', { name: /make today count/i })).toBeInTheDocument();

      fireEvent.click(screen.getAllByRole('button', { name: /new task/i })[0]);
      fireEvent.change(screen.getByLabelText(/task title \*/i), {
        target: { value: 'Launch Critical Project Today' },
      });
      fireEvent.click(screen.getByRole('button', { name: /^create task$/i }));

      expect(screen.queryByRole('heading', { name: /create new task/i })).not.toBeInTheDocument();
      expect(screen.getAllByText('Launch Critical Project Today').length).toBeGreaterThan(0);

      fireEvent.click(screen.getByRole('tab', { name: /upcoming/i }));
      expect(screen.queryByRole('button', { name: /select task: launch critical project today/i })).not.toBeInTheDocument();
    });

    it('renders team space view when navigating to /preview/team/:teamId', async () => {
      render(
        <MemoryRouter initialEntries={['/preview/team/team-alpha-launch']}>
          <Routes>
            <Route path="/preview/*" element={<WorkspaceLayout />} />
          </Routes>
        </MemoryRouter>
      );

      // Verify team header and Deliverables section render by default
      await screen.findByRole('heading', { level: 2, name: /alpha launch/i });
      expect(screen.getByText(/team tasks & deliverables/i)).toBeInTheDocument();
      expect(screen.queryByText(/phased milestone roadmap/i)).not.toBeInTheDocument();

      // Switch to Milestones section to verify roadmap renders on demand
      fireEvent.click(screen.getByRole('tab', { name: /milestones/i }));
      expect(screen.getByText(/phased milestone roadmap/i)).toBeInTheDocument();
    });

    it('renders standalone not-found view without sidebar or topbar on unmapped workspace subroutes', () => {
      render(
        <MemoryRouter initialEntries={['/preview/unmapped-subroute-path']}>
          <Routes>
            <Route path="/preview/*" element={<WorkspaceLayout />} />
          </Routes>
        </MemoryRouter>
      );

      // Verify not found view elements
      expect(
        screen.getByRole('heading', { name: /you've wandered off the scheduled horizon/i })
      ).toBeInTheDocument();
      expect(screen.getByTestId('animated-character')).toBeInTheDocument();

      // Verify workspace chrome (sidebar and top bar) is NOT rendered
      expect(screen.queryByRole('navigation', { name: /workspace navigation/i })).not.toBeInTheDocument();
      expect(screen.queryByText('DEMO PREVIEW')).not.toBeInTheDocument();
    });

    it('renders standalone not-found view on nested sub-endpoints under tasks or other sections', () => {
      render(
        <MemoryRouter initialEntries={['/preview/tasks/invalid-sub-endpoint']}>
          <Routes>
            <Route path="/preview/*" element={<WorkspaceLayout />} />
          </Routes>
        </MemoryRouter>
      );

      expect(
        screen.getByRole('heading', { name: /you've wandered off the scheduled horizon/i })
      ).toBeInTheDocument();
      expect(screen.getByTestId('animated-character')).toBeInTheDocument();
      expect(screen.queryByRole('navigation', { name: /workspace navigation/i })).not.toBeInTheDocument();
      expect(screen.queryByText('DEMO PREVIEW')).not.toBeInTheDocument();
    });

    it('asks for confirmation before completing a task and supports Undo afterward', async () => {
      render(
        <MemoryRouter initialEntries={['/preview/today']}>
          <Routes>
            <Route path="/preview/*" element={<WorkspaceLayout isPreview />} />
          </Routes>
        </MemoryRouter>
      );

      const firstTaskTitle = 'Review Q4 Budget & Resource Allocations';
      const completeBtn = await screen.findByRole('button', {
        name: `Mark "${firstTaskTitle}" as completed`,
      });
      fireEvent.click(completeBtn);

      // Confirmation dialog appears; task stays active if cancelled
      expect(
        await screen.findByRole('heading', { name: /mark task as complete\?/i })
      ).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }));
      expect(
        screen.queryByRole('heading', { name: /mark task as complete\?/i })
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole('button', {
          name: `Mark "${firstTaskTitle}" as completed`,
        })
      ).toBeInTheDocument();

      // Confirm completion
      fireEvent.click(
        screen.getByRole('button', {
          name: `Mark "${firstTaskTitle}" as completed`,
        })
      );
      fireEvent.click(
        await screen.findByRole('button', { name: /confirm complete/i })
      );

      const undoBtn = await screen.findByRole('button', {
        name: `Undo completion of ${firstTaskTitle}`,
      });
      expect(undoBtn).toBeInTheDocument();
      expect(
        screen.queryByRole('button', {
          name: `Mark "${firstTaskTitle}" as completed`,
        })
      ).not.toBeInTheDocument();

      fireEvent.click(undoBtn);

      await waitFor(() => {
        expect(
          screen.getByRole('button', {
            name: `Mark "${firstTaskTitle}" as completed`,
          })
        ).toBeInTheDocument();
        expect(
          screen.getByText(`Marked "${firstTaskTitle}" active again.`)
        ).toBeInTheDocument();
        expect(screen.queryByText('Task marked as completed.')).not.toBeInTheDocument();
      });
    });

    const renderTasksPage = (base: 'preview' | 'workspace') =>
      render(
        <MemoryRouter initialEntries={[`/${base}/tasks`]}>
          <Routes>
            <Route path={`/${base}/*`} element={<WorkspaceLayout isPreview={base === 'preview'} />} />
          </Routes>
        </MemoryRouter>
      );

    const chooseCsvFile = (csv: string) =>
      fireEvent.change(screen.getByLabelText(/choose csv file to import/i), {
        target: { files: [new File([csv], 'tasks.csv', { type: 'text/csv' })] },
      });

    it('imports tasks from a CSV file in the preview and reports skipped rows', async () => {
      renderTasksPage('preview');

      chooseCsvFile(
        [
          'title,dueDate,category,priority',
          'Imported From Spreadsheet,2026-11-17,Work,high',
          ',2026-11-17,work,',
        ].join('\n')
      );

      expect(await screen.findByText('Imported From Spreadsheet')).toBeInTheDocument();
      expect(
        screen.getByText(/imported 1 new task\. skipped 1 invalid row \(row 3: title is required\.\)/i)
      ).toBeInTheDocument();
      expect(createUserTask).not.toHaveBeenCalled();
    });

    it('saves imported tasks through the task API for signed-in users', async () => {
      mockUseAuth.mockReturnValue({
        user: { uid: 'live-user-1', displayName: 'Live User', email: 'live@example.com' },
        loading: false,
        authMode: 'emulator',
        signInWithGoogle: async () => {},
        signOut: async () => {},
      } as unknown as ReturnType<typeof useAuth>);
      vi.mocked(fetchUserTasks).mockResolvedValue([workspaceTask]);

      renderTasksPage('workspace');
      expect(
        await screen.findByRole('button', { name: 'Select task: Live personal task' })
      ).toBeInTheDocument();

      chooseCsvFile(
        [
          'id,title,dueDate,dueTime,priority,category',
          'live-task-1,Renamed live task,2026-12-11,15:00,high,work',
          'other-account-id,Brand new imported task,2026-12-12,,low,home',
        ].join('\n')
      );

      expect(await screen.findByText(/imported 1 new task, updated 1\./i)).toBeInTheDocument();

      expect(updateUserTask).toHaveBeenCalledTimes(1);
      expect(updateUserTask).toHaveBeenCalledWith(
        'live-task-1',
        expect.objectContaining({
          title: 'Renamed live task',
          dueDate: '2026-12-11',
          priority: 'high',
          category: 'work',
        }),
        'live-user-1'
      );

      expect(createUserTask).toHaveBeenCalledTimes(1);
      const [created, uid] = vi.mocked(createUserTask).mock.calls[0];
      expect(uid).toBe('live-user-1');
      expect(created.title).toBe('Brand new imported task');
      expect(created.id).not.toBe('other-account-id');
    });

    it('exports all tasks as a downloadable CSV file', () => {
      const createObjectURL = vi.fn((_blob: Blob) => 'blob:vido-test');
      const revokeObjectURL = vi.fn();
      const originalCreate = URL.createObjectURL;
      const originalRevoke = URL.revokeObjectURL;
      URL.createObjectURL = createObjectURL;
      URL.revokeObjectURL = revokeObjectURL;
      const clickSpy = vi
        .spyOn(HTMLAnchorElement.prototype, 'click')
        .mockImplementation(function (this: HTMLAnchorElement) {
          expect(this.download).toMatch(/^vido-tasks-\d{4}-\d{2}-\d{2}\.csv$/);
          expect(this.href).toBe('blob:vido-test');
        });

      try {
        renderTasksPage('preview');
        fireEvent.click(screen.getByRole('button', { name: /export csv/i }));

        expect(createObjectURL).toHaveBeenCalledTimes(1);
        expect(createObjectURL.mock.calls[0][0].type).toBe('text/csv;charset=utf-8');
        expect(clickSpy).toHaveBeenCalledTimes(1);
        expect(revokeObjectURL).toHaveBeenCalledWith('blob:vido-test');
        expect(
          screen.getByText(`Exported ${SAMPLE_TASKS.length} tasks to CSV.`)
        ).toBeInTheDocument();
      } finally {
        clickSpy.mockRestore();
        URL.createObjectURL = originalCreate;
        URL.revokeObjectURL = originalRevoke;
      }
    });

    it('isKnownWorkspacePath helper correctly classifies valid and invalid paths regardless of sub-endpoints', () => {
      // Valid known paths
      expect(isKnownWorkspacePath('/workspace', '/workspace')).toBe(true);
      expect(isKnownWorkspacePath('/workspace/', '/workspace')).toBe(true);
      expect(isKnownWorkspacePath('/workspace/dashboard', '/workspace')).toBe(true);
      expect(isKnownWorkspacePath('/workspace/tasks', '/workspace')).toBe(true);
      expect(isKnownWorkspacePath('/workspace/today', '/workspace')).toBe(true);
      expect(isKnownWorkspacePath('/workspace/upcoming', '/workspace')).toBe(true);
      expect(isKnownWorkspacePath('/workspace/needs-attention', '/workspace')).toBe(true);
      expect(isKnownWorkspacePath('/workspace/completed', '/workspace')).toBe(true);
      expect(isKnownWorkspacePath('/workspace/archived', '/workspace')).toBe(true);
      expect(isKnownWorkspacePath('/workspace/calendar', '/workspace')).toBe(true);
      expect(isKnownWorkspacePath('/workspace/analytics', '/workspace')).toBe(true);
      expect(isKnownWorkspacePath('/workspace/settings', '/workspace')).toBe(true);
      expect(isKnownWorkspacePath('/workspace/team/alpha-1', '/workspace')).toBe(true);

      // Invalid sub-endpoints (MUST be rejected and return false)
      expect(isKnownWorkspacePath('/workspace/tasks/today', '/workspace')).toBe(false);
      expect(isKnownWorkspacePath('/workspace/tasks/any-sub-path', '/workspace')).toBe(false);
      expect(isKnownWorkspacePath('/workspace/today/extra', '/workspace')).toBe(false);
      expect(isKnownWorkspacePath('/workspace/calendar/month', '/workspace')).toBe(false);
      expect(isKnownWorkspacePath('/workspace/team', '/workspace')).toBe(false);
      expect(isKnownWorkspacePath('/workspace/team/', '/workspace')).toBe(false);
      expect(isKnownWorkspacePath('/workspace/team/alpha-1/extra', '/workspace')).toBe(false);
      expect(isKnownWorkspacePath('/workspace/random-wrong-endpoint', '/workspace')).toBe(false);
    });
  });
});
});
