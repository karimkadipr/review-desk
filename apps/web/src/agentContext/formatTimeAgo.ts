const RELATIVE_TIME_FORMAT = new Intl.RelativeTimeFormat(undefined, {
  numeric: "auto",
});

const TIME_UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ["day", 86_400_000],
  ["hour", 3_600_000],
  ["minute", 60_000],
];

export function formatTimeAgo(timestamp: string, now = Date.now()) {
  const elapsedMilliseconds = new Date(timestamp).getTime() - now;
  for (const [timeUnit, unitMilliseconds] of TIME_UNITS) {
    if (Math.abs(elapsedMilliseconds) >= unitMilliseconds) {
      return RELATIVE_TIME_FORMAT.format(
        Math.round(elapsedMilliseconds / unitMilliseconds),
        timeUnit,
      );
    }
  }
  return "just now";
}
