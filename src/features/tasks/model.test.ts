import { describe, expect, it } from "vitest";
import {
  countByStatus,
  groupByBoard,
  isDueToday,
  isOverdue,
  searchTasks,
  selectTodayTasks,
  statusBattery,
  toggleDone,
  withStatus,
  type TaskLike,
} from "./model";

const TODAY = "2026-12-30";
const task = (partial: Partial<TaskLike>): TaskLike => ({
  id: "t1",
  boardId: "b1",
  name: "Tarefa",
  status: "A fazer",
  order: 0,
  ...partial,
});

describe("hoje e atrasadas", () => {
  it("atrasada é aberta com prazo anterior a hoje", () => {
    expect(isOverdue(task({ dueDate: "2026-12-29" }), TODAY)).toBe(true);
    expect(isOverdue(task({ dueDate: "2026-12-29", status: "Feito" }), TODAY)).toBe(false);
    expect(isOverdue(task({ dueDate: "2026-12-29", status: "Arquivo" }), TODAY)).toBe(false);
    expect(isOverdue(task({}), TODAY)).toBe(false);
  });

  it("de hoje é aberta com prazo igual a hoje", () => {
    expect(isDueToday(task({ dueDate: TODAY, status: "Fazendo" }), TODAY)).toBe(true);
    expect(isDueToday(task({ dueDate: TODAY, status: "Feito" }), TODAY)).toBe(false);
  });

  it("seleciona atrasadas primeiro, ordenadas por data, hora e ordem", () => {
    const tasks = [
      task({ id: "hoje-tarde", dueDate: TODAY, dueTime: "18:00" }),
      task({ id: "futura", dueDate: "2027-01-02" }),
      task({ id: "atrasada-nova", dueDate: "2026-12-29" }),
      task({ id: "hoje-cedo", dueDate: TODAY, dueTime: "07:30" }),
      task({ id: "atrasada-velha", dueDate: "2026-12-20" }),
      task({ id: "feita-hoje", dueDate: TODAY, status: "Feito" }),
      task({ id: "sem-prazo" }),
    ];
    expect(
      selectTodayTasks(tasks, TODAY).map((t) => t.id)).toEqual(["atrasada-velha", "atrasada-nova", "hoje-cedo", "hoje-tarde"]);
  });

  it("agrupa por quadro preservando a ordem recebida", () => {
    const groups = groupByBoard([
      task({ id: "a", boardId: "trabalho" }),
      task({ id: "b", boardId: "casa" }),
      task({ id: "c", boardId: "trabalho" }),
    ]);
    expect(groups.get("trabalho")?.map((t) => t.id)).toEqual(["a", "c"]);
    expect(groups.get("casa")?.map((t) => t.id)).toEqual(["b"]);
  });
});

describe("status", () => {
  it("conta por status e atrasadas", () => {
    const counts = countByStatus(
      [
        task({ status: "A fazer", dueDate: "2026-12-01" }),
        task({ status: "Fazendo", dueDate: TODAY }),
        task({ status: "Feito" }),
        task({ status: "Arquivo" }),
      ],
      TODAY,
    );
    expect(counts).toEqual({ todo: 1, doing: 1, done: 1, archived: 1, overdue: 1, total: 4 });
  });

  it("bateria ignora Arquivo e não quebra vazia", () => {
    expect(statusBattery([])).toEqual({ todo: 0, doing: 0, done: 0 });
    const b = statusBattery([
      task({ status: "A fazer" }),
      task({ status: "Feito" }),
      task({ status: "Arquivo" }),
    ]);
    expect(b.todo).toBe(0.5);
    expect(b.done).toBe(0.5);
  });

  it("concluir preenche completedAt e reabrir limpa", () => {
    const done = toggleDone(task({}), 1000);
    expect(done.status).toBe("Feito");
    expect(done.completedAt).toBe(1000);
    const reopened = toggleDone(done, 2000);
    expect(reopened.status).toBe("A fazer");
    expect(reopened.completedAt).toBe(undefined);
    expect(withStatus(done, "Feito", 3000).completedAt).toBe(1000);
  });

  it("busca ignora caixa, espaços e acentos", () => {
    const tasks = [task({ name: "Exportar Base" }), task({ name: "Revisão de ordens" })];
    expect(searchTasks(tasks, "  base ").length).toBe(1);
    expect(searchTasks(tasks, "revisao").length).toBe(1);
    expect(searchTasks(tasks, "REVISÃO").length).toBe(1);
    expect(searchTasks(tasks, "").length).toBe(2);
  });
});
