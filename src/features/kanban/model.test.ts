import { expect, test } from "vitest";

import {
  groupByStatus,
  moveTask,
  nextOrder,
  type KanbanTask,
} from "./model";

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
  expect(
    columns["A fazer"].map((t) => t.id)).toEqual(["b", "a"]);
  expect(
    columns.Fazendo.map((t) => t.id)).toEqual(["e", "c"]);
  expect(
    columns.Feito.map((t) => t.id)).toEqual(["d"]);
  expect(columns.Arquivo).toEqual([]);
});

test("agrupar não altera a lista de entrada", () => {
  const before = sample.map((t) => t.id);
  groupByStatus(sample);
  expect(
    sample.map((t) => t.id)).toEqual(before);
});

test("empate de order desempata pelo id, sempre igual", () => {
  const columns = groupByStatus([
    task("z", "A fazer", 0),
    task("m", "A fazer", 0),
  ]);
  expect(
    columns["A fazer"].map((t) => t.id)).toEqual(["m", "z"]);
});

test("nextOrder é o fim da coluna; coluna vazia começa em 0", () => {
  expect(nextOrder(sample, "A fazer")).toBe(3);
  expect(nextOrder(sample, "Arquivo")).toBe(0);
});

test("mover para outra coluna muda status e renumera as duas colunas", () => {
  const moved = moveTask(sample, "b", "Fazendo", 1);
  const columns = groupByStatus(moved);
  expect(
    columns["A fazer"].map((t) => [t.id, t.order])).toEqual([["a", 0]]);
  expect(
    columns.Fazendo.map((t) => [t.id, t.order])).toEqual([
      ["e", 0],
      ["b", 1],
      ["c", 2],
    ]);
  // Coluna não envolvida fica intacta.
  expect(
    columns.Feito.map((t) => [t.id, t.order])).toEqual([["d", 0]]);
});

test("mover sem índice cai no fim da coluna de destino", () => {
  const columns = groupByStatus(moveTask(sample, "d", "A fazer"));
  expect(
    columns["A fazer"].map((t) => t.id)).toEqual(["b", "a", "d"]);
});

test("mover dentro da mesma coluna reordena", () => {
  const columns = groupByStatus(moveTask(sample, "a", "A fazer", 0));
  expect(
    columns["A fazer"].map((t) => [t.id, t.order])).toEqual([
      ["a", 0],
      ["b", 1],
    ]);
});

test("índice fora do intervalo é limitado às bordas", () => {
  const start = groupByStatus(moveTask(sample, "d", "Fazendo", -10));
  expect(start.Fazendo[0]?.id).toBe("d");
  const end = groupByStatus(moveTask(sample, "d", "Fazendo", 999));
  expect(end.Fazendo.at(-1)?.id).toBe("d");
});

test("mover tarefa inexistente não altera nada", () => {
  expect(moveTask(sample, "nada", "Feito")).toEqual(sample);
});

test("mover não altera as tarefas de entrada", () => {
  const snapshot = sample.map((t) => ({ ...t }));
  moveTask(sample, "b", "Arquivo", 0);
  expect(sample).toEqual(snapshot);
});

test("campos extras da tarefa passam intactos", () => {
  const rich = [{ ...task("x", "A fazer", 0), name: "Exportar base" }];
  const [moved] = moveTask(rich, "x", "Feito");
  expect(moved?.name).toBe("Exportar base");
  expect(moved?.status).toBe("Feito");
});
