import { describe, expect, it } from "vitest";
import { TASK_STATUSES } from "../../features/tasks/model";
import { createDemoData } from "./demoData";

const OPEN = ["A fazer", "Fazendo"] as const;

describe("dados fictícios de dezembro/2026 (temporários)", () => {
  const { boards, tasks } = createDemoData();
  const dated = tasks.filter((t) => t.dueDate !== undefined);
  const undated = tasks.filter((t) => t.dueDate === undefined);

  it("tem os 4 quadros, Casa rosa da paleta (laranja colidia com Fazendo)", () => {
    expect(boards.map((b) => b.name)).toEqual(["Trabalho", "Estudos", "Pessoal", "Casa"]);
    expect(boards.find((b) => b.name === "Casa")?.color).toBe("#d81b72");
  });

  it("cobre 1–31/12/2026 com 2–3 datadas por dia; sem prazo no fim do array", () => {
    const perDay = new Map<string, number>();
    for (const t of dated) {
      expect(t.dueDate).toMatch(/^2026-12-(0[1-9]|[12]\d|3[01])$/);
      perDay.set(t.dueDate!, (perDay.get(t.dueDate!) ?? 0) + 1);
    }
    expect(perDay.size).toBe(31);
    for (const count of perDay.values()) {
      expect(count).toBeGreaterThanOrEqual(2);
      expect(count).toBeLessThanOrEqual(3);
    }
    expect(dated).toHaveLength(68);
    expect(undated).toHaveLength(12);
    expect(tasks).toHaveLength(80);
    // Array geral cronológico, sem prazo no fim.
    const dates = dated.map((t) => t.dueDate!);
    expect(dates).toEqual([...dates].sort());
    expect(tasks.slice(-undated.length).every((t) => t.dueDate === undefined)).toBe(true);
  });

  it("quadros balanceados: 20 tarefas, cada status ≥2 nas faixas da auditoria", () => {
    for (const board of boards) {
      const own = tasks.filter((t) => t.boardId === board.id);
      expect(own.length, board.name).toBeGreaterThanOrEqual(19);
      expect(own.length, board.name).toBeLessThanOrEqual(22);
      const count = (s: string) => own.filter((t) => t.status === s).length;
      for (const status of TASK_STATUSES) {
        expect(count(status), `${board.name} / ${status}`).toBeGreaterThanOrEqual(2);
      }
      expect(count("Feito"), board.name).toBeGreaterThanOrEqual(10);
      expect(count("Feito"), board.name).toBeLessThanOrEqual(13);
      expect(count("Arquivo"), board.name).toBeLessThanOrEqual(4);
      expect(count("A fazer"), board.name).toBeLessThanOrEqual(4);
      expect(count("Fazendo"), board.name).toBeLessThanOrEqual(3);
      // Sem prazo completando as colunas abertas: 3 por quadro, todas abertas.
      const ownUndated = own.filter((t) => t.dueDate === undefined);
      expect(ownUndated, board.name).toHaveLength(3);
      expect(ownUndated.every((t) => OPEN.includes(t.status as (typeof OPEN)[number]))).toBe(true);
    }
  });

  it("no máximo 6 atrasadas em 31/12, datadas de 28–30/12; 1–27 só Feito/Arquivo", () => {
    const overdue = tasks.filter(
      (t) => OPEN.includes(t.status as (typeof OPEN)[number]) && t.dueDate && t.dueDate < "2026-12-31",
    );
    expect(overdue.length).toBeLessThanOrEqual(6);
    for (const t of overdue) {
      expect(t.dueDate! >= "2026-12-28" && t.dueDate! <= "2026-12-30").toBe(true);
    }
    const early = dated.filter((t) => t.dueDate! <= "2026-12-27");
    expect(early.every((t) => t.status === "Feito" || t.status === "Arquivo")).toBe(true);
  });

  it("dia 31 com exatamente 3 datadas: 1 Feito + 2 abertas em quadros diferentes", () => {
    const day31 = dated.filter((t) => t.dueDate === "2026-12-31");
    expect(day31).toHaveLength(3);
    expect(day31.filter((t) => t.status === "Feito")).toHaveLength(1);
    const open = day31.filter((t) => OPEN.includes(t.status as (typeof OPEN)[number]));
    expect(open).toHaveLength(2);
    expect(new Set(open.map((t) => t.boardId)).size).toBe(2);
  });

  it("≥5 concluídas de 28–31/12 com completedAt variado entre 09h e 20h locais", () => {
    const recentDone = dated.filter((t) => t.status === "Feito" && t.dueDate! >= "2026-12-28");
    expect(recentDone.length).toBeGreaterThanOrEqual(5);
    const localTimes = recentDone.map((t) => {
      // Fortaleza = UTC-3, sem horário de verão.
      const local = new Date(t.completedAt! - 3 * 3600_000);
      return local.getUTCHours() * 60 + local.getUTCMinutes();
    });
    for (const minutes of localTimes) {
      expect(minutes).toBeGreaterThanOrEqual(9 * 60);
      expect(minutes).toBeLessThanOrEqual(20 * 60);
    }
    expect(new Set(localTimes).size).toBe(localTimes.length);
  });

  it("order por quadro+status: abertas por urgência, Feito/Arquivo recente→antigo", () => {
    for (const board of boards) {
      for (const status of TASK_STATUSES) {
        const group = tasks
          .filter((t) => t.boardId === board.id && t.status === status)
          .sort((a, b) => a.order - b.order);
        expect(group.map((t) => t.order)).toEqual(group.map((_, i) => i));
        const dates = group.map((t) => t.dueDate);
        if (OPEN.includes(status as (typeof OPEN)[number])) {
          // Datadas primeiro em ordem crescente; sem prazo por último.
          const datedPart = dates.filter((d) => d !== undefined) as string[];
          expect(datedPart).toEqual([...datedPart].sort());
          expect(dates.slice(datedPart.length).every((d) => d === undefined)).toBe(true);
        } else {
          expect(dates).toEqual([...(dates as string[])].sort().reverse());
        }
      }
    }
  });

  it("nomes sem repetir por quadro, no máximo 2 longos (>55) por quadro", () => {
    for (const board of boards) {
      const own = tasks.filter((t) => t.boardId === board.id);
      expect(new Set(own.map((t) => t.name)).size, board.name).toBe(own.length);
      expect(own.filter((t) => t.name.length > 55).length, board.name).toBeLessThanOrEqual(2);
    }
    expect(tasks.some((t) => t.name.length > 55)).toBe(true);
  });

  it("prioridade em ~80%, horários presentes, determinístico com ids estáveis", () => {
    const withPriority = tasks.filter((t) => t.priority !== undefined).length;
    expect(withPriority / tasks.length).toBeGreaterThanOrEqual(0.75);
    expect(withPriority / tasks.length).toBeLessThanOrEqual(0.85);
    expect(dated.filter((t) => t.dueTime !== undefined).length).toBeGreaterThan(50);

    const again = createDemoData();
    expect(again.tasks.map((t) => t.id)).toEqual(tasks.map((t) => t.id));
    expect(new Set(tasks.map((t) => t.id)).size).toBe(tasks.length);
    expect(tasks.every((t) => t.id.startsWith("demo-task-"))).toBe(true);
  });
});
