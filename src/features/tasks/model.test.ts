import assert from "node:assert/strict";
import { describe, it } from "node:test";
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
} from "./model.ts";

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
    assert.equal(isOverdue(task({ dueDate: "2026-12-29" }), TODAY), true);
    assert.equal(isOverdue(task({ dueDate: "2026-12-29", status: "Feito" }), TODAY), false);
    assert.equal(isOverdue(task({ dueDate: "2026-12-29", status: "Arquivo" }), TODAY), false);
    assert.equal(isOverdue(task({}), TODAY), false);
  });

  it("de hoje é aberta com prazo igual a hoje", () => {
    assert.equal(isDueToday(task({ dueDate: TODAY, status: "Fazendo" }), TODAY), true);
    assert.equal(isDueToday(task({ dueDate: TODAY, status: "Feito" }), TODAY), false);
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
    assert.deepEqual(
      selectTodayTasks(tasks, TODAY).map((t) => t.id),
      ["atrasada-velha", "atrasada-nova", "hoje-cedo", "hoje-tarde"],
    );
  });

  it("agrupa por quadro preservando a ordem recebida", () => {
    const groups = groupByBoard([
      task({ id: "a", boardId: "trabalho" }),
      task({ id: "b", boardId: "casa" }),
      task({ id: "c", boardId: "trabalho" }),
    ]);
    assert.deepEqual(groups.get("trabalho")?.map((t) => t.id), ["a", "c"]);
    assert.deepEqual(groups.get("casa")?.map((t) => t.id), ["b"]);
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
    assert.deepEqual(counts, { todo: 1, doing: 1, done: 1, archived: 1, overdue: 1, total: 4 });
  });

  it("bateria ignora Arquivo e não quebra vazia", () => {
    assert.deepEqual(statusBattery([]), { todo: 0, doing: 0, done: 0 });
    const b = statusBattery([
      task({ status: "A fazer" }),
      task({ status: "Feito" }),
      task({ status: "Arquivo" }),
    ]);
    assert.equal(b.todo, 0.5);
    assert.equal(b.done, 0.5);
  });

  it("concluir preenche completedAt e reabrir limpa", () => {
    const done = toggleDone(task({}), 1000);
    assert.equal(done.status, "Feito");
    assert.equal(done.completedAt, 1000);
    const reopened = toggleDone(done, 2000);
    assert.equal(reopened.status, "A fazer");
    assert.equal(reopened.completedAt, undefined);
    assert.equal(withStatus(done, "Feito", 3000).completedAt, 1000);
  });

  it("busca ignora caixa e espaços", () => {
    const tasks = [task({ name: "Exportar Base" }), task({ name: "Treino" })];
    assert.equal(searchTasks(tasks, "  base ").length, 1);
    assert.equal(searchTasks(tasks, "").length, 2);
  });
});
