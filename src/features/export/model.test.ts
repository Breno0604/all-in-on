import assert from "node:assert/strict";
import { test } from "node:test";
import {
  csvCell,
  exportCsv,
  exportFileName,
  exportJson,
  type ExportData,
} from "./model.ts";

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
  assert.equal(parsed.format, "all-in-on");
  assert.equal(parsed.version, 1);
  assert.equal(parsed.exportedAt, "2026-12-30T20:00:00.000Z");
  assert.equal(parsed.tasks[0].boardId, "b1");
  assert.equal(parsed.customValues[1].numberValue, 42);
});

test("CSV tem cabeçalho, colunas personalizadas e valores", () => {
  const csv = exportCsv(data);
  assert.ok(csv.startsWith("﻿"));
  const lines = csv.trimEnd().split("\r\n");
  assert.equal(lines.length, 3);
  assert.match(lines[0]!, /Trabalho: Equipe;Trabalho: Quantidade$/);
  assert.match(lines[1]!, /;A;42$/);
  assert.match(lines[2]!, /Segunda;A fazer;;;;;;$/);
});

test("CSV escapa aspas, separador e fórmula", () => {
  assert.equal(csvCell('a"b;c'), '"a""b;c"');
  assert.equal(csvCell("=SOMA(A1)"), "'=SOMA(A1)");
  assert.equal(csvCell("simples"), "simples");
  assert.match(exportCsv(data), /;'=SOMA\(A1:A2\);/);
});

test("vazio gera só cabeçalho e nome de arquivo com data", () => {
  const csv = exportCsv({ boards: [], tasks: [], customColumns: [], customValues: [] });
  assert.equal(csv.trimEnd().split("\r\n").length, 1);
  assert.equal(exportFileName("csv", new Date("2026-12-30T00:00:00Z")), "all-in-on-2026-12-30.csv");
  assert.equal(exportFileName("json", new Date("2026-12-30T00:00:00Z")), "all-in-on-2026-12-30.json");
});
