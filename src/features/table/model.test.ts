import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  formatCellValue,
  fromValueFields,
  isValidDateString,
  parseCellInput,
  toValueFields,
  validateColumnInput,
  validateColumnUpdate,
  validateValue,
  type CustomColumn,
} from "./model.ts";

const boardId = "board1";

function column(partial: Partial<CustomColumn>): CustomColumn {
  return {
    id: "col1",
    boardId,
    name: "Observação",
    type: "text",
    order: 0,
    ...partial,
  };
}

describe("validateColumnInput", () => {
  it("aceita coluna de texto e apara o nome", () => {
    const result = validateColumnInput(
      { boardId, name: "  Responsável  ", type: "text", order: 1 },
      [],
    );
    assert.deepEqual(result, {
      ok: true,
      value: { boardId, name: "Responsável", type: "text", order: 1 },
    });
  });

  it("recusa nome vazio, longo demais e repetido sem diferenciar caixa", () => {
    const siblings = [column({ name: "Custo" })];
    for (const name of ["", "   ", "x".repeat(41), "custo", " CUSTO "]) {
      const result = validateColumnInput(
        { boardId, name, type: "number", order: 0 },
        siblings,
      );
      assert.equal(result.ok, false, `nome deveria falhar: "${name}"`);
    }
  });

  it("nome repetido em outro quadro não bloqueia", () => {
    const result = validateColumnInput(
      { boardId: "board2", name: "Custo", type: "number", order: 0 },
      [column({ name: "Custo" })],
    );
    assert.equal(result.ok, true);
  });

  it("escolha exige opções válidas, sem vazias nem repetidas", () => {
    const base = { boardId, name: "Etapa", type: "choice" as const, order: 0 };
    assert.equal(validateColumnInput(base, []).ok, false);
    assert.equal(validateColumnInput({ ...base, options: [] }, []).ok, false);
    assert.equal(
      validateColumnInput({ ...base, options: ["A", " "] }, []).ok,
      false,
    );
    assert.equal(
      validateColumnInput({ ...base, options: ["A", "a"] }, []).ok,
      false,
    );
    assert.equal(
      validateColumnInput(
        {
          ...base,
          options: Array.from({ length: 31 }, (_, i) => `Opção ${i}`),
        },
        [],
      ).ok,
      false,
    );
    const ok = validateColumnInput(
      { ...base, options: [" Alta ", "Baixa"] },
      [],
    );
    assert.deepEqual(ok.ok && ok.value.options, ["Alta", "Baixa"]);
  });

  it("outros tipos não aceitam opções", () => {
    const result = validateColumnInput(
      { boardId, name: "Custo", type: "number", order: 0, options: ["A"] },
      [],
    );
    assert.equal(result.ok, false);
  });
});

describe("validateColumnUpdate", () => {
  it("tipo é imutável", () => {
    const result = validateColumnUpdate(column({}), { type: "number" }, []);
    assert.equal(result.ok, false);
  });

  it("renomear mantendo o próprio nome passa; colidir com irmã falha", () => {
    const existing = column({ name: "Custo" });
    const siblings = [existing, column({ id: "col2", name: "Prazo extra" })];
    assert.equal(
      validateColumnUpdate(existing, { name: "custo" }, siblings).ok,
      true,
    );
    assert.equal(
      validateColumnUpdate(existing, { name: "prazo extra" }, siblings).ok,
      false,
    );
  });

  it("não remove opção em uso", () => {
    const existing = column({
      name: "Etapa",
      type: "choice",
      options: ["Aberta", "Fechada"],
    });
    const blocked = validateColumnUpdate(
      existing,
      { options: ["Aberta"] },
      [existing],
      ["Fechada"],
    );
    assert.equal(blocked.ok, false);
    const allowed = validateColumnUpdate(
      existing,
      { options: ["Aberta", "Fechada", "Pausada"] },
      [existing],
      ["Fechada"],
    );
    assert.equal(allowed.ok, true);
  });
});

describe("validateValue", () => {
  it("null e texto vazio limpam a célula", () => {
    assert.deepEqual(validateValue(column({}), null), {
      ok: true,
      value: null,
    });
    assert.deepEqual(validateValue(column({}), { kind: "text", value: "  " }), {
      ok: true,
      value: null,
    });
  });

  it("recusa valor de tipo diferente da coluna", () => {
    const result = validateValue(column({ type: "number" }), {
      kind: "text",
      value: "oi",
    });
    assert.equal(result.ok, false);
  });

  it("texto acima de 500 caracteres falha", () => {
    const result = validateValue(column({}), {
      kind: "text",
      value: "x".repeat(501),
    });
    assert.equal(result.ok, false);
  });

  it("número precisa ser finito", () => {
    const col = column({ type: "number" });
    assert.equal(validateValue(col, { kind: "number", value: NaN }).ok, false);
    assert.equal(
      validateValue(col, { kind: "number", value: Infinity }).ok,
      false,
    );
    assert.equal(validateValue(col, { kind: "number", value: -2.5 }).ok, true);
  });

  it("data precisa existir de verdade", () => {
    const col = column({ type: "date" });
    assert.equal(isValidDateString("2027-02-30"), false);
    assert.equal(isValidDateString("2028-02-29"), true);
    assert.equal(isValidDateString("30/12/2026"), false);
    assert.equal(
      validateValue(col, { kind: "date", value: "2027-02-30" }).ok,
      false,
    );
    assert.equal(
      validateValue(col, { kind: "date", value: "2026-12-30" }).ok,
      true,
    );
  });

  it("escolha precisa estar nas opções", () => {
    const col = column({ type: "choice", options: ["Alta", "Baixa"] });
    assert.equal(
      validateValue(col, { kind: "choice", value: "Alta" }).ok,
      true,
    );
    assert.equal(
      validateValue(col, { kind: "choice", value: "Média" }).ok,
      false,
    );
  });
});

describe("parseCellInput e formatCellValue", () => {
  it("número aceita formato brasileiro e ponto decimal", () => {
    const col = column({ type: "number" });
    assert.deepEqual(parseCellInput(col, "1.234,56"), {
      ok: true,
      value: { kind: "number", value: 1234.56 },
    });
    assert.deepEqual(parseCellInput(col, "1234.56"), {
      ok: true,
      value: { kind: "number", value: 1234.56 },
    });
    assert.equal(parseCellInput(col, "abc").ok, false);
    assert.deepEqual(parseCellInput(col, "  "), { ok: true, value: null });
  });

  it("formata número e data em pt-BR sem fuso", () => {
    assert.equal(
      formatCellValue({ kind: "number", value: 1234.56 }),
      "1.234,56",
    );
    assert.equal(
      formatCellValue({ kind: "date", value: "2026-12-30" }),
      "30/12/2026",
    );
    assert.equal(formatCellValue(null), "");
  });
});

describe("campos gravados", () => {
  it("ida e volta preserva o valor de cada tipo", () => {
    const cases = [
      column({ type: "text" }),
      column({ type: "number" }),
      column({ type: "date" }),
      column({ type: "choice", options: ["Alta"] }),
    ];
    const values = [
      { kind: "text", value: "oi" },
      { kind: "number", value: 42 },
      { kind: "date", value: "2026-12-30" },
      { kind: "choice", value: "Alta" },
    ] as const;
    cases.forEach((col, index) => {
      const value = values[index]!;
      assert.deepEqual(fromValueFields(col, toValueFields(value)), {
        ok: true,
        value,
      });
    });
  });

  it("nenhum campo é célula vazia; dois campos é erro", () => {
    const col = column({ type: "text" });
    assert.deepEqual(fromValueFields(col, {}), { ok: true, value: null });
    assert.equal(
      fromValueFields(col, { textValue: "oi", numberValue: 1 }).ok,
      false,
    );
    assert.equal(fromValueFields(col, { numberValue: 1 }).ok, false);
  });
});
