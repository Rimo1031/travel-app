import { ChevronDown } from "lucide-react";
import {
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
  useId,
} from "react";
import { cn } from "./cn.ts";

const control =
  "w-full rounded-md border border-line-control bg-bg px-3.5 text-body text-ink " +
  "transition-[border-color,box-shadow] duration-150 " +
  "hover:border-ink-3 " +
  "focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary-soft-hover " +
  "disabled:cursor-not-allowed disabled:border-line disabled:bg-subtle disabled:text-ink-disabled " +
  "aria-invalid:border-danger aria-invalid:focus:ring-danger-soft";

type FieldShellProps = {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  optional?: boolean;
  children: ReactNode;
};

function FieldShell({ id, label, hint, error, optional, children }: FieldShellProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-label font-medium text-ink-2">
        {label}
        {optional && <span className="ml-1 font-normal text-ink-3">(선택)</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-msg`} className="text-caption text-danger-ink">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-msg`} className="text-caption text-ink-3">
            {hint}
          </p>
        )
      )}
    </div>
  );
}

type Common = { label: string; hint?: string; error?: string; optional?: boolean };

export function TextField({
  label,
  hint,
  error,
  optional,
  className,
  id: idProp,
  ...rest
}: Common & InputHTMLAttributes<HTMLInputElement>) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional}>
      <input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        className={cn(control, "h-12", className)}
        {...rest}
      />
    </FieldShell>
  );
}

export function TextArea({
  label,
  hint,
  error,
  optional,
  className,
  id: idProp,
  rows = 3,
  ...rest
}: Common & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional}>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={error || hint ? `${id}-msg` : undefined}
        className={cn(control, "resize-y py-3", className)}
        {...rest}
      />
    </FieldShell>
  );
}

export function Select({
  label,
  hint,
  error,
  optional,
  className,
  id: idProp,
  children,
  ...rest
}: Common & SelectHTMLAttributes<HTMLSelectElement>) {
  const autoId = useId();
  const id = idProp ?? autoId;
  return (
    <FieldShell id={id} label={label} hint={hint} error={error} optional={optional}>
      <div className="relative">
        <select
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={error || hint ? `${id}-msg` : undefined}
          className={cn(control, "h-12 appearance-none pr-10", className)}
          {...rest}
        >
          {children}
        </select>
        <ChevronDown
          size={18}
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-ink-3"
        />
      </div>
    </FieldShell>
  );
}
