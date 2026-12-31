import { useMemo } from "react";
import { Button } from "../../shared/ui/Button";
import { Panel } from "../../shared/ui/Panel";
import {
  exportCsv,
  exportFileName,
  exportJson,
  type ExportBoard,
  type ExportColumn,
  type ExportData,
  type ExportTask,
  type ExportValue,
} from "../export/model";
import {
  dashboardIndicators,
  type BoardIndicators,
  type DashboardTask,
} from "./model";
import "./DashboardView.css";

export interface DashboardViewProps {
  boards: ExportBoard[];
  tasks: ExportTask[];
  customColumns?: ExportColumn[];
  customValues?: ExportValue[];
  /**
   * Dados completos para exportação, quando `tasks` está filtrado
   * (busca ativa): indicadores refletem o filtro, exportar é tudo.
   */
  exportData?: ExportData;
  /** Data local de hoje (AAAA-MM-DD). Padrão: hoje do aparelho. */
  today?: string;
}

function localToday(): string {
  const now = new Date();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${now.getFullYear()}-${month}-${day}`;
}

function downloadText(fileName: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

interface BatteryProps {
  battery: { todo: number; doing: number; done: number };
  counts: { todo: number; doing: number; done: number };
  label: string;
}

function Battery({ battery, counts, label }: BatteryProps) {
  const segments = [
    { key: "todo", name: "A fazer", value: battery.todo, count: counts.todo },
    { key: "doing", name: "Fazendo", value: battery.doing, count: counts.doing },
    { key: "done", name: "Feito", value: battery.done, count: counts.done },
  ] as const;
  const description = segments
    .map((s) => `${s.name}: ${s.count} (${Math.round(s.value * 100)}%)`)
    .join(", ");

  return (
    <div className="dashboard-battery" role="group" aria-label={`${label}. ${description}`}>
      <div className="dashboard-battery__bar" aria-hidden="true">
        {segments.map((segment) =>
          segment.value > 0 ? (
            <span
              key={segment.key}
              className={`dashboard-battery__segment dashboard-battery__segment--${segment.key}`}
              style={{ width: `${segment.value * 100}%` }}
            />
          ) : null,
        )}
      </div>
      <ul className="dashboard-battery__legend">
        {segments.map((segment) => (
          <li key={segment.key}>
            <span
              className={`dashboard-battery__dot dashboard-battery__segment--${segment.key}`}
            />
            {segment.name} <strong>{segment.count}</strong>
            <span className="dashboard-sr">({Math.round(segment.value * 100)}%)</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function BoardRow({ board }: { board: BoardIndicators }) {
  return (
    <li
      className="dashboard-board"
      style={{ borderInlineStartColor: board.color }}
    >
      <div className="dashboard-board__head">
        <span
          className="dashboard-board__dot"
          style={{ backgroundColor: board.color }}
          aria-hidden="true"
        />
        <h3>{board.name}</h3>
        <span className="dashboard-board__open">
          {board.open} {board.open === 1 ? "aberta" : "abertas"}
        </span>
      </div>
      <p className="dashboard-board__meta">
        Hoje: <strong>{board.today}</strong>
        {" · "}
        Atrasadas:{" "}
        <strong className={board.overdue > 0 ? "is-overdue" : undefined}>
          {board.overdue}
        </strong>
        {board.status.archived > 0
          ? ` · Arquivadas: ${board.status.archived}`
          : null}
      </p>
      <Battery
        battery={board.battery}
        counts={board.status}
        label={`Status de ${board.name}`}
      />
    </li>
  );
}

export function DashboardView({
  boards,
  tasks,
  customColumns = [],
  customValues = [],
  exportData: fullExportData,
  today,
}: DashboardViewProps) {
  const indicators = useMemo(
    () =>
      dashboardIndicators(
        boards,
        tasks as DashboardTask[],
        today ?? localToday(),
      ),
    [boards, tasks, today],
  );

  const exportData: ExportData = useMemo(
    () => fullExportData ?? { boards, tasks, customColumns, customValues },
    [fullExportData, boards, tasks, customColumns, customValues],
  );

  const cards = [
    { label: "Para hoje", value: indicators.today, tone: "blue", detail: `em ${indicators.byBoard.filter((b) => b.today > 0).length} quadros` },
    { label: "Atrasadas", value: indicators.overdue, alert: indicators.overdue > 0, tone: "red", detail: indicators.overdue > 0 ? "resolver primeiro" : "nada atrasado" },
    { label: "Concluídas na semana", value: indicators.completedThisWeek, tone: "green", detail: "desde segunda-feira" },
    { label: "Abertas", value: indicators.open, tone: "purple", detail: `em ${boards.length} ${boards.length === 1 ? "quadro" : "quadros"}` },
  ];

  const filtered = exportData.tasks.length > tasks.length;

  return (
    <div className="dashboard">
      {filtered && (
        <p className="dashboard-filter-note" role="status">
          Busca ativa: indicadores das {tasks.length}{" "}
          {tasks.length === 1 ? "tarefa encontrada" : "tarefas encontradas"},
          de {exportData.tasks.length} no total. Exportar continua com tudo.
        </p>
      )}
      <div className="dashboard-cards">
        {cards.map((card) => (
          <Panel key={card.label} className={`dashboard-card dashboard-card--${card.tone}`}>
            <span
              className={`dashboard-card__value${card.alert ? " is-overdue" : ""}`}
            >
              {card.value}
            </span>
            <span className="dashboard-card__label">{card.label}</span><span className="dashboard-card__detail">{card.detail}</span>
          </Panel>
        ))}
      </div>

      <Panel title="Status geral">
        <Battery
          battery={indicators.battery}
          counts={indicators.status}
          label="Status geral"
        />
      </Panel>

      <Panel title="Por quadro">
        {indicators.byBoard.length === 0 ? (
          <p className="dashboard-empty">
            Nenhum quadro ainda. Crie um quadro para ver os indicadores aqui.
          </p>
        ) : (
          <ul className="dashboard-boards">
            {indicators.byBoard.map((board) => (
              <BoardRow key={board.boardId} board={board} />
            ))}
          </ul>
        )}
      </Panel>

      <Panel
        title="Exportar"
        description={`${exportData.tasks.length} ${exportData.tasks.length === 1 ? "tarefa" : "tarefas"} em ${exportData.boards.length} ${exportData.boards.length === 1 ? "quadro" : "quadros"}.`}
      >
        <div className="dashboard-export">
          <Button
            variant="secondary"
            onClick={() =>
              downloadText(
                exportFileName("csv", new Date()),
                exportCsv(exportData),
                "text/csv;charset=utf-8",
              )
            }
          >
            Exportar planilha (CSV)
          </Button>
          <Button
            variant="secondary"
            onClick={() =>
              downloadText(
                exportFileName("json", new Date()),
                exportJson(exportData, new Date()),
                "application/json",
              )
            }
          >
            Exportar tudo (JSON)
          </Button>
        </div>
      </Panel>
    </div>
  );
}
