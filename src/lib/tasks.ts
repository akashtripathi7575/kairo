import type { Goal, ISODate, Task } from '@shared/types';

export type Quadrant = 'do' | 'schedule' | 'delegate' | 'drop';

export const QUADRANTS: Array<{ id: Quadrant; title: string; hint: string; urgent: boolean; important: boolean; key: string }> = [
  { id: 'do', title: 'Do first', hint: 'Urgent and important', urgent: true, important: true, key: '1' },
  { id: 'schedule', title: 'Schedule', hint: 'Important, not urgent', urgent: false, important: true, key: '2' },
  { id: 'delegate', title: 'Delegate', hint: 'Urgent, not important', urgent: true, important: false, key: '3' },
  { id: 'drop', title: 'Eliminate', hint: 'Neither urgent nor important', urgent: false, important: false, key: '4' },
];

export const quadrantOf = (t: Pick<Task, 'urgent' | 'important'>): Quadrant =>
  t.urgent ? (t.important ? 'do' : 'delegate') : t.important ? 'schedule' : 'drop';

export const quadrantInfo = (q: Quadrant) => QUADRANTS.find((x) => x.id === q)!;

const RANK: Record<Quadrant, number> = { do: 0, schedule: 1, delegate: 2, drop: 3 };

export function compareTasks(a: Task, b: Task): number {
  if (a.done !== b.done) return a.done ? 1 : -1;
  const q = RANK[quadrantOf(a)] - RANK[quadrantOf(b)];
  if (q) return q;
  if (a.due !== b.due) {
    if (!a.due) return 1;
    if (!b.due) return -1;
    return a.due < b.due ? -1 : 1;
  }
  return a.sort - b.sort;
}

/** Planned for today (or carried over), or due today / overdue. */
export function isTodayTask(t: Task, today: ISODate): boolean {
  return (!!t.plannedFor && t.plannedFor <= today) || (!!t.due && t.due <= today);
}

/** Today's priorities: open tasks for today plus the ones finished today. */
export function todayPriorities(tasks: Task[], today: ISODate): Task[] {
  return tasks
    .filter((t) => {
      if (!isTodayTask(t, today)) return false;
      return !t.done || doneToday(t, today);
    })
    .sort(compareTasks);
}

function localDay(iso: string): ISODate {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function doneToday(t: Task, today: ISODate) {
  return t.done && !!t.doneAt && localDay(t.doneAt) === today;
}

export interface GoalProgress {
  done: number;
  total: number;
  ratio: number;
  complete: boolean;
}

export function goalProgress(goal: Goal, tasks: Task[]): GoalProgress {
  const linked = tasks.filter((t) => t.goalId === goal.id);
  const done = linked.filter((t) => t.done).length;
  const total = linked.length;
  if (!total) return { done: 0, total: 0, ratio: goal.done ? 1 : 0, complete: goal.done };
  return { done, total, ratio: done / total, complete: done === total || goal.done };
}

export function progressLabel(p: GoalProgress): string {
  if (!p.total) return p.complete ? 'Complete' : 'No tasks linked yet';
  return `${p.done} of ${p.total} ${p.total === 1 ? 'task' : 'tasks'} complete`;
}
