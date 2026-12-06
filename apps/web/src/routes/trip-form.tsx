import { useQuery } from "@tanstack/react-query";
import {
  type CurrencyCode,
  currencies,
  currencyInfo,
  guessCurrency,
  MAX_STAYS,
  type StayInput,
  type TripInput,
  timeZoneLookupSchema,
} from "@travel/shared";
import { Clock, MapPin, X } from "lucide-react";
import { type FormEvent, type ReactNode, useMemo, useState } from "react";
import { apiGet } from "../api.ts";
import { Button, IconButton } from "../ui/button.tsx";
import { DateRangeField } from "../ui/date-range.tsx";
import { Select, TextField } from "../ui/field.tsx";
import {
  type PickedPlace,
  PlaceSearchBox,
  type SearchUnavailable,
  unavailableText,
} from "../ui/place-field.tsx";
import { SelectMenu } from "../ui/select-menu.tsx";
import { StayAddForm, StayList } from "../ui/stays.tsx";
import { tripDates } from "../ui/trip-item.tsx";

/*
 * 여행 폼: 새 여행(/trips/new)과 여행 수정(/trips/:id/edit)이 함께 쓴다.
 * 여행지(구글 지도 지역 검색 → 좌표·시간대 자동) → 시간대 → 여행 이름(여행지로 미리 채움) → 기간.
 */

const MAX_DAYS = 60;
const browserZone = Intl.DateTimeFormat().resolvedOptions().timeZone;

export type Destination = {
  name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
};

/** 수정할 때 채워 넣을 값 */
export type TripFormInitial = {
  destination: Destination;
  name: string;
  startDate: string;
  endDate: string;
  timeZone: string;
  currency: CurrencyCode;
  fxRate: number | null;
};

export function TripForm({
  initial,
  submitLabel,
  pending,
  notice,
  onSubmit,
  withStays = false,
}: {
  /** 새 여행: 숙소를 미리 넣어 함께 만든다 (수정에서는 여행 화면의 '숙소'에서 관리) */
  withStays?: boolean;
  initial?: TripFormInitial;
  submitLabel: string;
  pending: boolean;
  /** 제출 실패 안내 등 버튼 위에 둘 것 */
  notice?: ReactNode;
  onSubmit: (input: TripInput) => void;
}) {
  const [destination, setDestination] = useState<Destination | null>(initial?.destination ?? null);
  const [searchOff, setSearchOff] = useState<SearchUnavailable | null>(null);
  const [manualDest, setManualDest] = useState("");
  const [name, setName] = useState(initial?.name ?? "");
  const [nameTouched, setNameTouched] = useState(Boolean(initial));
  const [startDate, setStartDate] = useState(initial?.startDate ?? "");
  const [endDate, setEndDate] = useState(initial?.endDate ?? "");
  // 수정이면 저장된 시간대를 그대로 쓴다 (여행지를 다시 고르면 새로 찾는다)
  const [zoneOverride, setZoneOverride] = useState<string | null>(initial?.timeZone ?? null);
  const [editZone, setEditZone] = useState(false);
  const [showErrors, setShowErrors] = useState(false);
  const [stays, setStays] = useState<Array<StayInput & { key: string }>>([]);
  // 숙소의 묵는 기간은 여행 기간을 고른 뒤에 고른다
  const stayBounds = startDate && endDate ? { min: startDate, max: endDate } : null;

  // 여행지를 고르면 그 좌표의 시간대를 찾는다 (모르면 직접 고른다)
  const zone = useQuery({
    queryKey: ["timezone", destination?.lat, destination?.lng],
    queryFn: () =>
      apiGet(
        `/api/places/timezone?lat=${destination?.lat}&lng=${destination?.lng}`,
        timeZoneLookupSchema,
      ),
    // 시간대를 이미 알면(수정, 직접 고름) 다시 찾지 않는다
    enabled: zoneOverride === null && destination?.lat != null && destination.lng != null,
    staleTime: Number.POSITIVE_INFINITY,
  });
  const detectedZone = zone.data?.timeZone ?? null;
  const timeZone = zoneOverride ?? detectedZone ?? browserZone;
  // 현지 통화: 직접 고르기 전에는 시간대로 추정
  const [currencyPick, setCurrencyPick] = useState<CurrencyCode | null>(initial?.currency ?? null);
  const currency = currencyPick ?? guessCurrency(timeZone);
  const [rateText, setRateText] = useState(initial?.fxRate != null ? String(initial.fxRate) : "");
  const rateValue = Number(rateText.replace(/,/g, ""));
  const zoneUnknown = destination !== null && zone.isSuccess && !detectedZone;

  const destName = searchOff ? manualDest.trim() : (destination?.name ?? "");
  const days =
    startDate && endDate && endDate >= startDate ? tripDates(startDate, endDate).length : 0;

  const errors = {
    destination: destName ? null : "여행지를 골라 주세요.",
    name: name.trim() ? null : "여행 이름을 입력해 주세요.",
    dates:
      !startDate || !endDate
        ? "여행 기간을 골라 주세요."
        : endDate < startDate
          ? "끝나는 날이 시작하는 날보다 빠를 수 없어요."
          : days > MAX_DAYS
            ? `여행 기간은 ${MAX_DAYS}일까지예요.`
            : null,
    rate:
      currency === "KRW" || !rateText.trim() || (rateValue > 0 && rateValue <= 1_000_000)
        ? null
        : "환율은 0보다 큰 숫자로 적어 주세요.",
  };
  const valid = Object.values(errors).every((e) => e === null);

  function pickDestination(p: PickedPlace) {
    setDestination({ name: p.placeName, address: p.address, lat: p.placeLat, lng: p.placeLng });
    setZoneOverride(null);
    setEditZone(false);
    if (!nameTouched) setName(`${p.placeName} 여행`);
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    if (!valid) return;
    onSubmit({
      name: name.trim(),
      startDate,
      endDate,
      destinationName: destName,
      destinationLat: searchOff ? null : (destination?.lat ?? null),
      destinationLng: searchOff ? null : (destination?.lng ?? null),
      timeZone,
      currency,
      fxRate: currency !== "KRW" && rateText.trim() ? rateValue : null,
      ...(withStays && stays.length > 0 ? { stays: stays.map(({ key: _key, ...s }) => s) } : {}),
    });
  }

  const err = (k: keyof typeof errors) => (showErrors ? (errors[k] ?? undefined) : undefined);

  return (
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
          loading={zoneOverride === null && zone.isFetching}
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

      <DateRangeField
        label="기간"
        value={startDate && endDate ? { start: startDate, end: endDate } : null}
        onChange={(r) => {
          setStartDate(r.start);
          setEndDate(r.end);
          // 새 여행 기간 밖이 된 숙소 기간은 지운다 (숙소는 그대로)
          setStays((list) =>
            list.map((s) =>
              s.checkIn && s.checkOut && (s.checkIn < r.start || s.checkOut > r.end)
                ? { ...s, checkIn: null, checkOut: null }
                : s,
            ),
          );
        }}
        maxDays={MAX_DAYS}
        error={err("dates")}
      />

      <div className="flex flex-col gap-1.5">
        <span className="text-label font-medium text-ink-2">현지 통화</span>
        <SelectMenu
          block
          label="현지 통화"
          value={currency}
          onChange={(c) => {
            setCurrencyPick(c);
            if (c !== currency) setRateText("");
          }}
          options={currencies.map((c) => ({ value: c.code, label: `${c.code} · ${c.name}` }))}
        />
        <p className="text-caption text-ink-3">경비를 기록할 때 기본 통화예요.</p>
      </div>

      {currency !== "KRW" && (
        <TextField
          label={`내 환율: 1${currencyInfo(currency).name}는 몇 원?`}
          optional
          inputMode="decimal"
          value={rateText}
          onChange={(e) => setRateText(e.target.value)}
          placeholder="예: 9.12"
          error={err("rate")}
          hint="환전한 실제 환율을 넣으면 앞으로 기록하는 경비를 그 환율로 계산해요(이미 적은 경비는 그대로). 비워 두면 매일 자동 환율을 써요."
        />
      )}

      {withStays && (
        <section aria-labelledby="trip-stays-title" className="flex flex-col gap-3">
          <div>
            <h2 id="trip-stays-title" className="text-label font-medium text-ink-2">
              숙소 <span className="font-normal text-ink-3">(선택)</span>
            </h2>
            <p className="mt-0.5 text-caption text-ink-3">
              저장해 두면 일정에 숙소를 장소로 바로 넣을 수 있어요. 나중에 여행 화면에서도 추가할 수
              있어요.
            </p>
          </div>
          {stays.length > 0 && (
            <StayList
              stays={stays}
              bounds={stayBounds}
              onRemove={(key) => setStays((list) => list.filter((s) => s.key !== key))}
              onEdit={(key, edit) =>
                setStays((list) => list.map((s) => (s.key === key ? { ...s, ...edit } : s)))
              }
            />
          )}
          {stays.length < MAX_STAYS && (
            <StayAddForm
              bounds={stayBounds}
              onAdd={(s) => setStays((list) => [...list, { ...s, key: crypto.randomUUID() }])}
            />
          )}
        </section>
      )}

      {notice}

      <Button type="submit" size="lg" block loading={pending}>
        {submitLabel}
      </Button>
    </form>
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
