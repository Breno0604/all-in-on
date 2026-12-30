import { describe, expect, it } from "vitest";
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
} from "./model";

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
    expect(result).toEqual({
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
      expect(result.ok, `nome deveria falhar: "${name}"`).toBe(false);
    }
  });

  it("nome repetido em outro quadro não bloqueia", () => {
    const result = validateColumnInput(
      { boardId: "board2", name: "Custo", type: "number", order: 0 },
      [column({ name: "Custo" })],
    );
    expect(result.ok).toBe(true);
  });

  it("escolha exige opções válidas, sem vazias nem repetidas", () => {
    const base = { boardId, name: "Etapa", type: "choice" as const, order: 0 };
    expect(validateColumnInput(base, []).ok).toBe(false);
    expect(validateColumnInput({ ...base, options: [] }, []).ok).toBe(false);
    expect(
      validateColumnInput({ ...base, options: ["A", " "] }, []).ok).toBe(false);
    expect(
      validateColumnInput({ ...base, options: ["A", "a"] }, []).ok).toBe(false);
    expect(
      validateColumnInput(
        {
          ...base,
          options: Array.from({ length: 31 }, (_, i) => `Opção ${i}`),
        },
        [],
      ).ok).toBe(false);
    const ok = validateColumnInput(
      { ...base, options: [" Alta ", "Baixa"] },
      [],
    );
    expect(ok.ok && ok.value.options).toEqual(["Alta", "Baixa"]);
  });

  it("outros tipos não aceitam opções", () => {
    const result = validateColumnInput(
      { boardId, name: "Custo", type: "number", order: 0, options: ["A"] },
      [],
    );
    expect(result.ok).toBe(false);
  });
});

describe("validateColumnUpdate", () => {
  it("tipo é imutável", () => {
    const result = validateColumnUpdate(column({}), { type: "number" }, []);
    expect(result.ok).toBe(false);
  });

  it("renomear mantendo o próprio nome passa; colidir com irmã falha", () => {
    const existing = column({ name: "Custo" });
    const siblings = [existing, column({ id: "col2", name: "Prazo extra" })];
    expect(
      validateColumnUpdate(existing, { name: "custo" }, siblings).ok).toBe(true);
    expect(
      validateColumnUpdate(existing, { name: "prazo extra" }, siblings).ok).toBe(false);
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
    expect(blocked.ok).toBe(false);
    const allowed = validateColumnUpdate(
      existing,
      { options: ["Aberta", "Fechada", "Pausada"] },
      [existing],
      ["Fechada"],
    );
    expect(allowed.ok).toBe(true);
  });
});

describe("validateValue", () => {
  it("null e texto vazio limpam a célula", () => {
    expect(validateValue(column({}), null)).toEqual({
      ok: true,
      value: null,
    });
    expect(validateValue(column({}), { kind: "text", value: "  " })).toEqual({
      ok: true,
      value: null,
    });
  });

  it("recusa valor de tipo diferente da coluna", () => {
    const result = validateValue(column({ type: "number" }), {
      kind: "text",
      value: "oi",
    });
    expect(result.ok).toBe(false);
  });

  it("texto acima de 500 caracteres falha", () => {
    const result = validateValue(column({}), {
      kind: "text",
      value: "x".repeat(501),
    });
    expect(result.ok).toBe(false);
  });

  it("número precisa ser finito", () => {
    const col = column({ type: "number" });
    expect(validateValue(col, { kind: "number", value: NaN }).ok).toBe(false);
    expect(
      validateValue(col, { kind: "number", value: Infinity }).ok).toBe(false);
    expect(validateValue(col, { kind: "number", value: -2.5 }).ok).toBe(true);
  });

  it("data precisa existir de verdade", () => {
    const col = column({ type: "date" });
    expect(isValidDateString("2027-02-30")).toBe(false);
    expect(isValidDateString("2028-02-29")).toBe(true);
    expect(isValidDateString("30/12/2026")).toBe(false);
    expect(
      validateValue(col, { kind: "date", value: "2027-02-30" }).ok).toBe(false);
    expect(
      validateValue(col, { kind: "date", value: "2026-12-30" }).ok).toBe(true);
  });

  it("escolha precisa estar nas opções", () => {
    const col = column({ type: "choice", options: ["Alta", "Baixa"] });
    expect(
      validateValue(col, { kind: "choice", value: "Alta" }).ok).toBe(true);
    expect(
      validateValue(col, { kind: "choice", value: "Média" }).ok).toBe(false);
  });
});

describe("parseCellInput e formatCellValue", () => {
  it("número aceita formato brasileiro e ponto decimal", () => {
    const col = column({ type: "number" });
    expect(parseCellInput(col, "1.234,56")).toEqual({
      ok: true,
      value: { kind: "number", value: 1234.56 },
    });
    expect(parseCellInput(col, "1234.56")).toEqual({
      ok: true,
      value: { kind: "number", value: 1234.56 },
    });
    expect(parseCellInput(col, "abc").ok).toBe(false);
    expect(parseCellInput(col, "  ")).toEqual({ ok: true, value: null });
  });

  it("formata número e data em pt-BR sem fuso", () => {
    expect(
      formatCellValue({ kind: "number", value: 1234.56 })).toBe("1.234,56");
    expect(
      formatCellValue({ kind: "date", value: "2026-12-30" })).toBe("30/12/2026");
    expect(formatCellValue(null)).toBe("");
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
      expect(fromValueFields(col, toValueFields(value))).toEqual({
        ok: true,
        value,
      });
    });
  });

  it("nenhum campo é célula vazia; dois campos é erro", () => {
    const col = column({ type: "text" });
    expect(fromValueFields(col, {})).toEqual({ ok: true, value: null });
    expect(
      fromValueFields(col, { textValue: "oi", numberValue: 1 }).ok).toBe(false);
    expect(fromValueFields(col, { numberValue: 1 }).ok).toBe(false);
  });
});
