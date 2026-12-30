// Modelo puro das colunas personalizadas da tabela.
// Sem React, sem rede, sem Convex: só tipos e regras testáveis.
// O servidor (Convex) repete esta validação; aqui ela serve para a
// interface recusar entrada inválida antes de enviar.

import {
  CHOICE_OPTIONS_MAX,
  CHOICE_OPTIONS_MIN,
  COLUMN_NAME_MAX,
  CUSTOM_COLUMN_TYPE_LABELS,
  TEXT_VALUE_MAX,
  type CustomColumn,
  type CustomColumnInput,
  type CustomColumnType,
  type CustomValue,
  type CustomValueFields,
  type Validation,
} from "./types.ts";

export * from "./types.ts";

function fail<T>(errors: string[]): Validation<T> {
  return { ok: false, errors };
}

export function isCustomColumnType(value: unknown): value is CustomColumnType {
  return (
    value === "text" ||
    value === "number" ||
    value === "date" ||
    value === "choice"
  );
}

/** Data real no formato AAAA-MM-DD, sem deslocamento de fuso. */
export function isValidDateString(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function normalizeOptions(
  type: CustomColumnType,
  options: string[] | undefined,
): Validation<string[] | undefined> {
  if (type !== "choice") {
    return options === undefined
      ? { ok: true, value: undefined }
      : fail(["Somente coluna de escolha pode ter opções."]);
  }
  if (!options) return fail(["Coluna de escolha precisa de opções."]);
  const normalized = options.map((option) => option.trim());
  const errors: string[] = [];
  if (normalized.length < CHOICE_OPTIONS_MIN) {
    errors.push("Coluna de escolha precisa de pelo menos uma opção.");
  }
  if (normalized.length > CHOICE_OPTIONS_MAX) {
    errors.push(
      `Coluna de escolha aceita no máximo ${CHOICE_OPTIONS_MAX} opções.`,
    );
  }
  if (normalized.some((option) => option.length === 0)) {
    errors.push("Opção não pode ficar vazia.");
  }
  const seen = new Set<string>();
  for (const option of normalized) {
    const key = option.toLocaleLowerCase("pt-BR");
    if (seen.has(key)) errors.push(`Opção repetida: "${option}".`);
    seen.add(key);
  }
  return errors.length > 0 ? fail(errors) : { ok: true, value: normalized };
}

/**
 * Valida a criação de uma coluna. `siblings` são as colunas já existentes
 * no mesmo quadro, para conferir nome único sem diferenciar maiúsculas.
 */
export function validateColumnInput(
  input: CustomColumnInput,
  siblings: readonly CustomColumn[],
): Validation<CustomColumnInput> {
  const errors: string[] = [];
  const name = input.name.trim();
  if (!input.boardId) errors.push("Coluna precisa pertencer a um quadro.");
  if (name.length === 0) errors.push("Nome da coluna não pode ficar vazio.");
  if (name.length > COLUMN_NAME_MAX) {
    errors.push(
      `Nome da coluna aceita no máximo ${COLUMN_NAME_MAX} caracteres.`,
    );
  }
  if (!isCustomColumnType(input.type)) errors.push("Tipo de coluna inválido.");
  if (!Number.isFinite(input.order)) errors.push("Ordem da coluna inválida.");
  const nameKey = name.toLocaleLowerCase("pt-BR");
  if (
    siblings.some(
      (column) =>
        column.boardId === input.boardId &&
        column.name.trim().toLocaleLowerCase("pt-BR") === nameKey,
    )
  ) {
    errors.push(`Já existe uma coluna chamada "${name}" neste quadro.`);
  }
  const options = isCustomColumnType(input.type)
    ? normalizeOptions(input.type, input.options)
    : fail<string[] | undefined>([]);
  if (!options.ok) errors.push(...options.errors);
  if (errors.length > 0) return fail(errors);
  const value: CustomColumnInput = { ...input, name };
  if (options.ok && options.value !== undefined) value.options = options.value;
  else delete value.options;
  return { ok: true, value };
}

/**
 * Valida edição de coluna existente. O tipo é imutável: para mudar o tipo,
 * cria-se outra coluna. Opção em uso não pode ser removida sem limpar ou
 * substituir os valores afetados na mesma operação (feito no servidor).
 */
export function validateColumnUpdate(
  existing: CustomColumn,
  patch: Partial<CustomColumnInput>,
  siblings: readonly CustomColumn[],
  usedChoiceValues: readonly string[] = [],
): Validation<CustomColumnInput> {
  if (patch.type !== undefined && patch.type !== existing.type) {
    return fail(["O tipo da coluna não pode ser alterado depois de criada."]);
  }
  const merged: CustomColumnInput = {
    boardId: existing.boardId,
    name: patch.name ?? existing.name,
    type: existing.type,
    order: patch.order ?? existing.order,
    ...(existing.options !== undefined ? { options: existing.options } : {}),
    ...(patch.options !== undefined ? { options: patch.options } : {}),
  };
  const others = siblings.filter((column) => column.id !== existing.id);
  const result = validateColumnInput(merged, others);
  if (!result.ok) return result;
  if (existing.type === "choice" && patch.options !== undefined) {
    const next = new Set(result.value.options ?? []);
    const removedInUse = usedChoiceValues.filter((value) => !next.has(value));
    if (removedInUse.length > 0) {
      return fail([
        `Opção em uso não pode ser removida: ${[...new Set(removedInUse)].join(", ")}.`,
      ]);
    }
  }
  return result;
}

/** `null` significa limpar a célula: o registro do valor é apagado. */
export function validateValue(
  column: CustomColumn,
  value: CustomValue | null,
): Validation<CustomValue | null> {
  if (value === null) return { ok: true, value: null };
  if (value.kind !== column.type) {
    return fail([
      `Valor incompatível com coluna do tipo ${CUSTOM_COLUMN_TYPE_LABELS[column.type]}.`,
    ]);
  }
  switch (value.kind) {
    case "text": {
      const text = value.value.trim();
      if (text.length === 0) return { ok: true, value: null };
      if (text.length > TEXT_VALUE_MAX) {
        return fail([`Texto aceita no máximo ${TEXT_VALUE_MAX} caracteres.`]);
      }
      return { ok: true, value: { kind: "text", value: text } };
    }
    case "number":
      return Number.isFinite(value.value)
        ? { ok: true, value }
        : fail(["Número inválido."]);
    case "date":
      return isValidDateString(value.value)
        ? { ok: true, value }
        : fail(["Data inválida. Use uma data real."]);
    case "choice":
      return (column.options ?? []).includes(value.value)
        ? { ok: true, value }
        : fail([`"${value.value}" não é uma opção desta coluna.`]);
  }
}

/**
 * Converte o texto digitado na célula para valor tipado.
 * Vazio limpa. Número aceita vírgula decimal e ponto de milhar (1.234,56)
 * ou ponto decimal (1234.56).
 */
export function parseCellInput(
  column: CustomColumn,
  raw: string,
): Validation<CustomValue | null> {
  const text = raw.trim();
  if (text.length === 0) return { ok: true, value: null };
  switch (column.type) {
    case "text":
      return validateValue(column, { kind: "text", value: text });
    case "choice":
      return validateValue(column, { kind: "choice", value: text });
    case "date":
      return validateValue(column, { kind: "date", value: text });
    case "number": {
      const normalized = text.includes(",")
        ? text.replace(/\./g, "").replace(",", ".")
        : text;
      const parsed = Number(normalized);
      if (!Number.isFinite(parsed)) return fail([`"${raw}" não é um número.`]);
      return { ok: true, value: { kind: "number", value: parsed } };
    }
  }
}

export function formatCellValue(value: CustomValue | null): string {
  if (value === null) return "";
  switch (value.kind) {
    case "text":
    case "choice":
      return value.value;
    case "number":
      return value.value.toLocaleString("pt-BR", { maximumFractionDigits: 10 });
    case "date": {
      const [year, month, day] = value.value.split("-");
      return `${day}/${month}/${year}`;
    }
  }
}

export function toValueFields(value: CustomValue): CustomValueFields {
  switch (value.kind) {
    case "text":
      return { textValue: value.value };
    case "number":
      return { numberValue: value.value };
    case "date":
      return { dateValue: value.value };
    case "choice":
      return { choiceValue: value.value };
  }
}

/** Lê os campos gravados; exige exatamente um, do tipo da coluna. */
export function fromValueFields(
  column: CustomColumn,
  fields: CustomValueFields,
): Validation<CustomValue | null> {
  const present = (
    [
      ["text", fields.textValue],
      ["number", fields.numberValue],
      ["date", fields.dateValue],
      ["choice", fields.choiceValue],
    ] as const
  ).filter(([, field]) => field !== undefined);
  if (present.length === 0) return { ok: true, value: null };
  if (present.length > 1) {
    return fail(["Valor personalizado com mais de um campo preenchido."]);
  }
  const [kind, field] = present[0]!;
  const value = { kind, value: field } as CustomValue;
  return validateValue(column, value);
}
