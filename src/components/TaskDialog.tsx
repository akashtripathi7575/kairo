import { useEffect, useMemo, useState } from 'react';
import { Sun, Target, Trash2 } from 'lucide-react';
import { Dialog } from './Dialog';
import { useApp } from '../store';
import { useToday } from '../hooks';
import { addDays, startOfWeek } from '@shared/dates';
import { quadrantInfo, quadrantOf } from '../lib/tasks';
import { weekRangeLabel } from '../lib/format';
import type { TaskInput } from '@shared/types';

interface Draft {
  title: string;
  notes: string;
  due: string;
  urgent: boolean;
  important: boolean;
  goalId: string;
  today: boolean;
}

/** Create (quick add) or edit a task. Opened from anywhere via the store. */
export function TaskDialog() {
  const editingId = useApp((s) => s.editingTaskId);
  const quickAdd = useApp((s) => s.quickAdd);
  const tasks = useApp((s) => s.tasks);
  const goals = useApp((s) => s.goals);
  const weekStartsOn = useApp((s) => s.settings.weekStartsOn);
  const { set, addTask, updateTask, removeTask } = useApp.getState();
  const today = useToday();

  const task = editingId ? tasks.find((t) => t.id === editingId) : undefined;
  const open = !!task || !!quickAdd;
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    if (task) {
      setDraft({
        title: task.title,
        notes: task.notes,
        due: task.due ?? '',
        urgent: task.urgent,
        important: task.important,
        goalId: task.goalId ?? '',
        today: !!task.plannedFor && task.plannedFor <= today,
      });
    } else if (quickAdd) {
      const d = quickAdd.defaults ?? {};
      setDraft({
        title: d.title ?? '',
        notes: '',
        due: d.due ?? '',
        urgent: d.urgent ?? false,
        important: d.important ?? true,
        goalId: d.goalId ?? '',
        today: !!d.plannedFor,
      });
    } else {
      setDraft(null);
    }
    // Only reset the draft when the dialog target changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId, quickAdd]);

  const thisWeek = startOfWeek(today, weekStartsOn);
  const goalOptions = useMemo(() => {
    const list = goals.filter((g) => g.weekStart === thisWeek || g.weekStart === addDays(thisWeek, 7));
    if (task?.goalId && !list.some((g) => g.id === task.goalId)) {
      const g = goals.find((x) => x.id === task.goalId);
      if (g) list.unshift(g);
    }
    return list;
  }, [goals, thisWeek, task?.goalId]);

  const close = () => set({ editingTaskId: null, quickAdd: null });

  if (!draft) return <Dialog open={false} onClose={close} title="Task">{null}</Dialog>;

  const patch = (p: Partial<Draft>) => setDraft({ ...draft, ...p });
  const q = quadrantInfo(quadrantOf(draft));

  const save = async () => {
    const title = draft.title.trim();
    if (!title) return;
    const data: TaskInput = {
      title,
      notes: draft.notes,
      due: draft.due || null,
      urgent: draft.urgent,
      important: draft.important,
      goalId: draft.goalId || null,
      plannedFor: draft.today ? (task?.plannedFor && task.plannedFor <= today ? task.plannedFor : today) : null,
    };
    if (task) await updateTask(task.id, data);
    else await addTask(data);
    close();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title={task ? 'Edit task' : 'New task'}
      width={540}
      footer={
        <>
          {task && (
            <button
              className="btn ghost danger"
              onClick={() => {
                close();
                void removeTask(task.id);
              }}
            >
              <Trash2 size={16} /> Delete
            </button>
          )}
          <span className="spacer" />
          <button className="btn ghost" onClick={close}>
            Cancel
          </button>
          <button className="btn primary" onClick={save} disabled={!draft.title.trim()}>
            {task ? 'Save' : 'Add task'}
          </button>
        </>
      }
    >
      <div className="field">
        <label className="field-label" htmlFor="td-title">
          Task
        </label>
        <input
          id="td-title"
          className="input"
          data-autofocus
          value={draft.title}
          placeholder="What needs doing?"
          onChange={(e) => patch({ title: e.target.value })}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              void save();
            }
          }}
        />
      </div>

      <div className="row wrap" style={{ gap: 14, alignItems: 'flex-end' }}>
        <div className="field">
          <label className="field-label" htmlFor="td-due">
            Due date
          </label>
          <input
            id="td-due"
            type="date"
            className="input date"
            value={draft.due}
            onChange={(e) => patch({ due: e.target.value })}
          />
        </div>
        <div className="row" style={{ gap: 4 }}>
          <button className="btn sm ghost" onClick={() => patch({ due: today })}>
            Today
          </button>
          <button className="btn sm ghost" onClick={() => patch({ due: addDays(today, 1) })}>
            Tomorrow
          </button>
          {draft.due && (
            <button className="btn sm ghost" onClick={() => patch({ due: '' })}>
              Clear
            </button>
          )}
        </div>
      </div>

      <div className="field">
        <span className="field-label">Priority</span>
        <div className="row wrap">
          <button className="toggle-chip" aria-pressed={draft.urgent} onClick={() => patch({ urgent: !draft.urgent })}>
            Urgent
          </button>
          <button
            className="toggle-chip"
            aria-pressed={draft.important}
            onClick={() => patch({ important: !draft.important })}
          >
            Important
          </button>
          <span className={`chip q q-${q.id}`} aria-live="polite">
            <span className="qdot" />
            <span>{q.title}</span>
          </span>
        </div>
      </div>

      <div className="row wrap" style={{ gap: 14 }}>
        <div className="field" style={{ flex: '1 1 220px' }}>
          <label className="field-label" htmlFor="td-goal">
            <Target size={12} style={{ verticalAlign: -1 }} /> Weekly goal
          </label>
          <select
            id="td-goal"
            className="select"
            value={draft.goalId}
            onChange={(e) => patch({ goalId: e.target.value })}
          >
            <option value="">No goal</option>
            {goalOptions.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
                {g.weekStart !== thisWeek ? ` (${weekRangeLabel(g.weekStart)})` : ''}
              </option>
            ))}
          </select>
        </div>
        <label className="row" style={{ gap: 10, paddingTop: 22, cursor: 'pointer' }}>
          <input
            type="checkbox"
            className="switch"
            checked={draft.today}
            onChange={(e) => patch({ today: e.target.checked })}
          />
          <Sun size={15} className="muted" /> Plan for today
        </label>
      </div>

      <div className="field">
        <label className="field-label" htmlFor="td-notes">
          Notes
        </label>
        <textarea
          id="td-notes"
          className="textarea"
          rows={3}
          value={draft.notes}
          placeholder="Optional details"
          onChange={(e) => patch({ notes: e.target.value })}
        />
      </div>
    </Dialog>
  );
}
