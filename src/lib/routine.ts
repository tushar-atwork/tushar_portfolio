/**
 * What the character is doing "right now", worked out from the clock. Pure data
 * and functions, so the server, the browser and the admin form can all use it.
 */
export type Activity = "gym" | "typing" | "idle";

export type RoutineConfig = { timezone: string; gymStartHour: number; gymEndHour: number };

export const DEFAULT_ROUTINE: RoutineConfig = { timezone: "Asia/Kolkata", gymStartHour: 19, gymEndHour: 20 };

/** Outside the gym: at the desk during these hours, away from it otherwise. */
const DESK_FROM = 9, DESK_TO = 23;

export function isTimeZone(timezone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: timezone });
    return true;
  } catch {
    return false;
  }
}

/** Minutes since midnight in `timezone`; without one, in the visitor's own local time. */
export function minutesOfDay(date: Date, timezone?: string): number {
  if (!timezone) return date.getHours() * 60 + date.getMinutes();
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: timezone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const read = (type: "hour" | "minute") => Number(parts.find((p) => p.type === type)?.value ?? 0);
  return read("hour") * 60 + read("minute");
}

/** "HH:MM" to minutes, or null. Used by the admin "Preview time" link. */
export function parseTime(value: string | null): number | null {
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(value ?? "");
  return match ? Number(match[1]) * 60 + Number(match[2]) : null;
}

export function formatHour(hour: number): string {
  const h = hour % 24;
  return `${h % 12 || 12} ${h < 12 ? "AM" : "PM"}`;
}

export function currentActivity(minutes: number, config: RoutineConfig): { activity: Activity; caption: string } {
  const hour = minutes / 60;
  const { gymStartHour: start, gymEndHour: end } = config;
  const inGym = start < end ? hour >= start && hour < end : start > end && (hour >= start || hour < end);
  if (inGym) return { activity: "gym", caption: `at the gym (back at ${formatHour(end)})` };
  if (hour >= DESK_FROM && hour < DESK_TO) return { activity: "typing", caption: "at the desk" };
  return { activity: "idle", caption: "away from the desk" };
}
