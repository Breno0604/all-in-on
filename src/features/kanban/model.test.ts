import assert from "node:assert/strict";
import { test } from "node:test";

import {
  groupByStatus,
  moveTask,
  nextOrder,
  type KanbanTask,
} from "./model.ts";

const task = (
  id: string,
  status: KanbanTask["status"],
  order: number,
): KanbanTask => ({ id, status, order });

const sample: KanbanTask[] = [
  task("c", "Fazendo", 1),
  task("a", "A fazer", 2),
  task("b", "A fazer", 0),
  task("d", "Feito", 0),
  task("e", "Fazendo", 0),
];

test("agrupa nas quatro colunas, ordenado por order", () => {
  const columns = groupByStatus(sample);
  assert.deepEqual(
    columns["A fazer"].map((t) => t.id),
    ["b", "a"],
  );
  assert.deepEqual(
    columns.Fazendo.map((t) => t.id),
    ["e", "c"],
  );
  assert.deepEqual(
    columns.Feito.map((t) => t.id),
    ["d"],
  );
  assert.deepEqual(columns.Arquivo, []);
});

test("agrupar não altera a lista de entrada", () => {
  const before = sample.map((t) => t.id);
  groupByStatus(sample);
  assert.deepEqual(
    sample.map((t) => t.id),
    before,
  );
});

test("empate de order desempata pelo id, sempre igual", () => {
  const columns = groupByStatus([
    task("z", "A fazer", 0),
    task("m", "A fazer", 0),
  ]);
  assert.deepEqual(
    columns["A fazer"].map((t) => t.id),
    ["m", "z"],
  );
});

test("nextOrder é o fim da coluna; coluna vazia começa em 0", () => {
  assert.equal(nextOrder(sample, "A fazer"), 3);
  assert.equal(nextOrder(sample, "Arquivo"), 0);
});

test("mover para outra coluna muda status e renumera as duas colunas", () => {
  const moved = moveTask(sample, "b", "Fazendo", 1);
  const columns = groupByStatus(moved);
  assert.deepEqual(
    columns["A fazer"].map((t) => [t.id, t.order]),
    [["a", 0]],
  );
  assert.deepEqual(
    columns.Fazendo.map((t) => [t.id, t.order]),
    [
      ["e", 0],
      ["b", 1],
      ["c", 2],
    ],
  );
  // Coluna não envolvida fica intacta.
  assert.deepEqual(
    columns.Feito.map((t) => [t.id, t.order]),
    [["d", 0]],
  );
});

test("mover sem índice cai no fim da coluna de destino", () => {
  const columns = groupByStatus(moveTask(sample, "d", "A fazer"));
  assert.deepEqual(
    columns["A fazer"].map((t) => t.id),
    ["b", "a", "d"],
  );
});

test("mover dentro da mesma coluna reordena", () => {
  const columns = groupByStatus(moveTask(sample, "a", "A fazer", 0));
  assert.deepEqual(
    columns["A fazer"].map((t) => [t.id, t.order]),
    [
      ["a", 0],
      ["b", 1],
    ],
  );
});

test("índice fora do intervalo é limitado às bordas", () => {
  const start = groupByStatus(moveTask(sample, "d", "Fazendo", -10));
  assert.equal(start.Fazendo[0]?.id, "d");
  const end = groupByStatus(moveTask(sample, "d", "Fazendo", 999));
  assert.equal(end.Fazendo.at(-1)?.id, "d");
});

test("mover tarefa inexistente não altera nada", () => {
  assert.deepEqual(moveTask(sample, "nada", "Feito"), sample);
});

test("mover não altera as tarefas de entrada", () => {
  const snapshot = sample.map((t) => ({ ...t }));
  moveTask(sample, "b", "Arquivo", 0);
  assert.deepEqual(sample, snapshot);
});

test("campos extras da tarefa passam intactos", () => {
  const rich = [{ ...task("x", "A fazer", 0), name: "Exportar base" }];
  const [moved] = moveTask(rich, "x", "Feito");
  assert.equal(moved?.name, "Exportar base");
  assert.equal(moved?.status, "Feito");
});
