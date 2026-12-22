import React, { useState } from 'react';
import { Flag, CheckCircle2, Circle, Clock, Plus, UserPlus, Users, ShieldCheck } from 'lucide-react';
import { Team, TeamMilestone, MilestoneStatus, UserProfile } from './types';
import { Button, DatePicker } from '../../components/ui';

export interface TeamHeaderProps {
  team: Team;
  currentUser: UserProfile;
  teams?: Team[];
  onSwitchTeam?: (teamId: string) => void;
  onCreateTaskClick?: () => void;
  onInviteClick?: () => void;
  footer?: React.ReactNode;
}

export const TeamHeader: React.FC<TeamHeaderProps> = ({
  team,
  currentUser,
  teams = [],
  onSwitchTeam,
  onCreateTaskClick,
  onInviteClick,
  footer,
}) => {
  const isLead = team.leadId === currentUser.id;
  const showSwitcher = Boolean(onSwitchTeam) && teams.length > 1;

  return (
    <header className="bg-[var(--surface)] border-b border-[var(--line)]">
      <div className="px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
        {/* Left: Team Identity + Inline Switcher + Section Tabs */}
        <div className="flex flex-wrap items-center gap-3 min-w-0">
          <div className="flex items-center gap-2 min-w-0" title={team.description || undefined}>
            <Users className="w-4 h-4 text-[var(--accent)] shrink-0" />
            <h2 className="font-display text-base sm:text-lg font-bold tracking-[-0.02em] text-[var(--ink)] truncate">
              {team.name}
            </h2>
            {isLead ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--accent)] bg-[var(--accent-soft)] px-1.5 py-0.5 rounded-md shrink-0">
                <ShieldCheck className="w-2.5 h-2.5" /> Team Lead
              </span>
            ) : (
              <span className="inline-flex items-center text-[10px] font-mono font-semibold uppercase tracking-wider text-[var(--muted)] bg-[var(--rail)] px-1.5 py-0.5 rounded-md shrink-0">
                Member
              </span>
            )}
            {showSwitcher && (
              <label className="inline-flex items-center text-xs text-[var(--muted)] shrink-0">
                <span className="sr-only">Switch team</span>
                <select
                  aria-label="Switch team"
                  value={team.id}
                  onChange={(e) => onSwitchTeam?.(e.target.value)}
                  className="px-2 py-0.5 text-[11px] font-semibold rounded-md bg-[var(--canvas)] border border-[var(--line)] text-[var(--ink)] hover:border-[var(--line-strong)] focus-visible:outline-2 focus-visible:outline-[var(--accent)] cursor-pointer"
                >
                  {teams.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          {footer ? (
            <div className="flex items-center gap-1 sm:pl-3 sm:border-l border-[var(--line)]">
              {footer}
            </div>
          ) : (
            team.description && (
              <p className="text-xs text-[var(--muted)] truncate max-w-md">
                {team.description}
              </p>
            )
          )}
        </div>

        {/* Right: Compact Roster + Lead Actions */}
        <div className="flex items-center gap-2.5 shrink-0">
          <div
            className="hidden md:flex items-center gap-1.5 pr-2.5 border-r border-[var(--line)]"
            title={`Lead: ${team.leadEmail}`}
          >
            <div className="flex items-center -space-x-1.5">
              {team.members.slice(0, 4).map((member) => (
                <div
                  key={member.userId}
                  title={`${member.name} (${member.role})`}
                  className="w-6 h-6 rounded-full bg-[var(--rail)] border-2 border-[var(--surface)] text-[var(--ink)] font-bold text-[9px] flex items-center justify-center uppercase"
                >
                  {member.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)}
                </div>
              ))}
              {team.members.length > 4 && (
                <div className="w-6 h-6 rounded-full bg-[var(--canvas)] border-2 border-[var(--surface)] text-[var(--muted)] font-mono font-bold text-[9px] flex items-center justify-center">
                  +{team.members.length - 4}
                </div>
              )}
            </div>
            <span className="text-[11px] text-[var(--muted)] tabular-nums">
              {team.members.length} {team.members.length === 1 ? 'member' : 'members'}
            </span>
          </div>

          {isLead && (onCreateTaskClick || onInviteClick) && (
            <div className="flex items-center gap-1.5">
              {onInviteClick && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={onInviteClick}
                  className="gap-1 px-2.5 py-1 text-xs"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Invite Member</span>
                </Button>
              )}
              {onCreateTaskClick && (
                <Button
                  variant="primary"
                  size="sm"
                  onClick={onCreateTaskClick}
                  className="gap-1 px-2.5 py-1 text-xs"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Create Task</span>
                </Button>
              )}
            </div>
          )}
        </div>
      </div>
    </header>
  );
};

export interface MilestoneRoadmapProps {
  milestones: TeamMilestone[];
  selectedMilestoneId?: string | null;
  onSelectMilestone?: (milestoneId: string | null) => void;
  isLead?: boolean;
  onAddMilestone?: (title: string, targetDate: string) => Promise<void>;
  onUpdateMilestoneStatus?: (milestoneId: string, status: MilestoneStatus) => Promise<void>;
}

export const MilestoneRoadmap: React.FC<MilestoneRoadmapProps> = ({
  milestones,
  selectedMilestoneId,
  onSelectMilestone,
  isLead = false,
  onAddMilestone,
  onUpdateMilestoneStatus,
}) => {
  const [isAdding, setIsAdding] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newTargetDate, setNewTargetDate] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const sortedMilestones = [...milestones].sort((a, b) => a.orderIndex - b.orderIndex);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newTargetDate.trim() || !onAddMilestone) return;

    try {
      setIsSubmitting(true);
      await onAddMilestone(newTitle.trim(), newTargetDate.trim());
      setNewTitle('');
      setNewTargetDate('');
      setIsAdding(false);
    } finally {
      setIsSubmitting(false);
    }
  };

  const getStatusBadge = (status: MilestoneStatus) => {
    switch (status) {
      case 'completed':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--green)] bg-[var(--green-soft)] border border-[var(--green)]/25 px-2 py-0.5 rounded-full">
            <CheckCircle2 className="w-3 h-3" /> Completed
          </span>
        );
      case 'active':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[var(--accent)] bg-[var(--accent-soft)] border border-[var(--accent)]/25 px-2 py-0.5 rounded-full">
            <Clock className="w-3 h-3" /> Active Phase
          </span>
        );
      case 'upcoming':
      default:
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--muted)] bg-[var(--rail)] border border-[var(--line)] px-2 py-0.5 rounded-full">
            <Circle className="w-3 h-3" /> Upcoming
          </span>
        );
    }
  };

  return (
    <section className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 pb-4 border-b border-[var(--line)]">
        <div>
          <h3 className="font-display text-lg font-bold tracking-[-0.015em] text-[var(--ink)] flex items-center gap-2">
            <Flag className="w-4 h-4 text-[var(--accent)]" />
            <span>Phased Milestone Roadmap</span>
          </h3>
          <p className="text-sm text-[var(--muted)] mt-0.5">
            Sequential project phases — select any phase to jump to its deliverables.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {selectedMilestoneId && onSelectMilestone && (
            <Button
              variant="secondary"
              size="sm"
              onClick={() => onSelectMilestone(null)}
              className="text-xs"
            >
              Show All Phases
            </Button>
          )}

          {isLead && onAddMilestone && !isAdding && (
            <Button
              variant="primary"
              size="sm"
              onClick={() => setIsAdding(true)}
              className="gap-1.5 text-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Add Phase</span>
            </Button>
          )}
        </div>
      </div>

      {/* Add Milestone Inline Form */}
      {isAdding && (
        <form
          onSubmit={handleAddSubmit}
          className="p-5 rounded-xl bg-[var(--surface)] border border-[var(--line)] space-y-4 animate-in fade-in duration-150"
        >
          <div className="font-display text-sm font-bold text-[var(--ink)]">
            Add Project Milestone Phase
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="milestone-title" className="block text-xs font-semibold text-[var(--muted)] mb-1.5">
                Milestone Title
              </label>
              <input
                id="milestone-title"
                type="text"
                placeholder="e.g., Phase 3: Launch Readiness"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                className="w-full px-3 py-2 bg-[var(--canvas)] border border-[var(--line)] rounded-lg text-sm text-[var(--ink)] placeholder-[var(--faint)] focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
                autoFocus
              />
            </div>
            <div>
              <DatePicker
                id="milestone-date"
                label="Target Delivery Date"
                value={newTargetDate}
                onChange={setNewTargetDate}
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setIsAdding(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={isSubmitting || !newTitle.trim() || !newTargetDate.trim()}
            >
              {isSubmitting ? 'Saving...' : 'Save Milestone'}
            </Button>
          </div>
        </form>
      )}

      {/* Milestone Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {sortedMilestones.length === 0 ? (
          <div className="col-span-3 text-center py-12 text-sm text-[var(--faint)] italic border border-dashed border-[var(--line)] rounded-xl">
            No milestones configured yet.
          </div>
        ) : (
          sortedMilestones.map((milestone, idx) => {
            const isSelected = selectedMilestoneId === milestone.id;
            const statusAccent =
              milestone.status === 'completed'
                ? 'border-t-[var(--green)]'
                : milestone.status === 'active'
                  ? 'border-t-[var(--accent)]'
                  : 'border-t-[var(--line-strong)]';
            return (
              <div
                key={milestone.id}
                tabIndex={0}
                aria-label={`Milestone phase ${idx + 1}: ${milestone.title}`}
                onClick={() => onSelectMilestone?.(isSelected ? null : milestone.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    onSelectMilestone?.(isSelected ? null : milestone.id);
                  }
                }}
                className={`p-5 rounded-xl bg-[var(--surface)] border border-[var(--line)] border-t-2 ${statusAccent} text-left transition-colors cursor-pointer select-none ${
                  isSelected
                    ? 'ring-1 ring-[var(--accent)] border-[var(--accent)]'
                    : 'hover:border-[var(--line-strong)]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 mb-2.5">
                  <span className="text-[10px] font-mono font-bold uppercase tracking-wider text-[var(--faint)]">
                    Phase {idx + 1}
                  </span>
                  {getStatusBadge(milestone.status)}
                </div>

                <div className="font-display text-sm font-bold text-[var(--ink)] leading-snug line-clamp-2">
                  {milestone.title}
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-[var(--muted)] tabular-nums">
                  <span>Target: {milestone.targetDate}</span>
                  {isSelected && (
                    <span className="text-[10px] font-bold text-[var(--accent)]">
                      Filtering Tasks
                    </span>
                  )}
                </div>

                {/* Lead Status Toggle Actions */}
                {isLead && onUpdateMilestoneStatus && (
                  <div
                    className="mt-4 pt-3 border-t border-[var(--line)] flex items-center justify-between gap-1"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <span className="text-[10px] text-[var(--faint)] font-medium">Status</span>
                    <div className="flex items-center gap-1">
                      {milestone.status !== 'active' && (
                        <button
                          type="button"
                          onClick={() => onUpdateMilestoneStatus(milestone.id, 'active')}
                          className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--accent-soft)] text-[var(--accent)] hover:brightness-95 cursor-pointer"
                        >
                          Set Active
                        </button>
                      )}
                      {milestone.status !== 'completed' && (
                        <button
                          type="button"
                          onClick={() => onUpdateMilestoneStatus(milestone.id, 'completed')}
                          className="px-2 py-0.5 rounded text-[10px] font-semibold bg-[var(--green-soft)] text-[var(--green)] hover:brightness-95 cursor-pointer"
                        >
                          Mark Complete
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </section>
  );
};
