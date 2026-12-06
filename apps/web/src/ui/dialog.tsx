import { X } from "lucide-react";
import { type ReactNode, useEffect, useId, useRef } from "react";
import { IconButton } from "./button.tsx";

/**
 * 짧은 내용을 띄우는 모달. 모바일은 아래에서 올라오는 시트, md 이상은 가운데 카드(최대 384px).
 * 네이티브 <dialog>(showModal): 포커스 가두기·Esc 닫기는 브라우저가 한다. 배경을 누르면 닫는다.
 */
export function Dialog({
  open,
  onClose,
  label,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** 스크린리더용 이름 (보이는 제목이 없을 때) */
  label: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: 배경 클릭 닫기의 키보드 대응은 <dialog>의 Esc(onCancel)
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // 안에 열린 다른 dialog(예: 날짜 달력)의 close·cancel은 React에서 위로 전해지므로 자기 것만 받는다
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="sheet dialog-center m-0 mt-auto w-full max-w-none rounded-t-xl bg-bg p-0 text-ink shadow-overlay backdrop:bg-ink/40 md:m-auto md:w-96 md:rounded-xl"
    >
      {open && (
        <div className="relative px-5 pt-5 pb-[max(env(safe-area-inset-bottom),1.25rem)]">
          <span id={titleId} className="sr-only">
            {label}
          </span>
          <IconButton
            label="닫기"
            icon={X}
            size="sm"
            onClick={onClose}
            className="absolute top-3 right-3"
          />
          {children}
        </div>
      )}
    </dialog>
  );
}
