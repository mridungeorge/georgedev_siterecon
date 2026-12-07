// Dates shown to visitors, in Australian style ("10 Oct 2026"). The time zone is fixed so the server
// and the browser render the same text, whatever zone either runs in.

const TIME_ZONE = "Australia/Sydney";

const DATE = new Intl.DateTimeFormat("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: TIME_ZONE });
const DATE_TIME = new Intl.DateTimeFormat("en-AU", {
  day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: TIME_ZONE,
});

const parse = (value: string | Date): Date | null => {
  const d = value instanceof Date ? value : new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
};

/** "10 Oct 2026". An unreadable date is returned as given, so a bad value never breaks the page. */
export function formatDate(value: string | Date): string {
  const d = parse(value);
  return d ? DATE.format(d) : String(value);
}

/** "10 Oct 2026, 9:05 am". */
export function formatDateTime(value: string | Date): string {
  const d = parse(value);
  return d ? DATE_TIME.format(d) : String(value);
}
