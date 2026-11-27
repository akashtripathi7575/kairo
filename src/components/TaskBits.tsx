import { CalendarDays, Play, Sun, SunDim, Target, Trash2 } from 'lucide-react';
import type { Goal, Task } from '@shared/types';
import { useApp } from '../store';
import { dueLabel } from '../lib/format';
import { quadrantInfo, quadrantOf } from '../lib/tasks';

export function GoalChip({ goal, onClick }: { goal: Goal; onClick?: () => void }) {
  const content = (
    <>
      <Target size={12} aria-hidden />
      <span>{goal.title}</span>
    </>
  );
  if (onClick)
    return (
      <button className="chip" onClick={onClick} title={`Supports weekly goal: ${goal.title}`}>
        {content}
      </button>
    );
  return (
    <span className="chip" title={`Supports weekly goal: ${goal.title}`}>
      {content}
    </span>
  );
}

export function DueChip({ task, today }: { task: Task; today: string }) {
  const due = dueLabel(task, today);
  if (!due) return null;
  return (
    <span className={`chip ${due.tone === 'overdue' ? 'overdue' : due.tone === 'today' ? 'today' : ''}`}>
      <CalendarDays size={12} aria-hidden />
      <span>{due.text}</span>
    </span>
  );
}

export function QuadrantChip({ task }: { task: Task }) {
  const q = quadrantInfo(quadrantOf(task));
  return (
    <span className={`chip q q-${q.id}`} title={q.hint}>
      <span className="qdot" aria-hidden />
      <span>{q.title}</span>
    </span>
  );
}

export function TaskCheck({ task }: { task: Task }) {
  const toggleTask = useApp((s) => s.toggleTask);
  return (
    <input
      type="checkbox"
      className="check"
      checked={task.done}
      onChange={() => void toggleTask(task.id)}
      aria-label={task.done ? `Mark “${task.title}” as not done` : `Complete “${task.title}”`}
    />
  );
}

/** Full task row for the list view. */
export function TaskRow({ task, today, showQuadrant = true }: { task: Task; today: string; showQuadrant?: boolean }) {
  const goal = useApp((s) => (task.goalId ? s.goals.find((g) => g.id === task.goalId) : undefined));
  const { set, updateTask, removeTask, startFocus, go } = useApp.getState();
  const planned = !!task.plannedFor && task.plannedFor <= today;

  return (
    <div className={`task-row${task.done ? ' done' : ''}`} data-task-id={task.id}>
      <TaskCheck task={task} />
      <div className="tr-main">
        <button className="tr-title" onClick={() => set({ editingTaskId: task.id })} title="Edit task">
          {task.title}
        </button>
        <div className="tr-meta">
          {planned && !task.done && (
            <span className="chip" title="Planned for today">
              <Sun size={12} aria-hidden />
              <span>Today</span>
            </span>
          )}
          <DueChip task={task} today={today} />
          {showQuadrant && <QuadrantChip task={task} />}
          {goal && <GoalChip goal={goal} onClick={() => go('goals')} />}
        </div>
      </div>
      <div className="row-actions">
        {!task.done && (
          <>
            <button
              className={`icon-btn sm${planned ? ' on' : ''}`}
              aria-label={planned ? 'Remove from today' : 'Plan for today'}
              title={planned ? 'Remove from today' : 'Plan for today'}
              onClick={() => void updateTask(task.id, { plannedFor: planned ? null : today })}
            >
              {planned ? <SunDim size={16} /> : <Sun size={16} />}
            </button>
            <button
              className="icon-btn sm"
              aria-label={`Focus on “${task.title}”`}
              title="Start focus on this task"
              onClick={() => {
                void startFocus(task.id);
                go('focus');
              }}
            >
              <Play size={16} />
            </button>
          </>
        )}
        <button
          className="icon-btn sm danger"
          aria-label={`Delete “${task.title}”`}
          title="Delete"
          onClick={() => void removeTask(task.id)}
        >
          <Trash2 size={16} />
        </button>
      </div>
    </div>
  );
}
