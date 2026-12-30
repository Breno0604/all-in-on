import assert from "node:assert/strict";
import { test } from "node:test";
import {
  dashboardIndicators,
  weekStart,
  type DashboardBoard,
  type DashboardTask,
} from "./model.ts";

const boards: DashboardBoard[] = [
  { _id: "b2", name: "Estudos", color: "#784bd1", order: 2 },
  { _id: "b1", name: "Trabalho", color: "#0073ea", order: 1 },
];

const wed = Date.parse("2026-12-30T12:00:00Z");
const tasks: DashboardTask[] = [
  { _id: "t1", boardId: "b1", status: "A fazer", dueDate: "2026-12-30" },
  { _id: "t2", boardId: "b1", status: "Fazendo", dueDate: "2026-12-29" },
  { _id: "t3", boardId: "b1", status: "Feito", dueDate: "2026-12-29", completedAt: wed },
  { _id: "t4", boardId: "b2", status: "Feito", completedAt: wed - 8 * 86_400_000 },
  { _id: "t5", boardId: "b2", status: "Arquivo", dueDate: "2026-12-01" },
  { _id: "t6", boardId: "b2", status: "A fazer" },
];

test("weekStart volta para segunda-feira", () => {
  assert.equal(weekStart("2026-12-30"), "2026-12-28"); // quarta
  assert.equal(weekStart("2026-12-28"), "2026-12-28"); // segunda
  assert.equal(weekStart("2027-01-03"), "2026-12-28"); // domingo
});

test("indicadores contam hoje, atrasadas e concluídas na semana", () => {
  const result = dashboardIndicators(boards, tasks, "2026-12-30");
  assert.equal(result.today, 1);
  assert.equal(result.overdue, 1); // feita e arquivada não contam
  assert.equal(result.completedThisWeek, 1);
  assert.equal(result.open, 3);
  assert.deepEqual(result.status, { todo: 2, doing: 1, done: 2, archived: 1 });
});

test("por quadro respeita ordem e bateria soma 1", () => {
  const result = dashboardIndicators(boards, tasks, "2026-12-30");
  assert.deepEqual(result.byBoard.map((b) => b.name), ["Trabalho", "Estudos"]);
  const work = result.byBoard[0]!;
  assert.equal(work.open, 2);
  assert.equal(work.overdue, 1);
  const sum = work.battery.todo + work.battery.doing + work.battery.done;
  assert.ok(Math.abs(sum - 1) < 1e-9);
});

test("vazio mostra zero sem quebrar", () => {
  const result = dashboardIndicators([], [], "2026-12-30");
  assert.equal(result.today, 0);
  assert.equal(result.overdue, 0);
  assert.equal(result.completedThisWeek, 0);
  assert.deepEqual(result.battery, { todo: 0, doing: 0, done: 0 });
  assert.deepEqual(result.byBoard, []);
});
