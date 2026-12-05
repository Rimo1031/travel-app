import { ArrowUp, Minus, Pencil, Plus, Sparkles } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Button, IconButton } from "./button.tsx";
import { cn } from "./cn.ts";

export function MessageBubble({
  from,
  children,
  time,
}: {
  from: "me" | "assistant";
  children: ReactNode;
  time?: string;
}) {
  const mine = from === "me";
  return (
    <div className={cn("flex gap-2.5", mine ? "justify-end" : "justify-start")}>
      {!mine && (
        <span
          aria-hidden
          className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-ai-soft text-ai"
        >
          <Sparkles size={16} />
        </span>
      )}
      <div className={cn("flex max-w-[80%] flex-col gap-1", mine ? "items-end" : "items-start")}>
        <span className="sr-only">{mine ? "나" : "AI 비서"}</span>
        <div
          className={cn(
            "rounded-xl px-4 py-2.5 text-body",
            mine
              ? "rounded-br-sm bg-primary-soft text-ink"
              : "rounded-bl-sm border border-line bg-bg text-ink",
          )}
        >
          {children}
        </div>
        {time && <span className="tabular px-1 text-caption text-ink-3">{time}</span>}
      </div>
    </div>
  );
}

export type ChangeEntry = { kind: "added" | "changed" | "removed"; text: string; detail?: string };

const changeKinds = {
  added: { Icon: Plus, label: "추가", className: "bg-primary-soft text-primary-ink" },
  changed: { Icon: Pencil, label: "변경", className: "bg-ai-soft text-ai" },
  removed: { Icon: Minus, label: "삭제", className: "bg-danger-soft text-danger-ink" },
} as const;

/** AI 비서가 일정에 적용한 변경 내역. 무엇이 바뀌었는지와 되돌리기를 함께 보여 준다. */
export function ChangeSummary({
  title,
  entries,
  onUndo,
  onView,
}: {
  title: string;
  entries: ChangeEntry[];
  onUndo?: () => void;
  onView?: () => void;
}) {
  return (
    <section
      aria-label={title}
      className="ml-10.5 rounded-lg border border-line bg-bg p-4 shadow-raised"
    >
      <p className="text-label font-semibold text-ink">{title}</p>
      <ul className="mt-3 flex flex-col gap-2.5">
        {entries.map((e) => {
          const k = changeKinds[e.kind];
          return (
            <li key={`${e.kind}-${e.text}`} className="flex items-start gap-2.5">
              <span
                className={cn(
                  "mt-px flex size-5 shrink-0 items-center justify-center rounded-full",
                  k.className,
                )}
              >
                <k.Icon size={12} aria-hidden strokeWidth={2.5} />
                <span className="sr-only">{k.label}</span>
              </span>
              <span className="min-w-0 text-label">
                <span className={cn("text-ink", e.kind === "removed" && "text-ink-3 line-through")}>
                  {e.text}
                </span>
                {e.detail && <span className="tabular block text-ink-3">{e.detail}</span>}
              </span>
            </li>
          );
        })}
      </ul>
      {(onUndo || onView) && (
        <div className="mt-4 flex gap-2">
          {onView && (
            <Button size="sm" variant="secondary" onClick={onView}>
              일정에서 보기
            </Button>
          )}
          {onUndo && (
            <Button size="sm" variant="ghost" onClick={onUndo}>
              되돌리기
            </Button>
          )}
        </div>
      )}
    </section>
  );
}

export function ChatComposer({
  onSend,
  disabled,
}: {
  onSend: (text: string) => void;
  disabled?: boolean;
}) {
  const [text, setText] = useState("");
  const empty = text.trim().length === 0;

  function submit(e: FormEvent) {
    e.preventDefault();
    if (empty) return;
    onSend(text.trim());
    setText("");
  }

  return (
    <form
      onSubmit={submit}
      className="flex items-end gap-2 rounded-xl border border-line-control bg-bg p-1.5 pl-4 hover:border-ink-3 transition-[border-color,box-shadow] duration-150 focus-within:border-primary focus-within:ring-3 focus-within:ring-primary-soft-hover"
    >
      <label htmlFor="chat-composer" className="sr-only">
        AI 비서에게 보낼 메시지
      </label>
      <textarea
        id="chat-composer"
        rows={1}
        value={text}
        disabled={disabled}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
        }}
        placeholder="예: 둘째 날 저녁을 7시로 미뤄 줘"
        className="field-sizing-content max-h-32 min-h-10 flex-1 resize-none bg-transparent py-2 text-body text-ink focus:outline-none"
      />
      <IconButton
        label="보내기"
        icon={ArrowUp}
        variant="primary"
        disabled={empty || disabled}
        type="submit"
      />
    </form>
  );
}
