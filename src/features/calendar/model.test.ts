import { describe, expect, it } from 'vitest';
import {
  addDays, addMonths, monthGrid, sortByTime, startOfWeek, weekDays, weekTitle,
} from './model';

describe('calendário', () => {
  it('não pula mês ao somar a partir do dia 31', () => {
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-01-30', 1)).toBe('2027-02-28');
    expect(addMonths('2026-12-31', 1)).toBe('2027-01-31');
    expect(addMonths('2027-03-31', -1)).toBe('2027-02-28');
  });

  it('grade de dezembro/2026 começa segunda 30/nov e tem 5 fileiras', () => {
    const grid = monthGrid(2026, 11, '2026-12-30');
    expect(grid).toHaveLength(5);
    expect(grid[0]?.[0]?.iso).toBe('2026-11-30');
    expect(grid[0]?.[0]?.inMonth).toBe(false);
    const today = grid.flat().find((c) => c.isToday);
    expect(today?.iso).toBe('2026-12-30');
  });

  it('fevereiro bissexto tem 29 dias na grade', () => {
    const days = monthGrid(2028, 1).flat().filter((c) => c.inMonth);
    expect(days).toHaveLength(29);
  });

  it('semana vai de segunda a domingo atravessando o ano', () => {
    expect(startOfWeek('2026-12-30')).toBe('2026-12-28');
    const week = weekDays('2026-12-30');
    expect(week[0]?.iso).toBe('2026-12-28');
    expect(week[6]?.iso).toBe('2027-01-03');
    expect(weekTitle('2026-12-30')).toBe('28 de dez a 3 de jan');
  });

  it('somar dias atravessa mês e ano em data local', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('visão dia ordena por horário, sem horário por último', () => {
    const items = [{ dueTime: '18:00' }, {}, { dueTime: '07:30' }];
    expect(sortByTime(items).map((i) => i.dueTime)).toEqual(['07:30', '18:00', undefined]);
  });
});
