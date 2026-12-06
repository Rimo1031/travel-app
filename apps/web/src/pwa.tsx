import { useRegisterSW } from "virtual:pwa-register/react";
import { RefreshCw, WifiOff } from "lucide-react";
import { useSyncExternalStore } from "react";
import { Button } from "./ui/button.tsx";

function subscribeOnline(onChange: () => void) {
  window.addEventListener("online", onChange);
  window.addEventListener("offline", onChange);
  return () => {
    window.removeEventListener("online", onChange);
    window.removeEventListener("offline", onChange);
  };
}

/** 브라우저가 네트워크에 연결돼 있다고 보는지. 연결이 바뀌면 다시 그린다. */
export function useOnline(): boolean {
  return useSyncExternalStore(
    subscribeOnline,
    () => navigator.onLine,
    () => true,
  );
}

/**
 * 오프라인일 때 앱 전체 대신 보여 주는 화면. 연결이 돌아오면 저절로 원래 화면으로 돌아간다.
 * (오프라인 일정 보기는 아직 지원하지 않는다.)
 */
export function OfflineScreen() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center px-6 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-subtle text-ink-3">
        <WifiOff size={28} aria-hidden />
      </span>
      <h1 className="mt-6 text-title font-bold text-ink">인터넷에 연결되어 있지 않아요</h1>
      <p className="mt-2 text-body text-ink-2">
        Tripin을 쓰려면 네트워크 연결이 필요해요.
        <br />
        Wi-Fi나 모바일 데이터를 확인해 주세요.
      </p>
      <Button
        variant="secondary"
        size="lg"
        icon={RefreshCw}
        className="mt-8"
        onClick={() => window.location.reload()}
      >
        다시 시도
      </Button>
    </main>
  );
}

/** 서비스 워커를 등록하고, 새 버전이 준비되면 새로고침 안내를 띄운다. */
export function UpdatePrompt() {
  const {
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW({
    onRegisteredSW(_url, registration) {
      if (!registration) return;
      // 홈 화면 앱은 오래 켜 두는 일이 많아, 앱으로 돌아올 때마다 새 버전을 확인한다.
      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible" && navigator.onLine) {
          void registration.update();
        }
      });
    },
  });

  if (!needRefresh) return null;

  return (
    <div
      role="status"
      className="fixed inset-x-4 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 mx-auto flex max-w-sm items-center gap-3 rounded-md bg-ink py-2 pr-2 pl-4 text-white shadow-overlay md:bottom-6"
    >
      <p className="min-w-0 flex-1 text-label font-medium">새 버전이 있어요</p>
      <button
        type="button"
        onClick={() => setNeedRefresh(false)}
        className="h-8 rounded-sm px-3 text-label font-semibold text-white/70 transition-colors duration-150 hover:bg-white/10 hover:text-white"
      >
        나중에
      </button>
      <Button size="sm" onClick={() => void updateServiceWorker(true)}>
        새로고침
      </Button>
    </div>
  );
}
