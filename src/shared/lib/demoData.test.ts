import { describe, expect, it } from "vitest";
import { TASK_STATUSES } from "../../features/tasks/model";
import { createDemoData } from "./demoData";

const OPEN = ["A fazer", "Fazendo"] as const;
const isOpen = (status: string) => OPEN.includes(status as (typeof OPEN)[number]);

describe("dados fictícios de dezembro/2026 (temporários, 800 tarefas)", () => {
  const { boards, tasks } = createDemoData();

  it("tem os 4 quadros, Casa rosa da paleta (laranja colidia com Fazendo)", () => {
    expect(boards.map((b) => b.name)).toEqual(["Trabalho", "Estudos", "Pessoal", "Casa"]);
    expect(boards.find((b) => b.name === "Casa")?.color).toBe("#d81b72");
  });

  it("800 tarefas, todas datadas em dezembro/2026, 25–26 por dia", () => {
    expect(tasks).toHaveLength(800);
    const perDay = new Map<string, number>();
    for (const t of tasks) {
      expect(t.dueDate).toMatch(/^2026-12-(0[1-9]|[12]\d|3[01])$/);
      perDay.set(t.dueDate!, (perDay.get(t.dueDate!) ?? 0) + 1);
    }
    expect(perDay.size).toBe(31);
    for (const count of perDay.values()) {
      expect(count).toBeGreaterThanOrEqual(25);
      expect(count).toBeLessThanOrEqual(26);
    }
    // Array geral cronológico (a Tabela nasce ordenada).
    const dates = tasks.map((t) => t.dueDate!);
    expect(dates).toEqual([...dates].sort());
  });

  it("200 por quadro, mesma proporção: Feito 130, Arquivo 30, A fazer 20, Fazendo 20", () => {
    for (const board of boards) {
      const own = tasks.filter((t) => t.boardId === board.id);
      expect(own, board.name).toHaveLength(200);
      const count = (s: string) => own.filter((t) => t.status === s).length;
      expect(count("Feito"), board.name).toBe(130);
      expect(count("Arquivo"), board.name).toBe(30);
      expect(count("A fazer"), board.name).toBe(20);
      expect(count("Fazendo"), board.name).toBe(20);
    }
  });

  it("abertas concentradas no fim do mês: nenhuma antes de 25/12", () => {
    const open = tasks.filter((t) => isOpen(t.status));
    expect(open).toHaveLength(160);
    for (const t of open) {
      expect(t.dueDate! >= "2026-12-25").toBe(true);
    }
    // Consequência assumida do volume: 134 atrasadas em 31/12 e o dia 31
    // inteiro aberto (26 tarefas).
    const overdue = open.filter((t) => t.dueDate! < "2026-12-31");
    expect(overdue).toHaveLength(134);
    const day31 = tasks.filter((t) => t.dueDate === "2026-12-31");
    expect(day31).toHaveLength(26);
    expect(day31.every((t) => isOpen(t.status))).toBe(true);
  });

  it("completedAt só em Feito, no dia do prazo e em horário local variado", () => {
    for (const t of tasks) {
      if (t.status === "Feito") {
        expect(t.completedAt, t.name).toBeDefined();
        // Fortaleza = UTC-3, sem horário de verão.
        const local = new Date(t.completedAt! - 3 * 3600_000);
        expect(local.toISOString().slice(0, 10)).toBe(t.dueDate);
        const minutes = local.getUTCHours() * 60 + local.getUTCMinutes();
        expect(minutes).toBeGreaterThanOrEqual(8 * 60);
        expect(minutes).toBeLessThan(20 * 60);
      } else {
        expect(t.completedAt, t.name).toBeUndefined();
      }
    }
    const doneTimes = new Set(
      tasks.filter((t) => t.status === "Feito").map((t) => t.completedAt! % 86_400_000),
    );
    expect(doneTimes.size).toBeGreaterThan(50);
  });

  it("order por quadro+status: abertas por urgência, Feito/Arquivo recente→antigo", () => {
    for (const board of boards) {
      for (const status of TASK_STATUSES) {
        const group = tasks
          .filter((t) => t.boardId === board.id && t.status === status)
          .sort((a, b) => a.order - b.order);
        expect(group.map((t) => t.order)).toEqual(group.map((_, i) => i));
        const dates = group.map((t) => t.dueDate!);
        if (isOpen(status)) {
          expect(dates).toEqual([...dates].sort());
        } else {
          expect(dates).toEqual([...dates].sort().reverse());
        }
      }
    }
  });

  it("800 nomes únicos no conjunto, realistas, sem numeração, alguns longos", () => {
    expect(new Set(tasks.map((t) => t.name)).size).toBe(800);
    for (const t of tasks) {
      expect(t.name).not.toMatch(/^Tarefa \d+$/);
      expect(t.name.length).toBeGreaterThan(15);
    }
    expect(tasks.filter((t) => t.name.length > 55).length).toBeGreaterThanOrEqual(10);
  });

  it("prioridade em 80%, horário em 85%, determinístico com ids estáveis", () => {
    expect(tasks.filter((t) => t.priority !== undefined)).toHaveLength(640);
    expect(tasks.filter((t) => t.dueTime !== undefined)).toHaveLength(680);

    const again = createDemoData();
    expect(again.tasks.map((t) => t.id)).toEqual(tasks.map((t) => t.id));
    expect(again.tasks.map((t) => t.name)).toEqual(tasks.map((t) => t.name));
    expect(new Set(tasks.map((t) => t.id)).size).toBe(800);
    expect(tasks.every((t) => t.id.startsWith("demo-task-"))).toBe(true);
  });
});
