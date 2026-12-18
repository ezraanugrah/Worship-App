import type { Schedule } from "./models";

/** The Lagu tab offers exactly four worship schedules: Minggu 1–4. */
export const WEEKS = [1, 2, 3, 4] as const;
/**
 * The stored schedule name. It stays "Week n" so existing workspaces, backups
 * and laptops that sync with this one keep finding the same four schedules.
 */
export const weekName = (n: number) => `Week ${n}`;
/** What the screen shows for week n. */
export const weekLabel = (n: number) => `Minggu ${n}`;

/**
 * 1–4 for "Week 1" … "Week 4" or "Minggu 1" … "Minggu 4" (also "week1",
 * "WEEK 2"), otherwise null.
 */
export function weekNumber(name: string): number | null {
  const match = /^(?:week|minggu)\s*([1-4])$/i.exec(name.trim());
  return match ? Number(match[1]) : null;
}

/** A schedule's name as shown: "Minggu n" for the four weeks. */
export function scheduleLabel(name: string) {
  const n = weekNumber(name);
  return n ? weekLabel(n) : name;
}

/**
 * The schedule for Week 1–4 (index 0–3), or undefined when that week has not
 * been used yet. With duplicates the oldest wins; other schedules are kept in
 * storage but not listed.
 */
export function weekSchedules(schedules: Schedule[]): (Schedule | undefined)[] {
  const ordered = [...schedules].sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  );
  return WEEKS.map((n) => ordered.find((s) => weekNumber(s.name) === n));
}
