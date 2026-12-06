import {
  MAX_PACKING_QUANTITY,
  type PackingCategory,
  packingCategoryLabels,
  packingCategorySchema,
} from "@travel/shared";
import {
  Lightbulb,
  ListTodo,
  type LucideIcon,
  Minus,
  Package,
  Plug,
  Plus,
  Shirt,
  ShowerHead,
  Star,
} from "lucide-react";
import { IconButton } from "./button.tsx";

/* 준비물 화면들이 함께 쓰는 분류 아이콘·수량 입력 (docs/packing.md) */

const icons: Record<PackingCategory, LucideIcon> = {
  todo: ListTodo,
  essentials: Star,
  clothing: Shirt,
  toiletries: ShowerHead,
  electronics: Plug,
  extras: Lightbulb,
};

/** 화면에 보이는 분류 순서. null(기타)은 맨 끝 */
export const packingCategories: Array<{
  value: PackingCategory | null;
  label: string;
  Icon: LucideIcon;
}> = [
  ...packingCategorySchema.options.map((c) => ({
    value: c,
    label: packingCategoryLabels[c],
    Icon: icons[c],
  })),
  { value: null, label: "기타", Icon: Package },
];

export function packingCategoryOf(value: PackingCategory | null) {
  return (
    packingCategories.find((c) => c.value === value) ?? {
      value: null,
      label: "기타",
      Icon: Package,
    }
  );
}

/** SelectMenu는 문자열 값만 받으므로 기타(null)를 "none"으로 */
export type PackingCategoryValue = PackingCategory | "none";
export const packingCategorySelectOptions = packingCategories.map((c) => ({
  value: (c.value ?? "none") as PackingCategoryValue,
  label: c.label,
  icon: c.Icon,
}));
export const fromCategoryValue = (v: PackingCategoryValue): PackingCategory | null =>
  v === "none" ? null : v;

/** 수량 표시: 1이면 아무것도 보이지 않는다 */
export function QuantityMark({ quantity }: { quantity: number }) {
  if (quantity <= 1) return null;
  return (
    <span className="tabular shrink-0 text-label font-semibold text-ink-2">
      <span aria-hidden>×{quantity}</span>
      <span className="sr-only">{quantity}개</span>
    </span>
  );
}

/** 수량 −/+ (1–99) */
export function QuantityStepper({
  value,
  onChange,
  label = "수량",
  size = "md",
  name,
}: {
  value: number;
  onChange: (v: number) => void;
  label?: string;
  size?: "sm" | "md";
  /** 화면 읽기용: 무엇의 수량인지 (예: "양말") */
  name?: string;
}) {
  const what = name ? `${name} ` : "";
  return (
    <fieldset
      className="m-0 flex min-w-0 items-center gap-1 border-0 p-0"
      aria-label={`${what}${label}`}
    >
      <IconButton
        label={`${what}하나 빼기`}
        icon={Minus}
        size={size}
        variant="secondary"
        disabled={value <= 1}
        onClick={() => onChange(Math.max(1, value - 1))}
      />
      <output
        aria-live="polite"
        className={
          size === "sm"
            ? "tabular w-7 text-center text-label font-semibold text-ink"
            : "tabular w-10 text-center text-body font-semibold text-ink"
        }
      >
        {value}
      </output>
      <IconButton
        label={`${what}하나 더`}
        icon={Plus}
        size={size}
        variant="secondary"
        disabled={value >= MAX_PACKING_QUANTITY}
        onClick={() => onChange(Math.min(MAX_PACKING_QUANTITY, value + 1))}
      />
    </fieldset>
  );
}
