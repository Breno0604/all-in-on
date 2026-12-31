import { Suspense, lazy, startTransition, useEffect, useMemo, useRef, useState, type ComponentType } from "react";
import { Button } from "./shared/ui/Button";
import { ViewErrorBoundary } from "./shared/ui/ViewErrorBoundary";
import { Login } from "./features/auth/Login";
import { useSessionAuth } from "./features/auth/sessionAuthContext";
import { BoardsPanel, type BoardColor } from "./features/boards/BoardsPanel";
import { TodayView } from "./features/tasks/TodayView";
import type { TaskInspectorPatch, TaskInspectorProps } from "./features/tasks/TaskInspector";
import type { TableValues } from "./features/table/TableView";
import { searchTasks, type TaskStatus } from "./features/tasks/model";
import { DEFAULT_USER_NAME, userInitial } from "./features/settings/model";
import { AppDataProvider, useAppData, type Task } from "./shared/lib/useAppData";
import "./App.css";

// Hoje é a primeira tela e fica no pacote inicial. As demais visões e o
// inspetor só são baixados quando usados, junto com o CSS de cada feature.
const loadTableView = () => import("./features/table/TableView");
const loadKanbanView = () => import("./features/kanban/KanbanView");
const loadCalendarView = () => import("./features/calendar/CalendarView");
const loadDashboardView = () => import("./features/dashboard/DashboardView");
const loadSettingsView = () => import("./features/settings/SettingsView");
const loadTaskInspector = () => import("./features/tasks/TaskInspector");

const TableView = lazy(async () => ({ default: (await loadTableView()).TableView }));
const KanbanView = lazy(async () => ({ default: (await loadKanbanView()).KanbanView }));
const CalendarView = lazy(async () => ({ default: (await loadCalendarView()).CalendarView }));
const DashboardView = lazy(async () => ({ default: (await loadDashboardView()).DashboardView }));
const SettingsView = lazy(async () => ({ default: (await loadSettingsView()).SettingsView }));
const TaskInspector = lazy(async () => ({
  default: (await loadTaskInspector()).TaskInspector,
})) as unknown as ComponentType<TaskInspectorProps<Task>>;

const VIEW_LOADERS: Partial<Record<View, () => Promise<unknown>>> = {
  tabela: loadTableView,
  kanban: loadKanbanView,
  calendario: loadCalendarView,
  painel: loadDashboardView,
  configuracoes: loadSettingsView,
};

type View = "hoje" | "tabela" | "kanban" | "calendario" | "painel" | "configuracoes";
type Theme = "light" | "dark";

const VIEWS: { id: View; label: string; shortLabel?: string; path: string }[] = [
  { id: "hoje", label: "Hoje", path: "M3 11 12 4l9 7M6 10v10h12V10" },
  { id: "tabela", label: "Tabela", path: "M3 5h18v14H3zM3 10h18M10 10v9" },
  { id: "kanban", label: "Kanban", path: "M4 4h5v16H4zM11 4h5v10h-5zM18 4h3v13h-3z" },
  { id: "calendario", label: "Calendário", shortLabel: "Agenda", path: "M4 6h16v14H4zM4 10h16M8 3v5M16 3v5" },
  { id: "painel", label: "Painel", path: "M12 21a9 9 0 1 1 9-9h-9zM12 3v9h9" },
  { id: "configuracoes", label: "Configurações", shortLabel: "Ajustes",
    path: "M4 8h10M18 8h2M4 16h4M12 16h8M14 5v6M8 13v6" },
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
  // O script no index.html já aplicou o tema antes da primeira pintura;
  // o React só continua dele, sem trocar a cor da tela ao montar.
  const applied = document.documentElement.dataset.theme;
  if (applied === "dark" || applied === "light") return applied;
  const saved = localStorage.getItem("allinon-theme");
  if (saved === "dark" || saved === "light") return saved;
  return window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

/** Texto de espera que só aparece se a espera passar de 300ms:
 *  carregamento rápido não pisca "Carregando…" na tela. */
function DelayedLoading({ className, children }: { className: string; children: string }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const id = globalThis.setTimeout(() => setShow(true), 300);
    return () => globalThis.clearTimeout(id);
  }, []);
  return (
    <p className={className} role="status" aria-hidden={!show || undefined}>
      {show ? children : "\u00a0"}
    </p>
  );
}

function AppShell() {
  const { auth, markAuthenticated, markUnauthenticated } = useSessionAuth();
  const [view, setView] = useState<View>("hoje");
  const [theme, setTheme] = useState<Theme>(initialTheme);
  // Nome exibido vale só nesta sessão: nenhuma persistência nova além
  // do tema, que já era salvo neste aparelho.
  const [userName, setUserName] = useState(DEFAULT_USER_NAME);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const data = useAppData();
  const { boards, tasks, columns, values } = data;
  const [boardId, setBoardId] = useState<string | undefined>(undefined);
  const [query, setQuery] = useState("");
  const [sheet, setSheet] = useState<{ boardId: string; status: TaskStatus } | null>(null);
  const [sheetClosing, setSheetClosing] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftDue, setDraftDue] = useState(localToday());
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [today] = useState(localToday);
  const [subtitle] = useState(() =>
    new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" }));
  const sidebarRef = useRef<HTMLElement>(null);
  const menuBtnRef = useRef<HTMLButtonElement>(null);
  const modalRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const wasSidebarOpen = useRef(false);
  // Folha sai animada antes de desmontar (sem sumir de repente).
  const closeSheet = () => {
    setSheetClosing(true);
    globalThis.setTimeout(() => { setSheet(null); setSheetClosing(false); }, 190);
  };

  // Pré-carrega as visões preguiçosas no tempo ocioso: a primeira troca
  // não mostra tela vazia esperando o chunk baixar.
  useEffect(() => {
    const preload = () => {
      for (const load of Object.values(VIEW_LOADERS)) void load?.();
      void loadTaskInspector();
    };
    if ("requestIdleCallback" in window) {
      const id = window.requestIdleCallback(preload, { timeout: 2000 });
      return () => window.cancelIdleCallback(id);
    }
    const id = globalThis.setTimeout(preload, 800);
    return () => globalThis.clearTimeout(id);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = theme;
    root.style.colorScheme = theme;
    root.style.backgroundColor = theme === "dark" ? "#121212" : "#f6f7fb";
    localStorage.setItem("allinon-theme", theme);
  }, [theme]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { setSidebarOpen(false); closeSheet(); }
      // Atalhos anunciados em Configurações: Alt+1…6 troca de tela,
      // Ctrl/Cmd+K foca a busca.
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      }
      if (e.altKey && !e.ctrlKey && !e.metaKey) {
        const index = Number(e.key) - 1;
        const target = VIEWS[index];
        if (target) {
          e.preventDefault();
          startTransition(() => setView(target.id));
          setSidebarOpen(false);
        }
      }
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

  async function logout() {
    // Apaga o cookie no servidor e limpa os dados da memória: nada fica
    // visível para quem pegar o aparelho depois.
    try {
      await fetch("/api/session", { method: "DELETE", credentials: "same-origin" });
    } catch { /* sem rede, a tela de login aparece do mesmo jeito */ }
    setBoardId(undefined); setQuery(""); setSelectedId(null); setSheet(null);
    setSidebarOpen(false); markUnauthenticated();
  }

  const board = boards.find((b) => b.id === boardId) ?? boards[0];
  const visible = useMemo(() => searchTasks(tasks, query), [tasks, query]);
  const boardTasks = board ? visible.filter((t) => t.boardId === board.id) : [];
  const selected = tasks.find((t) => t.id === selectedId) ?? null;

  function createBoard(input: { name: string; color: BoardColor }) {
    void data.createBoard(input).then(setBoardId).catch(() => undefined);
  }

  function deleteBoard(id: string) {
    data.deleteBoard(id);
    if (boardId === id) setBoardId(boards.find((b) => b.id !== id)?.id);
  }

  // Cada abertura da folha começa limpa: nome vazio e prazo de hoje,
  // sem vazar o rascunho da tarefa anterior.
  function openSheet(boardId: string, status: TaskStatus) {
    setDraftName("");
    setDraftDue(localToday());
    setSheetClosing(false);
    setSheet({ boardId, status });
  }

  function addTask() {
    const name = draftName.trim();
    if (!name || !sheet) return;
    data.createTask({ boardId: sheet.boardId, name, status: sheet.status,
      dueDate: draftDue || undefined });
    setDraftName(""); closeSheet();
  }

  function inspectorUpdate(task: Task, patch: TaskInspectorPatch) {
    data.updateTask(task.id, patch);
  }

  const nav = (cls: string) => (
    <nav className={cls} aria-label={cls === "bottombar" ? "Navegação inferior" : "Visões"}>
      {VIEWS.map((v) => (
        <button key={v.id} className={view === v.id ? "on" : ""}
          aria-label={cls === "bottombar" && v.shortLabel ? v.label : undefined}
          aria-current={view === v.id ? "page" : undefined}
          onMouseEnter={() => void VIEW_LOADERS[v.id]?.()}
          onFocus={() => void VIEW_LOADERS[v.id]?.()}
          onPointerDown={() => void VIEW_LOADERS[v.id]?.()}
          onClick={() => {
            // Transição: a visão atual fica na tela até a próxima estar
            // pronta, sem frame vazio nem fallback piscando.
            startTransition(() => setView(v.id));
            setSidebarOpen(false);
          }}>
          <Icon path={v.path} />
          <span>{cls === "bottombar" ? (v.shortLabel ?? v.label) : v.label}</span>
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
        onToggleDone={(t) => data.toggleTaskDone(t as Task)}
        onOpen={(t) => setSelectedId(t.id)}
        onAdd={(boardId) => openSheet(boardId, "A fazer")} />
    );
    if (view === "tabela") return board ? (
      <TableView board={board} tasks={boardTasks}
        columns={columns.filter((c) => c.boardId === board.id)}
        values={values as TableValues}
        onOpenTask={(t) => setSelectedId(t.id)}
        onStatusChange={(t, s) => data.updateTask(t.id, { status: s })}
        onCellChange={(t, c, v) => data.setCell(t.id, c, v)}
        onAddTask={() => openSheet(board.id, "A fazer")}
        onAddColumn={(input) => data.createColumn(input)}
        onDeleteColumn={(c) => data.deleteColumn(c.id)} />
    ) : emptyBoard("a tabela");
    if (view === "kanban") return board ? (
      <KanbanView tasks={boardTasks.map((t) => ({ ...t, boardColor: board.color }))}
        onMove={data.moveTask} onOpen={(t) => setSelectedId(t.id)}
        onAdd={(status) => openSheet(board.id, status)} />
    ) : emptyBoard("o kanban");
    if (view === "calendario") return (
      <CalendarView tasks={visible} boards={boards} today={today}
        onTaskSelect={(t) => setSelectedId(t.id)} />
    );
    const exportBoards = boards.map((b) => ({ _id: b.id, name: b.name, color: b.color,
      order: b.order, createdAt: b.createdAt, updatedAt: b.updatedAt }));
    const exportTask = (t: Task) => ({ _id: t.id, boardId: t.boardId, name: t.name,
      status: t.status, priority: t.priority, dueDate: t.dueDate, dueTime: t.dueTime,
      notes: t.notes, order: t.order, completedAt: t.completedAt,
      createdAt: t.createdAt, updatedAt: t.updatedAt });
    const exportColumns = columns.map((c) => ({ _id: c.id, boardId: c.boardId, name: c.name,
      type: c.type, options: c.options, order: c.order, createdAt: 0, updatedAt: 0 }));
    const fullExportData = { boards: exportBoards, tasks: tasks.map(exportTask),
      customColumns: exportColumns, customValues: data.rawValues };
    if (view === "configuracoes") return (
      <SettingsView theme={theme} userName={userName}
        exportData={fullExportData} dataMode={data.mode}
        onSave={({ name, theme: nextTheme }) => {
          setUserName(name);
          setTheme(nextTheme);
        }}
        onReset={() => {
          setUserName(DEFAULT_USER_NAME);
          setTheme("light");
        }}
        onLogout={() => void logout()} />
    );
    return (
      <DashboardView today={today}
        boards={exportBoards}
        tasks={visible.map(exportTask)}
        customColumns={exportColumns}
        customValues={data.rawValues}
        exportData={fullExportData} />
    );
  }

  if (auth === "checking") return (
    <main className="gate"><DelayedLoading className="gate-text">Carregando…</DelayedLoading></main>
  );
  if (auth === "out") return <Login onSuccess={markAuthenticated} />;

  const title = VIEWS.find((v) => v.id === view)?.label ?? "Hoje";

  return (
    <div className="shell">
      <aside ref={sidebarRef} id="painel-esquerdo" className={`sidebar${sidebarOpen ? " open" : ""}`} aria-label="Painel esquerdo">
        <div className="brand"><span className="logo">A</span>
          <span><b>All-in-on</b><small>Uso pessoal</small></span></div>
        {nav("sidenav")}
        <BoardsPanel
          boards={boards.map((b) => ({ ...b,
            taskCount: tasks.filter((t) => t.boardId === b.id &&
              (t.status === "A fazer" || t.status === "Fazendo")).length,
            totalTaskCount: tasks.filter((t) => t.boardId === b.id).length }))}
          selectedBoardId={board?.id}
          onSelect={(id) => { setBoardId(id); setSidebarOpen(false); }}
          onCreate={createBoard} onUpdate={data.updateBoard} onDelete={deleteBoard} />
        <div className="user"><span className="avatar">{userInitial(userName)}</span>
          <span><b>{userName}</b><small>Conectado neste aparelho</small></span>
          <button className="logout" onClick={() => void logout()}>Sair</button></div>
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
            <input ref={searchRef} type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar tarefa" />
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
            onClick={() => board && openSheet(board.id, "A fazer")}>
            +<span>Nova tarefa</span>
          </Button>
        </header>
        <main className={`content${view === "hoje" ? " content--hoje" : ""}`}>
          {data.loading ? <DelayedLoading className="empty data-loading">Carregando seus dados…</DelayedLoading> : null}
          {data.error ? <p className="empty" role="alert">{data.error}</p> : null}
          <ViewErrorBoundary resetKey={view} label="esta visão">
            <Suspense fallback={(
              <div className="view-loading" role="status" aria-label="Carregando visão">
                <span className="view-loading-text">Carregando visão…</span>
                <span className="skeleton-line" aria-hidden="true" />
                <span className="skeleton-line short" aria-hidden="true" />
                <span className="skeleton-line" aria-hidden="true" />
              </div>
            )}>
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
              onDelete={(t) => { data.deleteTask(t.id); setSelectedId(null); }} />
          </Suspense>
        </ViewErrorBoundary>
      ) : null}

      {sheet ? (
        <div ref={modalRef} className={`modal${sheetClosing ? " closing" : ""}`} role="dialog" aria-modal="true" aria-labelledby="nova-tarefa-titulo"
          onKeyDown={(e) => {
            if (e.key !== "Tab" || !modalRef.current) return;
            const focusable = [...modalRef.current.querySelectorAll<HTMLElement>(
              'button:not([disabled]), input:not([disabled]), select:not([disabled])')];
            const first = focusable[0];
            const last = focusable[focusable.length - 1];
            if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
            else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
          }}>
          <div className="scrim" aria-hidden="true" onClick={closeSheet} />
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

export default function App() {
  return (
    <AppDataProvider>
      <AppShell />
    </AppDataProvider>
  );
}
