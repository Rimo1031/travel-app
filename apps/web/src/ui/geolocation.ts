import type { LatLng } from "@travel/shared";
import { useCallback, useEffect, useRef, useState } from "react";

/*
 * 브라우저 현재 위치 (Geolocation API). 위치는 화면에서만 쓰고 서버로 보내지 않는다.
 * 처음에는 사람이 버튼을 눌러야 권한을 묻는다(start). 한 번 받은 뒤에는 다음 방문부터 자동으로 켠다.
 */

export type HereState =
  | { status: "off" }
  | { status: "locating" }
  | { status: "on"; here: LatLng; accuracy: number }
  | { status: "denied" }
  | { status: "unavailable" };

const REMEMBER_KEY = "travel.location-on";

function remembered(): boolean {
  try {
    return localStorage.getItem(REMEMBER_KEY) === "1";
  } catch {
    return false;
  }
}

function remember(on: boolean) {
  try {
    if (on) localStorage.setItem(REMEMBER_KEY, "1");
    else localStorage.removeItem(REMEMBER_KEY);
  } catch {
    // 저장소를 못 쓰면 다음 방문에 다시 묻는다
  }
}

export function useHere(): { state: HereState; start: () => void } {
  const [state, setState] = useState<HereState>({ status: "off" });
  const watchId = useRef<number | null>(null);

  const start = useCallback(() => {
    if (!("geolocation" in navigator)) {
      setState({ status: "unavailable" });
      return;
    }
    if (watchId.current !== null) return;
    setState((s) => (s.status === "on" ? s : { status: "locating" }));
    watchId.current = navigator.geolocation.watchPosition(
      (p) => {
        remember(true);
        setState({
          status: "on",
          here: { lat: p.coords.latitude, lng: p.coords.longitude },
          accuracy: p.coords.accuracy,
        });
      },
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          remember(false);
          if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
          watchId.current = null;
          setState({ status: "denied" });
        } else {
          // 잠시 못 받는 경우: 마지막 위치가 있으면 그대로 둔다
          setState((s) => (s.status === "on" ? s : { status: "unavailable" }));
        }
      },
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 20_000 },
    );
  }, []);

  useEffect(() => {
    let cancelled = false;
    // 전에 허용했으면 묻지 않고 켠다 (권한 API가 없는 브라우저는 기억해 둔 값으로)
    if (remembered()) start();
    else if (navigator.permissions) {
      navigator.permissions
        .query({ name: "geolocation" })
        .then((p) => {
          if (!cancelled && p.state === "granted") start();
        })
        .catch(() => {});
    }
    return () => {
      cancelled = true;
      if (watchId.current !== null) navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    };
  }, [start]);

  return { state, start };
}

/** 오늘 마지막으로 들른 일정 ID (여행·날짜별로 이 기기에 기억). 지나온 일정으로 되돌아가지 않게 쓴다 */
export function useReachedItem(
  tripId: string,
  date: string,
): [string | null, (id: string | null) => void] {
  const key = `travel.reached.${tripId}.${date}`;
  const [reached, setReached] = useState<string | null>(() => {
    try {
      return localStorage.getItem(key);
    } catch {
      return null;
    }
  });
  const update = useCallback(
    (id: string | null) => {
      setReached(id);
      try {
        if (id) localStorage.setItem(key, id);
        else localStorage.removeItem(key);
      } catch {
        // 기억하지 못해도 화면은 동작한다
      }
    },
    [key],
  );
  return [reached, update];
}
