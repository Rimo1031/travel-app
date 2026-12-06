import { LoaderCircle } from "lucide-react";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn.ts";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex shrink-0 select-none items-center justify-center gap-1.5 whitespace-nowrap font-semibold " +
  "transition-[background-color,color,box-shadow,transform] duration-150 ease-out-expo " +
  "motion-safe:active:scale-[0.98] disabled:pointer-events-none aria-busy:pointer-events-none";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-primary text-white hover:bg-primary-hover active:bg-primary-active " +
    "disabled:bg-muted disabled:text-ink-disabled",
  secondary:
    "bg-primary-soft text-primary-ink hover:bg-primary-soft-hover " +
    "disabled:bg-subtle disabled:text-ink-disabled",
  ghost:
    "bg-transparent text-ink-2 hover:bg-subtle hover:text-ink active:bg-muted disabled:text-ink-disabled",
  danger: "bg-danger text-white hover:bg-danger-hover disabled:bg-muted disabled:text-ink-disabled",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-8 rounded-sm px-3 text-label",
  md: "h-10 rounded-md px-4 text-label",
  lg: "h-12 rounded-md px-5 text-body",
};

const iconSizes: Record<ButtonSize, number> = { sm: 16, md: 18, lg: 20 };

/** 버튼 모양 클래스 (링크를 버튼처럼 보일 때) */
export function buttonClass({
  variant = "primary",
  size = "md",
  block = false,
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  block?: boolean;
} = {}): string {
  return cn(base, variants[variant], sizes[size], block && "w-full");
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** 앞에 붙는 lucide 아이콘 컴포넌트 */
  icon?: (props: { size?: number; "aria-hidden"?: boolean }) => ReactNode;
  loading?: boolean;
  block?: boolean;
};

export function Button({
  variant = "primary",
  size = "md",
  icon: Icon,
  loading = false,
  block = false,
  type = "button",
  className,
  children,
  ...rest
}: ButtonProps) {
  const iconSize = iconSizes[size];
  return (
    <button
      type={type}
      aria-busy={loading || undefined}
      className={cn(buttonClass({ variant, size, block }), className)}
      {...rest}
    >
      {loading ? (
        <LoaderCircle size={iconSize} className="animate-spin" aria-hidden />
      ) : (
        Icon && <Icon size={iconSize} aria-hidden />
      )}
      {children}
    </button>
  );
}

type IconButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  /** 스크린리더용 이름. 아이콘만 있는 버튼이므로 필수. */
  label: string;
  icon: (props: { size?: number; "aria-hidden"?: boolean }) => ReactNode;
  size?: ButtonSize;
  variant?: Extract<ButtonVariant, "ghost" | "secondary" | "primary">;
};

const iconButtonSizes: Record<ButtonSize, string> = {
  sm: "size-8 rounded-sm",
  md: "size-10 rounded-md",
  lg: "size-12 rounded-md",
};

export function IconButton({
  label,
  icon: Icon,
  size = "md",
  variant = "ghost",
  type = "button",
  className,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cn(base, variants[variant], iconButtonSizes[size], className)}
      {...rest}
    >
      <Icon size={iconSizes[size]} aria-hidden />
    </button>
  );
}
