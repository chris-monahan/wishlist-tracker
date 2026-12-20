// The Christmas decorations: a few drawn touches on a list, put up for
// December and taken down again before the month is out.

const DAY_IN_BRITAIN = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/London", month: "numeric", day: "numeric" });

/** The day the decorations come down. They are up from the first of December until the day before. */
const TAKEN_DOWN_ON = 28;

/** Whether the decorations are up. Days begin and end as they do in Britain, where the lists are read. */
export function decorationsAreUp(at: Date = new Date()): boolean {
  const parts = DAY_IN_BRITAIN.formatToParts(at);
  const number = (type: "month" | "day") => Number(parts.find((p) => p.type === type)?.value);
  return number("month") === 12 && number("day") < TAKEN_DOWN_ON;
}
