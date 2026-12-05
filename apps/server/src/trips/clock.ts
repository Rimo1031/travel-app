/** 여행지 시간대 기준의 날짜·시각 계산. 외부 라이브러리 없이 Intl만 쓴다. */

const HOME_TZ = "Asia/Seoul";

export type LocalNow = { date: string; hour: number; time: string };

export function localNow(timeZone: string, now: Date): LocalNow {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    hour: Number(parts.hour),
    time: `${parts.hour}:${parts.minute}`,
  };
}

/** 시간대의 UTC 오프셋(분). 예: Asia/Seoul → 540 */
function offsetMinutes(timeZone: string, now: Date): number {
  const name =
    new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" })
      .formatToParts(now)
      .find((p) => p.type === "timeZoneName")?.value ?? "GMT";
  const m = /GMT([+-])(\d{2}):(\d{2})/.exec(name);
  if (!m) return 0;
  const sign = m[1] === "-" ? -1 : 1;
  return sign * (Number(m[2]) * 60 + Number(m[3]));
}

/** 현지 시각 - 한국 시각 (분) */
export function diffFromHome(timeZone: string, now: Date): number {
  return offsetMinutes(timeZone, now) - offsetMinutes(HOME_TZ, now);
}

/** "YYYY-MM-DD" 사이의 날짜 수 (b - a) */
export function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

export function addDays(date: string, days: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
