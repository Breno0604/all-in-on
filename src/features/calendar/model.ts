// Modelo puro do calendário: datas locais, sem fuso, sem pular mês.
// Prazo é texto AAAA-MM-DD; nunca usar toISOString (UTC desloca o dia).

export interface DayCell {
  iso: string;
  day: number;
  inMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
}

export const MONTH_NAMES = [
  'janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho',
  'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro',
] as const;

export const WEEKDAY_NAMES = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'] as const;

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y ?? 1970, (m ?? 1) - 1, d ?? 1);
}

export function todayISO(now: Date = new Date()): string {
  return toISODate(now);
}

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso);
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

/** Soma meses sem pular: 31/jan + 1 mês = 28/fev, nunca 3/mar. */
export function addMonths(iso: string, months: number): string {
  const date = parseISODate(iso);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, lastDay));
  return toISODate(date);
}

/** Segunda-feira da semana da data. */
export function startOfWeek(iso: string): string {
  const date = parseISODate(iso);
  const offset = (date.getDay() + 6) % 7;
  return addDays(iso, -offset);
}

function cell(iso: string, month: number, today: string): DayCell {
  const date = parseISODate(iso);
  const weekday = date.getDay();
  return {
    iso,
    day: date.getDate(),
    inMonth: date.getMonth() === month,
    isToday: iso === today,
    isWeekend: weekday === 0 || weekday === 6,
  };
}

/** Grade do mês: semanas de segunda a domingo, 5 ou 6 fileiras reais. */
export function monthGrid(year: number, month: number, today: string = todayISO()): DayCell[][] {
  const first = toISODate(new Date(year, month, 1));
  const start = startOfWeek(first);
  const lastDay = new Date(year, month + 1, 0).getDate();
  const weeks = Math.ceil(((parseISODate(first).getDay() + 6) % 7 + lastDay) / 7);
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => cell(addDays(start, w * 7 + d), month, today)),
  );
}

/** Os 7 dias da semana, segunda a domingo. */
export function weekDays(iso: string, today: string = todayISO()): DayCell[] {
  const start = startOfWeek(iso);
  const month = parseISODate(iso).getMonth();
  return Array.from({ length: 7 }, (_, d) => cell(addDays(start, d), month, today));
}

export function monthTitle(year: number, month: number): string {
  const name = MONTH_NAMES[month] ?? '';
  return `${name[0]?.toUpperCase() ?? ''}${name.slice(1)} de ${year}`;
}

/** "29 de dez a 4 de jan" — atravessando mês sem mentir o mês inicial. */
export function weekTitle(iso: string): string {
  const start = parseISODate(startOfWeek(iso));
  const end = parseISODate(addDays(startOfWeek(iso), 6));
  const short = (d: Date) => `${d.getDate()} de ${MONTH_NAMES[d.getMonth()]?.slice(0, 3)}`;
  return start.getMonth() === end.getMonth()
    ? `${start.getDate()} a ${short(end)}`
    : `${short(start)} a ${short(end)}`;
}

export interface TimedItem {
  dueTime?: string;
}

/** Visão dia: ordena por horário, sem horário por último. */
export function sortByTime<T extends TimedItem>(items: readonly T[]): T[] {
  return [...items].sort((a, b) => (a.dueTime ?? '99:99').localeCompare(b.dueTime ?? '99:99'));
}
