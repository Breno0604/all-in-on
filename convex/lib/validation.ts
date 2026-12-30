export const BOARD_COLORS = [
  "#0073ea",
  "#784bd1",
  "#00c2c2",
  "#ff642e",
  "#e2445c",
  "#ffcb00",
  "#a25ddc",
  "#00d2d2",
] as const;

export function cleanName(value: string, max: number, label: string): string {
  const name = value.trim();
  if (name.length < 1 || name.length > max)
    throw new Error(`${label} deve ter entre 1 e ${max} caracteres`);
  return name;
}

export function cleanColor(value: string): string {
  if (!(BOARD_COLORS as readonly string[]).includes(value))
    throw new Error("Cor fora da paleta aprovada");
  return value;
}

export function assertFiniteOrder(order: number) {
  if (!Number.isFinite(order)) throw new Error("Ordem inválida");
}

export function assertDate(value: string, label = "Data") {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) throw new Error(`${label} deve estar no formato AAAA-MM-DD`);
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== mo - 1 ||
    date.getUTCDate() !== d
  )
    throw new Error(`${label} não é uma data real`);
}

export function assertTime(value: string) {
  const m = /^(\d{2}):(\d{2})$/.exec(value);
  if (!m || Number(m[1]) > 23 || Number(m[2]) > 59)
    throw new Error("Horário deve estar entre 00:00 e 23:59");
}

export function cleanOptions(
  type: string,
  options: string[] | undefined,
): string[] | undefined {
  if (type !== "choice") {
    if (options !== undefined)
      throw new Error("Opções só existem em coluna de escolha");
    return undefined;
  }
  if (!options || options.length < 1 || options.length > 30)
    throw new Error("Coluna de escolha precisa de 1 a 30 opções");
  const cleaned = options.map((o) => o.trim());
  if (cleaned.some((o) => o.length < 1 || o.length > 60))
    throw new Error("Cada opção deve ter entre 1 e 60 caracteres");
  const seen = new Set(cleaned.map((o) => o.toLowerCase()));
  if (seen.size !== cleaned.length)
    throw new Error("Opções não podem repetir");
  return cleaned;
}
