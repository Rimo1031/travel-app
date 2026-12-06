import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  MAX_STAYS,
  placeFromLinkSchema,
  type Stay,
  type StayInput,
  stayListSchema,
  staySchema,
  type Trip,
  type TripId,
} from "@travel/shared";
import { ArrowRight, BedDouble, Link2, MapPin, Pencil, Plus, Search, Trash2 } from "lucide-react";
import { type KeyboardEvent, type ReactNode, useState } from "react";
import { ApiError, apiGet, apiSend } from "../api.ts";
import { Button, IconButton } from "./button.tsx";
import { daysBetween } from "./calendar.tsx";
import { cn } from "./cn.ts";
import { type DateRange, DateRangeField, type RangeWords, rangeText } from "./date-range.tsx";
import { Notice } from "./feedback.tsx";
import { TextField } from "./field.tsx";
import {
  PlaceSearchBox,
  type PlaceValue,
  type SearchUnavailable,
  unavailableText,
} from "./place-field.tsx";
import { Sheet } from "./sheet.tsx";

/*
 * 숙소: 여행마다 저장해 두고 일정의 장소로 바로 쓰는 프리셋.
 * 추가는 구글 지도 장소 검색 또는 구글 지도 링크(공유 짧은 링크 포함, 서버가 풀어 좌표를 꺼낸다).
 */

export function useStays(tripId: TripId) {
  return useQuery({
    queryKey: ["trip-stays", tripId],
    queryFn: async () => (await apiGet(`/api/trips/${tripId}/stays`, stayListSchema)).stays,
  });
}

/** 숙소 → 일정의 장소 필드 값 */
export function stayPlace(
  stay: Pick<Stay, "name" | "address" | "lat" | "lng" | "mapUrl">,
): PlaceValue {
  return {
    placeName: stay.name,
    address: stay.address,
    placeLat: stay.lat,
    placeLng: stay.lng,
    mapUrl: stay.mapUrl,
  };
}

/**
 * 저장된 숙소를 일정의 장소로 불러오는 칩 줄 (일정 추가·편집).
 * action="add"면 칩 끝에 +(누르면 일정으로 쌓임), "set"이면 장소를 그 숙소로 바꾼다.
 * empty를 주면 저장한 숙소가 없을 때 그 안내를 보인다.
 */
export function StayPresets({
  stays,
  label,
  hint,
  empty,
  action = "set",
  onPick,
}: {
  stays: Stay[];
  label: string;
  hint?: string;
  empty?: string;
  action?: "add" | "set";
  onPick: (stay: Stay) => void;
}) {
  if (stays.length === 0 && !empty) return null;
  return (
    <div className="flex flex-col gap-2">
      <div>
        <p className="flex items-center gap-1.5 text-label font-semibold text-ink-2">
          <BedDouble size={16} aria-hidden className="text-ink-3" />
          {label}
        </p>
        {hint && stays.length > 0 && <p className="mt-0.5 text-caption text-ink-3">{hint}</p>}
      </div>
      {stays.length === 0 ? (
        <p className="rounded-md border border-dashed border-line-control px-4 py-3 text-caption text-ink-3">
          {empty}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          {stays.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onPick(s)}
              aria-label={
                action === "add" ? `${stayLabel(s)} 일정으로 추가` : `장소를 ${stayLabel(s)}(으)로`
              }
              className="group inline-flex h-9 max-w-full items-center gap-1.5 rounded-full border border-line-control bg-bg pr-2.5 pl-3.5 text-label font-semibold text-ink transition-colors duration-150 hover:border-primary hover:bg-primary-soft hover:text-primary-ink"
            >
              <span className="truncate">{stayLabel(s)}</span>
              {action === "add" ? (
                <Plus
                  size={16}
                  aria-hidden
                  className="shrink-0 text-ink-3 group-hover:text-primary-ink"
                />
              ) : (
                <ArrowRight
                  size={16}
                  aria-hidden
                  className="shrink-0 text-ink-3 group-hover:text-primary-ink"
                />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/* ── 묵는 기간 ──────────────────────────────────────────────────── */

/** 묵는 기간을 고를 수 있는 범위: 여행 첫날~마지막 날 */
export type StayBounds = { min: string; max: string };

const stayWords: RangeWords = { title: "묵는 기간", start: "체크인 날", end: "체크아웃 날" };
const nightsOnly = (r: DateRange) => `${daysBetween(r.start, r.end)}박`;

/** "3월 1일 (토) – 3월 3일 (월) · 2박" */
export function stayPeriodText(s: { checkIn?: string | null; checkOut?: string | null }) {
  if (!s.checkIn || !s.checkOut) return null;
  const r = { start: s.checkIn, end: s.checkOut };
  return `${rangeText(r)} · ${nightsOnly(r)}`;
}

/** 묵는 기간 고르기 (선택, 1박 이상, 여행 기간 안) */
function StayPeriodField({
  bounds,
  value,
  onChange,
}: {
  bounds: StayBounds;
  value: DateRange | null;
  onChange: (v: DateRange | null) => void;
}) {
  return (
    <DateRangeField
      label="묵는 기간"
      value={value}
      onChange={onChange}
      onClear={() => onChange(null)}
      min={bounds.min}
      max={bounds.max}
      minNights={1}
      words={stayWords}
      countText={nightsOnly}
      hint="정하면 일정 화면에서 그날 묵는 숙소로 출발·돌아가기를 보여 줘요."
    />
  );
}

const periodOf = (s: { checkIn?: string | null; checkOut?: string | null }): DateRange | null =>
  s.checkIn && s.checkOut ? { start: s.checkIn, end: s.checkOut } : null;
const periodInput = (p: DateRange | null) => ({
  checkIn: p?.start ?? null,
  checkOut: p?.end ?? null,
});

/** 목록·칩·일정 제목에 보일 숙소 이름: 별칭이 있으면 별칭 */
export function stayLabel(stay: { name: string; alias?: string | null }): string {
  return stay.alias?.trim() || stay.name;
}

type StayRowValue = StayInput & { key: string };

/** 숙소 고치기 값: 별칭(null이면 지우기)과, 기간을 고를 수 있을 때 묵는 기간(둘 다 null이면 지우기) */
export type StayEdit = { alias: string | null; checkIn?: string | null; checkOut?: string | null };

/** 숙소 목록: 고치기(onEdit를 줄 때: 별칭, bounds가 있으면 묵는 기간)·지도·지우기 */
export function StayList({
  stays,
  onRemove,
  onEdit,
  bounds,
  removingKey,
  savingKey,
}: {
  stays: StayRowValue[];
  onRemove: (key: string) => void;
  onEdit?: (key: string, edit: StayEdit) => void;
  /** 묵는 기간을 고를 수 있는 범위 (없으면 별칭만 고친다) */
  bounds?: StayBounds | null;
  removingKey?: string | null;
  savingKey?: string | null;
}) {
  return (
    <ul className="flex flex-col">
      {stays.map((s) => (
        <StayRow
          key={s.key}
          stay={s}
          bounds={bounds ?? null}
          onRemove={() => onRemove(s.key)}
          onEdit={onEdit && ((edit) => onEdit(s.key, edit))}
          removing={removingKey === s.key}
          saving={savingKey === s.key}
        />
      ))}
    </ul>
  );
}

function StayRow({
  stay: s,
  bounds,
  onRemove,
  onEdit,
  removing,
  saving,
}: {
  stay: StayRowValue;
  bounds: StayBounds | null;
  onRemove: () => void;
  onEdit?: (edit: StayEdit) => void;
  removing: boolean;
  saving: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [period, setPeriod] = useState<DateRange | null>(null);
  const label = stayLabel(s);
  const periodText = stayPeriodText(s);

  function save() {
    onEdit?.({ alias: draft.trim() || null, ...(bounds ? periodInput(period) : {}) });
    setEditing(false);
  }

  if (editing) {
    return (
      <li className="flex items-start gap-3 border-b border-line py-3 last:border-b-0">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-subtle text-ink-2">
          <BedDouble size={18} aria-hidden />
        </span>
        <div className="flex min-w-0 flex-1 flex-col gap-3">
          <p className="truncate text-body font-semibold text-ink">{s.name}</p>
          <TextField
            label="별칭"
            optional
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                save();
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setEditing(false);
              }
            }}
            maxLength={50}
            placeholder={`예: 첫날 숙소 (${s.name})`}
          />
          {bounds && <StayPeriodField bounds={bounds} value={period} onChange={setPeriod} />}
          <div className="flex justify-end gap-2">
            <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
              취소
            </Button>
            <Button size="sm" onClick={save}>
              저장
            </Button>
          </div>
        </div>
      </li>
    );
  }

  return (
    <li className="flex items-center gap-3 border-b border-line py-3 last:border-b-0">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-subtle text-ink-2">
        <BedDouble size={18} aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-body font-semibold text-ink">{label}</p>
        {s.alias?.trim() ? (
          <p className="truncate text-caption text-ink-3">{s.name}</p>
        ) : (
          s.address && <p className="truncate text-caption text-ink-3">{s.address}</p>
        )}
        {periodText && <p className="tabular truncate text-caption text-ink-2">{periodText}</p>}
      </div>
      {s.mapUrl && (
        <a
          href={s.mapUrl}
          target="_blank"
          rel="noreferrer"
          className="shrink-0 rounded-sm px-2 py-1 text-caption font-semibold text-primary-ink hover:underline"
        >
          지도
        </a>
      )}
      {onEdit && (
        <IconButton
          label={`${label} 고치기`}
          icon={Pencil}
          size="sm"
          disabled={saving}
          onClick={() => {
            setDraft(s.alias ?? "");
            setPeriod(periodOf(s));
            setEditing(true);
          }}
        />
      )}
      <IconButton
        label={`${label} 지우기`}
        icon={Trash2}
        size="sm"
        disabled={removing}
        onClick={onRemove}
      />
    </li>
  );
}

type Mode = "search" | "link";

/** 검색·링크로 고른 숙소 후보 (저장 전) */
type Candidate = {
  lat: number;
  lng: number;
  mapUrl: string | null;
  address: string | null;
};

/**
 * 숙소 추가: 묵는 기간 → 검색 / 구글 지도 링크로 장소 고르기 → 이름·별칭 → 저장.
 * 폼 안에 들어갈 수 있게 <form>을 쓰지 않는다 (새 여행 폼 안).
 * onAdd가 Promise를 돌려주면 성공했을 때만 입력을 비운다 (실패하면 그대로 두고 다시 저장).
 */
export function StayAddForm({
  tripId,
  bounds,
  onAdd,
  onCancel,
  submitLabel = "숙소 추가",
  pending = false,
  error,
}: {
  /** 이 여행의 여행지 근처 결과를 먼저 */
  tripId?: TripId;
  /** 묵는 기간을 고를 수 있는 범위 (여행 기간). 없으면 기간 칸을 보이지 않는다 */
  bounds?: StayBounds | null;
  onAdd: (stay: StayInput) => unknown;
  /** 주면 저장 옆에 취소 버튼 */
  onCancel?: () => void;
  submitLabel?: string;
  pending?: boolean;
  error?: ReactNode;
}) {
  const [period, setPeriod] = useState<DateRange | null>(null);
  const [mode, setMode] = useState<Mode>("search");
  const [searchOff, setSearchOff] = useState<SearchUnavailable | null>(null);
  const [link, setLink] = useState("");
  const [picked, setPicked] = useState<Candidate | null>(null);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState(false);
  const [alias, setAlias] = useState("");
  const [pickError, setPickError] = useState(false);

  const resolve = useMutation({
    mutationFn: (url: string) =>
      apiSend("POST", "/api/places/from-link", { url }, placeFromLinkSchema),
    onSuccess: (p) => {
      setPicked({ lat: p.lat, lng: p.lng, mapUrl: p.mapUrl, address: null });
      setName(p.name ?? "");
      setNameError(false);
      setPickError(false);
    },
  });

  function fetchLink() {
    if (link.trim()) resolve.mutate(link.trim());
  }

  function unpick() {
    setPicked(null);
    setName("");
    setNameError(false);
    setAlias("");
    resolve.reset();
  }

  function reset() {
    unpick();
    setPeriod(null);
    setLink("");
  }

  async function save() {
    if (!picked) {
      setPickError(true);
      return;
    }
    if (!name.trim()) {
      setNameError(true);
      return;
    }
    try {
      await onAdd({
        name: name.trim(),
        alias: alias.trim() || null,
        ...picked,
        ...(bounds ? periodInput(period) : {}),
      });
    } catch {
      return; // 오류는 error로 보인다
    }
    reset();
  }

  const enterSaves = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      void save();
    }
  };

  const tab = (m: Mode, icon: typeof Search, text: string) => {
    const Icon = icon;
    return (
      <button
        type="button"
        aria-pressed={mode === m}
        onClick={() => setMode(m)}
        className={cn(
          "inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-sm text-label font-semibold transition-colors duration-150",
          mode === m ? "bg-bg text-ink shadow-raised" : "text-ink-3 hover:text-ink",
        )}
      >
        <Icon size={16} aria-hidden />
        {text}
      </button>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      {bounds && <StayPeriodField bounds={bounds} value={period} onChange={setPeriod} />}

      {picked ? (
        <div className="flex flex-col gap-3 rounded-md border border-line-control p-4">
          <p className="flex items-center gap-1.5 text-label font-semibold text-ink-2">
            <MapPin size={16} aria-hidden className="text-primary-ink" />
            {picked.address ? (
              <span className="min-w-0 truncate">{picked.address}</span>
            ) : (
              "위치를 찾았어요"
            )}
            {picked.mapUrl && (
              <a
                href={picked.mapUrl}
                target="_blank"
                rel="noreferrer"
                className="ml-auto shrink-0 text-caption font-semibold text-primary-ink hover:underline"
              >
                지도에서 확인
              </a>
            )}
          </p>
          <TextField
            label="숙소 이름"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameError(false);
            }}
            onKeyDown={enterSaves}
            maxLength={200}
            placeholder="예: 애월 바다 펜션"
            error={nameError ? "숙소 이름을 입력해 주세요." : undefined}
          />
          <TextField
            label="별칭"
            optional
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            onKeyDown={enterSaves}
            maxLength={50}
            placeholder="예: 첫날 숙소"
            hint="정하면 목록과 일정 제목에 숙소 이름 대신 보여요."
          />
          <div className="flex justify-end">
            <Button size="sm" variant="ghost" onClick={unpick}>
              다른 숙소 고르기
            </Button>
          </div>
        </div>
      ) : (
        <>
          <div className="flex gap-1 rounded-md bg-subtle p-1">
            {tab("search", Search, "검색")}
            {tab("link", Link2, "구글 지도 링크")}
          </div>

          {mode === "search" ? (
            searchOff ? (
              <p className="rounded-md bg-subtle px-4 py-3 text-label text-ink-3">
                {unavailableText(searchOff)} 구글 지도 링크로 추가해 주세요.
              </p>
            ) : (
              <PlaceSearchBox
                tripId={tripId}
                label="숙소 검색"
                placeholder="호텔·펜션 이름 검색"
                invalid={pickError}
                onPick={(p) => {
                  if (p.placeLat == null || p.placeLng == null) return;
                  setPicked({
                    lat: p.placeLat,
                    lng: p.placeLng,
                    mapUrl: p.mapUrl,
                    address: p.address,
                  });
                  setName(p.placeName);
                  setNameError(false);
                  setPickError(false);
                }}
                onUnavailable={setSearchOff}
              />
            )
          ) : (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-end gap-2">
                <div className="min-w-0 flex-1">
                  <TextField
                    label="구글 지도 링크"
                    value={link}
                    onChange={(e) => {
                      setLink(e.target.value);
                      resolve.reset();
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        fetchLink();
                      }
                    }}
                    inputMode="url"
                    autoComplete="off"
                    placeholder="https://maps.app.goo.gl/…"
                  />
                </div>
                <Button
                  variant="secondary"
                  size="lg"
                  onClick={fetchLink}
                  loading={resolve.isPending}
                  disabled={!link.trim()}
                >
                  가져오기
                </Button>
              </div>
              {resolve.isError ? (
                <p className="text-caption text-danger-ink">
                  {resolve.error instanceof ApiError
                    ? resolve.error.message
                    : "링크를 열지 못했어요. 인터넷 연결을 확인해 주세요."}
                </p>
              ) : (
                <p className="text-caption text-ink-3">
                  구글 지도에서 숙소를 열고 공유 → 링크 복사한 것을 붙여 넣어요.
                </p>
              )}
            </div>
          )}
          {pickError && (
            <p className="text-caption text-danger-ink">
              {mode === "search"
                ? "숙소를 검색해서 골라 주세요."
                : "구글 지도 링크를 붙여 넣고 가져오기를 눌러 주세요."}
            </p>
          )}
        </>
      )}

      {error}

      <div className="flex justify-end gap-2">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel}>
            취소
          </Button>
        )}
        <Button onClick={() => void save()} loading={pending}>
          {submitLabel}
        </Button>
      </div>
    </div>
  );
}

/** 여행 화면의 '숙소' 시트: 저장된 숙소 보기·추가·지우기 */
export function StaysSheet({
  trip,
  open,
  onClose,
}: {
  trip: Trip;
  open: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const stays = useStays(trip.id);
  // 추가 폼은 '숙소 추가'를 눌렀을 때만 연다
  const [adding, setAdding] = useState(false);
  const key = ["trip-stays", trip.id];

  const add = useMutation({
    mutationFn: (input: StayInput) =>
      apiSend("POST", `/api/trips/${trip.id}/stays`, input, staySchema),
    onSuccess: (stay) => {
      queryClient.setQueryData<Stay[]>(key, (list) => [...(list ?? []), stay]);
      setAdding(false);
    },
  });
  const bounds = { min: trip.startDate, max: trip.endDate };
  const rename = useMutation({
    mutationFn: (v: { id: string; edit: StayEdit }) =>
      apiSend("PATCH", `/api/stays/${v.id}`, v.edit, staySchema),
    onSuccess: (stay) => {
      queryClient.setQueryData<Stay[]>(key, (list) =>
        list?.map((s) => (s.id === stay.id ? stay : s)),
      );
      // 일정 화면의 숙소 출발·돌아가기가 바뀐다
      void queryClient.invalidateQueries({ queryKey: key });
    },
  });
  const remove = useMutation({
    mutationFn: (id: string) => apiSend("DELETE", `/api/stays/${id}`),
    onSuccess: (_, id) => {
      queryClient.setQueryData<Stay[]>(key, (list) => list?.filter((s) => s.id !== id));
    },
  });

  const list = stays.data ?? [];
  const full = list.length >= MAX_STAYS;

  function closeAdd() {
    setAdding(false);
    add.reset();
  }

  return (
    <Sheet
      open={open}
      onClose={() => {
        closeAdd();
        onClose();
      }}
      title="숙소"
    >
      <div className="flex flex-col gap-6">
        <p className="text-label text-ink-3">
          저장한 숙소는 일정을 추가하거나 고칠 때 장소로 바로 고를 수 있어요.
        </p>

        <section aria-labelledby="stays-list-title">
          <h3 id="stays-list-title" className="text-label font-semibold text-ink-2">
            저장한 숙소 <span className="tabular font-normal text-ink-3">{list.length}곳</span>
          </h3>
          {stays.isPending ? (
            <p className="mt-2 text-label text-ink-3">불러오는 중…</p>
          ) : stays.isError ? (
            <div className="mt-2">
              <Notice tone="danger" title="숙소를 불러오지 못했어요" />
            </div>
          ) : list.length === 0 ? (
            <p className="mt-2 rounded-md bg-subtle px-4 py-3 text-label text-ink-3">
              아직 저장한 숙소가 없어요. 아래 숙소 추가를 눌러 검색하거나 구글 지도 링크로 추가해요.
            </p>
          ) : (
            <div className="mt-1">
              <StayList
                stays={list.map((s) => ({ ...s, key: s.id }))}
                removingKey={remove.isPending ? remove.variables : null}
                savingKey={rename.isPending ? rename.variables.id : null}
                bounds={bounds}
                onEdit={(id, edit) => rename.mutate({ id, edit })}
                onRemove={(id) => remove.mutate(id)}
              />
            </div>
          )}
          {remove.isError && (
            <p className="mt-2 text-caption text-danger-ink">숙소를 지우지 못했어요.</p>
          )}
          {rename.isError && (
            <p className="mt-2 text-caption text-danger-ink">
              {rename.error instanceof ApiError
                ? rename.error.message
                : "숙소를 저장하지 못했어요. 잠시 후 다시 시도해 주세요."}
            </p>
          )}
        </section>

        {full ? (
          <p className="rounded-md bg-subtle px-4 py-3 text-label text-ink-3">
            숙소는 여행마다 {MAX_STAYS}곳까지 저장할 수 있어요.
          </p>
        ) : adding ? (
          <section aria-labelledby="stays-add-title" className="flex flex-col gap-3">
            <h3 id="stays-add-title" className="text-label font-semibold text-ink-2">
              숙소 추가
            </h3>
            <StayAddForm
              tripId={trip.id}
              bounds={bounds}
              submitLabel="저장"
              pending={add.isPending}
              onAdd={(input) => add.mutateAsync(input)}
              onCancel={closeAdd}
              error={
                add.isError && (
                  <Notice tone="danger" title="숙소를 추가하지 못했어요">
                    {add.error instanceof ApiError
                      ? add.error.message
                      : "인터넷 연결을 확인한 뒤 다시 시도해 주세요."}
                  </Notice>
                )
              }
            />
          </section>
        ) : (
          <Button variant="secondary" icon={Plus} block onClick={() => setAdding(true)}>
            숙소 추가
          </Button>
        )}
      </div>
    </Sheet>
  );
}
