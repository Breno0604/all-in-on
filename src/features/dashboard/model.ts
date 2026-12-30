// Indicadores do painel, calculados das tarefas reais. Funções puras:
// recebem dados e a data de referência, nunca leem relógio nem rede.

export type TaskStatus = "A fazer" | "Fazendo" | "Feito" | "Arquivo";

export interface DashboardBoard {
  _id: string;
  name: string;
  color: string;
  order: number;
}

export interface DashboardTask {
  _id: string;
  boardId: string;
  status: TaskStatus;
  dueDate?: string; // AAAA-MM-DD
  completedAt?: number; // timestamp ms
}

export interface StatusCounts {
  todo: number;
  doing: number;
  done: number;
  archived: number;
}

export interface BoardIndicators {
  boardId: string;
  name: string;
  color: string;
  open: number;
  today: number;
  overdue: number;
  status: StatusCounts;
  /** Proporções 0..1 de A fazer/Fazendo/Feito sobre tarefas não arquivadas. */
  battery: { todo: number; doing: number; done: number };
}

export interface DashboardIndicators {
  today: number;
  overdue: number;
  completedThisWeek: number;
  open: number;
  status: StatusCounts;
  battery: { todo: number; doing: number; done: number };
  byBoard: BoardIndicators[];
}

const DAY_MS = 86_400_000;

/** Segunda-feira (AAAA-MM-DD) da semana que contém a data dada. */
export function weekStart(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  const utc = Date.UTC(y!, m! - 1, d!);
  const dow = new Date(utc).getUTCDay(); // 0 domingo
  const offset = (dow + 6) % 7;
  return new Date(utc - offset * DAY_MS).toISOString().slice(0, 10);
}

function isOpen(task: DashboardTask): boolean {
  return task.status === "A fazer" || task.status === "Fazendo";
}

function batteryOf(status: StatusCounts): BoardIndicators["battery"] {
  const total = status.todo + status.doing + status.done;
  if (total === 0) return { todo: 0, doing: 0, done: 0 };
  return {
    todo: status.todo / total,
    doing: status.doing / total,
    done: status.done / total,
  };
}

function countStatus(tasks: DashboardTask[]): StatusCounts {
  const counts: StatusCounts = { todo: 0, doing: 0, done: 0, archived: 0 };
  for (const task of tasks) {
    if (task.status === "A fazer") counts.todo += 1;
    else if (task.status === "Fazendo") counts.doing += 1;
    else if (task.status === "Feito") counts.done += 1;
    else counts.archived += 1;
  }
  return counts;
}

/**
 * Indicadores reais do painel.
 * @param today data local de hoje, AAAA-MM-DD
 */
export function dashboardIndicators(
  boards: DashboardBoard[],
  tasks: DashboardTask[],
  today: string,
): DashboardIndicators {
  const start = weekStart(today);
  const weekStartMs = Date.parse(`${start}T00:00:00Z`);
  const weekEndMs = weekStartMs + 7 * DAY_MS;

  const todayCount = tasks.filter((t) => isOpen(t) && t.dueDate === today).length;
  const overdue = tasks.filter(
    (t) => isOpen(t) && t.dueDate !== undefined && t.dueDate < today,
  ).length;
  const completedThisWeek = tasks.filter(
    (t) =>
      t.status === "Feito" &&
      t.completedAt !== undefined &&
      t.completedAt >= weekStartMs &&
      t.completedAt < weekEndMs,
  ).length;

  const status = countStatus(tasks);

  const byBoard = [...boards]
    .sort((a, b) => a.order - b.order)
    .map((board) => {
      const own = tasks.filter((t) => t.boardId === board._id);
      const ownStatus = countStatus(own);
      return {
        boardId: board._id,
        name: board.name,
        color: board.color,
        open: own.filter(isOpen).length,
        today: own.filter((t) => isOpen(t) && t.dueDate === today).length,
        overdue: own.filter(
          (t) => isOpen(t) && t.dueDate !== undefined && t.dueDate < today,
        ).length,
        status: ownStatus,
        battery: batteryOf(ownStatus),
      };
    });

  return {
    today: todayCount,
    overdue,
    completedThisWeek,
    open: tasks.filter(isOpen).length,
    status,
    battery: batteryOf(status),
    byBoard,
  };
}
