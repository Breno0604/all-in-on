/**
 * Modelo puro do kanban: agrupar por status, ordenar e mover.
 * Sem UI, sem rede, sem banco. Toda função é pura e não altera a entrada.
 */

export const KANBAN_STATUSES = [
  "A fazer",
  "Fazendo",
  "Feito",
  "Arquivo",
] as const;

export type KanbanStatus = (typeof KANBAN_STATUSES)[number];

/** Mínimo que o kanban precisa de uma tarefa. Campos extras passam intactos. */
export interface KanbanTask {
  id: string;
  status: KanbanStatus;
  order: number;
}

export type KanbanColumns<T extends KanbanTask> = Record<KanbanStatus, T[]>;

function compareTasks<T extends KanbanTask>(a: T, b: T): number {
  if (a.order !== b.order) return a.order - b.order;
  // Desempate determinístico: mesma ordem nunca embaralha entre renderizações.
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/**
 * Agrupa as tarefas nas quatro colunas fixas, cada uma ordenada por `order`.
 * Coluna vazia vem como lista vazia, nunca ausente.
 */
export function groupByStatus<T extends KanbanTask>(
  tasks: readonly T[],
): KanbanColumns<T> {
  const columns: KanbanColumns<T> = {
    "A fazer": [],
    Fazendo: [],
    Feito: [],
    Arquivo: [],
  };
  for (const task of tasks) {
    columns[task.status].push(task);
  }
  for (const status of KANBAN_STATUSES) {
    columns[status].sort(compareTasks);
  }
  return columns;
}

/** Próxima ordem livre no fim de uma coluna (para cartão novo nascer por último). */
export function nextOrder<T extends KanbanTask>(
  tasks: readonly T[],
  status: KanbanStatus,
): number {
  let max = -1;
  for (const task of tasks) {
    if (task.status === status && task.order > max) max = task.order;
  }
  return max + 1;
}

/**
 * Move uma tarefa para `toStatus`, na posição `toIndex` da coluna de destino
 * (padrão: fim da coluna). Índice fora do intervalo é limitado às bordas.
 *
 * As colunas de origem e destino têm a ordem renumerada de forma sequencial
 * (0, 1, 2, ...), então o resultado é determinístico e pronto para persistir.
 * Tarefa inexistente: devolve cópia sem alteração.
 */
export function moveTask<T extends KanbanTask>(
  tasks: readonly T[],
  taskId: string,
  toStatus: KanbanStatus,
  toIndex?: number,
): T[] {
  const moving = tasks.find((task) => task.id === taskId);
  if (!moving) return [...tasks];

  const columns = groupByStatus(tasks);
  const fromStatus = moving.status;

  columns[fromStatus] = columns[fromStatus].filter(
    (task) => task.id !== taskId,
  );

  const destination = columns[toStatus];
  const index =
    toIndex === undefined
      ? destination.length
      : Math.min(Math.max(Math.trunc(toIndex), 0), destination.length);
  destination.splice(index, 0, { ...moving, status: toStatus });

  const renumbered = new Map<string, T>();
  for (const status of new Set([fromStatus, toStatus])) {
    columns[status].forEach((task, position) => {
      renumbered.set(task.id, { ...task, order: position });
    });
  }

  return tasks.map((task) => renumbered.get(task.id) ?? task);
}
