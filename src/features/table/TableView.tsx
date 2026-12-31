import { useId, useMemo, useRef, useState } from "react";
import {
  TASK_STATUSES,
  statusBattery,
  type TaskLike,
  type TaskStatus,
} from "../tasks/model.ts";
import {
  CUSTOM_COLUMN_TYPES,
  CUSTOM_COLUMN_TYPE_LABELS,
  formatCellValue,
  parseCellInput,
  validateColumnInput,
  type CustomColumn,
  type CustomColumnInput,
  type CustomColumnType,
  type CustomValue,
} from "./model.ts";
import "./TableView.css";

export interface TableBoard {
  id: string;
  name: string;
  color: string;
}

export type TableValues = Readonly<
  Record<string, Readonly<Record<string, CustomValue | null>>>
>;

export interface TableViewProps {
  board: TableBoard;
  tasks: readonly TaskLike[];
  columns: readonly CustomColumn[];
  values?: TableValues;
  onOpenTask?: (task: TaskLike) => void;
  onStatusChange?: (task: TaskLike, status: TaskStatus) => void;
  onCellChange?: (
    task: TaskLike,
    column: CustomColumn,
    value: CustomValue | null,
  ) => void;
  onAddTask?: () => void;
  onAddColumn?: (input: CustomColumnInput) => void;
  onDeleteColumn?: (column: CustomColumn) => void;
}

const PRIORITY_CLASS: Record<string, string> = {
  Alta: "is-high",
  Média: "is-medium",
  Baixa: "is-low",
};

function formatDue(task: TaskLike): string {
  if (!task.dueDate) return "—";
  const [year, month, day] = task.dueDate.split("-");
  const date = `${day}/${month}/${year}`;
  return task.dueTime ? `${date} ${task.dueTime}` : date;
}

export function TableView({
  board,
  tasks,
  columns,
  values = {},
  onOpenTask,
  onStatusChange,
  onCellChange,
  onAddTask,
  onAddColumn,
  onDeleteColumn,
}: TableViewProps) {
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [addingColumn, setAddingColumn] = useState(false);
  const [columnName, setColumnName] = useState("");
  const [columnType, setColumnType] = useState<CustomColumnType>("text");
  const [columnOptions, setColumnOptions] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const errorId = useId();
  const newColumnId = useId();
  const cellRefs = useRef(new Map<string, HTMLButtonElement>());
  const addColumnRef = useRef<HTMLButtonElement>(null);

  const orderedColumns = useMemo(
    () => [...columns].sort((a, b) => a.order - b.order),
    [columns],
  );
  const battery = statusBattery(tasks);

  function startEdit(task: TaskLike, column: CustomColumn) {
    const value = values[task.id]?.[column.id] ?? null;
    setEditing(`${task.id}:${column.id}`);
    setDraft(
      value?.kind === "date" || value?.kind === "number"
        ? String(value.value)
        : formatCellValue(value),
    );
    setError(null);
  }

  function commitEdit(task: TaskLike, column: CustomColumn) {
    const result = parseCellInput(column, draft);
    if (!result.ok) {
      setError(result.errors[0] ?? "Valor inválido.");
      return;
    }
    onCellChange?.(task, column, result.value);
    setEditing(null);
    setError(null);
    requestAnimationFrame(() =>
      cellRefs.current.get(`${task.id}:${column.id}`)?.focus(),
    );
  }

  function cancelEdit(task: TaskLike, column: CustomColumn) {
    setEditing(null);
    setError(null);
    requestAnimationFrame(() =>
      cellRefs.current.get(`${task.id}:${column.id}`)?.focus(),
    );
  }

  function submitColumn() {
    const input: CustomColumnInput = {
      boardId: board.id,
      name: columnName,
      type: columnType,
      order: orderedColumns.length,
      ...(columnType === "choice"
        ? {
            options: columnOptions
              .split(",")
              .map((option) => option.trim())
              .filter(Boolean),
          }
        : {}),
    };
    const result = validateColumnInput(input, orderedColumns);
    if (!result.ok) {
      setError(result.errors[0] ?? "Coluna inválida.");
      return;
    }
    onAddColumn?.(result.value);
    setAddingColumn(false);
    requestAnimationFrame(() => addColumnRef.current?.focus());
    setColumnName("");
    setColumnOptions("");
    setError(null);
  }

  return (
    <section className="table-view" aria-label={`Tabela do quadro ${board.name}`}>
      <header className="table-view__group">
        <span className="table-view__dot" style={{ background: board.color }} aria-hidden="true" />
        <h2 style={{ color: board.color }}>{board.name}</h2>
        <span className="table-view__count">{tasks.length} itens</span>
        <span
          className="table-view__battery"
          role="img"
          aria-label={`Bateria de status: ${Math.round(battery.done * 100)}% feito, ${Math.round(battery.doing * 100)}% fazendo, ${Math.round(battery.todo * 100)}% a fazer`}
        >
          <i style={{ width: `${battery.done * 100}%` }} className="is-done" />
          <i style={{ width: `${battery.doing * 100}%` }} className="is-doing" />
          <i style={{ width: `${battery.todo * 100}%` }} className="is-todo" />
        </span>
      </header>

      {error ? (
        <p id={errorId} className="table-view__error" role="alert">
          {error}
        </p>
      ) : null}

      <div className="table-view__scroll">
        <table className="table-view__table">
          <caption className="table-view__sr">
            Tarefas do quadro {board.name}: nome, status, prazo, prioridade
            {orderedColumns.length > 0
              ? ` e colunas ${orderedColumns.map((c) => c.name).join(", ")}`
              : ""}
            .
          </caption>
          <thead>
            <tr>
              <th scope="col" className="is-sticky">Nome</th>
              <th scope="col">Status</th>
              <th scope="col">Prazo</th>
              <th scope="col">Prioridade</th>
              {orderedColumns.map((column) => (
                <th scope="col" key={column.id}>
                  <span className="table-view__column-head">
                    {column.name}
                    {onDeleteColumn ? (
                      confirmDeleteId === column.id ? (
                        <button
                          type="button"
                          className="table-view__confirm-delete"
                          aria-label={`Confirmar exclusão da coluna ${column.name} e dos valores dela`}
                          onClick={() => {
                            setConfirmDeleteId(null);
                            onDeleteColumn(column);
                          }}
                          onBlur={() => setConfirmDeleteId(null)}
                        >
                          Excluir?
                        </button>
                      ) : (
                        <button
                          type="button"
                          aria-label={`Excluir coluna ${column.name}`}
                          onClick={() => setConfirmDeleteId(column.id)}
                        >
                          <span aria-hidden="true">×</span>
                        </button>
                      )
                    ) : null}
                  </span>
                </th>
              ))}
              {onAddColumn ? (
                <th scope="col" className="is-add">
                  <button
                    ref={addColumnRef}
                    type="button"
                    aria-label="Adicionar coluna"
                    aria-expanded={addingColumn}
                    aria-controls={newColumnId}
                    onClick={() => setAddingColumn((open) => !open)}
                  >
                    <span aria-hidden="true">+</span>
                  </button>
                </th>
              ) : null}
            </tr>
          </thead>
          <tbody>
            {tasks.map((task) => (
              <tr key={task.id}>
                <th
                  scope="row"
                  className={`is-sticky table-view__name${task.status === "Feito" ? " is-done" : ""}`}
                  style={{ boxShadow: `inset 5px 0 0 ${board.color}` }}
                >
                  <button
                    type="button"
                    title={task.name}
                    aria-label={`Abrir detalhes de ${task.name}`}
                    onClick={() => onOpenTask?.(task)}
                  >
                    {task.name}
                  </button>
                </th>
                <td className="is-full">
                  <select
                    aria-label={`Status de ${task.name}`}
                    className={`table-view__status is-${task.status === "A fazer" ? "todo" : task.status === "Fazendo" ? "doing" : task.status === "Feito" ? "done" : "archived"}`}
                    value={task.status}
                    disabled={!onStatusChange}
                    onChange={(event) =>
                      onStatusChange?.(task, event.target.value as TaskStatus)
                    }
                  >
                    {TASK_STATUSES.map((status) => (
                      <option key={status} value={status}>
                        {status}
                      </option>
                    ))}
                  </select>
                </td>
                <td className={`table-view__due${task.dueDate && task.dueDate < new Date().toLocaleDateString("en-CA", { timeZone: "America/Fortaleza" }) && task.status !== "Feito" && task.status !== "Arquivo" ? " is-late" : ""}`}>{formatDue(task)}</td>
                <td className="is-full">
                  {task.priority ? (
                    <span
                      className={`table-view__priority ${PRIORITY_CLASS[task.priority] ?? ""}`}
                    >
                      {task.priority}
                    </span>
                  ) : (
                    "—"
                  )}
                </td>
                {orderedColumns.map((column) => {
                  const key = `${task.id}:${column.id}`;
                  const value = values[task.id]?.[column.id] ?? null;
                  return (
                    <td key={column.id}>
                      {editing === key ? (
                        column.type === "choice" ? (
                          <select
                            autoFocus
                            aria-label={`${column.name} de ${task.name}`}
                            aria-invalid={error ? true : undefined}
                            aria-describedby={error ? errorId : undefined}
                            value={draft}
                            onChange={(event) => setDraft(event.target.value)}
                            onBlur={() => commitEdit(task, column)}
                            onKeyDown={(event) => {
                              if (event.key === "Escape") cancelEdit(task, column);
                            }}
                          >
                            <option value="">—</option>
                            {(column.options ?? []).map((option) => (
                              <option key={option} value={option}>
                                {option}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <input
                            autoFocus
                            aria-label={`${column.name} de ${task.name}`}
                            aria-invalid={error ? true : undefined}
                            aria-describedby={error ? errorId : undefined}
                            type={
                              column.type === "date"
                                ? "date"
                                : column.type === "number"
                                  ? "text"
                                  : "text"
                            }
                            inputMode={
                              column.type === "number" ? "decimal" : undefined
                            }
                            value={draft}
                            onChange={(event) => setDraft(event.target.value)}
                            onBlur={() => commitEdit(task, column)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") commitEdit(task, column);
                              if (event.key === "Escape") cancelEdit(task, column);
                            }}
                          />
                        )
                      ) : (
                        <button
                          ref={(el) => {
                            if (el) cellRefs.current.set(key, el);
                            else cellRefs.current.delete(key);
                          }}
                          type="button"
                          className="table-view__cell"
                          disabled={!onCellChange}
                          aria-label={`Editar ${column.name} de ${task.name}, valor atual: ${formatCellValue(value) || "vazio"}`}
                          onClick={() => startEdit(task, column)}
                        >
                          {formatCellValue(value) || "—"}
                        </button>
                      )}
                    </td>
                  );
                })}
                {onAddColumn ? <td aria-hidden="true" /> : null}
              </tr>
            ))}
            {tasks.length === 0 ? (
              <tr>
                <td className="table-view__empty" colSpan={5 + orderedColumns.length}>
                  Nenhuma tarefa neste quadro.
                </td>
              </tr>
            ) : null}
          </tbody>
        </table>
      </div>

      {addingColumn ? (
        <form
          id={newColumnId}
          className="table-view__new-column"
          onSubmit={(event) => {
            event.preventDefault();
            submitColumn();
          }}
        >
          <label>
            Nome da coluna
            <input
              autoFocus
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              value={columnName}
              maxLength={40}
              onChange={(event) => setColumnName(event.target.value)}
            />
          </label>
          <label>
            Tipo
            <select
              value={columnType}
              onChange={(event) =>
                setColumnType(event.target.value as CustomColumnType)
              }
            >
              {CUSTOM_COLUMN_TYPES.map((type) => (
                <option key={type} value={type}>
                  {CUSTOM_COLUMN_TYPE_LABELS[type]}
                </option>
              ))}
            </select>
          </label>
          {columnType === "choice" ? (
            <label>
              Opções, separadas por vírgula
              <input
                value={columnOptions}
                onChange={(event) => setColumnOptions(event.target.value)}
              />
            </label>
          ) : null}
          <button type="submit">Criar coluna</button>
          <button
            type="button"
            onClick={() => {
              setAddingColumn(false);
              setError(null);
              requestAnimationFrame(() => addColumnRef.current?.focus());
            }}
          >
            Cancelar
          </button>
        </form>
      ) : null}

      {onAddTask ? (
        <button type="button" className="table-view__add" onClick={onAddTask}>
          + Adicionar item
        </button>
      ) : null}
    </section>
  );
}
