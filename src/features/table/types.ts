// Tipos das colunas personalizadas da tabela (contrato da feature).

export type CustomColumnType = "text" | "number" | "date" | "choice";

export const CUSTOM_COLUMN_TYPES: readonly CustomColumnType[] = [
  "text",
  "number",
  "date",
  "choice",
];

export const CUSTOM_COLUMN_TYPE_LABELS: Record<CustomColumnType, string> = {
  text: "Texto",
  number: "Número",
  date: "Data",
  choice: "Escolha",
};

export const COLUMN_NAME_MAX = 40;
export const TEXT_VALUE_MAX = 500;
export const CHOICE_OPTIONS_MIN = 1;
export const CHOICE_OPTIONS_MAX = 30;

export interface CustomColumn {
  id: string;
  boardId: string;
  name: string;
  type: CustomColumnType;
  options?: string[];
  order: number;
}

export interface CustomColumnInput {
  boardId: string;
  name: string;
  type: CustomColumnType;
  options?: string[];
  order: number;
}

export type CustomValue =
  | { kind: "text"; value: string }
  | { kind: "number"; value: number }
  | { kind: "date"; value: string }
  | { kind: "choice"; value: string };

/** Forma gravada no Convex: exatamente um campo preenchido. */
export interface CustomValueFields {
  textValue?: string;
  numberValue?: number;
  dateValue?: string;
  choiceValue?: string;
}

export type Validation<T> =
  { ok: true; value: T } | { ok: false; errors: string[] };
