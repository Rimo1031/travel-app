import type { LucideIcon } from "lucide-react";
import { cn } from "./cn.ts";

/** 라디오 칩 (일정 편집의 분류 칩과 같은 모양) */
export function ChoiceChip({
  name,
  checked,
  onChange,
  label,
  icon: Icon,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  icon?: LucideIcon;
}) {
  return (
    <label
      className={cn(
        "flex h-10 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-label font-semibold transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary",
        checked
          ? "border-primary bg-primary-soft text-primary-ink"
          : "border-line-control text-ink-2 hover:border-ink-3 hover:text-ink",
      )}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} />
      {Icon && <Icon size={16} aria-hidden />}
      {label}
    </label>
  );
}
