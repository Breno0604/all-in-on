import { expect, test } from "vitest";
import {
  csvCell,
  exportCsv,
  exportFileName,
  exportJson,
  type ExportData,
} from "./model";

const data: ExportData = {
  boards: [
    { _id: "b1", name: "Trabalho", color: "#0073ea", order: 1, createdAt: 1, updatedAt: 2 },
  ],
  tasks: [
    {
      _id: "t1", boardId: "b1", name: 'Revisar "retornos"; campo',
      status: "Fazendo", priority: "Alta", dueDate: "2026-12-30",
      dueTime: "07:30", notes: "=SOMA(A1:A2)", order: 1,
      createdAt: 1, updatedAt: 2,
    },
    {
      _id: "t2", boardId: "b1", name: "Segunda", status: "A fazer",
      order: 2, createdAt: 1, updatedAt: 2,
    },
  ],
  customColumns: [
    { _id: "c1", boardId: "b1", name: "Equipe", type: "choice", options: ["A", "B"], order: 1, createdAt: 1, updatedAt: 2 },
    { _id: "c2", boardId: "b1", name: "Quantidade", type: "number", order: 2, createdAt: 1, updatedAt: 2 },
  ],
  customValues: [
    { _id: "v1", taskId: "t1", columnId: "c1", choiceValue: "A", createdAt: 1, updatedAt: 2 },
    { _id: "v2", taskId: "t1", columnId: "c2", numberValue: 42, createdAt: 1, updatedAt: 2 },
  ],
};

test("JSON completo preserva IDs, relações e versão", () => {
  const parsed = JSON.parse(exportJson(data, new Date("2026-12-30T20:00:00Z")));
  expect(parsed.format).toBe("all-in-on");
  expect(parsed.version).toBe(1);
  expect(parsed.exportedAt).toBe("2026-12-30T20:00:00.000Z");
  expect(parsed.tasks[0].boardId).toBe("b1");
  expect(parsed.customValues[1].numberValue).toBe(42);
});

test("CSV tem cabeçalho, colunas personalizadas e valores", () => {
  const csv = exportCsv(data);
  expect(csv.startsWith("﻿")).toBeTruthy();
  const lines = csv.trimEnd().split("\r\n");
  expect(lines.length).toBe(3);
  expect(lines[0]!).toMatch(/Trabalho: Equipe;Trabalho: Quantidade$/);
  expect(lines[1]!).toMatch(/;A;42$/);
  expect(lines[2]!).toMatch(/Segunda;A fazer;;;;;;$/);
});

test("CSV escapa aspas, separador e fórmula", () => {
  expect(csvCell('a"b;c')).toBe('"a""b;c"');
  expect(csvCell("=SOMA(A1)")).toBe("'=SOMA(A1)");
  expect(csvCell("simples")).toBe("simples");
  expect(exportCsv(data)).toMatch(/;'=SOMA\(A1:A2\);/);
});

test("vazio gera só cabeçalho e nome de arquivo com data", () => {
  const csv = exportCsv({ boards: [], tasks: [], customColumns: [], customValues: [] });
  expect(csv.trimEnd().split("\r\n").length).toBe(1);
  expect(exportFileName("csv", new Date("2026-12-30T00:00:00Z"))).toBe("all-in-on-2026-12-30.csv");
  expect(exportFileName("json", new Date("2026-12-30T00:00:00Z"))).toBe("all-in-on-2026-12-30.json");
});
