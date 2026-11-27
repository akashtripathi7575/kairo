import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, CornerDownLeft, Link2, Pencil, Plus, Target, Trash2, Unlink } from 'lucide-react';
import { useApp } from '../store';
import { useToday } from '../hooks';
import { addDays, startOfWeek } from '@shared/dates';
import { weekRangeLabel } from '../lib/format';
import { compareTasks, goalProgress, progressLabel } from '../lib/tasks';
import { DueChip, TaskCheck } from '../components/TaskBits';
import { ConfirmDialog } from '../components/Dialog';
import type { Goal } from '@shared/types';

function GoalCard({ goal, today }: { goal: Goal; today: string }) {
  const tasks = useApp((s) => s.tasks);
  const { updateGoal, removeGoal, addTask, updateTask, set } = useApp.getState();
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(goal.title);
  const [newTask, setNewTask] = useState('');
  const [confirm, setConfirm] = useState(false);
  const linked = useMemo(() => tasks.filter((t) => t.goalId === goal.id).sort(compareTasks), [tasks, goal.id]);
  const candidates = useMemo(() => tasks.filter((t) => !t.done && t.goalId !== goal.id).sort(compareTasks), [tasks, goal.id]);
  const p = goalProgress(goal, tasks);

  const saveTitle = () => {
    setEditing(false);
    const t = title.trim();
    if (t && t !== goal.title) void updateGoal(goal.id, { title: t });
    else setTitle(goal.title);
  };

  const add = async () => {
    const t = newTask.trim();
    if (!t) return;
    setNewTask('');
    await addTask({ title: t, goalId: goal.id, important: true });
  };

  return (
    <article className="card goal-card" aria-label={`Goal: ${goal.title}`} data-goal-id={goal.id}>
      <div className="goal-head">
        <Target size={18} className="muted" aria-hidden />
        <div className="goal-title">
          {editing ? (
            <input
              className="input"
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              onBlur={saveTitle}
              onKeyDown={(e) => {
                if (e.key === 'Enter') saveTitle();
                if (e.key === 'Escape') {
                  setTitle(goal.title);
                  setEditing(false);
                }
              }}
              aria-label="Goal title"
            />
          ) : (
            <span style={{ overflowWrap: 'anywhere' }}>{goal.title}</span>
          )}
        </div>
        {!p.total && (
          <label className="row small muted" style={{ cursor: 'pointer' }}>
            <input
              type="checkbox"
              className="check"
              checked={goal.done}
              onChange={(e) => void updateGoal(goal.id, { done: e.target.checked })}
              aria-label="Mark goal complete"
            />
            Done
          </label>
        )}
        <button className="icon-btn sm" aria-label="Rename goal" title="Rename" onClick={() => setEditing(true)}>
          <Pencil size={15} />
        </button>
        <button className="icon-btn sm danger" aria-label="Delete goal" title="Delete goal" onClick={() => setConfirm(true)}>
          <Trash2 size={15} />
        </button>
      </div>

      <div className="goal-progress">
        <div
          className="bar"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={p.total || 1}
          aria-valuenow={p.total ? p.done : p.complete ? 1 : 0}
          aria-label={progressLabel(p)}
        >
          <i style={{ width: `${p.ratio * 100}%` }} />
        </div>
        <span className="label" data-testid="goal-progress">
          {p.total ? (
            <>
              <b>{p.done}</b> of <b>{p.total}</b> {p.total === 1 ? 'task' : 'tasks'} complete
            </>
          ) : (
            progressLabel(p)
          )}
        </span>
      </div>

      <div>
        {linked.map((t) => (
          <div key={t.id} className={`goal-task${t.done ? ' done' : ''}`}>
            <TaskCheck task={t} />
            <button className="gt-title" onClick={() => set({ editingTaskId: t.id })} title="Edit task">
              {t.title}
            </button>
            <DueChip task={t} today={today} />
            <div className="row-actions">
              <button
                className="icon-btn sm"
                aria-label={`Unlink “${t.title}” from this goal`}
                title="Unlink from goal"
                onClick={() => void updateTask(t.id, { goalId: null })}
              >
                <Unlink size={15} />
              </button>
            </div>
          </div>
        ))}
      </div>

      <div className="goal-foot">
        <label className="inline-add" style={{ flex: '1 1 240px' }}>
          <span className="plus" aria-hidden>
            <Plus size={16} />
          </span>
          <input
            value={newTask}
            onChange={(e) => setNewTask(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && void add()}
            placeholder="Add a task for this goal"
            aria-label={`Add a task for ${goal.title}`}
          />
        </label>
        {candidates.length > 0 && (
          <div className="row" style={{ flex: '0 1 240px' }}>
            <Link2 size={15} className="muted" aria-hidden />
            <select
              className="select"
              style={{ height: 32 }}
              value=""
              onChange={(e) => e.target.value && void updateTask(e.target.value, { goalId: goal.id })}
              aria-label="Link an existing task"
            >
              <option value="">Link existing task…</option>
              {candidates.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <ConfirmDialog
        open={confirm}
        title="Delete this goal?"
        message="Linked tasks are kept; they just won't be connected to a goal anymore."
        onConfirm={() => void removeGoal(goal.id)}
        onClose={() => setConfirm(false)}
      />
    </article>
  );
}

export function GoalsView() {
  const today = useToday();
  const weekStartsOn = useApp((s) => s.settings.weekStartsOn);
  const goals = useApp((s) => s.goals);
  const tasks = useApp((s) => s.tasks);
  const { addGoal, updateTask } = useApp.getState();
  const thisWeek = startOfWeek(today, weekStartsOn);
  const [week, setWeek] = useState(thisWeek);
  const [title, setTitle] = useState('');

  const list = goals.filter((g) => g.weekStart === week).sort((a, b) => a.sort - b.sort);
  const prevUnfinished = goals.filter((g) => g.weekStart === addDays(week, -7) && !goalProgress(g, tasks).complete);
  const alreadyCarried = (g: Goal) => list.some((x) => x.title === g.title);
  const carry = prevUnfinished.filter((g) => !alreadyCarried(g));
  const completeCount = list.filter((g) => goalProgress(g, tasks).complete).length;
  const linkedTasks = tasks.filter((t) => list.some((g) => g.id === t.goalId));
  const linkedDone = linkedTasks.filter((t) => t.done).length;

  const add = async () => {
    const t = title.trim();
    if (!t) return;
    setTitle('');
    await addGoal(week, t);
  };

  const carryOver = async () => {
    for (const g of carry) {
      const ng = await addGoal(week, g.title);
      for (const t of tasks.filter((x) => x.goalId === g.id && !x.done)) {
        await updateTask(t.id, { goalId: ng.id });
      }
    }
  };

  const label = week === thisWeek ? 'This week' : week === addDays(thisWeek, 7) ? 'Next week' : week === addDays(thisWeek, -7) ? 'Last week' : null;

  return (
    <div className="page narrow" data-testid="goals">
      <div className="page-head">
        <div>
          <h1 className="page-title">Weekly goals</h1>
          <p className="page-sub">
            {list.length
              ? `${completeCount} of ${list.length} goals complete · ${linkedDone} of ${linkedTasks.length} linked tasks done`
              : 'A few clear targets make the week easier to steer.'}
          </p>
        </div>
        <span className="spacer" />
        <div className="week-nav">
          <button className="icon-btn" aria-label="Previous week" onClick={() => setWeek(addDays(week, -7))}>
            <ChevronLeft size={18} />
          </button>
          <div className="week-label">
            <div>{weekRangeLabel(week)}</div>
            {label && <div className="small muted">{label}</div>}
          </div>
          <button className="icon-btn" aria-label="Next week" onClick={() => setWeek(addDays(week, 7))}>
            <ChevronRight size={18} />
          </button>
          {week !== thisWeek && (
            <button className="btn sm ghost" onClick={() => setWeek(thisWeek)}>
              This week
            </button>
          )}
        </div>
      </div>

      <div className="add-bar">
        <Target size={18} className="muted" style={{ marginLeft: 6 }} aria-hidden />
        <input
          className="add-input"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void add()}
          placeholder="What would make this week a win?"
          aria-label="New weekly goal"
          data-testid="goal-add-input"
        />
        <button className="btn primary sm" onClick={() => void add()}>
          <CornerDownLeft size={15} /> Add goal
        </button>
      </div>

      {carry.length > 0 && (
        <div className="card row wrap" style={{ padding: '12px 16px', marginBottom: 16 }}>
          <span className="muted" style={{ flex: 1, minWidth: 200 }}>
            {carry.length === 1 ? '1 goal' : `${carry.length} goals`} from last week {carry.length === 1 ? 'is' : 'are'} not finished.
          </span>
          <button className="btn sm" onClick={() => void carryOver()}>
            Carry over
          </button>
        </div>
      )}

      {list.map((g) => (
        <GoalCard key={g.id} goal={g} today={today} />
      ))}

      {!list.length && (
        <div className="empty" style={{ paddingTop: 40 }}>
          <Target size={28} />
          <div className="empty-title">No goals for {label ? label.toLowerCase() : 'this week'}</div>
          <div className="empty-text">
            Add two or three outcomes above, then link tasks to them. Progress updates as you check tasks off.
          </div>
        </div>
      )}
    </div>
  );
}
