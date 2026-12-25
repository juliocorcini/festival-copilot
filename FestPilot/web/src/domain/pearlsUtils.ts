/**
 * Pearls budget pure arithmetic (extracted from PearlsCalculator.tsx for testability).
 * Zero behavioral change — these are the exact same functions.
 */

export const QUICK_PRESETS = [40, 50, 60] as const;
export const DAY_OPTIONS = [1, 3, 4] as const;
export type DayOption = (typeof DAY_OPTIONS)[number];

export interface DayBudget {
  label: string;
  amount: number | null;
}

export function presetTotal(perDay: number, days: number): number {
  return perDay * days;
}

export function presetTable(): { perDay: number; totals: Record<DayOption, number> }[] {
  return QUICK_PRESETS.map((perDay) => ({
    perDay,
    totals: Object.fromEntries(DAY_OPTIONS.map((d) => [d, presetTotal(perDay, d)])) as Record<DayOption, number>,
  }));
}
