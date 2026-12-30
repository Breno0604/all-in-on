import { Suspense, lazy, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { Button } from "./shared/ui/Button";
import { ViewErrorBoundary } from "./shared/ui/ViewErrorBoundary";
import { Login } from "./features/auth/Login";
import { BoardsPanel, type BoardColor } from "./features/boards/BoardsPanel";
import { TodayView } from "./features/tasks/TodayView";
import type { TaskInspectorPatch, TaskInspectorProps } from "./features/tasks/TaskInspector";
import type { TableValues } from "./features/table/TableView";
import {
  searchTasks, toggleDone, withStatus,
  type TaskLike, type TaskStatus,
} from "./features/tasks/model";
import type {
  CustomColumn, CustomColumnInput, CustomValue,
} from "./features/table/types";
import "./App.css";

// Hoje é a primeira tela e fica no pacote inicial. As demais visões e o
// inspetor só são baixados quando usados, junto com o CSS de cada feature.
const loadTableView = () => import("./features/table/TableView");
const loadKanbanView = () => import("./features/kanban/KanbanView");
const loadCalendarView = () => import("./features/calendar/CalendarView");
const loadDashboardView = () => import("./features/dashboard/DashboardView");
const loadTaskInspector = () => import("./features/tasks/TaskInspector");

const TableView = lazy(async () => ({ default: (await loadTableView()).TableView }));
const KanbanView = lazy(async () => ({ default: (await loadKanbanView()).KanbanView }));
const CalendarView = lazy(async () => ({ default: (await loadCalendarView()).CalendarView }));
const DashboardView = lazy(async () => ({ default: (await loadDashboardView()).DashboardView }));
const TaskInspector = lazy(async () => ({
  default: (await loadTaskInspector()).TaskInspector,
})) as unknown as ComponentType<TaskInspectorProps<Task>>;

const VIEW_LOADERS: Partial<Record<View, () => Promise<unknown>>> = {
  tabela: loadTableView,
  kanban: loadKanbanView,
  calendario: loadCalendarView,
  painel: loadDashboardView,
};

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
  const sidebarRef = useRef<HTMLElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const wasSidebarOpen = useRef(false);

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

  // Gaveta do celular: foco entra nela ao abrir e volta ao botão de menu ao fechar.
  useEffect(() => {
    if (sidebarOpen) {
      wasSidebarOpen.current = true;
      sidebarRef.current
        ?.querySelector<HTMLElement>(".sidenav button")
        ?.focus();
    } else if (wasSidebarOpen.current) {
      wasSidebarOpen.current = false;
      menuBtnRef.current?.focus();
    }
  }, [sidebarOpen]);

  // Folha modal: fundo inert e foco devolvido a quem abriu.
  useEffect(() => {
    if (!sheet) return;
    const trigger =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const inerted: HTMLElement[] = [];
    let node: HTMLElement | null = modalRef.current;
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
      for (const el of inerted) el.inert = false;
      trigger?.focus();
    };
  }, [sheet]);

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
          onMouseEnter={() => void VIEW_LOADERS[v.id]?.()}
          onFocus={() => void VIEW_LOADERS[v.id]?.()}
          onPointerDown={() => void VIEW_LOADERS[v.id]?.()}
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

  if (auth === "checking") return <main className="gate" role="status">Carregando…</main>;
  if (auth === "out") return <Login onSuccess={() => setAuth("in")} />;

  const title = VIEWS.find((v) => v.id === view)?.label ?? "Hoje";

  return (
    <div className="shell">
      <aside ref={sidebarRef} id="painel-esquerdo" className={`sidebar${sidebarOpen ? " open" : ""}`} aria-label="Painel esquerdo">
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
      {sidebarOpen ? <div className="scrim" aria-hidden="true" onClick={() => setSidebarOpen(false)} /> : null}

      <div className="main-col" inert={sidebarOpen || undefined}>
        <header className="topbar">
          <button ref={menuBtnRef} className="iconbtn menu-btn" aria-label="Abrir menu" aria-expanded={sidebarOpen} aria-controls="painel-esquerdo"
            onClick={() => setSidebarOpen(true)}><Icon path="M4 7h16M4 12h16M4 17h16" /></button>
          <div className="titlebox"><h1>{title}</h1><p className="sub">{subtitle}</p></div>
          <label className="search">
            <Icon path="M11 5a6 6 0 1 0 0 12 6 6 0 0 0 0-12M20 20l-3.8-3.8" />
            <span className="sr">Buscar tarefas</span>
            <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar" />
          </label>
          {query ? (
            <span className="sr" role="status">
              {visible.length} {visible.length === 1 ? "tarefa encontrada" : "tarefas encontradas"}
            </span>
          ) : null}
          <button className="iconbtn" aria-pressed={theme === "dark"}
            aria-label="Modo escuro"
            onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            <Icon path="M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z" />
          </button>
          <Button className="new-task" aria-label="Nova tarefa" disabled={!board}
            onClick={() => board && setSheet({ boardId: board.id, status: "A fazer" })}>
            +<span>Nova tarefa</span>
          </Button>
        </header>
        <main className="content" key={view}>
          <ViewErrorBoundary key={view} label="esta visão">
            <Suspense fallback={<p className="view-loading" role="status">Carregando visão…</p>}>
              {renderView()}
            </Suspense>
          </ViewErrorBoundary>
        </main>
      </div>

      <div inert={sidebarOpen || undefined}>{nav("bottombar")}</div>

      {selected ? (
        <ViewErrorBoundary key={selected.id} label="os detalhes da tarefa">
          <Suspense fallback={null}>
            <TaskInspector task={selected}
            boardName={boards.find((b) => b.id === selected.boardId)?.name}
            boardColor={boards.find((b) => b.id === selected.boardId)?.color}
            onClose={() => setSelectedId(null)} onUpdate={inspectorUpdate}
              onDelete={(t) => { setTasks(tasks.filter((x) => x.id !== t.id)); setSelectedId(null); }} />
          </Suspense>
        </ViewErrorBoundary>
      ) : null}

      {sheet ? (
        <div ref={modalRef} className="modal" role="dialog" aria-modal="true" aria-labelledby="nova-tarefa-titulo"
          onKeyDown={(e) => {
            if (e.key !== "Tab" || !modalRef.current) return;
            const focusable = [...modalRef.current.querySelectorAll<HTMLElement>(
              'button:not([disabled]), input:not([disabled]), select:not([disabled])')];
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
          }}>
          <div className="scrim" aria-hidden="true" onClick={() => setSheet(null)} />
          <form className="sheet" onSubmit={(e) => { e.preventDefault(); addTask(); }}>
            <h2 id="nova-tarefa-titulo">Nova tarefa</h2>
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
