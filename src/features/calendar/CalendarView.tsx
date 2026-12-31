import { useMemo, useState, type CSSProperties } from "react";
import {
  MONTH_NAMES,
  WEEKDAY_NAMES,
  addDays,
  addMonths,
  monthGrid,
  monthTitle,
  parseISODate,
  sortByTime,
  todayISO,
  weekDays,
  weekTitle,
  type DayCell,
} from "./model";
import "./CalendarView.css";

export type CalendarMode = "dia" | "semana" | "mes";

export interface CalendarBoard {
  id: string;
  name: string;
  color: string;
}

export interface CalendarTask {
  id: string;
  name: string;
  boardId?: string;
  boardName?: string;
  boardColor?: string;
  color?: string;
  dueDate?: string;
  dueTime?: string;
  status?: string;
}

export interface CalendarViewProps {
  tasks: readonly CalendarTask[];
  boards?: readonly CalendarBoard[];
  initialDate?: string;
  initialMode?: CalendarMode;
  today?: string;
  /** Busca ativa: o resumo rotula os números como filtrados. */
  searchQuery?: string;
  /** Total de tarefas com prazo sem o filtro da busca. */
  totalWithDue?: number;
  onTaskSelect?: (task: CalendarTask) => void;
  onDateChange?: (isoDate: string, mode: CalendarMode) => void;
  className?: string;
}

/** Texto legível sobre a cor do quadro: escolhe preto ou branco pelo contraste. */
function readableOn(hex: string): string {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return "#1a1a1a";
  const value = match[1] ?? "000000";
  const channel = (i: number) => {
    const c = parseInt(value.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(0) + 0.7152 * channel(2) + 0.0722 * channel(4);
  const onWhite = 1.05 / (luminance + 0.05);
  // Branco sobre cor saturada (azul/roxo/rosa) lê melhor que preto mesmo com
  // contraste parecido; preto só nas cores claras (laranja, verde-azulado).
  return onWhite >= 4 ? "#ffffff" : "#1a1a1a";
}

const MODES: readonly { value: CalendarMode; label: string }[] = [
  { value: "dia", label: "Dia" },
  { value: "semana", label: "Semana" },
  { value: "mes", label: "Mês" },
];

function longDate(iso: string): string {
  const date = parseISODate(iso);
  const weekday = ["domingo", "segunda-feira", "terça-feira", "quarta-feira", "quinta-feira", "sexta-feira", "sábado"][date.getDay()];
  return `${weekday}, ${date.getDate()} de ${MONTH_NAMES[date.getMonth()]} de ${date.getFullYear()}`;
}

export function CalendarView({
  tasks,
  boards = [],
  initialDate,
  initialMode = "mes",
  today = todayISO(),
  searchQuery,
  totalWithDue,
  onTaskSelect,
  onDateChange,
  className,
}: CalendarViewProps) {
  const [mode, setMode] = useState<CalendarMode>(initialMode);
  const [cursor, setCursor] = useState(initialDate ?? today);

  const boardById = useMemo(
    () => new Map(boards.map((board) => [board.id, board])),
    [boards],
  );

  const tasksByDate = useMemo(() => {
    const grouped = new Map<string, CalendarTask[]>();
    for (const task of tasks) {
      if (!task.dueDate) continue;
      const list = grouped.get(task.dueDate);
      if (list) list.push(task);
      else grouped.set(task.dueDate, [task]);
    }
    for (const [date, list] of grouped) grouped.set(date, sortByTime(list));
    return grouped;
  }, [tasks]);

  const cursorDate = parseISODate(cursor);
  const title =
    mode === "mes"
      ? monthTitle(cursorDate.getFullYear(), cursorDate.getMonth())
      : mode === "semana"
        ? weekTitle(cursor)
        : longDate(cursor);

  const change = (nextCursor: string, nextMode = mode) => {
    setCursor(nextCursor);
    setMode(nextMode);
    onDateChange?.(nextCursor, nextMode);
  };

  const move = (direction: -1 | 1) => {
    if (mode === "mes") change(addMonths(cursor, direction));
    else change(addDays(cursor, direction * (mode === "semana" ? 7 : 1)));
  };

  const openDay = (iso: string) => change(iso, "dia");
  const taskColor = (task: CalendarTask) =>
    task.boardColor ?? task.color ?? (task.boardId ? boardById.get(task.boardId)?.color : undefined) ?? "var(--color-action)";
  const taskBoardName = (task: CalendarTask) =>
    task.boardName ?? (task.boardId ? boardById.get(task.boardId)?.name : undefined);

  const renderTask = (task: CalendarTask, variant: "month" | "week" | "day") => {
    const boardName = taskBoardName(task);
    const label = [task.dueTime, task.name, boardName, task.status].filter(Boolean).join(", ");
    return (
      <button
        key={task.id}
        type="button"
        className={`calendar-event calendar-event--${variant}`}
        style={{ "--calendar-event-color": taskColor(task), color: readableOn(taskColor(task)) } as CSSProperties}
        onClick={(event) => {
          event.stopPropagation();
          onTaskSelect?.(task);
        }}
        aria-label={label}
        title={label}
      >
        {variant === "day" ? (
          <>
            <span className="calendar-event__name">{task.name}</span>
            {(boardName || task.status) && (
              <span className="calendar-event__meta">
                {[boardName, task.status].filter(Boolean).join(" · ")}
              </span>
            )}
          </>
        ) : (
          <>
            {task.dueTime && <span className="calendar-event__time">{task.dueTime}</span>}
            <span className="calendar-event__name">{task.name}</span>
          </>
        )}
      </button>
    );
  };

  const dayButton = (cell: DayCell, content?: React.ReactNode) => {
    const count = tasksByDate.get(cell.iso)?.length ?? 0;
    return (
    <button
      type="button"
      className="calendar-day-number"
      onClick={(event) => {
        event.stopPropagation();
        openDay(cell.iso);
      }}
      aria-label={`Abrir ${longDate(cell.iso)}, ${count} ${count === 1 ? "tarefa" : "tarefas"}`}
      aria-current={cell.isToday ? "date" : undefined}
    >
      {content ?? cell.day}
    </button>
    );
  };

  const renderMonth = () => {
    const weeks = monthGrid(cursorDate.getFullYear(), cursorDate.getMonth(), today);
    return (
      <div className="calendar-month">
        <div className="calendar-weekdays" aria-hidden="true">
          {WEEKDAY_NAMES.map((name) => <span key={name}>{name}</span>)}
        </div>
        {weeks.map((week) => (
          <div className="calendar-month__week" key={week[0]?.iso}>
            {week.map((cell) => {
              const dayTasks = tasksByDate.get(cell.iso) ?? [];
              // Com "+N" são 2 eventos + o botão; sem ele, 3 eventos.
              // Assim a última semana nunca corta evento na borda da célula.
              const visible = dayTasks.slice(0, dayTasks.length > 3 ? 2 : 3);
              const hidden = dayTasks.length - visible.length;
              return (
                <div
                  key={cell.iso}
                  className={[
                    "calendar-month__day",
                    cell.inMonth ? "" : "is-outside",
                    cell.isToday ? "is-today" : "",
                    cell.isWeekend ? "is-weekend" : "",
                    cell.iso === cursor ? "is-selected" : "",
                  ].filter(Boolean).join(" ")}
                  onClick={() => openDay(cell.iso)}
                >
                  <div className="calendar-month__day-head">
                    {dayButton(cell)}
                    {cell.isToday && <span className="calendar-today-label">Hoje</span>}
                  </div>
                  <div className="calendar-month__events">
                    {visible.map((task) => renderTask(task, "month"))}
                    {hidden > 0 && (
                      <button
                        type="button"
                        className="calendar-more"
                        onClick={(event) => {
                          event.stopPropagation();
                          openDay(cell.iso);
                        }}
                        aria-label={`Ver mais ${hidden} ${hidden === 1 ? "tarefa" : "tarefas"} em ${longDate(cell.iso)}`}
                      >
                        +{hidden}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>
    );
  };

  const renderWeek = () => (
    <div className="calendar-week" aria-label={`Semana de ${title}`}>
      {weekDays(cursor, today).map((cell, index) => {
        const dayTasks = tasksByDate.get(cell.iso) ?? [];
        return (
          <div
            key={cell.iso}
            className={[
              "calendar-week__day",
              cell.isToday ? "is-today" : "",
              cell.isWeekend ? "is-weekend" : "",
              cell.iso === cursor ? "is-selected" : "",
            ].filter(Boolean).join(" ")}
            onClick={() => openDay(cell.iso)}
          >
            <header className="calendar-week__head">
              <span>{WEEKDAY_NAMES[index]}</span>
              {dayButton(cell)}
              {cell.isToday && <span className="calendar-today-label">Hoje</span>}
            </header>
            <div className="calendar-week__events">
              {dayTasks.length > 0
                ? dayTasks.map((task) => renderTask(task, "week"))
                : <span className="calendar-empty">Livre</span>}
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderDay = () => {
    const dayTasks = tasksByDate.get(cursor) ?? [];
    return (
      <div className="calendar-day" aria-label={longDate(cursor)}>
        {dayTasks.length === 0 ? (
          <div className="calendar-day__empty"><strong>Nada neste dia</strong><span>Use Nova tarefa para agendar algo aqui.</span></div>
        ) : (
          dayTasks.map((task) => (
            <div className="calendar-day__slot" key={task.id}>
              <time dateTime={task.dueTime ? `${cursor}T${task.dueTime}` : cursor}>
                {task.dueTime ?? "Sem hora"}
              </time>
              {renderTask(task, "day")}
            </div>
          ))
        )}
      </div>
    );
  };

  return (
    <section className={["calendar", className ?? ""].filter(Boolean).join(" ")} aria-label="Calendário">
      <header className="calendar-header">
        <div className="calendar-heading"><h2 className="calendar-title">{title}</h2><span className="calendar-summary">{searchQuery?.trim() && totalWithDue !== undefined
          ? `Busca ativa: ${tasks.filter((task) => task.dueDate).length} de ${totalWithDue} tarefas com prazo`
          : `${tasks.filter((task) => task.dueDate).length} tarefas com prazo`}</span></div>
        <div className="calendar-modes" role="group" aria-label="Visão do calendário">
          {MODES.map((item) => (
            <button
              key={item.value}
              type="button"
              className={mode === item.value ? "is-active" : undefined}
              aria-pressed={mode === item.value}
              onClick={() => change(cursor, item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <nav className="calendar-nav" aria-label="Navegação do calendário">
          <button type="button" onClick={() => move(-1)} aria-label={mode === "mes" ? "Mês anterior" : mode === "semana" ? "Semana anterior" : "Dia anterior"}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5-7 7 7 7" /></svg>
          </button>
          <button type="button" className="calendar-nav__today" onClick={() => change(today)}>
            Hoje
          </button>
          <button type="button" onClick={() => move(1)} aria-label={mode === "mes" ? "Próximo mês" : mode === "semana" ? "Próxima semana" : "Próximo dia"}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 5 7 7-7 7" /></svg>
          </button>
        </nav>
      </header>

      {boards.length > 0 && (<div className="calendar-legend" aria-label="Quadros">{boards.map((board) => (<span key={board.id}><i style={{ background: board.color }} />{board.name}</span>))}</div>)}
      {mode === "mes" && renderMonth()}
      {mode === "semana" && renderWeek()}
      {mode === "dia" && renderDay()}
    </section>
  );
}

export default CalendarView;
