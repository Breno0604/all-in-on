import { useEffect, useId, useRef, useState } from "react";
import { Button } from "../../shared/ui/Button";
import "./BoardsPanel.css";

export const BOARD_COLORS = [
  { value: "#0073ea", label: "Azul" },
  { value: "#784bd1", label: "Roxo" },
  { value: "#00a8a8", label: "Verde-azulado" },
  { value: "#e85d26", label: "Laranja" },
  { value: "#d81b72", label: "Rosa" },
] as const;

export type BoardColor = (typeof BOARD_COLORS)[number]["value"];

export interface Board {
  id: string;
  name: string;
  color: string;
  order?: number;
  /** Tarefas abertas (A fazer/Fazendo), para a linha do quadro. */
  taskCount?: number;
  /** Todas as tarefas, para o aviso de exclusão não esconder concluídas. */
  totalTaskCount?: number;
}

export interface BoardsPanelProps {
  boards: readonly Board[];
  selectedBoardId?: string;
  disabled?: boolean;
  onSelect?: (boardId: string) => void;
  onCreate: (input: { name: string; color: BoardColor }) => void | Promise<void>;
  onUpdate: (
    boardId: string,
    input: { name: string; color: BoardColor },
  ) => void | Promise<void>;
  onDelete: (boardId: string) => void | Promise<void>;
}

type Mode =
  | { kind: "idle" }
  | { kind: "create" }
  | { kind: "edit"; boardId: string }
  | { kind: "delete"; boardId: string };

function asBoardColor(color: string): BoardColor {
  return (BOARD_COLORS.find((c) => c.value === color)?.value ??
    BOARD_COLORS[0].value) as BoardColor;
}

export function BoardsPanel({
  boards,
  selectedBoardId,
  disabled = false,
  onSelect,
  onCreate,
  onUpdate,
  onDelete,
}: BoardsPanelProps) {
  const [mode, setMode] = useState<Mode>({ kind: "idle" });
  const [name, setName] = useState("");
  const [color, setColor] = useState<BoardColor>(BOARD_COLORS[0].value);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [busy, setBusy] = useState(false);
  const [nameTouched, setNameTouched] = useState(false);
  const nameId = useId();
  const errorId = useId();
  const panelRef = useRef<HTMLElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const cancelDeleteRef = useRef<HTMLButtonElement>(null);
  const successTimerRef = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(successTimerRef.current), []);

  function showSuccess(message: string) {
    setSuccess(message);
    window.clearTimeout(successTimerRef.current);
    successTimerRef.current = window.setTimeout(() => setSuccess(""), 4000);
  }

  useEffect(() => {
    if (mode.kind === "delete") cancelDeleteRef.current?.focus();
  }, [mode]);

  function rememberTrigger() {
    restoreFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  const sorted = [...boards].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  function openCreate() {
    rememberTrigger();
    setName("");
    setColor(BOARD_COLORS[boards.length % BOARD_COLORS.length].value);
    setError("");
    setNameTouched(false);
    setMode({ kind: "create" });
  }

  function openEdit(board: Board) {
    rememberTrigger();
    setName(board.name);
    setColor(asBoardColor(board.color));
    setError("");
    setNameTouched(false);
    setMode({ kind: "edit", boardId: board.id });
  }

  function close() {
    setMode({ kind: "idle" });
    setError("");
    // O gatilho pode ter sumido (quadro excluído): cai no botão de novo quadro.
    requestAnimationFrame(() => {
      if (restoreFocusRef.current?.isConnected) restoreFocusRef.current.focus();
      else panelRef.current?.querySelector<HTMLElement>("[data-boards-create]")?.focus();
    });
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) { setNameTouched(true); return setError("Informe um nome para o quadro."); }
    if (trimmed.length > 60) return setError("Nome com no máximo 60 caracteres.");
    const duplicate = boards.some(
      (b) =>
        b.name.toLowerCase() === trimmed.toLowerCase() &&
        !(mode.kind === "edit" && b.id === mode.boardId),
    );
    if (duplicate) return setError("Já existe um quadro com esse nome.");
    setBusy(true);
    try {
      const wasCreate = mode.kind === "create";
      if (wasCreate) await onCreate({ name: trimmed, color });
      else if (mode.kind === "edit")
        await onUpdate(mode.boardId, { name: trimmed, color });
      close();
      showSuccess(
        wasCreate ? `Quadro “${trimmed}” criado.` : `Quadro “${trimmed}” atualizado.`,
      );
    } catch {
      setError("Não foi possível salvar. Tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  async function confirmDelete(boardId: string) {
    setBusy(true);
    try {
      await onDelete(boardId);
      close();
    } catch {
      setError("Não foi possível excluir. Tente de novo.");
    } finally {
      setBusy(false);
    }
  }

  const trimmedName = name.trim();
  const duplicateLive =
    trimmedName.length > 0 &&
    boards.some(
      (b) =>
        b.name.toLowerCase() === trimmedName.toLowerCase() &&
        !(mode.kind === "edit" && b.id === mode.boardId),
    );
  const emptyName = trimmedName.length === 0;
  const visibleError =
    error ||
    (duplicateLive
      ? "Já existe um quadro com esse nome."
      : emptyName && nameTouched
        ? "Informe um nome para o quadro."
        : "");
  const submitDisabled = disabled || busy || emptyName || duplicateLive;
  const selectedColorLabel =
    BOARD_COLORS.find((c) => c.value === color)?.label ?? "";

  const form = (submitLabel: string) => (
    <form
      className="boards-form"
      onSubmit={submit}
      onKeyDown={(e) => {
        if (e.key === "Escape" && !busy) {
          e.preventDefault();
          close();
        }
      }}
    >
      <div className="boards-form__head">
        <span
          className="boards-form__preview-dot"
          style={{ background: color }}
          aria-hidden="true"
        />
        <span className="boards-form__head-text">
          <strong>{mode.kind === "create" ? "Novo quadro" : "Editar quadro"}</strong>
          <span>{trimmedName || "Nome e cor do quadro"}</span>
        </span>
        <span className="boards-form__count" aria-hidden="true">
          {trimmedName.length}/60
        </span>
      </div>

      <div className="boards-form__field">
        <input
          id={nameId}
          className="boards-form__input"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            if (error) setError("");
          }}
          onBlur={() => setNameTouched(true)}
          maxLength={60}
          autoFocus
          placeholder=" "
          autoComplete="off"
          aria-invalid={visibleError ? true : undefined}
          aria-describedby={visibleError ? errorId : undefined}
        />
        <label className="boards-form__floating-label" htmlFor={nameId}>
          Nome do quadro
        </label>
      </div>

      <div className="boards-form__colors" role="group" aria-label="Cor do quadro">
        <div className="boards-form__colors-head">
          <span className="boards-form__label">Cor</span>
          <span className="boards-form__color-name">{selectedColorLabel}</span>
        </div>
        <div className="boards-form__swatches">
          {BOARD_COLORS.map((c) => (
            <label key={c.value} className="boards-swatch" title={c.label}>
              <input
                type="radio"
                name="board-color"
                value={c.value}
                checked={color === c.value}
                onChange={() => setColor(c.value)}
                aria-label={c.label}
              />
              <span
                className="boards-swatch__dot"
                style={{ background: c.value }}
                aria-hidden="true"
              >
                {color === c.value ? "✓" : ""}
              </span>
            </label>
          ))}
        </div>
      </div>

      {visibleError ? (
        <p id={errorId} className="boards-form__error" role="alert">
          {visibleError}
        </p>
      ) : null}

      <div className="boards-form__actions">
        <Button
          type="submit"
          className="boards-form__submit"
          loading={busy}
          disabled={submitDisabled}
        >
          {submitLabel}
        </Button>
        <Button variant="ghost" onClick={close} disabled={busy}>
          Cancelar
        </Button>
      </div>
      <p className="boards-form__hint">Enter confirma · Esc cancela</p>
    </form>
  );

  return (
    <section ref={panelRef} className="boards-panel" aria-label="Quadros">
      <header className="boards-panel__header">
        <h2 className="boards-panel__title">Quadros</h2>
        {mode.kind !== "create" ? (
          <Button size="small" data-boards-create onClick={openCreate} disabled={disabled}>
            + Novo quadro
          </Button>
        ) : null}
      </header>

      {success && mode.kind === "idle" ? (
        <p className="boards-panel__success" role="status">
          ✓ {success}
        </p>
      ) : null}

      {mode.kind === "create" ? form("Criar quadro") : null}

      {sorted.length === 0 && mode.kind !== "create" ? (
        <p className="boards-panel__empty">
          Nenhum quadro ainda. Crie o primeiro para começar.
        </p>
      ) : (
        <ul className="boards-list">
          {sorted.map((board) => (
            <li key={board.id} className="boards-list__item">
              {mode.kind === "edit" && mode.boardId === board.id ? (
                form("Salvar")
              ) : mode.kind === "delete" && mode.boardId === board.id ? (
                <div className="boards-confirm" role="group" aria-label={`Confirmar exclusão de ${board.name}`}>
                  <p>
                    Excluir <strong>{board.name}</strong>
                    {(board.totalTaskCount ?? board.taskCount)
                      ? ` e suas ${board.totalTaskCount ?? board.taskCount} tarefa${(board.totalTaskCount ?? board.taskCount)! > 1 ? "s" : ""}`
                      : ""}
                    ? Não tem volta.
                  </p>
                  {error ? (
                    <p className="boards-form__error" role="alert">
                      {error}
                    </p>
                  ) : null}
                  <div className="boards-form__actions">
                    <Button
                      variant="danger"
                      loading={busy}
                      onClick={() => confirmDelete(board.id)}
                    >
                      Excluir
                    </Button>
                    <Button ref={cancelDeleteRef} variant="ghost" onClick={close} disabled={busy}>
                      Cancelar
                    </Button>
                  </div>
                </div>
              ) : (
                <div
                  className={`boards-row${board.id === selectedBoardId ? " boards-row--selected" : ""}`}
                >
                  <button
                    type="button"
                    className="boards-row__main"
                    onClick={() => onSelect?.(board.id)}
                    aria-current={board.id === selectedBoardId ? "true" : undefined}
                    disabled={disabled}
                  >
                    <span
                      className="boards-row__dot"
                      style={{ background: board.color }}
                      aria-hidden="true"
                    />
                    <span className="boards-row__name">{board.name}</span>
                    {board.taskCount !== undefined ? (
                      <span className="boards-row__count">
                        <span aria-hidden="true">{board.taskCount}</span>
                        <span className="boards-sr">
                          {board.taskCount} {board.taskCount === 1 ? "tarefa aberta" : "tarefas abertas"}
                        </span>
                      </span>
                    ) : null}
                  </button>
                  <button
                    type="button"
                    className="boards-row__action"
                    onClick={() => openEdit(board)}
                    aria-label={`Editar quadro ${board.name}`}
                    disabled={disabled}
                  >
                    <svg className="boards-row__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1 1-4z" /></svg>
                  </button>
                  <button
                    type="button"
                    className="boards-row__action boards-row__action--danger"
                    onClick={() => {
                      rememberTrigger();
                      setError("");
                      setMode({ kind: "delete", boardId: board.id });
                    }}
                    aria-label={`Excluir quadro ${board.name}`}
                    disabled={disabled}
                  >
                    <svg className="boards-row__icon" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6" /></svg>
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
