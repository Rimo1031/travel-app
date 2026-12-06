import {
  type ItemCategory,
  type PlaceSuggestion,
  pickedPlaceSchema,
  placeSearchResultSchema,
  type TripId,
} from "@travel/shared";
import { LoaderCircle, MapPin, Plus, Search, X } from "lucide-react";
import { type KeyboardEvent, useEffect, useId, useRef, useState } from "react";
import { apiSend } from "../api.ts";
import { IconButton } from "./button.tsx";
import { cn } from "./cn.ts";
import { TextField } from "./field.tsx";

/** 일정 항목의 장소 필드 값 */
export type PlaceValue = {
  placeName: string | null;
  address: string | null;
  placeLat: number | null;
  placeLng: number | null;
  mapUrl: string | null;
  /** 장소 설명 (표시 전용, 저장할 때 보내지 않는다). 검색에서 고르거나 저장된 일정에서 온다 */
  description?: string | null;
};

export const emptyPlace: PlaceValue = {
  placeName: null,
  address: null,
  placeLat: null,
  placeLng: null,
  mapUrl: null,
};

/** 검색에서 고른 장소: 장소 필드 + 구글 장소 유형으로 추정한 분류 */
export type PickedPlace = PlaceValue & { placeName: string; category: ItemCategory | null };

export type SearchUnavailable = "not_configured" | "unavailable";

/**
 * 구글 지도 장소 검색 상자 (우리 서버 /api/places 경유).
 * 고를 때마다 onPick, 고른 뒤에는 입력을 비워 다음 장소를 바로 찾을 수 있다.
 * 검색을 쓸 수 없으면 onUnavailable로 알린다 (부모가 글자 입력으로 바꾼다).
 * onAddText를 주면 결과 맨 아래에 "‘입력한 글자’ 그대로 추가"가 붙는다 (장소가 아닌 일정용).
 * 접근성: WAI-ARIA combobox(목록 자동완성) 패턴. 위/아래로 이동, Enter로 선택, Esc로 닫기.
 */
export function PlaceSearchBox({
  tripId,
  label,
  onPick,
  onUnavailable,
  onAddText,
  scope = "any",
  placeholder = "구글 지도에서 장소 검색",
  invalid = false,
}: {
  /** 입력 오류 표시 (빨간 테두리) */
  invalid?: boolean;
  /** 이 여행의 여행지 근처 결과를 먼저 (없으면 전체) */
  tripId?: TripId;
  /** region이면 도시·지역·나라만 (여행지 고르기) */
  scope?: "any" | "region";
  label: string;
  onPick: (p: PickedPlace) => void;
  onUnavailable: (reason: SearchUnavailable) => void;
  onAddText?: (text: string) => void;
  placeholder?: string;
}) {
  const [query, setQuery] = useState("");
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  // 자동완성 여러 번 + 상세 1번을 한 세션으로 묶는다 (구글 과금 단위). 고르면 새 세션.
  const session = useRef(crypto.randomUUID());
  const unavailableRef = useRef(onUnavailable);
  unavailableRef.current = onUnavailable;
  const listId = useId();
  const inputId = useId();
  const text = query.trim();
  // 키보드로 고를 수 있는 항목 수: 검색 결과 + (있으면) '그대로 추가'
  const optionCount = suggestions.length + (onAddText && text ? 1 : 0);

  function addText() {
    if (!onAddText || !text) return;
    onAddText(text);
    setQuery("");
    setSuggestions([]);
    setOpen(false);
  }

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setSuggestions([]);
      setOpen(false);
      return;
    }
    let cancelled = false;
    const t = setTimeout(async () => {
      setLoading(true);
      setError(false);
      try {
        const r = await apiSend(
          "POST",
          "/api/places/search",
          { input: q, sessionToken: session.current, tripId, scope },
          placeSearchResultSchema,
        );
        if (cancelled) return;
        if (!r.available) {
          setOpen(false);
          unavailableRef.current(r.reason);
          return;
        }
        setSuggestions(r.suggestions);
        setActive(0);
        setOpen(true);
      } catch {
        if (!cancelled) setError(true);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 250);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [query, tripId, scope]);

  async function choose(s: PlaceSuggestion) {
    setOpen(false);
    setLoading(true);
    try {
      const d = await apiSend(
        "POST",
        "/api/places/detail",
        { placeId: s.placeId, sessionToken: session.current, name: s.name },
        pickedPlaceSchema,
      );
      onPick({
        placeName: d.name,
        address: d.address,
        placeLat: d.lat,
        placeLng: d.lng,
        mapUrl: d.mapUrl,
        description: d.description,
        category: s.category,
      });
    } catch {
      // 좌표를 못 받아도 이름·주소는 남긴다
      onPick({ ...emptyPlace, placeName: s.name, address: s.address, category: s.category });
    } finally {
      setLoading(false);
      setQuery("");
      setSuggestions([]);
      session.current = crypto.randomUUID();
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown" && optionCount) {
      e.preventDefault();
      setOpen(true);
      setActive((i) => (i + 1) % optionCount);
    } else if (e.key === "ArrowUp" && optionCount) {
      e.preventDefault();
      setActive((i) => (i - 1 + optionCount) % optionCount);
    } else if (e.key === "Enter" && open && active >= 0) {
      e.preventDefault();
      const s = suggestions[active];
      if (s) void choose(s);
      else if (active === suggestions.length) addText();
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-label font-medium text-ink-2">
        {label}
      </label>
      <div className="relative">
        <Search
          size={18}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3"
        />
        <input
          id={inputId}
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={onKeyDown}
          onBlur={() => setTimeout(() => setOpen(false), 150)}
          onFocus={() => suggestions.length && setOpen(true)}
          placeholder={placeholder}
          autoComplete="off"
          aria-invalid={invalid || undefined}
          className="h-12 w-full aria-invalid:border-danger rounded-md border border-line-control bg-bg pr-10 pl-10 text-body text-ink transition-[border-color,box-shadow] duration-150 hover:border-ink-3 focus:border-primary focus:ring-3 focus:ring-primary-soft-hover focus:outline-none"
        />
        {loading && (
          <LoaderCircle
            size={18}
            aria-hidden
            className="absolute top-1/2 right-3.5 -translate-y-1/2 animate-spin text-ink-3"
          />
        )}
        {open && (
          <div
            id={listId}
            role="listbox"
            aria-label="장소 검색 결과"
            className="absolute inset-x-0 top-full z-10 mt-1 max-h-72 overflow-y-auto rounded-md border border-line bg-bg py-1 shadow-overlay"
          >
            {suggestions.length === 0 && !onAddText ? (
              <p className="px-3.5 py-3 text-label text-ink-3">검색 결과가 없어요</p>
            ) : (
              suggestions.map((s, i) => (
                // biome-ignore lint/a11y/useKeyWithClickEvents: 키보드는 combobox 입력칸이 처리한다 (aria-activedescendant)
                <div
                  key={s.placeId}
                  id={`${listId}-${i}`}
                  role="option"
                  tabIndex={-1}
                  aria-selected={i === active}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void choose(s)}
                  onMouseEnter={() => setActive(i)}
                  className={cn(
                    "flex cursor-pointer flex-col px-3.5 py-2.5",
                    i === active && "bg-subtle",
                  )}
                >
                  <span className="text-body font-semibold">{s.name}</span>
                  {s.address && <span className="text-label text-ink-3">{s.address}</span>}
                </div>
              ))
            )}
            {onAddText && text && (
              // biome-ignore lint/a11y/useKeyWithClickEvents: 키보드는 combobox 입력칸이 처리한다 (aria-activedescendant)
              <div
                id={`${listId}-${suggestions.length}`}
                role="option"
                tabIndex={-1}
                aria-selected={active === suggestions.length}
                onMouseDown={(e) => e.preventDefault()}
                onClick={addText}
                onMouseEnter={() => setActive(suggestions.length)}
                className={cn(
                  "flex cursor-pointer items-center gap-2 border-t border-line px-3.5 py-3 text-label",
                  active === suggestions.length && "bg-subtle",
                )}
              >
                <Plus size={16} aria-hidden className="shrink-0 text-ink-3" />
                <span>
                  <span className="font-semibold text-ink">‘{text}’</span>
                  <span className="text-ink-3"> 장소 없이 그대로 추가</span>
                </span>
              </div>
            )}
          </div>
        )}
      </div>
      {error && (
        <p className="text-caption text-danger-ink">
          장소 검색이 잠시 안 돼요. 다시 입력해 보세요.
        </p>
      )}
    </div>
  );
}

export function unavailableText(reason: SearchUnavailable): string {
  return reason === "not_configured"
    ? "장소 검색이 아직 설정되지 않았어요. 직접 입력해 주세요."
    : "장소 검색이 잠시 안 돼요. 직접 입력해 주세요.";
}

/** 저장할 장소 필드 (표시 전용인 설명은 뺀다) */
export function placeFields({ description: _description, ...fields }: PlaceValue) {
  return fields;
}

/**
 * 일정 하나의 장소 입력. 검색으로 고르면 이름·주소·좌표·지도 링크가 채워지고,
 * 고른 장소에 저장된 설명이 있으면 이름 아래에 보인다 (주소는 보이지 않는다).
 * 검색을 쓸 수 없거나 '직접 입력'을 누르면 이름·주소를 글자로 입력한다.
 * onCategory: 고른 장소로 추정한 분류 (부모가 아직 분류를 안 정했을 때 쓴다)
 */
export function PlaceField({
  value,
  onChange,
  tripId,
  onCategory,
}: {
  value: PlaceValue;
  onChange: (v: PlaceValue) => void;
  tripId: TripId;
  onCategory?: (c: ItemCategory | null) => void;
}) {
  const [mode, setMode] = useState<"search" | "manual">("search");
  const [notice, setNotice] = useState<string | null>(null);
  const hasPlace = Boolean(value.placeName || value.address);

  if (mode === "manual") {
    const typed = (patch: Partial<PlaceValue>) =>
      onChange({
        ...value,
        ...patch,
        placeLat: null,
        placeLng: null,
        mapUrl: null,
        description: null,
      });
    return (
      <div className="flex flex-col gap-4">
        {notice && <p className="text-caption text-ink-3">{notice}</p>}
        <TextField
          label="장소 이름"
          optional
          value={value.placeName ?? ""}
          onChange={(e) => typed({ placeName: e.target.value || null })}
          placeholder="예: 한림공원"
        />
        <TextField
          label="주소"
          optional
          value={value.address ?? ""}
          onChange={(e) => typed({ address: e.target.value || null })}
        />
      </div>
    );
  }

  if (hasPlace) {
    return (
      <div className="flex flex-col gap-1.5">
        <span className="text-label font-medium text-ink-2">장소</span>
        <div className="flex items-start gap-3 rounded-md border border-line-control px-3.5 py-3">
          <MapPin size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-3" />
          <div className="min-w-0 flex-1">
            <p className="text-body font-semibold">{value.placeName ?? value.address}</p>
            {value.description && (
              <p className="text-label text-pretty text-ink-3">{value.description}</p>
            )}
          </div>
          <IconButton label="장소 지우기" icon={X} size="sm" onClick={() => onChange(emptyPlace)} />
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <PlaceSearchBox
        tripId={tripId}
        label="장소 (선택)"
        onPick={({ category, ...place }) => {
          onChange(place);
          onCategory?.(category);
        }}
        onUnavailable={(reason) => {
          setNotice(unavailableText(reason));
          setMode("manual");
        }}
      />
      <button
        type="button"
        onClick={() => setMode("manual")}
        className="self-start text-caption font-semibold text-ink-3 underline underline-offset-3 hover:text-ink-2"
      >
        검색 없이 직접 입력
      </button>
    </div>
  );
}
