import { expect, test } from "vitest";
import {
  dashboardIndicators,
  weekStart,
  type DashboardBoard,
  type DashboardTask,
} from "./model";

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
  expect(weekStart("2026-12-30")).toBe("2026-12-28"); // quarta
  expect(weekStart("2026-12-28")).toBe("2026-12-28"); // segunda
  expect(weekStart("2027-01-03")).toBe("2026-12-28"); // domingo
});

test("indicadores contam hoje, atrasadas e concluídas na semana", () => {
  const result = dashboardIndicators(boards, tasks, "2026-12-30");
  expect(result.today).toBe(1);
  expect(result.overdue).toBe(1); // feita e arquivada não contam
  expect(result.completedThisWeek).toBe(1);
  expect(result.open).toBe(3);
  expect(result.status).toEqual({ todo: 2, doing: 1, done: 2, archived: 1 });
});

test("por quadro respeita ordem e bateria soma 1", () => {
  const result = dashboardIndicators(boards, tasks, "2026-12-30");
  expect(result.byBoard.map((b) => b.name)).toEqual(["Trabalho", "Estudos"]);
  const work = result.byBoard[0]!;
  expect(work.open).toBe(2);
  expect(work.overdue).toBe(1);
  const sum = work.battery.todo + work.battery.doing + work.battery.done;
  expect(Math.abs(sum - 1) < 1e-9).toBeTruthy();
});

test("vazio mostra zero sem quebrar", () => {
  const result = dashboardIndicators([], [], "2026-12-30");
  expect(result.today).toBe(0);
  expect(result.overdue).toBe(0);
  expect(result.completedThisWeek).toBe(0);
  expect(result.battery).toEqual({ todo: 0, doing: 0, done: 0 });
  expect(result.byBoard).toEqual([]);
});
