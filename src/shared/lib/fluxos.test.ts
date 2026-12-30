// Integração entre modelos: a mesma tarefa atravessa Hoje, Kanban,
// Calendário, Painel, Tabela (colunas) e Exportação sem divergir.
import { describe, expect, it } from "vitest";
import { selectTodayTasks, toggleDone, withStatus, type TaskLike } from "../../features/tasks/model";
import { groupByStatus, moveTask } from "../../features/kanban/model";
import { sortByTime, monthGrid, addMonths } from "../../features/calendar/model";
import { dashboardIndicators } from "../../features/dashboard/model";
import { exportCsv, exportJson } from "../../features/export/model";
import {
  parseCellInput,
  toValueFields,
  fromValueFields,
  validateColumnInput,
} from "../../features/table/model";

const TODAY = "2026-12-30"; // quarta-feira
const boards = [
  { _id: "b1", name: "Trabalho", color: "#0073ea", order: 0 },
  { _id: "b2", name: "Pessoal", color: "#784bd1", order: 1 },
];
const base: TaskLike[] = [
  { id: "t1", boardId: "b1", name: "Relatório", status: "A fazer", dueDate: TODAY, dueTime: "09:00", order: 0 },
  { id: "t2", boardId: "b1", name: "Relatório", status: "Fazendo", dueDate: "2026-12-28", order: 1 },
  { id: "t3", boardId: "b2", name: "Academia", status: "A fazer", dueDate: "2027-01-05", order: 0 },
];
const dash = (tasks: TaskLike[]) =>
  dashboardIndicators(boards, tasks.map((t) => ({ _id: t.id, boardId: t.boardId, status: t.status, dueDate: t.dueDate, completedAt: t.completedAt })), TODAY);

describe("fluxo criar → todas as telas", () => {
  it("tarefa de hoje aparece em Hoje, Kanban, Calendário, Painel e exportação", () => {
    expect(selectTodayTasks(base, TODAY).map((t) => t.id)).toEqual(["t2", "t1"]); // atrasada primeiro
    expect(groupByStatus(base)["A fazer"].map((t) => t.id)).toContain("t1");
    const doDia = sortByTime(base.filter((t) => t.dueDate === TODAY));
    expect(doDia.map((t) => t.id)).toEqual(["t1"]);
    const ind = dash(base);
    expect(ind.today).toBe(1);
    expect(ind.overdue).toBe(1);
    expect(ind.byBoard[0]?.open).toBe(2);
    const data = {
      boards: boards.map((b) => ({ ...b, createdAt: 0, updatedAt: 0 })),
      tasks: base.map((t) => ({ _id: t.id, boardId: t.boardId, name: t.name, status: t.status, dueDate: t.dueDate, dueTime: t.dueTime, order: t.order, createdAt: 0, updatedAt: 0 })),
      customColumns: [],
      customValues: [],
    };
    expect(exportCsv(data)).toContain("Relatório");
    expect(JSON.parse(exportJson(data, new Date(0))).tasks).toHaveLength(3);
  });

  it("concluir tira de Hoje, entra em concluídas da semana e na bateria", () => {
    const now = Date.parse(`${TODAY}T12:00:00Z`);
    const done = base.map((t) => (t.id === "t1" ? toggleDone(t, now) : t));
    expect(selectTodayTasks(done, TODAY).map((t) => t.id)).toEqual(["t2"]);
    const ind = dash(done);
    expect(ind.completedThisWeek).toBe(1);
    expect(ind.battery.done).toBeCloseTo(1 / 3);
    // reabrir limpa completedAt e volta para Hoje
    const reopened = done.map((t) => (t.id === "t1" ? toggleDone(t, now) : t));
    expect(reopened[0]?.completedAt).toBeUndefined();
    expect(selectTodayTasks(reopened, TODAY).map((t) => t.id)).toContain("t1");
  });

  it("mover no kanban muda status em todas as leituras; arquivar some de Hoje/Painel aberto", () => {
    const moved = moveTask(base, "t2", "Feito", 0).map((t) =>
      t.id === "t2" ? withStatus(t, "Feito", Date.parse(`${TODAY}T12:00:00Z`)) : t,
    );
    expect(groupByStatus(moved).Feito.map((t) => t.id)).toEqual(["t2"]);
    expect(dash(moved).overdue).toBe(0);
    const archived = moved.map((t) => (t.id === "t1" ? withStatus(t, "Arquivo", 0) : t));
    expect(selectTodayTasks(archived, TODAY)).toHaveLength(0);
    expect(dash(archived).status.archived).toBe(1);
  });

  it("nomes duplicados: editar por id não atinge a outra tarefa", () => {
    const edited = base.map((t) => (t.id === "t2" ? { ...t, name: "Relatório final" } : t));
    expect(edited.filter((t) => t.name === "Relatório")).toHaveLength(1);
    expect(edited.find((t) => t.id === "t1")?.name).toBe("Relatório");
  });
});

describe("fluxo coluna personalizada → valor → exportação", () => {
  it("cria coluna escolha, valida valor e faz ida e volta dos campos gravados", () => {
    const col = validateColumnInput(
      { boardId: "b1", name: "Cliente", type: "choice", options: ["Enel", "Outro"], order: 0 },
      [],
    );
    expect(col.ok).toBe(true);
    if (!col.ok) return;
    const column = { id: "c1", ...col.value };
    const parsed = parseCellInput(column, "Enel");
    expect(parsed.ok).toBe(true);
    if (!parsed.ok || parsed.value === null) return;
    const fields = toValueFields(parsed.value);
    expect(fields).toEqual({ choiceValue: "Enel" });
    expect(fromValueFields(column, fields)).toEqual({ ok: true, value: parsed.value });
    expect(parseCellInput(column, "Inexistente").ok).toBe(false);
  });
});

describe("calendário e volume", () => {
  it("navegar mês nunca pula e grade cobre o mês", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    const grid = monthGrid(2026, 11, TODAY).flat(); // mês 0-indexado: 11 = dezembro
    expect(grid.some((c) => c.iso === TODAY && c.isToday)).toBe(true);
    expect(grid.filter((c) => c.inMonth)).toHaveLength(31);
  });

  it("1.000 tarefas: Hoje + Painel + Kanban bem abaixo de 1s", () => {
    const many: TaskLike[] = Array.from({ length: 1000 }, (_, i) => ({
      id: `m${i}`,
      boardId: i % 2 ? "b1" : "b2",
      name: `Tarefa ${i}`,
      status: (["A fazer", "Fazendo", "Feito", "Arquivo"] as const)[i % 4]!,
      dueDate: i % 3 ? TODAY : "2026-12-01",
      order: i,
    }));
    const start = performance.now();
    selectTodayTasks(many, TODAY);
    dash(many);
    groupByStatus(many);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
