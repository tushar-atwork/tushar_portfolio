const FORMAT = new Intl.DateTimeFormat("en", { month: "short", year: "numeric", timeZone: "UTC" });

export function formatYearMonth(value: string): string {
  const d = new Date(`${value}-01T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? value : FORMAT.format(d);
}

export function formatRange(start: string, end: string | undefined, current: boolean): string {
  return `${formatYearMonth(start)} – ${current || !end ? "Present" : formatYearMonth(end)}`;
}
