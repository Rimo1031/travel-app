import { z } from "zod";

/*
 * 통화와 금액. 금액은 통화의 최소 단위 정수로 다룬다 (¥1,200 → 1200, $12.50 → 1250).
 * 소수 자릿수는 서버·브라우저의 Intl 차이를 피하려고 이 표로 고정한다.
 */

export const currencies = [
  { code: "KRW", symbol: "₩", name: "원", digits: 0 },
  { code: "JPY", symbol: "¥", name: "엔", digits: 0 },
  { code: "USD", symbol: "$", name: "미국 달러", digits: 2 },
  { code: "EUR", symbol: "€", name: "유로", digits: 2 },
  { code: "CNY", symbol: "¥", name: "위안", digits: 2 },
  { code: "HKD", symbol: "HK$", name: "홍콩 달러", digits: 2 },
  { code: "MOP", symbol: "MOP$", name: "마카오 파타카", digits: 2 },
  { code: "TWD", symbol: "NT$", name: "대만 달러", digits: 0 },
  { code: "THB", symbol: "฿", name: "바트", digits: 2 },
  { code: "VND", symbol: "₫", name: "동", digits: 0 },
  { code: "PHP", symbol: "₱", name: "페소", digits: 2 },
  { code: "SGD", symbol: "S$", name: "싱가포르 달러", digits: 2 },
  { code: "MYR", symbol: "RM", name: "링깃", digits: 2 },
  { code: "IDR", symbol: "Rp", name: "루피아", digits: 0 },
  { code: "LAK", symbol: "₭", name: "킵", digits: 0 },
  { code: "KHR", symbol: "៛", name: "리엘", digits: 0 },
  { code: "MNT", symbol: "₮", name: "투그릭", digits: 0 },
  { code: "INR", symbol: "₹", name: "루피", digits: 2 },
  { code: "AUD", symbol: "A$", name: "호주 달러", digits: 2 },
  { code: "NZD", symbol: "NZ$", name: "뉴질랜드 달러", digits: 2 },
  { code: "CAD", symbol: "C$", name: "캐나다 달러", digits: 2 },
  { code: "GBP", symbol: "£", name: "파운드", digits: 2 },
  { code: "CHF", symbol: "CHF", name: "스위스 프랑", digits: 2 },
  { code: "CZK", symbol: "Kč", name: "코루나", digits: 2 },
  { code: "TRY", symbol: "₺", name: "리라", digits: 2 },
  { code: "AED", symbol: "AED", name: "디르함", digits: 2 },
] as const;

export type CurrencyCode = (typeof currencies)[number]["code"];
const codes = currencies.map((c) => c.code) as [CurrencyCode, ...CurrencyCode[]];
export const currencySchema = z.enum(codes);

export function currencyInfo(code: CurrencyCode) {
  return currencies.find((c) => c.code === code) ?? currencies[0];
}

/** 최소 단위 정수 금액의 최댓값 (DB INTEGER 안쪽) */
export const MAX_MINOR = 2_000_000_000;

/** "1,200.5" → 최소 단위 정수 (자릿수보다 긴 소수·0 이하·너무 큰 값은 null) */
export function toMinor(text: string, code: CurrencyCode): number | null {
  const digits = currencyInfo(code).digits;
  const clean = text.replace(/[,\s]/g, "");
  const m = clean.match(/^(\d+)(?:\.(\d*))?$/);
  if (!m) return null;
  const frac = m[2] ?? "";
  if (frac.length > digits) return null;
  const minor = Number(m[1]) * 10 ** digits + Number(frac.padEnd(digits, "0") || 0);
  return minor > 0 && minor <= MAX_MINOR ? minor : null;
}

/** 최소 단위 정수 → 입력칸 글자 ("1200.5") */
export function minorToText(amount: number, code: CurrencyCode): string {
  const digits = currencyInfo(code).digits;
  if (digits === 0) return String(amount);
  return (amount / 10 ** digits).toFixed(digits).replace(/\.?0+$/, "");
}

/** 원화 금액 (원) = 금액 × 환율, 반올림 */
export function krwOf(amount: number, code: CurrencyCode, fxRate: number): number {
  return Math.round((amount / 10 ** currencyInfo(code).digits) * fxRate);
}

/** 화면 표시: 원화는 "12,000원", 외화는 "¥1,200" "$12.50" */
export function formatMoney(amount: number, code: CurrencyCode): string {
  const info = currencyInfo(code);
  const n = (amount / 10 ** info.digits).toLocaleString("ko-KR", {
    minimumFractionDigits: info.digits,
    maximumFractionDigits: info.digits,
  });
  return code === "KRW" ? `${n}원` : `${info.symbol}${n}`;
}

/** 환율 표시: "1엔 = 9.12원" */
export function formatRate(code: CurrencyCode, rate: number): string {
  const info = currencyInfo(code);
  const r = rate.toLocaleString("ko-KR", { maximumFractionDigits: rate < 1 ? 4 : 2 });
  return `1${info.name} = ${r}원`;
}

const zoneCurrency: Record<string, CurrencyCode> = {
  "Asia/Seoul": "KRW",
  "Asia/Tokyo": "JPY",
  "Asia/Shanghai": "CNY",
  "Asia/Hong_Kong": "HKD",
  "Asia/Macau": "MOP",
  "Asia/Taipei": "TWD",
  "Asia/Bangkok": "THB",
  "Asia/Ho_Chi_Minh": "VND",
  "Asia/Saigon": "VND",
  "Asia/Manila": "PHP",
  "Asia/Singapore": "SGD",
  "Asia/Kuala_Lumpur": "MYR",
  "Asia/Jakarta": "IDR",
  "Asia/Makassar": "IDR",
  "Asia/Vientiane": "LAK",
  "Asia/Phnom_Penh": "KHR",
  "Asia/Ulaanbaatar": "MNT",
  "Asia/Kolkata": "INR",
  "Asia/Dubai": "AED",
  "Pacific/Guam": "USD",
  "Pacific/Saipan": "USD",
  "Pacific/Honolulu": "USD",
  "America/New_York": "USD",
  "America/Chicago": "USD",
  "America/Denver": "USD",
  "America/Los_Angeles": "USD",
  "America/Vancouver": "CAD",
  "America/Toronto": "CAD",
  "Australia/Sydney": "AUD",
  "Australia/Melbourne": "AUD",
  "Australia/Brisbane": "AUD",
  "Pacific/Auckland": "NZD",
  "Europe/London": "GBP",
  "Europe/Zurich": "CHF",
  "Europe/Prague": "CZK",
  "Europe/Istanbul": "TRY",
};

/** 시간대로 현지 통화 추정 (모르면 유럽 시간대는 EUR, 그 밖은 KRW) */
export function guessCurrency(timeZone: string): CurrencyCode {
  return zoneCurrency[timeZone] ?? (timeZone.startsWith("Europe/") ? "EUR" : "KRW");
}
