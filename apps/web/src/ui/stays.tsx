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
import { type ReactNode, useState } from "react";
import { ApiError, apiGet, apiSend } from "../api.ts";
import { Button, IconButton } from "./button.tsx";
import { cn } from "./cn.ts";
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

/** 목록·칩·일정 제목에 보일 숙소 이름: 별칭이 있으면 별칭 */
export function stayLabel(stay: { name: string; alias?: string | null }): string {
  return stay.alias?.trim() || stay.name;
}

type StayRowValue = StayInput & { key: string };

/** 숙소 목록: 별칭 바꾸기(onAlias를 줄 때)·지도·지우기 */
export function StayList({
  stays,
  onRemove,
  onAlias,
  removingKey,
  savingKey,
}: {
  stays: StayRowValue[];
  onRemove: (key: string) => void;
  /** 별칭 바꾸기 (null이면 지우기) */
  onAlias?: (key: string, alias: string | null) => void;
  removingKey?: string | null;
  savingKey?: string | null;
}) {
  return (
    <ul className="flex flex-col">
      {stays.map((s) => (
        <StayRow
          key={s.key}
          stay={s}
          onRemove={() => onRemove(s.key)}
          onAlias={onAlias && ((alias) => onAlias(s.key, alias))}
          removing={removingKey === s.key}
          saving={savingKey === s.key}
        />
      ))}
    </ul>
  );
}

function StayRow({
  stay: s,
  onRemove,
  onAlias,
  removing,
  saving,
}: {
  stay: StayRowValue;
  onRemove: () => void;
  onAlias?: (alias: string | null) => void;
  removing: boolean;
  saving: boolean;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const label = stayLabel(s);

  function save() {
    onAlias?.(draft.trim() || null);
    setEditing(false);
  }

  return (
    <li className="flex items-center gap-3 border-b border-line py-3 last:border-b-0">
      <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-subtle text-ink-2">
        <BedDouble size={18} aria-hidden />
      </span>
      {editing ? (
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <input
            // biome-ignore lint/a11y/noAutofocus: 별칭 바꾸기를 누른 직후 바로 입력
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
            aria-label={`${s.name} 별칭`}
            className="h-10 min-w-0 flex-1 rounded-md border border-line-control bg-bg px-3 text-body text-ink placeholder:text-ink-3 focus:border-primary focus:outline-none"
          />
          <Button size="sm" onClick={save}>
            저장
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(false)}>
            취소
          </Button>
        </div>
      ) : (
        <>
          <div className="min-w-0 flex-1">
            <p className="truncate text-body font-semibold text-ink">{label}</p>
            {s.alias?.trim() ? (
              <p className="truncate text-caption text-ink-3">{s.name}</p>
            ) : (
              s.address && <p className="truncate text-caption text-ink-3">{s.address}</p>
            )}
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
          {onAlias && (
            <IconButton
              label={`${label} 별칭 ${s.alias ? "바꾸기" : "정하기"}`}
              icon={Pencil}
              size="sm"
              disabled={saving}
              onClick={() => {
                setDraft(s.alias ?? "");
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
        </>
      )}
    </li>
  );
}

type Mode = "search" | "link";

/**
 * 숙소 추가: 검색 / 구글 지도 링크. 폼 안에 들어갈 수 있게 <form>을 쓰지 않는다 (새 여행 폼 안).
 */
export function StayAddForm({
  tripId,
  onAdd,
  pending = false,
  error,
}: {
  /** 이 여행의 여행지 근처 결과를 먼저 */
  tripId?: TripId;
  onAdd: (stay: StayInput) => void;
  pending?: boolean;
  error?: ReactNode;
}) {
  const [mode, setMode] = useState<Mode>("search");
  const [searchOff, setSearchOff] = useState<SearchUnavailable | null>(null);
  const [link, setLink] = useState("");
  const [found, setFound] = useState<{ lat: number; lng: number; mapUrl: string } | null>(null);
  const [name, setName] = useState("");
  const [nameError, setNameError] = useState(false);
  const [alias, setAlias] = useState("");

  const resolve = useMutation({
    mutationFn: (url: string) =>
      apiSend("POST", "/api/places/from-link", { url }, placeFromLinkSchema),
    onSuccess: (p) => {
      setFound({ lat: p.lat, lng: p.lng, mapUrl: p.mapUrl });
      setName(p.name ?? "");
      setNameError(false);
    },
  });

  function fetchLink() {
    if (link.trim()) resolve.mutate(link.trim());
  }

  function addFound() {
    if (!found) return;
    if (!name.trim()) {
      setNameError(true);
      return;
    }
    onAdd({ name: name.trim(), alias: alias.trim() || null, address: null, ...found });
    setAlias("");
    setFound(null);
    setLink("");
    setName("");
    resolve.reset();
  }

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
            onPick={(p) => {
              if (p.placeLat == null || p.placeLng == null) return;
              onAdd({
                name: p.placeName,
                address: p.address,
                lat: p.placeLat,
                lng: p.placeLng,
                mapUrl: p.mapUrl,
              });
            }}
            onUnavailable={setSearchOff}
          />
        )
      ) : found ? (
        <div className="flex flex-col gap-3 rounded-md border border-line-control p-4">
          <p className="flex items-center gap-1.5 text-label font-semibold text-ink-2">
            <MapPin size={16} aria-hidden className="text-primary-ink" />
            위치를 찾았어요
            <a
              href={found.mapUrl}
              target="_blank"
              rel="noreferrer"
              className="ml-auto text-caption font-semibold text-primary-ink hover:underline"
            >
              지도에서 확인
            </a>
          </p>
          <TextField
            label="숙소 이름"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setNameError(false);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addFound();
              }
            }}
            maxLength={200}
            placeholder="예: 애월 바다 펜션"
            error={nameError ? "숙소 이름을 입력해 주세요." : undefined}
          />
          <TextField
            label="별칭"
            optional
            value={alias}
            onChange={(e) => setAlias(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addFound();
              }
            }}
            maxLength={50}
            placeholder="예: 첫날 숙소"
            hint="정하면 목록과 일정 제목에 숙소 이름 대신 보여요."
          />
          <div className="flex justify-end gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setFound(null);
                resolve.reset();
              }}
            >
              취소
            </Button>
            <Button onClick={addFound} loading={pending}>
              숙소 추가
            </Button>
          </div>
        </div>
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

      {error}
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
  const key = ["trip-stays", trip.id];

  const add = useMutation({
    mutationFn: (input: StayInput) =>
      apiSend("POST", `/api/trips/${trip.id}/stays`, input, staySchema),
    onSuccess: (stay) => {
      queryClient.setQueryData<Stay[]>(key, (list) => [...(list ?? []), stay]);
    },
  });
  const rename = useMutation({
    mutationFn: (v: { id: string; alias: string | null }) =>
      apiSend("PATCH", `/api/stays/${v.id}`, { alias: v.alias }, staySchema),
    onSuccess: (stay) => {
      queryClient.setQueryData<Stay[]>(key, (list) =>
        list?.map((s) => (s.id === stay.id ? stay : s)),
      );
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

  return (
    <Sheet open={open} onClose={onClose} title="숙소">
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
              아직 저장한 숙소가 없어요. 아래에서 검색하거나 구글 지도 링크로 추가해요.
            </p>
          ) : (
            <div className="mt-1">
              <StayList
                stays={list.map((s) => ({ ...s, key: s.id }))}
                removingKey={remove.isPending ? remove.variables : null}
                savingKey={rename.isPending ? rename.variables.id : null}
                onAlias={(id, alias) => rename.mutate({ id, alias })}
                onRemove={(id) => remove.mutate(id)}
              />
            </div>
          )}
          {remove.isError && (
            <p className="mt-2 text-caption text-danger-ink">숙소를 지우지 못했어요.</p>
          )}
          {rename.isError && (
            <p className="mt-2 text-caption text-danger-ink">별칭을 저장하지 못했어요.</p>
          )}
        </section>

        <section aria-labelledby="stays-add-title" className="flex flex-col gap-3">
          <h3 id="stays-add-title" className="text-label font-semibold text-ink-2">
            숙소 추가
          </h3>
          {full ? (
            <p className="rounded-md bg-subtle px-4 py-3 text-label text-ink-3">
              숙소는 여행마다 {MAX_STAYS}곳까지 저장할 수 있어요.
            </p>
          ) : (
            <StayAddForm
              tripId={trip.id}
              pending={add.isPending}
              onAdd={(input) => add.mutate(input)}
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
          )}
        </section>
      </div>
    </Sheet>
  );
}
