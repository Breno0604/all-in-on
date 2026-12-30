import { useMemo, useState, type DragEvent } from "react";
import { groupByStatus, KANBAN_STATUSES, type KanbanStatus } from "./model";
import { STATUS_COLORS, type TaskLike } from "../tasks/model";
import "./KanbanView.css";

export interface KanbanTaskItem extends TaskLike {
  boardColor?: string;
}

export interface KanbanViewProps {
  tasks: readonly KanbanTaskItem[];
  /** Move persistindo status e posição; índice é a posição na coluna destino. */
  onMove: (taskId: string, status: KanbanStatus, index: number) => void;
  onOpen?: (task: KanbanTaskItem) => void;
  /** Criar cartão já nascendo no status da coluna. */
  onAdd?: (status: KanbanStatus) => void;
}

const PRIORITY_CLASS = { Alta: "alta", Média: "media", Baixa: "baixa" } as const;

function formatDue(task: KanbanTaskItem): string | null {
  if (!task.dueDate) return null;
  const [, month, day] = task.dueDate.split("-");
  return `${day}/${month}${task.dueTime ? ` ${task.dueTime}` : ""}`;
}

export function KanbanView({ tasks, onMove, onOpen, onAdd }: KanbanViewProps) {
  const columns = useMemo(() => groupByStatus(tasks), [tasks]);
  const [dragId, setDragId] = useState<string | null>(null);
  const [overStatus, setOverStatus] = useState<KanbanStatus | null>(null);
  const [announcement, setAnnouncement] = useState("");

  function drop(event: DragEvent, status: KanbanStatus, index?: number) {
    event.preventDefault();
    const id = event.dataTransfer.getData("text/plain") || dragId;
    setDragId(null);
    setOverStatus(null);
    if (!id) return;
    const target = index ?? columns[status].filter((t) => t.id !== id).length;
    onMove(id, status, target);
  }

  return (
    <div className="kanban" role="region" aria-label="Kanban">
      <p className="kanban-sr" role="status">{announcement}</p>
      {KANBAN_STATUSES.map((status) => {
        const cards = columns[status];
        return (
          <section
            key={status}
            className={`kanban-col${overStatus === status ? " is-over" : ""}`}
            style={{ "--col-color": STATUS_COLORS[status] } as React.CSSProperties}
            aria-label={`${status}, ${cards.length} ${cards.length === 1 ? "tarefa" : "tarefas"}`}
            onDragOver={(e) => {
              e.preventDefault();
              setOverStatus(status);
            }}
            onDragLeave={() => setOverStatus(null)}
            onDrop={(e) => drop(e, status)}
          >
            <header className="kanban-col-head">
              <span className="kanban-dot" aria-hidden="true" />
              <h2>{status}</h2>
              <span className="kanban-count" aria-hidden="true">
                {cards.length}
              </span>
            </header>

            <div className="kanban-cards">
              {cards.map((task, index) => {
                const due = formatDue(task);
                return (
                  <article
                    key={task.id}
                    className={`kanban-card${dragId === task.id ? " is-dragging" : ""}`}
                    style={
                      task.boardColor
                        ? ({ "--stripe": task.boardColor } as React.CSSProperties)
                        : undefined
                    }
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", task.id);
                      e.dataTransfer.effectAllowed = "move";
                      setDragId(task.id);
                    }}
                    onDragEnd={() => {
                      setDragId(null);
                      setOverStatus(null);
                    }}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.stopPropagation();
                      drop(e, status, index);
                    }}
                  >
                    <button
                      type="button"
                      className="kanban-card-open"
                      onClick={() => onOpen?.(task)}
                      aria-label={`Abrir detalhes de ${task.name}${due ? `, prazo ${due}` : ""}${task.priority ? `, prioridade ${task.priority}` : ""}`}
                    >
                      <span className="kanban-card-name">{task.name}</span>
                      {(due || task.priority) && (
                        <span className="kanban-card-meta">
                          {due && <span className="kanban-due">{due}</span>}
                          {task.priority && (
                            <span className={`kanban-prio kanban-prio--${PRIORITY_CLASS[task.priority]}`}>
                              {task.priority}
                            </span>
                          )}
                        </span>
                      )}
                    </button>
                    <label className="kanban-move">
                      <span>Mover para</span>
                      <select
                        value={status}
                        aria-label={`Mover ${task.name} para outra coluna`}
                        onChange={(e) => {
                          const next = e.target.value as KanbanStatus;
                          setAnnouncement(`${task.name} movida para ${next}.`);
                          onMove(task.id, next, columns[next].length);
                        }}
                      >
                        {KANBAN_STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                  </article>
                );
              })}
              {cards.length === 0 && <p className="kanban-empty">Nada aqui</p>}
            </div>

            {onAdd && (
              <button
                type="button"
                className="kanban-add"
                onClick={() => onAdd(status)}
                aria-label={`Adicionar cartão em ${status}`}
              >
                + Cartão
              </button>
            )}
          </section>
        );
      })}
    </div>
  );
}
