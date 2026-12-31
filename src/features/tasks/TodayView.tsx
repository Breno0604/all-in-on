import { isOverdue, statusBattery, type TaskLike } from "./model";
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
  /** Abre a folha de nova tarefa já no quadro do grupo. */
  onAdd?: (boardId: string) => void;
}

const WEEKDAY = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const WEEK_LETTER = ["S", "T", "Q", "Q", "S", "S", "D"]; // segunda a domingo

function parseDate(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

function toIso(date: Date): string {
  const p = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`;
}

function addDays(iso: string, days: number): string {
  const date = parseDate(iso);
  date.setDate(date.getDate() + days);
  return toIso(date);
}

/** Segunda-feira da semana de `today`. */
function weekStart(today: string): string {
  const day = parseDate(today).getDay(); // 0 domingo
  return addDays(today, day === 0 ? -6 : 1 - day);
}

function sortTasks<T extends TaskLike>(tasks: readonly T[]): T[] {
  return [...tasks].sort((a, b) => {
    const dateCmp = (a.dueDate ?? "").localeCompare(b.dueDate ?? "");
    if (dateCmp !== 0) return dateCmp;
    const timeCmp = (a.dueTime ?? "99:99").localeCompare(b.dueTime ?? "99:99");
    if (timeCmp !== 0) return timeCmp;
    return a.order - b.order;
  });
}

/** Prazo como na referência: hora, "hoje", "ontem", dia da semana ou dd/mm. */
function dueShort(task: TaskLike, today: string): string {
  if (!task.dueDate) return "—";
  if (task.dueDate === today) return task.dueTime ?? "hoje";
  if (task.dueDate === addDays(today, -1)) return "ontem";
  const diff = Math.round(
    (parseDate(today).getTime() - parseDate(task.dueDate).getTime()) / 86_400_000,
  );
  if (diff > 1 && diff < 7) return WEEKDAY[parseDate(task.dueDate).getDay()];
  const [, month, day] = task.dueDate.split("-");
  return `${day}/${month}`;
}

function dueMeta(task: TaskLike, today: string): string {
  if (!task.dueDate) return "Sem prazo";
  if (isOverdue(task, today)) return `Atrasada · ${dueShort(task, today)}`;
  if (task.status === "Feito" && task.completedAt) {
    const done = new Date(task.completedAt);
    const p = (n: number) => String(n).padStart(2, "0");
    return `Feita às ${p(done.getHours())}:${p(done.getMinutes())}`;
  }
  return task.dueTime ? `Hoje · ${task.dueTime}` : "Hoje";
}

function prioClass(priority: TaskLike["priority"]): string {
  if (priority === "Alta") return "alta";
  if (priority === "Média") return "media";
  if (priority === "Baixa") return "baixa";
  return "";
}

function Battery({ tasks, red }: { tasks: readonly TaskLike[]; red?: boolean }) {
  if (red) {
    return (
      <span className="today-battery" role="img" aria-label="Todas atrasadas">
        <i style={{ width: "100%", background: "#e2445c" }} />
      </span>
    );
  }
  const battery = statusBattery(tasks);
  return (
    <span
      className="today-battery"
      role="img"
      aria-label={`Status do grupo: ${Math.round(battery.done * 100)}% feito, ${Math.round(battery.doing * 100)}% fazendo, ${Math.round(battery.todo * 100)}% a fazer`}
    >
      <i style={{ width: `${battery.done * 100}%`, background: "#00c875" }} />
      <i style={{ width: `${battery.doing * 100}%`, background: "#fdab3d" }} />
      <i style={{ width: `${battery.todo * 100}%`, background: "#c4c4c4" }} />
    </span>
  );
}

export function TodayView<T extends TaskLike>({
  boards,
  tasks,
  today,
  onToggleDone,
  onOpen,
  onAdd,
}: TodayViewProps<T>) {
  const orderedBoards = [...boards].sort((a, b) => a.order - b.order);
  const boardById = new Map(orderedBoards.map((b) => [b.id, b]));

  // Hoje de verdade: atrasadas abertas + tudo com prazo hoje (feitas incluídas,
  // como na referência). Arquivo nunca entra.
  const overdue = sortTasks(tasks.filter((t) => isOverdue(t, today)));
  const dueToday = sortTasks(
    tasks.filter((t) => t.dueDate === today && t.status !== "Arquivo"),
  );
  const openToday = dueToday.filter((t) => t.status === "A fazer" || t.status === "Fazendo");
  const doneToday = dueToday.filter((t) => t.status === "Feito");
  const dayTotal = overdue.length + dueToday.length;
  const progress = dayTotal === 0 ? 0 : Math.round((doneToday.length / dayTotal) * 100);
  const boardsToday = new Set(dueToday.map((t) => t.boardId)).size;

  const groups: { id: string; name: string; color: string; items: T[]; red?: boolean }[] = [];
  if (overdue.length > 0) {
    groups.push({ id: "__atrasadas", name: "Atrasadas", color: "#e2445c", items: overdue, red: true });
  }
  for (const board of orderedBoards) {
    const items = dueToday.filter((t) => t.boardId === board.id);
    if (items.length > 0) groups.push({ id: board.id, name: board.name, color: board.color, items });
  }
  const unknown = dueToday.filter((t) => !boardById.has(t.boardId));
  if (unknown.length > 0) groups.push({ id: "__sem-quadro", name: "Sem quadro", color: "#676879", items: unknown });

  // Coluna direita: semana, agenda de hoje e semana em números.
  const monday = weekStart(today);
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(monday, i));
  const weekTasks = tasks.filter(
    (t) => t.dueDate && t.dueDate >= monday && t.dueDate <= weekDays[6] && t.status !== "Arquivo",
  );
  const weekDone = weekTasks.filter((t) => t.status === "Feito").length;
  const weekPct = weekTasks.length === 0 ? 0 : Math.round((weekDone / weekTasks.length) * 100);
  const agenda = dueToday.filter((t) => t.dueTime);
  const doneByWeekday = new Map<number, number>();
  for (const t of tasks) {
    if (t.status === "Feito" && t.completedAt) {
      const day = new Date(t.completedAt).getDay();
      doneByWeekday.set(day, (doneByWeekday.get(day) ?? 0) + 1);
    }
  }
  const bestDay = [...doneByWeekday.entries()].sort((a, b) => b[1] - a[1])[0];

  const counts = {
    done: dueToday.filter((t) => t.status === "Feito").length,
    doing: dueToday.filter((t) => t.status === "Fazendo").length,
    todo: dueToday.filter((t) => t.status === "A fazer").length,
  };

  return (
    <section className="today" aria-label="Tarefas de hoje">
      <div className="today-main">
        <div className="today-kpis">
          <div className="today-kpi today-kpi--blue">
            <small>Para hoje</small>
            <b>{openToday.length}</b>
            <span>{boardsToday === 1 ? "em 1 quadro" : `em ${boardsToday} quadros`}</span>
          </div>
          <div className="today-kpi today-kpi--red">
            <small>Atrasadas</small>
            <b>{overdue.length}</b>
            <span>resolver primeiro</span>
          </div>
          <div className="today-kpi today-kpi--green">
            <small>Concluídas</small>
            <b>{doneToday.length}</b>
            <span>de {dayTotal} no dia</span>
          </div>
          <div className="today-kpi">
            <small>Progresso do dia</small>
            <b>{progress}%</b>
            <span className="today-progress" aria-hidden="true">
              <i style={{ width: `${progress}%` }} />
            </span>
          </div>
        </div>

        <div className="today-summary">
          <p className="today-summary-big">
            {counts.done}{" "}<small>de {dueToday.length} hoje</small>
          </p>
          <div className="today-summary-side">
            <span className="today-summary-bar" aria-hidden="true">
              <i style={{ width: `${dueToday.length ? (counts.done / dueToday.length) * 100 : 0}%`, background: "#00c875" }} />
              <i style={{ width: `${dueToday.length ? (counts.doing / dueToday.length) * 100 : 0}%`, background: "#fdab3d" }} />
              <i style={{ width: `${dueToday.length ? (counts.todo / dueToday.length) * 100 : 0}%`, background: "#c4c4c4" }} />
            </span>
            <p className="today-summary-legend">
              <span><i style={{ background: "#00c875" }} />{counts.done} feitas</span>
              <span><i style={{ background: "#fdab3d" }} />{counts.doing} fazendo</span>
              <span><i style={{ background: "#c4c4c4" }} />{counts.todo} a fazer</span>
              {overdue.length > 0 ? (
                <span className="today-summary-late">{overdue.length} atrasadas</span>
              ) : null}
            </p>
          </div>
        </div>

        {groups.length === 0 ? (
          <div className="today-empty-card">
            <p className="today-empty">Nada para hoje. Dia livre.</p>
            <p className="today-empty-sub">
              {boards.length === 0
                ? "Crie o primeiro quadro no painel esquerdo e adicione a primeira tarefa."
                : "Nenhuma tarefa com prazo de hoje e nada atrasado. Aproveite ou adiante a próxima."}
            </p>
            {boards.length > 0 && onAdd ? (
              <button type="button" className="today-empty-btn" onClick={() => onAdd(orderedBoards[0].id)}>
                + Nova tarefa
              </button>
            ) : null}
          </div>
        ) : (
          groups.map((group, groupIndex) => (
            <div key={group.id} className="today-group">
              <div className="today-group-head">
                <span className="today-group-dot" style={{ background: group.color }} aria-hidden="true" />
                <h2 style={{ color: group.red ? "#df2f4a" : group.color }}>{group.name}</h2>
                <span className="today-count">
                  {group.items.length} {group.items.length === 1 ? "tarefa" : "tarefas"}
                </span>
                <Battery tasks={group.items} red={group.red} />
              </div>
              {groupIndex === 0 ? (
                <div className="today-cols" aria-hidden="true">
                  <span />
                  <span />
                  <span>Tarefa</span>
                  <span>Status</span>
                  <span>Prioridade</span>
                  <span>Prazo</span>
                </div>
              ) : null}
              <ul className="today-list">
                {group.items.map((task) => {
                  const late = isOverdue(task, today);
                  const boardColor = boardById.get(task.boardId)?.color ?? group.color;
                  const statusLabel = late && task.status === "A fazer" ? "Atrasada" : task.status;
                  return (
                    <li
                      key={task.id}
                      data-today-task={task.id}
                      className={`today-task${task.status === "Feito" ? " is-done" : ""}`}
                    >
                      <button
                        type="button"
                        className="today-check"
                        aria-pressed={task.status === "Feito"}
                        aria-label={task.status === "Feito" ? `Reabrir “${task.name}”` : `Marcar “${task.name}” como concluída`}
                        onClick={() => onToggleDone(task)}
                      >
                        <span aria-hidden="true">{task.status === "Feito" ? "✓" : ""}</span>
                      </button>
                      <span className="today-stripe" style={{ background: boardColor }} aria-hidden="true" />
                      <button
                        type="button"
                        className="today-open"
                        aria-label={`Abrir detalhes de ${task.name}`}
                        onClick={() => onOpen(task)}
                      >
                        <span className="today-name" title={task.name}>{task.name}</span>
                        <span className="today-meta">
                          <span className={late ? "today-due today-due--overdue" : "today-due"}>
                            {dueMeta(task, today)}
                          </span>
                          {task.priority ? (
                            <span className={`today-meta-prio today-meta-prio--${prioClass(task.priority)}`}>
                              ● {task.priority}
                            </span>
                          ) : null}
                        </span>
                      </button>
                      <span
                        className={`today-status today-status--${statusLabel === "Atrasada" ? "atrasada" : statusLabel === "A fazer" ? "todo" : statusLabel === "Fazendo" ? "doing" : "done"}`}
                      >
                        {statusLabel}
                      </span>
                      {task.priority ? (
                        <span className={`today-prio today-prio--${prioClass(task.priority)}`}>
                          {task.priority}
                        </span>
                      ) : (
                        <span className="today-prio" aria-hidden="true" />
                      )}
                      <span className={late ? "today-when today-when--late" : "today-when"}>
                        {dueShort(task, today)}
                      </span>
                    </li>
                  );
                })}
              </ul>
              {!group.red && onAdd && boardById.has(group.id) ? (
                <button type="button" className="today-add" onClick={() => onAdd(group.id)}>
                  + Adicionar tarefa
                </button>
              ) : null}
            </div>
          ))
        )}
      </div>

      <aside className="today-rail" aria-label="Semana e agenda">
        <div className="today-card">
          <h3>Semana</h3>
          <div className="today-week">
            {weekDays.map((day, i) => {
              const has = tasks.some((t) => t.dueDate === day && t.status !== "Arquivo");
              return (
                <i
                  key={day}
                  className={day === today ? "on" : has ? "has" : ""}
                  title={day.split("-").reverse().join("/")}
                >
                  {WEEK_LETTER[i]}
                </i>
              );
            })}
          </div>
        </div>
        <div className="today-card">
          <h3>Agenda de hoje</h3>
          {agenda.length === 0 ? (
            <p className="today-agenda-empty">Nenhuma tarefa com horário hoje.</p>
          ) : (
            <div className="today-agenda">
              {agenda.map((task) => (
                <button key={task.id} type="button" onClick={() => onOpen(task)}>
                  <time>{task.dueTime}</time>
                  <span>
                    <b className={task.status === "Feito" ? "is-done" : ""}>{task.name}</b>
                    <small>{boardById.get(task.boardId)?.name ?? "Sem quadro"}</small>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="today-card">
          <h3>Semana em números</h3>
          <div className="today-ring">
            <svg viewBox="0 0 80 80" role="img" aria-label={`${weekPct}% da semana concluído`}>
              <circle cx="40" cy="40" r="34" fill="none" strokeWidth="9" className="today-ring-bg" />
              <circle
                cx="40" cy="40" r="34" fill="none" stroke="#00c875" strokeWidth="9"
                strokeLinecap="round" strokeDasharray="213.6"
                strokeDashoffset={213.6 * (1 - weekPct / 100)}
              />
            </svg>
            <div>
              <b>{weekPct}%</b>
              <p>
                {weekDone} de {weekTasks.length} tarefas concluídas na semana.
                {bestDay ? ` Melhor dia: ${WEEKDAY[bestDay[0]]}.` : ""}
              </p>
            </div>
          </div>
        </div>
      </aside>
    </section>
  );
}
