import type { ChangeEvent } from "react";

/*
 * 금액 입력칸: 입력하는 대로 세 자리마다 쉼표를 넣는다 ("1234567" → "1,234,567").
 * 읽을 때는 쉼표를 지우고 읽는다 (toMinor 등).
 */

/** 숫자 글자를 세 자리 쉼표 형식으로. 소수는 fracDigits 자리까지 */
export function groupDigits(text: string, fracDigits: number): string {
  const clean = text.replace(/[^\d.]/g, "");
  const dot = clean.indexOf(".");
  const intRaw = dot === -1 ? clean : clean.slice(0, dot);
  const int = intRaw.replace(/^0+(?=\d)/, "");
  const grouped = int.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  // 소수 없는 통화면 소수점 뒤는 버린다 ("12.5" → "12")
  if (dot === -1 || fracDigits === 0) return grouped;
  const frac = clean
    .slice(dot + 1)
    .replace(/\./g, "")
    .slice(0, fracDigits);
  return `${grouped || "0"}.${frac}`;
}

/** 원래 숫자 하나 → 쉼표 넣은 글자 ("12345.6" → "12,345.6") */
export function groupedText(value: string | number, fracDigits: number): string {
  return groupDigits(String(value), fracDigits);
}

/**
 * 금액 입력칸 onChange: 쉼표를 넣고, 커서는 입력하던 숫자 뒤에 그대로 둔다.
 * 쉼표 바로 뒤에서 지우기를 누르면 쉼표 대신 그 앞 숫자를 지운다.
 */
export function groupedChange(
  e: ChangeEvent<HTMLInputElement>,
  prev: string,
  fracDigits: number,
  set: (text: string) => void,
) {
  const input = e.currentTarget;
  let raw = input.value;
  let caret = input.selectionStart ?? raw.length;
  const native = e.nativeEvent as InputEvent;
  // 쉼표만 지워졌으면 (글자 수 그대로) 그 앞 숫자를 지운다
  if (
    native.inputType === "deleteContentBackward" &&
    raw.replace(/,/g, "") === prev.replace(/,/g, "") &&
    caret > 0
  ) {
    raw = raw.slice(0, caret - 1) + raw.slice(caret);
    caret -= 1;
  }
  // 커서 앞의 숫자·소수점 수를 세어 두었다가 서식 뒤에 같은 자리로 돌린다
  const before = raw.slice(0, caret).replace(/[^\d.]/g, "").length;
  const next = groupDigits(raw, fracDigits);
  set(next);
  let pos = 0;
  for (let seen = 0; pos < next.length && seen < before; pos++) {
    if (/[\d.]/.test(next[pos] ?? "")) seen++;
  }
  requestAnimationFrame(() => {
    if (document.activeElement === input) input.setSelectionRange(pos, pos);
  });
}
