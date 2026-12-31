import { useCallback, useEffect, useId, useRef, useState } from "react";
import { Button } from "../../shared/ui/Button";
import {
  STATUS_COLORS,
  TASK_STATUSES,
  type TaskLike,
  type TaskPriority,
  type TaskStatus,
} from "./model";
import "./task-inspector.css";

export interface InspectorTask extends TaskLike {
  notes?: string;
}

export interface TaskInspectorPatch {
  status?: TaskStatus;
  priority?: TaskPriority | null;
  dueDate?: string | null;
  dueTime?: string | null;
  notes?: string | null;
}

export interface TaskInspectorProps<T extends InspectorTask = InspectorTask> {
  task: T | null;
  boardName?: string;
  boardColor?: string;
  saving?: boolean;
  deleting?: boolean;
  error?: string;
  onClose: () => void;
  onUpdate: (task: T, patch: TaskInspectorPatch) => void;
  onDelete: (task: T) => void;
}

const PRIORITIES: readonly TaskPriority[] = ["Alta", "Média", "Baixa"];
const FOCUSABLE =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [href], [tabindex]:not([tabindex="-1"])';

export function TaskInspector<T extends InspectorTask>(props: TaskInspectorProps<T>) {
  if (!props.task) return null;
  return <TaskInspectorPanel key={props.task.id} {...props} task={props.task} />;
}

function TaskInspectorPanel<T extends InspectorTask>({
  task,
  boardName,
  boardColor,
  saving = false,
  deleting = false,
  error,
  onClose,
  onUpdate,
  onDelete,
}: TaskInspectorProps<T> & { task: T }) {
  const titleId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [closing, setClosing] = useState(false);
  const [notes, setNotes] = useState(task.notes ?? "");

  useEffect(() => {
    restoreFocusRef.current =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    closeRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    // aria-modal exige o fundo fora do teclado e do leitor de tela:
    // marca inert em todos os irmãos dos ancestrais do painel.
    const inerted: HTMLElement[] = [];
    let node: HTMLElement | null = panelRef.current;
    while (node && node !== document.body) {
      const parent: HTMLElement | null = node.parentElement;
      if (!parent) break;
      for (const sibling of parent.children) {
        if (sibling !== node && sibling instanceof HTMLElement && !sibling.inert) {
          sibling.inert = true;
          inerted.push(sibling);
        }
      }
      node = parent;
    }
    return () => {
      document.body.style.overflow = previousOverflow;
      for (const el of inerted) el.inert = false;
      restoreFocusRef.current?.focus();
    };
  }, []);

  useEffect(() => {
    if (confirmingDelete) cancelDeleteRef.current?.focus();
  }, [confirmingDelete]);

  const busy = saving || deleting;

  const saveNotes = useCallback(() => {
    const next = notes.trim() ? notes : null;
    if (next !== (task.notes ?? null)) onUpdate(task, { notes: next });
  }, [notes, task, onUpdate]);

  // Fechar por qualquer caminho (Esc, fundo, botão) salva a nota digitada:
  // sem isso, Esc com o foco na nota perdia o texto sem aviso.
  const close = useCallback(() => {
    if (closing) return;
    saveNotes();
    setClosing(true); // saída animada; desmonta ao fim (sem sumir de repente)
    window.setTimeout(onClose, 190);
  }, [closing, saveNotes, onClose]);

  // Esc fecha mesmo com o foco fora do painel (ex.: após clicar numa área
  // não focável dele, o foco cai no body e o onKeyDown do aside não recebe).
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      if (confirmingDelete) setConfirmingDelete(false);
      else if (!busy) close();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [confirmingDelete, busy, close]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      if (confirmingDelete) setConfirmingDelete(false);
      else if (!busy) close();
      return;
    }
    if (event.key !== "Tab" || !panelRef.current) return;
    const focusable = [...panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  return (
    <div className={`task-inspector-layer${closing ? " closing" : ""}`}>
      <div
        className="task-inspector-scrim"
        aria-hidden="true"
        onClick={busy ? undefined : close}
      />
      <aside
        ref={panelRef}
        className="task-inspector"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={busy || undefined}
        onKeyDown={handleKeyDown}
      >
        <header className="task-inspector-head">
          <div className="task-inspector-heading">
            {boardName ? (
              <p className="task-inspector-board">
                <span
                  className="task-inspector-dot"
                  style={{ background: boardColor ?? "var(--color-border-strong)" }}
                  aria-hidden="true"
                />
                {boardName}
              </p>
            ) : null}
            <h2 id={titleId}>{task.name}</h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            className="task-inspector-close"
            aria-label="Fechar detalhes"
            disabled={busy}
            onClick={close}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </header>

        <div className="task-inspector-body">
          <div className="task-inspector-field">
            <label htmlFor={`${titleId}-status`}>Status</label>
            <select
              id={`${titleId}-status`}
              className="task-inspector-status"
              style={{
                background: STATUS_COLORS[task.status],
                color: task.status === "Arquivo" ? "#fff" : "#1a1a1a",
              }}
              value={task.status}
              disabled={busy}
              onChange={(event) =>
                onUpdate(task, { status: event.target.value as TaskStatus })
              }
            >
              {TASK_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </div>

          <div className="task-inspector-field">
            <label htmlFor={`${titleId}-priority`}>Prioridade</label>
            <select
              id={`${titleId}-priority`}
              className={`task-inspector-priority task-inspector-priority--${
                task.priority === "Alta"
                  ? "alta"
                  : task.priority === "Média"
                    ? "media"
                    : task.priority === "Baixa"
                      ? "baixa"
                      : "sem"
              }`}
              value={task.priority ?? ""}
              disabled={busy}
              onChange={(event) =>
                onUpdate(task, {
                  priority: event.target.value
                    ? (event.target.value as TaskPriority)
                    : null,
                })
              }
            >
              <option value="">Sem prioridade</option>
              {PRIORITIES.map((priority) => (
                <option key={priority} value={priority}>
                  {priority}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="task-inspector-due">
            <legend>Prazo</legend>
            <div className="task-inspector-field">
              <label htmlFor={`${titleId}-date`}>Data</label>
              <input
                id={`${titleId}-date`}
                type="date"
                value={task.dueDate ?? ""}
                disabled={busy}
                onChange={(event) =>
                  onUpdate(task, {
                    dueDate: event.target.value || null,
                    ...(event.target.value ? {} : { dueTime: null }),
                  })
                }
              />
            </div>
            <div className="task-inspector-field">
              <label htmlFor={`${titleId}-time`}>Hora</label>
              <input
                id={`${titleId}-time`}
                type="time"
                value={task.dueTime ?? ""}
                disabled={busy || !task.dueDate}
                onChange={(event) =>
                  onUpdate(task, { dueTime: event.target.value || null })
                }
              />
            </div>
          </fieldset>

          <div className="task-inspector-field">
            <label htmlFor={`${titleId}-notes`}>Notas</label>
            <textarea
              id={`${titleId}-notes`}
              value={notes}
              maxLength={5000}
              rows={7}
              aria-describedby={`${titleId}-notes-counter`}
              disabled={busy}
              placeholder="Escreva uma nota…"
              onChange={(event) => setNotes(event.target.value)}
              onBlur={saveNotes}
              onKeyDown={(event) => {
                if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
                  event.currentTarget.blur();
                }
              }}
            />
            <span id={`${titleId}-notes-counter`} className="task-inspector-counter">
              {notes.length}/5.000
            </span>
          </div>

          {error ? (
            <p className="task-inspector-error" role="alert">
              {error}
            </p>
          ) : null}
          {saving ? (
            <p className="task-inspector-saving" role="status">
              Salvando…
            </p>
          ) : null}
        </div>

        <footer className="task-inspector-foot">
          {confirmingDelete ? (
            <div className="task-inspector-confirm" role="group" aria-label="Confirmar exclusão">
              <p>Excluir esta tarefa? Não dá para desfazer.</p>
              <div>
                <button
                  ref={cancelDeleteRef}
                  type="button"
                  className="ui-button ui-button--secondary"
                  disabled={busy}
                  onClick={() => setConfirmingDelete(false)}
                >
                  Cancelar
                </button>
                <Button
                  variant="danger"
                  loading={deleting}
                  disabled={saving}
                  onClick={() => onDelete(task)}
                >
                  Excluir
                </Button>
              </div>
            </div>
          ) : (
            <Button
              variant="ghost"
              className="task-inspector-delete"
              disabled={busy}
              onClick={() => setConfirmingDelete(true)}
            >
              Excluir tarefa
            </Button>
          )}
        </footer>
      </aside>
    </div>
  );
}
