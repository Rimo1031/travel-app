import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { timeZoneLookupSchema, tripSchema } from "@travel/shared";
import { ChevronLeft, Clock, MapPin, X } from "lucide-react";
import { type FormEvent, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiGet, apiSend } from "../api.ts";
import { Button, IconButton } from "../ui/button.tsx";
import { Notice } from "../ui/feedback.tsx";
import { Select, TextField } from "../ui/field.tsx";
import {
  type PickedPlace,
  PlaceSearchBox,
  type SearchUnavailable,
  unavailableText,
} from "../ui/place-field.tsx";
import { tripDates } from "../ui/trip-item.tsx";

/*
 * 새 여행: /trips/new
 * 여행지(구글 지도 지역 검색 → 좌표·시간대 자동) → 여행 이름(여행지로 미리 채움) → 기간 → 만들기.
 * 만들면 그 여행의 1일차 일정 화면으로 간다.
 */

const MAX_DAYS = 60;
const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

type Destination = { name: string; address: string | null; lat: number | null; lng: number | null };

export function NewTripPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [destination, setDestination] = useState<Destination | null>(null);
  const [searchOff, setSearchOff] = useState<SearchUnavailable | null>(null);
  const [manualDest, setManualDest] = useState("");
  const [name, setName] = useState("");
  const [nameTouched, setNameTouched] = useState(false);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [zoneOverride, setZoneOverride] = useState<string | null>(null);
  const [editZone, setEditZone] = useState(false);
  const [showErrors, setShowErrors] = useState(false);

  // 여행지를 고르면 그 좌표의 시간대를 찾는다 (모르면 직접 고른다)
  const zone = useQuery({
    queryKey: ["timezone", destination?.lat, destination?.lng],
    queryFn: () =>
      apiGet(
        `/api/places/timezone?lat=${destination?.lat}&lng=${destination?.lng}`,
        timeZoneLookupSchema,
      ),
    enabled: destination?.lat != null && destination.lng != null,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const detectedZone = zone.data?.timeZone ?? null;
  const timeZone = zoneOverride ?? detectedZone ?? browserZone;
  const zoneUnknown = destination !== null && zone.isSuccess && !detectedZone;

  const destName = searchOff ? manualDest.trim() : (destination?.name ?? "");
  const days =
    startDate && endDate && endDate >= startDate ? tripDates(startDate, endDate).length : 0;

  const errors = {
    destination: destName ? null : "여행지를 골라 주세요.",
    name: name.trim() ? null : "여행 이름을 입력해 주세요.",
    startDate: startDate ? null : "시작하는 날을 골라 주세요.",
    endDate: !endDate
      ? "끝나는 날을 골라 주세요."
      : startDate && endDate < startDate
        ? "끝나는 날이 시작하는 날보다 빠를 수 없어요."
        : days > MAX_DAYS
          ? `여행 기간은 ${MAX_DAYS}일까지예요.`
          : null,
  };
  const valid = Object.values(errors).every((e) => e === null);

  const create = useMutation({
    mutationFn: () =>
      apiSend(
        "POST",
        "/api/trips",
        {
          name: name.trim(),
          startDate,
          endDate,
          destinationName: destName,
          destinationLat: searchOff ? null : (destination?.lat ?? null),
          destinationLng: searchOff ? null : (destination?.lng ?? null),
          timeZone,
        },
        tripSchema,
      ),
    onSuccess: (trip) => {
      void queryClient.invalidateQueries({ queryKey: ["home"] });
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
      navigate(`/trips/${trip.id}/day/1`, { replace: true });
    },
  });

  function pickDestination(p: PickedPlace) {
    setDestination({ name: p.placeName, address: p.address, lat: p.placeLat, lng: p.placeLng });
    setZoneOverride(null);
    setEditZone(false);
    if (!nameTouched) setName(`${p.placeName} 여행`);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    if (valid) create.mutate();
  }

  const err = (k: keyof typeof errors) => (showErrors ? (errors[k] ?? undefined) : undefined);

  return (
    <main className="mx-auto max-w-xl px-5 pt-4 pb-10 md:px-8 md:pt-8">
      <Link
        to="/trips"
        className="-ml-2 inline-flex items-center gap-0.5 rounded-sm px-2 py-1.5 text-label font-semibold text-ink-3 hover:text-ink"
      >
        <ChevronLeft size={18} aria-hidden />
        여행 목록
      </Link>
      <h1 className="mt-2 text-headline font-bold text-ink">새 여행</h1>

      <form onSubmit={submit} noValidate className="mt-6 flex flex-col gap-6">
        {/* 여행지 */}
        {searchOff ? (
          <div className="flex flex-col gap-1.5">
            <TextField
              label="여행지"
              value={manualDest}
              onChange={(e) => {
                setManualDest(e.target.value);
                if (!nameTouched)
                  setName(e.target.value.trim() ? `${e.target.value.trim()} 여행` : "");
              }}
              placeholder="예: 오사카"
              maxLength={100}
              error={err("destination")}
              hint="날씨는 여행지를 지도에서 골랐을 때만 보여요."
            />
            <p className="text-caption text-ink-3">{unavailableText(searchOff)}</p>
          </div>
        ) : destination ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-label font-medium text-ink-2">여행지</span>
            <div className="flex items-start gap-3 rounded-md border border-line-control px-3.5 py-3">
              <MapPin size={18} aria-hidden className="mt-0.5 shrink-0 text-ink-3" />
              <div className="min-w-0 flex-1">
                <p className="text-body font-semibold">{destination.name}</p>
                {destination.address && (
                  <p className="text-label text-pretty text-ink-3">{destination.address}</p>
                )}
              </div>
              <IconButton
                label="여행지 다시 고르기"
                icon={X}
                size="sm"
                onClick={() => {
                  setDestination(null);
                  setZoneOverride(null);
                }}
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <PlaceSearchBox
              label="여행지"
              scope="region"
              placeholder="도시나 지역 검색 (예: 오사카, 제주)"
              onPick={pickDestination}
              onUnavailable={setSearchOff}
              invalid={Boolean(err("destination"))}
            />
            {err("destination") && (
              <p className="text-caption text-danger-ink">{err("destination")}</p>
            )}
          </div>
        )}

        {/* 시간대: 여행지를 고르면 자동, 모르거나 바꾸고 싶으면 직접 */}
        {(destination || searchOff) && (
          <TimeZoneRow
            timeZone={timeZone}
            loading={zone.isFetching}
            editing={editZone || zoneUnknown || searchOff !== null}
            unknown={zoneUnknown}
            onEdit={() => setEditZone(true)}
            onChange={setZoneOverride}
          />
        )}

        <TextField
          label="여행 이름"
          value={name}
          onChange={(e) => {
            setName(e.target.value);
            setNameTouched(true);
          }}
          placeholder="예: 오사카 가족여행"
          maxLength={100}
          error={err("name")}
        />

        <fieldset className="flex flex-col gap-1.5">
          <legend className="mb-1.5 text-label font-medium text-ink-2">기간</legend>
          <div className="grid grid-cols-2 gap-3">
            <TextField
              label="시작"
              type="date"
              value={startDate}
              onChange={(e) => {
                setStartDate(e.target.value);
                if (endDate && e.target.value > endDate) setEndDate(e.target.value);
              }}
              error={err("startDate")}
              className="tabular"
            />
            <TextField
              label="끝"
              type="date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              error={err("endDate")}
              className="tabular"
            />
          </div>
          {days > 0 && days <= MAX_DAYS && (
            <p className="tabular text-label font-semibold text-ink-2">
              {days === 1 ? "당일" : `${days - 1}박 ${days}일`}
            </p>
          )}
        </fieldset>

        {create.isError && (
          <Notice tone="danger" title="여행을 만들지 못했어요">
            {create.error instanceof ApiError
              ? create.error.message
              : "인터넷 연결을 확인한 뒤 다시 시도해 주세요."}
          </Notice>
        )}

        <Button type="submit" size="lg" block loading={create.isPending}>
          여행 만들기
        </Button>
      </form>
    </main>
  );
}

/** 시간대: 자동으로 찾은 값을 한 줄로 보여 주고, 필요하면 목록에서 고른다 */
function TimeZoneRow({
  timeZone,
  loading,
  editing,
  unknown,
  onEdit,
  onChange,
}: {
  timeZone: string;
  loading: boolean;
  editing: boolean;
  unknown: boolean;
  onEdit: () => void;
  onChange: (tz: string) => void;
}) {
  const zones = useMemo(() => {
    const all = Intl.supportedValuesOf("timeZone");
    return all.includes(timeZone) ? all : [timeZone, ...all];
  }, [timeZone]);

  if (editing) {
    return (
      <Select
        label="시간대"
        value={timeZone}
        onChange={(e) => onChange(e.target.value)}
        hint={
          unknown
            ? "이 여행지는 시간대를 자동으로 찾지 못했어요. '오늘 일정'을 정하는 데 쓰니 골라 주세요."
            : "'오늘 일정'과 날씨 날짜를 여행지 시각으로 맞추는 데 써요."
        }
      >
        {zones.map((z) => (
          <option key={z} value={z}>
            {zoneLabel(z)}
          </option>
        ))}
      </Select>
    );
  }

  return (
    <div className="flex items-center gap-2 text-label text-ink-2">
      <Clock size={16} aria-hidden className="shrink-0 text-ink-3" />
      {loading ? (
        <span className="text-ink-3">시간대를 찾는 중…</span>
      ) : (
        <span>
          시간대 <span className="font-semibold text-ink">{zoneLabel(timeZone)}</span>
        </span>
      )}
      <button
        type="button"
        onClick={onEdit}
        className="ml-auto text-label font-semibold text-ink-3 underline underline-offset-3 hover:text-ink-2"
      >
        바꾸기
      </button>
    </div>
  );
}

/** "Asia/Tokyo" → "일본 표준시 (Asia/Tokyo)" */
function zoneLabel(tz: string): string {
  try {
    const name = new Intl.DateTimeFormat("ko-KR", { timeZone: tz, timeZoneName: "long" })
      .formatToParts(new Date())
      .find((p) => p.type === "timeZoneName")?.value;
    return name ? `${name} (${tz})` : tz;
  } catch {
    return tz;
  }
}
