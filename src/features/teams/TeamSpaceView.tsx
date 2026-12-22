import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  CheckSquare,
  CheckCircle2,
  AlertCircle,
  Inbox,
  UserCheck,
  Flag,
  Trash2,
  MessageSquare,
  Clock,
  Settings,
} from 'lucide-react';
import { getTeamRepository } from './teamRepository';
import {
  Team,
  TeamMilestone,
  TeamTask,
  UserProfile,
  MilestoneStatus,
  PendingTeamTaskDeletion,
} from './types';
import { TeamHeader, MilestoneRoadmap } from './MilestoneRoadmap';
import { TeamTaskInspectorPane } from './TeamTaskInspectorPane';
import { TeamTaskCreateModal } from './TeamTaskCreateModal';
import { InviteMemberModal } from './InviteMemberModal';
import { Badge, Button, useFocusTrap } from '../../components/ui';

export interface TeamToastAction {
  label: string;
  ariaLabel: string;
  onClick: () => void;
}

export interface TeamSpaceViewProps {
  teamId: string;
  currentUser: UserProfile;
  basePath?: string;
  teams?: Team[];
  onSwitchTeam?: (teamId: string) => void;
  onTeamDeleted?: (teamId: string, teamName: string) => void;
  onNotify?: (
    message: string,
    tone?: 'success' | 'error',
    duration?: number,
    action?: TeamToastAction
  ) => void;
}

export const TeamSpaceView: React.FC<TeamSpaceViewProps> = ({
  teamId,
  currentUser,
  teams: teamsProp,
  onSwitchTeam,
  onTeamDeleted,
  onNotify,
}) => {
  const [team, setTeam] = useState<Team | null>(null);
  const [availableTeams, setAvailableTeams] = useState<Team[]>(teamsProp || []);
  const [milestones, setMilestones] = useState<TeamMilestone[]>([]);
  const [tasks, setTasks] = useState<TeamTask[]>([]);
  const [pendingDeletions, setPendingDeletions] = useState<
    PendingTeamTaskDeletion[]
  >([]);
  const [restoringTaskIds, setRestoringTaskIds] = useState<Set<string>>(
    new Set()
  );
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filters, Selection & Modal State
  const [activeSection, setActiveSection] = useState<'deliverables' | 'milestones' | 'settings'>('deliverables');
  const [filterMode, setFilterMode] = useState<'all' | 'assigned-to-me'>('all');
  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [isDeletingTeam, setIsDeletingTeam] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [taskToConfirmComplete, setTaskToConfirmComplete] = useState<TeamTask | null>(null);
  const [isConfirmingComplete, setIsConfirmingComplete] = useState(false);
  const [localToast, setLocalToast] = useState<{
    message: string;
    tone: 'success' | 'error';
    action?: TeamToastAction;
  } | null>(null);
  const localToastTimeoutRef = useRef<number | null>(null);

  const deletePanelRef = useFocusTrap<HTMLDivElement>({
    isOpen: isDeleteOpen,
    onEscape: () => {
      if (!isDeletingTeam) {
        setIsDeleteOpen(false);
        setDeleteError(null);
      }
    },
  });

  const completePanelRef = useFocusTrap<HTMLDivElement>({
    isOpen: Boolean(taskToConfirmComplete),
    onEscape: () => {
      if (!isConfirmingComplete) {
        setTaskToConfirmComplete(null);
      }
    },
  });

  const repo = getTeamRepository();

  const notify = (
    message: string,
    tone: 'success' | 'error' = 'success',
    duration = 3500,
    action?: TeamToastAction
  ) => {
    if (onNotify) {
      onNotify(message, tone, duration, action);
      return;
    }
    setLocalToast({ message, tone, action });
    if (localToastTimeoutRef.current !== null) {
      window.clearTimeout(localToastTimeoutRef.current);
    }
    localToastTimeoutRef.current = window.setTimeout(() => {
      setLocalToast(null);
      localToastTimeoutRef.current = null;
    }, duration);
  };

  useEffect(
    () => () => {
      if (localToastTimeoutRef.current !== null) {
        window.clearTimeout(localToastTimeoutRef.current);
      }
    },
    []
  );

  useEffect(() => {
    if (teamsProp) {
      setAvailableTeams(teamsProp);
    }
  }, [teamsProp]);

  const loadTeamData = async () => {
    try {
      setLoading(true);
      setError(null);

      const [loadedTeam, loadedMilestones, loadedTasks, loadedTeams] = await Promise.all([
        repo.getTeam(teamId),
        repo.getMilestones(teamId),
        repo.getTeamTasks(teamId),
        teamsProp ? Promise.resolve(teamsProp) : repo.getTeams(currentUser.id).catch(() => []),
      ]);

      if (!loadedTeam) {
        setError('Team workspace not found');
        return;
      }

      setTeam(loadedTeam);
      setMilestones(loadedMilestones);
      setTasks(loadedTasks);
      if (!teamsProp && Array.isArray(loadedTeams)) {
        setAvailableTeams(loadedTeams);
      }
      const loadedDeletions =
        loadedTeam.leadId === currentUser.id
          ? await repo.getPendingTeamTaskDeletions(teamId, currentUser.id)
          : [];
      setPendingDeletions(loadedDeletions);
    } catch (err: any) {
      setError(err?.message || 'Failed to load team workspace');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    setActiveSection('deliverables');
    setSelectedMilestoneId(null);
    setSelectedTaskId(null);
    setMobileInspectorOpen(false);
    void loadTeamData();
    const handleFocus = () => {
      void loadTeamData();
    };
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [teamId, currentUser.id]);

  useEffect(() => {
    if (pendingDeletions.length === 0) return;
    const nextExpiry = Math.min(
      ...pendingDeletions.map((deletion) =>
        Date.parse(deletion.undoExpiresAt)
      )
    );
    const timeout = window.setTimeout(() => {
      setPendingDeletions((current) =>
        current.filter(
          (deletion) => Date.parse(deletion.undoExpiresAt) > Date.now()
        )
      );
    }, Math.max(0, nextExpiry - Date.now()) + 10);
    return () => window.clearTimeout(timeout);
  }, [pendingDeletions]);

  useEffect(() => {
    if (!toastMessage) return;
    const timeout = window.setTimeout(() => setToastMessage(null), 3000);
    return () => window.clearTimeout(timeout);
  }, [toastMessage]);

  if (loading) {
    return (
      <div className="p-8 max-w-6xl mx-auto flex items-center justify-center min-h-[300px]">
        <div className="flex items-center gap-2.5 text-xs text-[var(--muted)]">
          <div className="w-4 h-4 rounded-full border-2 border-[var(--accent)] border-t-transparent animate-spin" />
          <span>Loading team workspace...</span>
        </div>
      </div>
    );
  }

  if (error || !team) {
    return (
      <div className="p-8 max-w-6xl mx-auto">
        <div className="p-6 rounded-2xl bg-[var(--red-soft)] border border-[var(--red)]/25 text-[var(--red)] text-sm flex items-center gap-3">
          <AlertCircle className="w-5 h-5 shrink-0" />
          <span>{error || 'Team workspace not found'}</span>
        </div>
      </div>
    );
  }

  const isLead = team.leadId === currentUser.id;

  // Milestone Actions
  const handleAddMilestone = async (title: string, targetDate: string) => {
    const created = await repo.createMilestone(teamId, title, targetDate, milestones.length);
    setMilestones((prev) => [...prev, created]);
  };

  const handleUpdateMilestoneStatus = async (milestoneId: string, status: MilestoneStatus) => {
    const updated = await repo.updateMilestoneStatus(milestoneId, status);
    setMilestones((prev) => prev.map((m) => (m.id === updated.id ? updated : m)));
  };

  // Task Actions
  const handleTaskCreated = (newTask: TeamTask) => {
    setTasks((prev) => [newTask, ...prev]);
    setSelectedTaskId(newTask.id);
    setMobileInspectorOpen(true);
  };

  const handleUpdateProgress = async (taskId: string, progress: number, note?: string) => {
    const updated = await repo.updateTeamTaskProgress(taskId, progress, note, currentUser);
    setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
    if (note?.trim()) {
      notify('Checkpoint note added.', 'success', 3000);
    }
  };

  const handleConfirmComplete = async () => {
    if (!taskToConfirmComplete) return;
    const target = taskToConfirmComplete;
    const previousProgress = target.progress;
    setIsConfirmingComplete(true);
    try {
      const updated = await repo.updateTeamTaskProgress(
        target.id,
        100,
        'Deliverable marked as completed.',
        currentUser
      );
      setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
      setTaskToConfirmComplete(null);
      notify(
        `Deliverable "${target.title}" marked as completed!`,
        'success',
        6000,
        {
          label: 'Undo',
          ariaLabel: `Undo completion of ${target.title}`,
          onClick: () => {
            void repo
              .updateTeamTaskProgress(target.id, previousProgress, undefined, currentUser)
              .then((reverted) => {
                setTasks((prev) => prev.map((t) => (t.id === reverted.id ? reverted : t)));
                notify(`Marked "${target.title}" active again.`, 'success', 3000);
              })
              .catch((err: unknown) => {
                notify(
                  err instanceof Error ? err.message : 'Unable to undo completion.',
                  'error'
                );
              });
          },
        }
      );
    } catch (err: unknown) {
      notify(
        err instanceof Error ? err.message : 'Unable to mark deliverable as complete.',
        'error'
      );
    } finally {
      setIsConfirmingComplete(false);
    }
  };

  const handleDeleteTeam = async () => {
    setIsDeletingTeam(true);
    setDeleteError(null);
    try {
      await repo.deleteTeam(team.id);
      setIsDeleteOpen(false);
      onTeamDeleted?.(team.id, team.name);
    } catch (err: any) {
      setDeleteError(err?.message || 'Failed to delete team workspace.');
    } finally {
      setIsDeletingTeam(false);
    }
  };

  const handleDeleteTask = async (task: TeamTask) => {
    const deletion = await repo.deleteTeamTask(task.id, currentUser.id);
    setTasks((current) => current.filter((item) => item.id !== task.id));
    setPendingDeletions((current) => [
      deletion,
      ...current.filter((item) => item.task.id !== task.id),
    ]);
  };

  const handleRestoreDeletion = async (
    deletion: PendingTeamTaskDeletion
  ) => {
    setRestoringTaskIds((current) => new Set(current).add(deletion.task.id));
    try {
      const restoredTask = await repo.restoreTeamTask(
        deletion.task.id,
        deletion.deletionToken,
        currentUser.id
      );
      setPendingDeletions((current) =>
        current.filter((item) => item.task.id !== deletion.task.id)
      );
      setTasks((current) =>
        [restoredTask, ...current.filter((task) => task.id !== restoredTask.id)]
          .sort(
            (left, right) =>
              Date.parse(right.createdAt) - Date.parse(left.createdAt)
          )
      );
      setToastMessage(`“${restoredTask.title}” restored.`);
    } catch (err: any) {
      setToastMessage(err?.message || 'Unable to restore the task.');
    } finally {
      setRestoringTaskIds((current) => {
        const next = new Set(current);
        next.delete(deletion.task.id);
        return next;
      });
    }
  };

  // Filtering Logic
  const filteredTasks = tasks.filter((task) => {
    if (filterMode === 'assigned-to-me' && task.assigneeId !== currentUser.id) {
      return false;
    }
    if (selectedMilestoneId && task.milestoneId !== selectedMilestoneId) {
      return false;
    }
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      const matchTitle = task.title.toLowerCase().includes(q);
      const matchDesc = task.description?.toLowerCase().includes(q);
      if (!matchTitle && !matchDesc) return false;
    }
    return true;
  });

  const selectedMilestone = milestones.find((m) => m.id === selectedMilestoneId);
  const selectedTask =
    filteredTasks.find((t) => t.id === selectedTaskId) ?? filteredTasks[0] ?? null;
  const selectedTaskMilestone = selectedTask
    ? milestones.find((m) => m.id === selectedTask.milestoneId)
    : undefined;

  return (
    <div className="flex flex-col flex-1 min-h-[calc(100vh-114px)] animate-in fade-in duration-150">
      {/* 1. Flush Editorial Team Masthead with Underline Section Tabs */}
      <TeamHeader
        team={team}
        currentUser={currentUser}
        teams={availableTeams}
        onSwitchTeam={onSwitchTeam}
        onCreateTaskClick={isLead ? () => setIsCreateTaskOpen(true) : undefined}
        onInviteClick={isLead ? () => setIsInviteOpen(true) : undefined}
        footer={
          <div
            role="tablist"
            aria-label="Team workspace sections"
            className="flex items-center gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'deliverables'}
              onClick={() => setActiveSection('deliverables')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeSection === 'deliverables'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--rail)]'
              }`}
            >
              <CheckSquare className="w-3.5 h-3.5" />
              <span>Team Tasks & Deliverables</span>
              <span className="text-[11px] font-mono tabular-nums opacity-75">
                {tasks.length}
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeSection === 'milestones'}
              onClick={() => setActiveSection('milestones')}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                activeSection === 'milestones'
                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--rail)]'
              }`}
            >
              <Flag className="w-3.5 h-3.5" />
              <span>Milestones</span>
              <span className="text-[11px] font-mono tabular-nums opacity-75">
                {milestones.length}
              </span>
            </button>
            {isLead && (
              <button
                type="button"
                role="tab"
                aria-selected={activeSection === 'settings'}
                onClick={() => setActiveSection('settings')}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  activeSection === 'settings'
                    ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-[var(--rail)]'
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Settings</span>
              </button>
            )}
          </div>
        }
      />

      {/* 2. Team Settings Section (Lead only) */}
      {isLead && activeSection === 'settings' && (
        <div className="flex-1 bg-[var(--canvas)]">
          <div className="max-w-3xl mx-auto px-5 sm:px-8 py-8 space-y-6">
            <section className="space-y-3 pb-6 border-b border-[var(--line)]">
              <h3 className="font-display text-lg font-bold tracking-[-0.015em] text-[var(--ink)]">
                Team Settings
              </h3>
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm pt-2">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">
                    Team Name
                  </dt>
                  <dd className="mt-1 font-semibold text-[var(--ink)]">{team.name}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">
                    Team Lead
                  </dt>
                  <dd className="mt-1 font-medium text-[var(--muted)]">{team.leadEmail}</dd>
                </div>
                {team.description && (
                  <div className="sm:col-span-2">
                    <dt className="text-[11px] font-semibold uppercase tracking-wider text-[var(--faint)]">
                      Description
                    </dt>
                    <dd className="mt-1 text-[var(--muted)] leading-relaxed">{team.description}</dd>
                  </div>
                )}
              </dl>
            </section>

            <section className="rounded-xl border border-[var(--red)]/30 bg-[var(--surface)] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <h4 className="font-display text-sm font-bold text-[var(--red)]">
                  Danger Zone
                </h4>
                <p className="text-xs text-[var(--muted)] leading-relaxed max-w-md">
                  Permanently delete “{team.name}” along with all members, invitations, milestone phases, and team tasks.
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => {
                  setDeleteError(null);
                  setIsDeleteOpen(true);
                }}
                className="gap-1.5 shrink-0 border-[var(--red)]/40 text-[var(--red)] hover:bg-[var(--red-soft)] hover:border-[var(--red)] self-start sm:self-center"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Delete Team</span>
              </Button>
            </section>
          </div>
        </div>
      )}

      {/* 2. Dedicated Team Milestones Section (shown only when selected) */}
      {activeSection === 'milestones' && (
        <div className="flex-1 bg-[var(--canvas)]">
          <div className="max-w-5xl mx-auto px-5 sm:px-8 py-8">
            <MilestoneRoadmap
              milestones={milestones}
              selectedMilestoneId={selectedMilestoneId}
              onSelectMilestone={(id) => {
                setSelectedMilestoneId(id);
                if (id) setActiveSection('deliverables');
              }}
              isLead={isLead}
              onAddMilestone={isLead ? handleAddMilestone : undefined}
              onUpdateMilestoneStatus={isLead ? handleUpdateMilestoneStatus : undefined}
            />
          </div>
        </div>
      )}

      {/* 3. Full-Bleed Split Deliverables Workbench */}
      {activeSection === 'deliverables' && (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 min-h-[540px]">
          {/* Left Pane: Calm Deliverable List */}
          <div
            className={`${
              mobileInspectorOpen ? 'hidden lg:flex' : 'flex'
            } lg:col-span-5 xl:col-span-4 flex-col border-b lg:border-b-0 lg:border-r border-[var(--line)] bg-[var(--canvas)] min-h-0`}
          >
            {/* Single-Row Controls: Filter + Search side by side */}
            <div className="px-3.5 py-2.5 border-b border-[var(--line)] bg-[var(--canvas)] space-y-2 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    aria-pressed={filterMode === 'all'}
                    onClick={() => setFilterMode('all')}
                    className={`px-2 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      filterMode === 'all'
                        ? 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink)] border border-transparent'
                    }`}
                  >
                    All ({tasks.length})
                  </button>
                  <button
                    type="button"
                    aria-pressed={filterMode === 'assigned-to-me'}
                    onClick={() => setFilterMode('assigned-to-me')}
                    className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                      filterMode === 'assigned-to-me'
                        ? 'bg-[var(--surface)] text-[var(--ink)] border border-[var(--line)]'
                        : 'text-[var(--muted)] hover:text-[var(--ink)] border border-transparent'
                    }`}
                  >
                    <UserCheck className="w-3.5 h-3.5" />
                    <span>Assigned to Me</span>
                  </button>
                </div>

                <div className="relative flex-1 min-w-[140px]">
                  <Search className="w-3.5 h-3.5 text-[var(--faint)] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search team tasks..."
                    aria-label="Search team tasks"
                    className="w-full pl-8 pr-2.5 py-1 bg-[var(--surface)] border border-[var(--line)] rounded-md text-xs text-[var(--ink)] placeholder-[var(--faint)] hover:border-[var(--line-strong)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] transition-colors"
                  />
                </div>
              </div>

              {selectedMilestone && (
                <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--accent-soft)] border border-[var(--accent)]/20 text-xs">
                  <Flag className="w-3 h-3 text-[var(--accent)] shrink-0" />
                  <span className="text-[var(--ink)] truncate">
                    Showing tasks in <span className="font-bold">{selectedMilestone.title}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setSelectedMilestoneId(null)}
                    className="ml-auto text-xs font-bold text-[var(--accent)] hover:underline shrink-0 cursor-pointer"
                  >
                    Clear filter
                  </button>
                </div>
              )}
            </div>

            {/* Breathable Deliverable Rows */}
            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {filteredTasks.length === 0 ? (
                <div className="py-14 px-6 text-center text-xs text-[var(--muted)] space-y-2">
                  <Inbox className="w-8 h-8 mx-auto text-[var(--faint)]" />
                  <p>No tasks match the selected view.</p>
                  {isLead && (
                    <button
                      type="button"
                      onClick={() => setIsCreateTaskOpen(true)}
                      className="text-xs font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                    >
                      Create a task for the team
                    </button>
                  )}
                </div>
              ) : (
                filteredTasks.map((task) => {
                  const taskMilestone = milestones.find((m) => m.id === task.milestoneId);
                  const isCompleted = task.status === 'completed' || task.progress === 100;
                  const isSelected = selectedTask?.id === task.id;
                  const canUpdateRow =
                    isLead ||
                    (task.assigneeId !== undefined && task.assigneeId === currentUser.id);

                  return (
                    <div
                      key={task.id}
                      role="button"
                      tabIndex={0}
                      data-testid={`team-task-row-${task.id}`}
                      aria-label={`Select team task: ${task.title}`}
                      onClick={() => {
                        setSelectedTaskId(task.id);
                        setMobileInspectorOpen(true);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          setSelectedTaskId(task.id);
                          setMobileInspectorOpen(true);
                        }
                      }}
                      className={`w-full text-left px-3.5 py-3 rounded-[13px] bg-[var(--surface)] border transition-all cursor-pointer flex items-start gap-3 hover:shadow-[0_4px_14px_rgba(43,64,30,0.03)] ${
                        isSelected
                          ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]/25'
                          : 'border-[var(--line)] hover:border-[var(--ring-orbit)]'
                      }`}
                    >
                      {canUpdateRow ? (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (isCompleted) {
                              void handleUpdateProgress(
                                task.id,
                                0,
                                'Deliverable reopened in workspace.'
                              );
                            } else {
                              setTaskToConfirmComplete(task);
                            }
                          }}
                          onKeyDown={(e) => e.stopPropagation()}
                          aria-label={
                            isCompleted
                              ? `Reopen "${task.title}"`
                              : `Mark "${task.title}" as completed`
                          }
                          aria-pressed={isCompleted}
                          className={`mt-0.5 shrink-0 w-[22px] h-[22px] rounded-[7px] flex items-center justify-center transition-all cursor-pointer ${
                            isCompleted
                              ? 'bg-[var(--done-fill)] text-[var(--lime-ink)] animate-momentum-pop'
                              : 'border-[1.7px] border-[var(--line-strong)] hover:border-[var(--ring-fill)] hover:bg-[var(--ring-center)]'
                          }`}
                        >
                          {isCompleted && <CheckCircle2 className="w-3.5 h-3.5 stroke-[2.5]" />}
                        </button>
                      ) : (
                        <span className="mt-1 shrink-0 w-4 h-4 flex items-center justify-center">
                          {isCompleted ? (
                            <CheckCircle2 className="w-4 h-4 text-[var(--green)]" />
                          ) : (
                            <span className="w-3.5 h-3.5 rounded-full border-2 border-[var(--line)]" />
                          )}
                        </span>
                      )}

                      <div className="min-w-0 flex-1 space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <span
                            className={`text-sm font-semibold leading-snug ${
                              isCompleted
                                ? 'line-through text-[var(--faint)]'
                                : isSelected
                                  ? 'text-[var(--accent)]'
                                  : 'text-[var(--ink)]'
                            }`}
                          >
                            {task.title}
                          </span>
                          {task.priority === 'high' && (
                            <Badge variant="danger" size="sm" className="text-[10px] px-1.5 py-0 shrink-0">
                              High
                            </Badge>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--faint)]">
                          <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 min-w-0">
                            {taskMilestone && (
                              <span className="inline-flex items-center gap-1 font-medium text-[var(--accent)]">
                                <Flag className="w-3 h-3" /> {taskMilestone.title}
                              </span>
                            )}
                            <span className="inline-flex items-center gap-1 tabular-nums">
                              <Clock className="w-3 h-3" /> {task.deadline}
                            </span>
                            {task.checkpoints && task.checkpoints.length > 0 && (
                              <span className="inline-flex items-center gap-1 tabular-nums">
                                <MessageSquare className="w-3 h-3" /> {task.checkpoints.length}
                              </span>
                            )}
                          </div>
                          {task.assigneeName && (
                            <span
                              title={task.assigneeName}
                              className="w-5 h-5 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] text-[9px] font-bold flex items-center justify-center uppercase shrink-0 border border-[var(--accent)]/20"
                            >
                              {task.assigneeName
                                .split(' ')
                                .map((n) => n[0])
                                .join('')
                                .slice(0, 2)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Pane: Spacious Live Deliverable Inspector */}
          <div
            className={`${
              mobileInspectorOpen ? 'flex' : 'hidden lg:flex'
            } lg:col-span-7 xl:col-span-8 flex-col min-h-0 bg-[var(--surface)]`}
          >
            <TeamTaskInspectorPane
              task={selectedTask}
              milestone={selectedTaskMilestone}
              currentUser={currentUser}
              isLead={isLead}
              onUpdateProgress={handleUpdateProgress}
              onRequestComplete={(target) => setTaskToConfirmComplete(target)}
              onDeleteTask={isLead ? handleDeleteTask : undefined}
              onBack={() => setMobileInspectorOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Standalone Undo Toast (used when TeamSpaceView is rendered outside WorkspaceLayout) */}
      {!onNotify && localToast && (
        <div className="fixed bottom-6 right-6 z-50 w-[min(24rem,calc(100vw-3rem))]">
          <div
            role={localToast.tone === 'error' ? 'alert' : 'status'}
            aria-live={localToast.tone === 'error' ? 'assertive' : 'polite'}
            className={`flex items-center gap-3 rounded-xl bg-[var(--dark)] px-4 py-3 text-white shadow-2xl ${
              localToast.tone === 'error'
                ? 'border border-[var(--red)]/70'
                : 'border border-white/20'
            }`}
          >
            <p className="min-w-0 flex-1 text-xs font-medium text-gray-100">
              {localToast.message}
            </p>
            {localToast.action && (
              <button
                type="button"
                aria-label={localToast.action.ariaLabel}
                onClick={localToast.action.onClick}
                className="shrink-0 cursor-pointer rounded-md px-2 py-1 text-xs font-bold text-white underline decoration-white/60 underline-offset-2 hover:text-[var(--accent-soft)]"
              >
                {localToast.action.label}
              </button>
            )}
            <button
              type="button"
              onClick={() => setLocalToast(null)}
              className="ml-1 cursor-pointer text-xs text-gray-400 hover:text-white"
              aria-label="Dismiss notification"
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* Completion Confirmation Modal */}
      {taskToConfirmComplete && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-team-complete-title"
          aria-describedby="confirm-team-complete-desc"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isConfirmingComplete) {
              setTaskToConfirmComplete(null);
            }
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
        >
          <div
            ref={completePanelRef}
            className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--line-strong)] shadow-2xl p-6 space-y-4"
          >
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-full bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h2
                  id="confirm-team-complete-title"
                  className="font-display font-bold text-base text-[var(--ink)]"
                >
                  Mark deliverable as complete?
                </h2>
                <p
                  id="confirm-team-complete-desc"
                  className="mt-1 text-sm text-[var(--muted)] leading-relaxed"
                >
                  “{taskToConfirmComplete.title}” will be marked as completed for the team. You can still undo right after.
                </p>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                disabled={isConfirmingComplete}
                onClick={() => setTaskToConfirmComplete(null)}
              >
                Cancel
              </Button>
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={isConfirmingComplete}
                onClick={() => void handleConfirmComplete()}
              >
                {isConfirmingComplete ? 'Saving…' : 'Confirm Complete'}
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Lead-Only Modals */}
      {isLead && (
        <>
          <InviteMemberModal
            isOpen={isInviteOpen}
            onClose={() => setIsInviteOpen(false)}
            teamId={team.id}
            teamName={team.name}
            inviter={currentUser}
            onInviteSent={() => {
              void loadTeamData();
            }}
          />

          <TeamTaskCreateModal
            isOpen={isCreateTaskOpen}
            onClose={() => setIsCreateTaskOpen(false)}
            teamId={team.id}
            leadId={team.leadId}
            members={team.members}
            milestones={milestones}
            onTaskCreated={handleTaskCreated}
          />

          {isDeleteOpen && (
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-team-title"
              aria-describedby="delete-team-desc"
              onClick={(e) => {
                if (e.target === e.currentTarget && !isDeletingTeam) {
                  setIsDeleteOpen(false);
                  setDeleteError(null);
                }
              }}
              className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-[2px] p-4"
            >
              <div
                ref={deletePanelRef}
                className="w-full max-w-md rounded-2xl bg-[var(--surface)] border border-[var(--line-strong)] shadow-2xl p-6 space-y-4"
              >
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-full bg-[var(--red-soft)] text-[var(--red)] flex items-center justify-center shrink-0">
                    <Trash2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h2
                      id="delete-team-title"
                      className="font-display font-bold text-base text-[var(--ink)]"
                    >
                      Delete team workspace?
                    </h2>
                    <p
                      id="delete-team-desc"
                      className="mt-1 text-sm text-[var(--muted)] leading-relaxed"
                    >
                      Permanently delete “{team.name}”? This removes all team members, invitations, roadmap phases, and team tasks. This action cannot be undone.
                    </p>
                  </div>
                </div>
                {deleteError && (
                  <p role="alert" className="text-xs text-[var(--red)]">
                    {deleteError}
                  </p>
                )}
                <div className="flex items-center justify-end gap-2 pt-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={isDeletingTeam}
                    onClick={() => {
                      setIsDeleteOpen(false);
                      setDeleteError(null);
                    }}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    disabled={isDeletingTeam}
                    onClick={() => void handleDeleteTeam()}
                    className="bg-[var(--red)] hover:bg-[var(--red)]/90 border-[var(--red)] text-white"
                  >
                    {isDeletingTeam ? 'Deleting…' : 'Confirm Delete'}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {(pendingDeletions.length > 0 || toastMessage) && (
        <div className="fixed bottom-6 right-6 z-50 flex max-h-[70vh] w-[min(24rem,calc(100vw-3rem))] flex-col gap-2 overflow-y-auto">
          {pendingDeletions.map((deletion) => (
            <div
              key={deletion.task.id}
              role="status"
              aria-live="polite"
              className="flex items-center justify-between gap-3 rounded-xl border border-white/20 bg-[var(--dark)] px-4 py-3 text-white shadow-2xl"
            >
              <p className="min-w-0 text-xs font-medium text-gray-100">
                “{deletion.task.title}” deleted
              </p>
              <button
                type="button"
                aria-label={`Undo deletion of ${deletion.task.title}`}
                disabled={restoringTaskIds.has(deletion.task.id)}
                onClick={() => void handleRestoreDeletion(deletion)}
                className="shrink-0 rounded-md px-2 py-1 text-xs font-bold text-white underline decoration-white/60 underline-offset-2 hover:text-[var(--accent-soft)] disabled:cursor-wait disabled:opacity-60"
              >
                {restoringTaskIds.has(deletion.task.id) ? 'Restoring…' : 'Undo'}
              </button>
            </div>
          ))}
          {toastMessage && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-white/20 bg-[var(--dark)] px-4 py-3 text-xs text-white shadow-2xl"
            >
              {toastMessage}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
