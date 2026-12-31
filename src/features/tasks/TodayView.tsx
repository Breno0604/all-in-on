import { useEffect, useRef, useState } from "react";
import { StatusSlab } from "../../shared/ui/StatusSlab";
import {
  groupByBoard,
  isOverdue,
  selectTodayTasks,
  statusBattery,
  type TaskLike,
} from "./model";
import "./today.css";

export interface TodayBoard {
  id: string;
  name: string;
  color: string;
  order: number;
}

export interface TodayViewProps<T extends TaskLike = TaskLike> {
  boards: readonly TodayBoard[];
  tasks: readonly T[];
  /** Data local do aparelho, AAAA-MM-DD. */
  today: string;
  onToggleDone: (task: T) => void;
  onOpen: (task: T) => void;
}

function dueLabel(task: TaskLike, today: string): string {
  if (!task.dueDate) return "";
  const [, month, day] = task.dueDate.split("-");
  const base = task.dueDate === today ? "Hoje" : `${day}/${month}`;
  return task.dueTime ? `${base} · ${task.dueTime}` : base;
}

export function TodayView<T extends TaskLike>({
  boards,
  tasks,
  today,
  onToggleDone,
  onOpen,
}: TodayViewProps<T>) {
  // Concluir colapsa a linha antes de sair: os vizinhos sobem deslizando,
  // não pulam de uma vez (piscada/deslocamento brusco).
  const [leaving, setLeaving] = useState<{ id: string; height: number; active: boolean } | null>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  function toggle(task: T) {
    if (leaving) return;
    const el = document.querySelector<HTMLElement>(`[data-today-task="${task.id}"]`);
    if (!el || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onToggleDone(task);
      return;
    }
    // Duas fases: fixa a altura atual, no frame seguinte colapsa.
    setLeaving({ id: task.id, height: el.offsetHeight, active: false });
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        setLeaving((cur) => (cur?.id === task.id ? { ...cur, active: true } : cur)),
      ),
    );
    timer.current = window.setTimeout(() => {
      setLeaving(null);
      onToggleDone(task);
    }, 290);
  }
  const visible = selectTodayTasks(tasks, today);
  const grouped = groupByBoard(visible);
  const orderedBoards = [...boards].sort((a, b) => a.order - b.order);
  const boardById = new Map(orderedBoards.map((b) => [b.id, b]));
  // Quadros conhecidos na ordem deles; tarefas de quadro desconhecido ao fim.
  const groupIds = [
    ...orderedBoards.filter((b) => grouped.has(b.id)).map((b) => b.id),
    ...[...grouped.keys()].filter((id) => !boardById.has(id)),
  ];

  if (visible.length === 0) {
    return (
      <section className="today" aria-label="Tarefas de hoje">
        <p className="today-empty">Nada para hoje. Dia livre.</p>
      </section>
    );
  }

  return (
    <section className="today" aria-label="Tarefas de hoje">
      {groupIds.map((boardId) => {
        const board = boardById.get(boardId);
        const items = grouped.get(boardId) ?? [];
        const battery = statusBattery(tasks.filter((t) => t.boardId === boardId));
        const color = board?.color ?? "#676879";
        return (
          <div key={boardId} className="today-group">
            <div className="today-group-head">
              <span className="today-group-dot" style={{ background: color }} aria-hidden="true" />
              <h2>{board?.name ?? "Sem quadro"}</h2>
              <span className="today-count">
                {items.length} {items.length === 1 ? "item" : "itens"}
              </span>
              <span
                className="today-battery"
                role="img"
                aria-label={`Status do quadro: ${Math.round(battery.done * 100)}% feito, ${Math.round(battery.doing * 100)}% fazendo, ${Math.round(battery.todo * 100)}% a fazer`}
              >
                <i style={{ width: `${battery.done * 100}%`, background: "#00c875" }} />
                <i style={{ width: `${battery.doing * 100}%`, background: "#fdab3d" }} />
                <i style={{ width: `${battery.todo * 100}%`, background: "#c4c4c4" }} />
              </span>
            </div>
            <ul className="today-list">
              {items.map((task) => {
                const overdue = isOverdue(task, today);
                return (
                  <li
                    key={task.id}
                    data-today-task={task.id}
                    className={`today-task${leaving?.id === task.id && leaving.active ? " is-leaving" : ""}`}
                    style={{
                      borderLeftColor: color,
                      ...(leaving?.id === task.id ? { height: leaving.height } : {}),
                    }}
                  >
                    <button
                      type="button"
                      className="today-check"
                      aria-pressed={task.status === "Feito"}
                      aria-label={task.status === "Feito" ? `Reabrir “${task.name}”` : `Marcar “${task.name}” como concluída`}
                      onClick={() => toggle(task)}
                    >
                      <span aria-hidden="true">{task.status === "Feito" ? "✓" : ""}</span>
                    </button>
                    <button
                      type="button"
                      className="today-open"
                      aria-label={`Abrir detalhes de ${task.name}`}
                      onClick={() => onOpen(task)}
                    >
                      <span className="today-name" title={task.name}>{task.name}</span>
                      <span className={overdue ? "today-due today-due--overdue" : "today-due"}>
                        {overdue ? "Atrasada · " : ""}
                        {dueLabel(task, today)}
                      </span>
                    </button>
                    <span className="today-status">
                      <StatusSlab status={task.status} />
                    </span>
                    {task.priority ? (
                      <span className={`today-prio today-prio--${task.priority === "Média" ? "media" : task.priority.toLowerCase()}`}>
                        {task.priority}
                      </span>
                    ) : (
                      <span className="today-prio" aria-hidden="true" />
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </section>
  );
}
