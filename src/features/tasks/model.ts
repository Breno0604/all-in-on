export const TASK_STATUSES = ["A fazer", "Fazendo", "Feito", "Arquivo"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export type TaskPriority = "Alta" | "Média" | "Baixa";

export interface TaskLike {
  id: string;
  boardId: string;
  name: string;
  status: TaskStatus;
  priority?: TaskPriority;
  dueDate?: string; // AAAA-MM-DD
  dueTime?: string; // HH:mm
  order: number;
  completedAt?: number;
}

export const STATUS_COLORS: Record<TaskStatus, string> = {
  "A fazer": "#c4c4c4",
  Fazendo: "#fdab3d",
  Feito: "#00c875",
  Arquivo: "#676879",
};

export function isOpen(task: TaskLike): boolean {
  return task.status === "A fazer" || task.status === "Fazendo";
}

export function isOverdue(task: TaskLike, today: string): boolean {
  return isOpen(task) && task.dueDate !== undefined && task.dueDate < today;
}

export function isDueToday(task: TaskLike, today: string): boolean {
  return isOpen(task) && task.dueDate === today;
}

/** Tela Hoje: atrasadas primeiro, depois as de hoje; dentro de cada grupo,
 *  por data, horário (sem horário por último) e ordem manual. */
export function selectTodayTasks<T extends TaskLike>(tasks: readonly T[], today: string): T[] {
  return tasks
    .filter((t) => isOverdue(t, today) || isDueToday(t, today))
    .sort((a, b) => {
      const groupA = isOverdue(a, today) ? 0 : 1;
      const groupB = isOverdue(b, today) ? 0 : 1;
      if (groupA !== groupB) return groupA - groupB;
      const dateCmp = (a.dueDate ?? "").localeCompare(b.dueDate ?? "");
      if (dateCmp !== 0) return dateCmp;
      const timeCmp = (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99");
      if (timeCmp !== 0) return timeCmp;
      return a.order - b.order;
    });
}

export function groupByBoard<T extends TaskLike>(tasks: readonly T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const task of tasks) {
    const list = groups.get(task.boardId);
    if (list) list.push(task);
    else groups.set(task.boardId, [task]);
  }
  return groups;
}

export interface StatusCounts {
  todo: number;
  doing: number;
  done: number;
  archived: number;
  overdue: number;
  total: number;
}

export function countByStatus(tasks: readonly TaskLike[], today: string): StatusCounts {
  const counts: StatusCounts = { todo: 0, doing: 0, done: 0, archived: 0, overdue: 0, total: tasks.length };
  for (const t of tasks) {
    if (t.status === "A fazer") counts.todo += 1;
    else if (t.status === "Fazendo") counts.doing += 1;
    else if (t.status === "Feito") counts.done += 1;
    else counts.archived += 1;
    if (isOverdue(t, today)) counts.overdue += 1;
  }
  return counts;
}

/** Proporções da bateria de status (0 a 1), sem contar Arquivo. */
export function statusBattery(tasks: readonly TaskLike[]): { todo: number; doing: number; done: number } {
  const active = tasks.filter((t) => t.status !== "Arquivo");
  if (active.length === 0) return { todo: 0, doing: 0, done: 0 };
  const n = (s: TaskStatus) => active.filter((t) => t.status === s).length / active.length;
  return { todo: n("A fazer"), doing: n("Fazendo"), done: n("Feito") };
}

/** Transição de status mantendo completedAt coerente. */
export function withStatus<T extends TaskLike>(task: T, status: TaskStatus, now: number): T {
  return {
    ...task,
    status,
    completedAt: status === "Feito" ? (task.completedAt ?? now) : undefined,
  };
}

export function toggleDone<T extends TaskLike>(task: T, now: number): T {
  return withStatus(task, task.status === "Feito" ? "A fazer" : "Feito", now);
}

/** Minúsculas sem acento: "revisao" acha "Revisão" no uso diário em pt-BR. */
function fold(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function searchTasks<T extends TaskLike>(tasks: readonly T[], query: string): T[] {
  const q = fold(query.trim());
  if (!q) return [...tasks];
  return tasks.filter((t) => fold(t.name).includes(q));
}
