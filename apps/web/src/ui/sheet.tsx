import { X } from "lucide-react";
import { type ReactNode, useEffect, useRef } from "react";
import { IconButton } from "./button.tsx";
import { cn } from "./cn.ts";

/**
 * 화면 위에 뜨는 편집 패널. 모바일은 아래에서 올라오는 시트, md 이상은 오른쪽 패널.
 * 네이티브 <dialog>(showModal)라 포커스 가두기·Esc 닫기·배경 비활성은 브라우저가 한다.
 * 바깥(배경)을 누르면 닫는다.
 */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);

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
      aria-labelledby="sheet-title"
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
      className="sheet m-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-xl bg-bg p-0 text-ink shadow-overlay backdrop:bg-ink/40 md:mt-0 md:mr-0 md:ml-auto md:h-dvh md:max-h-none md:w-[440px] md:rounded-none md:rounded-l-xl"
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col md:h-dvh md:max-h-none">
          <header className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <h2 id="sheet-title" className="text-subtitle font-semibold">
              {title}
            </h2>
            <IconButton label="닫기" icon={X} onClick={onClose} />
          </header>
          <div
            className={cn(
              "flex-1 overflow-y-auto px-5 pt-5",
              // 아래 버튼 줄이 없으면 본문이 홈 인디케이터를 비킨다
              footer ? "pb-5" : "pb-[max(env(safe-area-inset-bottom),1.25rem)]",
            )}
          >
            {children}
          </div>
          {footer && (
            <footer className="border-t border-line px-5 pt-3 pb-[max(env(safe-area-inset-bottom),0.75rem)]">
              {footer}
            </footer>
          )}
        </div>
      )}
    </dialog>
  );
}
