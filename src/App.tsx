import { useEffect, useMemo, useState } from "react";
import { Button } from "./shared/ui/Button";
import { Login } from "./features/auth/Login";
import { BoardsPanel, type BoardColor } from "./features/boards/BoardsPanel";
import { TodayView } from "./features/tasks/TodayView";
import { TaskInspector, type TaskInspectorPatch } from "./features/tasks/TaskInspector";
import { TableView, type TableValues } from "./features/table/TableView";
import { KanbanView } from "./features/kanban/KanbanView";
import { CalendarView } from "./features/calendar/CalendarView";
import { DashboardView } from "./features/dashboard/DashboardView";
import {
  searchTasks, toggleDone, withStatus,
  type TaskLike, type TaskStatus,
} from "./features/tasks/model";
import type {
  CustomColumn, CustomColumnInput, CustomValue,
} from "./features/table/types";
import "./App.css";

type View = "hoje" | "tabela" | "kanban" | "calendario" | "painel";
type Theme = "light" | "dark";

interface Board { id: string; name: string; color: string; order: number; createdAt: number; updatedAt: number }
interface Task extends TaskLike { notes?: string; createdAt: number; updatedAt: number }

const VIEWS: { id: View; label: string; path: string }[] = [
  { id: "hoje", label: "Hoje", path: "M3 11 12 4l9 7M6 10v10h12V10" },
  { id: "tabela", label: "Tabela", path: "M3 5h18v14H3zM3 10h18M10 10v9" },
  { id: "kanban", label: "Kanban", path: "M4 4h5v16H4zM11 4h5v10h-5zM18 4h3v13h-3z" },
  { id: "calendario", label: "Calendário", path: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" },
  { id: "painel", label: "Painel", path: "M12 21a9 9 0 1 1 9-9h-9zM12 3v9h9" },
];

function Icon({ path }: { path: string }) {
  return (
    <svg className="ic" viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path d={path} />
    </svg>
  );
}

function localToday(): string {
  const d = new Date();
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

function initialTheme(): Theme {
  const saved = localStorage.getItem("allinon-theme");
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export default function App() {
  const [auth, setAuth] = useState<"checking" | "in" | "out">(
    import.meta.env.DEV ? "in" : "checking",
  );
  const [view, setView] = useState<View>("hoje");
  const [theme, setTheme] = useState<Theme>(initialTheme);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [boards, setBoards] = useState<Board[]>([]);
  const [tasks, setTasks] = useState<Task[]>([]);
  const [columns, setColumns] = useState<CustomColumn[]>([]);
  const [values, setValues] = useState<Record<string, Record<string, CustomValue | null>>>({});
  const [boardId, setBoardId] = useState<string | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState<{ boardId: string; status: TaskStatus } | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftDue, setDraftDue] = useState(localToday());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [today] = useState(localToday);
  const [subtitle] = useState(() =>
    new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }));

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("allinon-theme", theme);
  }, [theme]);

  useEffect(() => {
    if (import.meta.env.DEV) return;
    fetch("/api/session", { credentials: "same-origin" })
      .then((r) => setAuth(r.ok ? "in" : "out"))
      .catch(() => setAuth("out"));
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setSidebarOpen(false); setSheet(null); }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const board = boards.find((b) => b.id === boardId) ?? boards[0];
  const visible = useMemo(() => searchTasks(tasks, query), [tasks, query]);
  const boardTasks = board ? visible.filter((t) => t.boardId === board.id) : [];
  const selected = tasks.find((t) => t.id === selectedId) ?? null;

  function patchTask(id: string, fn: (t: Task) => Task) {
    setTasks((prev) => prev.map((t) => (t.id === id ? { ...fn(t), updatedAt: Date.now() } : t)));
  }

  function createBoard(input: { name: string; color: BoardColor }) {
    const now = Date.now();
    const b: Board = { id: crypto.randomUUID(), name: input.name, color: input.color,
      order: boards.length, createdAt: now, updatedAt: now };
    setBoards([...boards, b]); setBoardId(b.id);
  }

  function updateBoard(id: string, input: { name: string; color: BoardColor }) {
    setBoards(boards.map((b) => b.id === id ? { ...b, ...input, updatedAt: Date.now() } : b));
  }

  function deleteBoard(id: string) {
    const rest = boards.filter((b) => b.id !== id);
    setBoards(rest);
    setTasks(tasks.filter((t) => t.boardId !== id));
    setColumns(columns.filter((c) => c.boardId !== id));
    if (boardId === id) setBoardId(rest[0]?.id);
  }

  function addTask() {
    const name = draftName.trim();
    if (!name || !sheet) return;
    const now = Date.now();
    const task: Task = {
      id: crypto.randomUUID(), boardId: sheet.boardId, name, status: sheet.status,
      dueDate: draftDue || undefined, order: tasks.length,
      completedAt: sheet.status === "Feito" ? now : undefined,
      createdAt: now, updatedAt: now,
    };
    setTasks([...tasks, task]); setDraftName(""); setSheet(null);
  }

  function moveTask(taskId: string, status: TaskStatus, index: number) {
    setTasks((prev) => {
      const moved = prev.find((t) => t.id === taskId);
      if (!moved) return prev;
      const rest = prev.filter((t) => t.id !== taskId);
      const column = rest.filter((t) => t.boardId === moved.boardId && t.status === status)
        .sort((a, b) => a.order - b.order);
      const before = column[index - 1]?.order ?? (column[0] ? column[0].order - 1 : 0);
      const after = column[index]?.order ?? before + 2;
      const order = (before + after) / 2;
      return [...rest, { ...withStatus(moved, status, Date.now()), order, updatedAt: Date.now() }];
    });
  }

  function inspectorUpdate(task: Task, patch: TaskInspectorPatch) {
    patchTask(task.id, (t) => {
      let next = patch.status ? withStatus(t, patch.status, Date.now()) : t;
      next = { ...next,
        priority: patch.priority === null ? undefined : patch.priority ?? next.priority,
        dueDate: patch.dueDate === null ? undefined : patch.dueDate ?? next.dueDate,
        dueTime: patch.dueTime === null ? undefined : patch.dueTime ?? next.dueTime,
        notes: patch.notes === null ? undefined : patch.notes ?? next.notes };
      return next;
    });
  }

  function addColumn(input: CustomColumnInput) {
    setColumns([...columns, { ...input, id: crypto.randomUUID() }]);
  }

  const nav = (cls: string) => (
    <nav className={cls} aria-label={cls === "bottombar" ? "Navegação inferior" : "Visões"}>
      {VIEWS.map((v) => (
        <button key={v.id} className={view === v.id ? "on" : ""}
          aria-current={view === v.id ? "page" : undefined}
          onClick={() => { setView(v.id); setSidebarOpen(false); }}>
          <Icon path={v.path} /><span>{v.label}</span>
        </button>
      ))}
    </nav>
  );

  const emptyBoard = (what: string) => (
    <p className="empty">Crie um quadro no painel esquerdo para usar {what}.</p>
  );

  function renderView() {
    if (view === "hoje") return (
      <TodayView boards={boards} tasks={visible} today={today}
        onToggleDone={(t) => patchTask(t.id, (x) => toggleDone(x, Date.now()))}
        onOpen={(t) => setSelectedId(t.id)} />
    );
    if (view === "tabela") return board ? (
      <TableView board={board} tasks={boardTasks}
        columns={columns.filter((c) => c.boardId === board.id)}
        values={values as TableValues}
        onOpenTask={(t) => setSelectedId(t.id)}
        onStatusChange={(t, s) => patchTask(t.id, (x) => withStatus(x, s, Date.now()))}
        onCellChange={(t, c, v) => setValues({ ...values, [t.id]: { ...values[t.id], [c.id]: v } })}
        onAddTask={() => setSheet({ boardId: board.id, status: "A fazer" })}
        onAddColumn={addColumn}
        onDeleteColumn={(c) => setColumns(columns.filter((x) => x.id !== c.id))} />
    ) : emptyBoard("a tabela");
    if (view === "kanban") return board ? (
      <KanbanView tasks={boardTasks.map((t) => ({ ...t, boardColor: board.color }))}
        onMove={moveTask} onOpen={(t) => setSelectedId(t.id)}
        onAdd={(status) => setSheet({ boardId: board.id, status })} />
    ) : emptyBoard("o kanban");
    if (view === "calendario") return (
      <CalendarView tasks={visible} boards={boards} today={today}
        onTaskSelect={(t) => setSelectedId(t.id)} />
    );
    return (
      <DashboardView today={today}
        boards={boards.map((b) => ({ _id: b.id, name: b.name, color: b.color,
          order: b.order, createdAt: b.createdAt, updatedAt: b.updatedAt }))}
        tasks={tasks.map((t) => ({ _id: t.id, boardId: t.boardId, name: t.name,
          status: t.status, priority: t.priority, dueDate: t.dueDate, dueTime: t.dueTime,
          notes: t.notes, order: t.order, completedAt: t.completedAt,
          createdAt: t.createdAt, updatedAt: t.updatedAt }))}
        customColumns={columns.map((c) => ({ _id: c.id, boardId: c.boardId, name: c.name,
          type: c.type, options: c.options, order: c.order, createdAt: 0, updatedAt: 0 }))}
        customValues={Object.entries(values).flatMap(([taskId, byColumn]) =>
          Object.entries(byColumn).filter(([, v]) => v !== null).map(([columnId, v]) => ({
            _id: `${taskId}:${columnId}`, taskId, columnId,
            textValue: v?.kind === "text" ? v.value : undefined,
            numberValue: v?.kind === "number" ? v.value : undefined,
            dateValue: v?.kind === "date" ? v.value : undefined,
            choiceValue: v?.kind === "choice" ? v.value : undefined,
            createdAt: 0, updatedAt: 0 })))} />
    );
  }

  if (auth === "checking") return <main className="gate">Carregando…</main>;
  if (auth === "out") return <Login onSuccess={() => setAuth("in")} />;

  const title = VIEWS.find((v) => v.id === view)?.label ?? "Hoje";

  return (
    <div className="shell">
      <aside className={`sidebar${sidebarOpen ? " open" : ""}`} aria-label="Painel esquerdo">
        <div className="brand"><span className="logo">A</span>
          <span><b>All-in-on</b><small>Uso pessoal</small></span></div>
        {nav("sidenav")}
        <BoardsPanel
          boards={boards.map((b) => ({ ...b,
            taskCount: tasks.filter((t) => t.boardId === b.id && t.status !== "Feito").length }))}
          selectedBoardId={board?.id}
          onSelect={(id) => { setBoardId(id); setSidebarOpen(false); }}
          onCreate={createBoard} onUpdate={updateBoard} onDelete={deleteBoard} />
        <div className="user"><span className="avatar">B</span>
          <span><b>Breno</b><small>Conectado neste aparelho</small></span></div>
      </aside>
      {sidebarOpen ? <button className="scrim" aria-label="Fechar menu" onClick={() => setSidebarOpen(false)} /> : null}

      <div className="main-col">
        <header className="topbar">
          <button className="iconbtn menu-btn" aria-label="Abrir menu" aria-expanded={sidebarOpen}
            onClick={() => setSidebarOpen(true)}><Icon path="M4 7h16M4 12h16M4 17h16" /></button>
          <div className="titlebox"><h1>{title}</h1><p className="sub">{subtitle}</p></div>
          <label className="search">
            <Icon path="M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12M20 20l-3.8-3.8" />
            <span className="sr">Buscar tarefas</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar" />
          </label>
          <button className="iconbtn" aria-pressed={theme === "dark"}
            aria-label={theme === "dark" ? "Ativar modo claro" : "Ativar modo escuro"}
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            <Icon path="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />
          </button>
          <Button className="new-task" aria-label="Nova tarefa" disabled={!board}
            onClick={() => board && setSheet({ boardId: board.id, status: "A fazer" })}>
            +<span>Nova tarefa</span>
          </Button>
        </header>
        <main className="content" key={view}>{renderView()}</main>
      </div>

      {nav("bottombar")}

      <TaskInspector task={selected}
        boardName={boards.find((b) => b.id === selected?.boardId)?.name}
        boardColor={boards.find((b) => b.id === selected?.boardId)?.color}
        onClose={() => setSelectedId(null)} onUpdate={inspectorUpdate}
        onDelete={(t) => { setTasks(tasks.filter((x) => x.id !== t.id)); setSelectedId(null); }} />

      {sheet ? (
        <div className="modal" role="dialog" aria-modal="true" aria-label="Nova tarefa">
          <button className="scrim" aria-label="Fechar" onClick={() => setSheet(null)} />
          <form className="sheet" onSubmit={(e) => { e.preventDefault(); addTask(); }}>
            <h2>Nova tarefa</h2>
            <label>Nome<input autoFocus value={draftName} maxLength={160}
              onChange={(e) => setDraftName(e.target.value)} /></label>
            <label>Quadro<select value={sheet.boardId}
              onChange={(e) => setSheet({ ...sheet, boardId: e.target.value })}>
              {boards.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select></label>
            <label>Prazo<input type="date" value={draftDue}
              onChange={(e) => setDraftDue(e.target.value)} /></label>
            <Button type="submit" disabled={!draftName.trim()}>Criar tarefa</Button>
          </form>
        </div>
      ) : null}
    </div>
  );
}
