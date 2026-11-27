import { useMemo, useRef, useState } from 'react';
import { ChevronDown, ChevronRight, LayoutGrid, List, ListChecks, Plus, Sun, Target } from 'lucide-react';
import { useApp } from '../store';
import { useToday } from '../hooks';
import { compareTasks, isTodayTask, QUADRANTS, quadrantOf, type Quadrant, doneToday } from '../lib/tasks';
import { startOfWeek } from '@shared/dates';
import { DueChip, TaskCheck, TaskRow } from '../components/TaskBits';
import type { Task } from '@shared/types';

function AddBar({ today }: { today: string }) {
  const goals = useApp((s) => s.goals);
  const weekStartsOn = useApp((s) => s.settings.weekStartsOn);
  const addTask = useApp((s) => s.addTask);
  const [title, setTitle] = useState('');
  const [due, setDue] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [important, setImportant] = useState(true);
  const [goalId, setGoalId] = useState('');
  const [planned, setPlanned] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const week = startOfWeek(today, weekStartsOn);
  const weekGoals = goals.filter((g) => g.weekStart === week);

  const add = async () => {
    const t = title.trim();
    if (!t) {
      inputRef.current?.focus();
      return;
    }
    setTitle('');
    await addTask({
      title: t,
      due: due || null,
      urgent,
      important,
      goalId: goalId || null,
      plannedFor: planned ? today : null,
    });
    inputRef.current?.focus();
  };

  return (
    <div className="add-bar stacked" role="group" aria-label="Add a task">
      <input
        ref={inputRef}
        className="add-input"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && void add()}
        placeholder="Add a task and press Enter"
        aria-label="Task title"
        data-testid="task-add-input"
      />
      <div className="add-opts">
        <input
          type="date"
          className="input date"
          style={{ height: 30, width: 140 }}
          value={due}
          onChange={(e) => setDue(e.target.value)}
          aria-label="Due date"
        />
        <button className="toggle-chip" aria-pressed={urgent} onClick={() => setUrgent(!urgent)}>
          Urgent
        </button>
        <button className="toggle-chip" aria-pressed={important} onClick={() => setImportant(!important)}>
          Important
        </button>
        <button className="toggle-chip" aria-pressed={planned} onClick={() => setPlanned(!planned)} title="Plan for today">
          <Sun size={14} /> Today
        </button>
        {weekGoals.length > 0 && (
          <select
            className="select"
            style={{ height: 30, width: 170 }}
            value={goalId}
            onChange={(e) => setGoalId(e.target.value)}
            aria-label="Weekly goal"
          >
            <option value="">No goal</option>
            {weekGoals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        )}
        <button className="btn primary sm" onClick={() => void add()} data-testid="task-add-btn">
          <Plus size={15} /> Add
        </button>
      </div>
    </div>
  );
}

function Group({
  title,
  tasks,
  today,
  collapsible,
  defaultOpen = true,
}: {
  title: string;
  tasks: Task[];
  today: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  if (!tasks.length) return null;
  return (
    <section className="task-group" aria-label={title}>
      <h2 className="group-head">
        {collapsible ? (
          <button onClick={() => setOpen(!open)} aria-expanded={open}>
            {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
            {title} <span className="count">{tasks.length}</span>
          </button>
        ) : (
          <>
            {title} <span className="count">{tasks.length}</span>
          </>
        )}
      </h2>
      {open && tasks.map((t) => <TaskRow key={t.id} task={t} today={today} />)}
    </section>
  );
}

function ListMode({ today, showCompleted }: { today: string; showCompleted: boolean }) {
  const tasks = useApp((s) => s.tasks);
  const groups = useMemo(() => {
    const open = tasks.filter((t) => !t.done).sort(compareTasks);
    const overdue = open.filter((t) => t.due && t.due < today);
    const todayList = open.filter((t) => !overdue.includes(t) && isTodayTask(t, today));
    const upcoming = open
      .filter((t) => !overdue.includes(t) && !todayList.includes(t) && t.due)
      .sort((a, b) => (a.due! < b.due! ? -1 : a.due! > b.due! ? 1 : compareTasks(a, b)));
    const someday = open.filter((t) => !t.due && !isTodayTask(t, today));
    const completed = tasks
      .filter((t) => t.done)
      .sort((a, b) => ((a.doneAt ?? '') < (b.doneAt ?? '') ? 1 : -1))
      .slice(0, 100);
    return { overdue, todayList, upcoming, someday, completed };
  }, [tasks, today]);

  if (!tasks.length) {
    return (
      <div className="empty" style={{ paddingTop: 48 }}>
        <ListChecks size={28} />
        <div className="empty-title">No tasks yet</div>
        <div className="empty-text">Add your first task above. Mark it urgent or important to place it in the matrix.</div>
      </div>
    );
  }

  const nothingOpen =
    !groups.overdue.length && !groups.todayList.length && !groups.upcoming.length && !groups.someday.length;

  return (
    <div data-testid="task-list">
      {nothingOpen && (
        <div className="empty">
          <div className="empty-title">All clear</div>
          <div className="empty-text">Every task is done. Enjoy the space, or add what's next.</div>
        </div>
      )}
      <Group title="Overdue" tasks={groups.overdue} today={today} />
      <Group title="Today" tasks={groups.todayList} today={today} />
      <Group title="Upcoming" tasks={groups.upcoming} today={today} />
      <Group title="No date" tasks={groups.someday} today={today} />
      <Group
        key={showCompleted ? 'c-open' : 'c-closed'}
        title="Completed"
        tasks={groups.completed}
        today={today}
        collapsible
        defaultOpen={showCompleted}
      />
    </div>
  );
}

function QuadCard({ task, today, onMove }: { task: Task; today: string; onMove: (q: Quadrant) => void }) {
  const goal = useApp((s) => (task.goalId ? s.goals.find((g) => g.id === task.goalId) : undefined));
  const set = useApp((s) => s.set);
  const [dragging, setDragging] = useState(false);
  return (
    <div
      className={`quad-card${task.done ? ' done' : ''}${dragging ? ' dragging' : ''}`}
      draggable
      data-task-id={task.id}
      onDragStart={(e) => {
        e.dataTransfer.setData('text/kairo-task', task.id);
        e.dataTransfer.effectAllowed = 'move';
        setDragging(true);
      }}
      onDragEnd={() => setDragging(false)}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).tagName === 'INPUT') return;
        const q = QUADRANTS.find((x) => x.key === e.key);
        if (q) {
          e.preventDefault();
          onMove(q.id);
        }
      }}
    >
      <TaskCheck task={task} />
      <button
        className="qc-title"
        onClick={() => set({ editingTaskId: task.id })}
        title="Edit · press 1–4 to move to a quadrant"
        aria-keyshortcuts="1 2 3 4"
      >
        {task.title}
      </button>
      {goal && (
        <span className="chip" title={`Weekly goal: ${goal.title}`} style={{ maxWidth: 120 }}>
          <Target size={12} aria-hidden />
          <span>{goal.title}</span>
        </span>
      )}
      <DueChip task={task} today={today} />
    </div>
  );
}

function MatrixMode({ today, showCompleted }: { today: string; showCompleted: boolean }) {
  const tasks = useApp((s) => s.tasks);
  const { updateTask, addTask } = useApp.getState();
  const [over, setOver] = useState<Quadrant | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  const move = (id: string, q: Quadrant) => {
    const info = QUADRANTS.find((x) => x.id === q)!;
    void updateTask(id, { urgent: info.urgent, important: info.important });
  };

  return (
    <div data-testid="matrix">
      <div className="matrix-axis" aria-hidden>
        <span>Urgent</span>
        <span>Not urgent</span>
      </div>
      <div className="matrix">
        {[QUADRANTS[0], QUADRANTS[1], QUADRANTS[2], QUADRANTS[3]].map((q) => {
          const list = tasks
            .filter((t) => quadrantOf(t) === q.id && (showCompleted || !t.done || doneToday(t, today)))
            .sort(compareTasks);
          const openCount = list.filter((t) => !t.done).length;
          return (
            <section
              key={q.id}
              className={`quad q-${q.id}${over === q.id ? ' drag-over' : ''}`}
              aria-label={`${q.title}: ${q.hint}`}
              data-quadrant={q.id}
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes('text/kairo-task')) {
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  setOver(q.id);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(null);
              }}
              onDrop={(e) => {
                e.preventDefault();
                setOver(null);
                const id = e.dataTransfer.getData('text/kairo-task');
                if (id) move(id, q.id);
              }}
            >
              <div className="quad-head">
                <span className="qdot" aria-hidden />
                <h2 className="quad-title">{q.title}</h2>
                <span className="quad-hint">{q.hint}</span>
                <span className="spacer" />
                <span className="card-count">{openCount}</span>
              </div>
              <div className="quad-list">
                {list.map((t) => (
                  <QuadCard key={t.id} task={t} today={today} onMove={(qq) => move(t.id, qq)} />
                ))}
                {!list.length && <div className="quad-empty">Drop tasks here</div>}
              </div>
              <label className="inline-add">
                <span className="plus" aria-hidden>
                  <Plus size={16} />
                </span>
                <input
                  value={drafts[q.id] ?? ''}
                  placeholder={`Add to ${q.title}`}
                  aria-label={`Add task to ${q.title}`}
                  onChange={(e) => setDrafts({ ...drafts, [q.id]: e.target.value })}
                  onKeyDown={(e) => {
                    const v = (drafts[q.id] ?? '').trim();
                    if (e.key === 'Enter' && v) {
                      setDrafts({ ...drafts, [q.id]: '' });
                      void addTask({ title: v, urgent: q.urgent, important: q.important });
                    }
                  }}
                />
              </label>
            </section>
          );
        })}
      </div>
      <p className="muted small" style={{ marginTop: 12 }}>
        Drag tasks between quadrants, or focus a task and press 1–4.
      </p>
    </div>
  );
}

export function TasksView() {
  const mode = useApp((s) => s.taskMode);
  const set = useApp((s) => s.set);
  const tasks = useApp((s) => s.tasks);
  const today = useToday();
  const [showCompleted, setShowCompleted] = useState(false);
  const open = tasks.filter((t) => !t.done).length;
  const doneTodayCount = tasks.filter((t) => doneToday(t, today)).length;
  const overdue = tasks.filter((t) => !t.done && t.due && t.due < today).length;

  return (
    <div className="page" data-testid="tasks">
      <div className="page-head">
        <div>
          <h1 className="page-title">Tasks</h1>
          <p className="page-sub">
            {open} open · {doneTodayCount} done today
            {overdue ? ` · ${overdue} overdue` : ''}
          </p>
        </div>
        <span className="spacer" />
        <label className="row small muted" style={{ cursor: 'pointer' }}>
          <input
            type="checkbox"
            className="switch"
            checked={showCompleted}
            onChange={(e) => setShowCompleted(e.target.checked)}
          />
          Show completed
        </label>
        <div className="seg" role="group" aria-label="Task view">
          <button aria-pressed={mode === 'list'} onClick={() => set({ taskMode: 'list' })} data-testid="mode-list">
            <List size={15} /> List
          </button>
          <button aria-pressed={mode === 'matrix'} onClick={() => set({ taskMode: 'matrix' })} data-testid="mode-matrix">
            <LayoutGrid size={15} /> Matrix
          </button>
        </div>
      </div>
      <AddBar today={today} />
      {mode === 'list' ? (
        <ListMode today={today} showCompleted={showCompleted} />
      ) : (
        <MatrixMode today={today} showCompleted={showCompleted} />
      )}
    </div>
  );
}
