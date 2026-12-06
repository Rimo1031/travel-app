import {
  closestCenter,
  DndContext,
  type DragEndEvent,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
} from "@dnd-kit/core";
import { restrictToParentElement, restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { type QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type CurrencyCode,
  dayBookends,
  expenseCategoryOfItem,
  formatMoney,
  type ItemCategory,
  type PackingLeg,
  type StayPlace,
  type Trip,
  type TripItem,
  tripItemListSchema,
  tripItemSchema,
  tripSchema,
} from "@travel/shared";
import {
  ArrowUpDown,
  BedDouble,
  CalendarDays,
  CalendarPlus,
  CalendarSync,
  Check,
  ChevronLeft,
  EllipsisVertical,
  GripVertical,
  Luggage,
  Pencil,
  Plus,
  Trash2,
  Undo2,
  WalletCards,
} from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError, apiGet, apiSend } from "../api.ts";
import { Button, IconButton } from "../ui/button.tsx";
import { cn } from "../ui/cn.ts";
import { DaySummaryCard, hasSummaryItems } from "../ui/day-summary.tsx";
import { Dialog } from "../ui/dialog.tsx";
import { EmptyState, Notice, Skeleton } from "../ui/feedback.tsx";
import { TextArea, TextField } from "../ui/field.tsx";
import { useGoogleMaps } from "../ui/google-maps.ts";
import { Menu } from "../ui/menu.tsx";
import { PlaceField, type PlaceValue, placeFields } from "../ui/place-field.tsx";
import { SelectMenu } from "../ui/select-menu.tsx";
import { Sheet } from "../ui/sheet.tsx";
import { StayPresets, StaysSheet, stayLabel, stayPlace, useStays } from "../ui/stays.tsx";
import { DayTabs } from "../ui/tabs.tsx";
import {
  awaitingDescription,
  CategoryIcon,
  categories,
  formatDate,
  formatShortDate,
  ItemPlaceLine,
  PlaceLinks,
  tripDates,
} from "../ui/trip-item.tsx";
import { type MapStop, TripMap } from "../ui/trip-map.tsx";
import { BulkAddSheet } from "./bulk-add.tsx";
import {
  ExpenseSheet,
  ExpensesDay,
  ExpensesSummary,
  type ExpenseTarget,
  expensesKey,
  useExpenses,
} from "./expenses.tsx";
import { MoveDaySheet, type MoveWhere } from "./move-day.tsx";
import { PackingView } from "./packing.tsx";

/*
 * 여행 화면: /trips/:tripId(/day/:n) 일정, /trips/:tripId/expenses(/day/:n) 경비, /trips/:tripId/packing 준비물.
 * 날짜 탭 + 그날 일정(시각 없이 순서). 손잡이를 끌어 순서를 바꾸고, 누르면 시트에서 편집한다.
 */

const itemsKey = (tripId: string) => ["trip-items", tripId] as const;

/** 옮긴 뒤 알림: 되돌리기는 원래 날의 원래 자리로 다시 옮긴다 (풀린 방문함은 되살리지 않는다) */
type MovedNotice = {
  itemId: string;
  title: string;
  fromDate: string;
  fromIndex: number;
  toDate: string;
};

function dayItemsOf(all: TripItem[], date: string): TripItem[] {
  return all.filter((i) => i.date === date).sort((a, b) => a.position - b.position);
}

/** 일정을 고치거나 옮긴 뒤: 일정·홈, 연결된 경비(날짜가 따라 옮겨진다), 하루 요약 */
function invalidateAfterMove(queryClient: QueryClient, tripId: string) {
  void queryClient.invalidateQueries({ queryKey: itemsKey(tripId) });
  void queryClient.invalidateQueries({ queryKey: ["home"] });
  void queryClient.invalidateQueries({ queryKey: expensesKey(tripId) });
  void queryClient.invalidateQueries({ queryKey: ["day-summary", tripId] });
}

export function TripPage({
  view = "plan",
  summary = false,
  prep = false,
  packingLeg,
}: {
  view?: "plan" | "expenses" | "packing";
  /** 경비의 '전체' 요약 탭 */
  summary?: boolean;
  /** 경비의 '준비' 탭 (여행 전에 쓴 돈) */
  prep?: boolean;
  /** 준비물 단계. 없으면 여행지 날짜로: 출발 전엔 출발할 때, 그 뒤엔 돌아올 때 */
  packingLeg?: PackingLeg;
}) {
  const { tripId = "", day } = useParams();
  const navigate = useNavigate();
  const [editing, setEditing] = useState<TripItem | null>(null);
  const [adding, setAdding] = useState(false);
  const [staysOpen, setStaysOpen] = useState(false);
  // 일정 옮기기 모드(순서 바꾸기·다른 날로 옮기기): 켜야 손잡이가 보이고 끌 수 있다 (날짜를 바꾸면 꺼진다)
  const [reordering, setReordering] = useState(false);
  // '다른 날로 옮기기' 시트의 일정, 옮긴 뒤 알림(되돌리기·그날 보기)
  const [moving, setMoving] = useState<TripItem | null>(null);
  const [moved, setMoved] = useState<MovedNotice | null>(null);
  const queryClient = useQueryClient();
  const stays = useStays(tripId);
  const expenses = useExpenses(tripId);
  // '이 일정 경비 기록'으로 여는 경비 시트
  const [expenseTarget, setExpenseTarget] = useState<ExpenseTarget | null>(null);
  // 지도와 목록이 함께 강조하는 일정
  const [activeId, setActiveId] = useState<string | null>(null);
  const { libs: mapLibs, error: mapError } = useGoogleMaps();
  const mapOn = view === "plan" && (mapLibs !== null || mapError);

  const trip = useQuery({
    queryKey: ["trip", tripId],
    queryFn: () => apiGet(`/api/trips/${tripId}`, tripSchema),
    retry: (n, err) => !(err instanceof ApiError && err.status < 500) && n < 2,
  });
  const items = useQuery({
    queryKey: itemsKey(tripId),
    queryFn: async () => (await apiGet(`/api/trips/${tripId}/items`, tripItemListSchema)).items,
    enabled: trip.isSuccess,
    // 방금 넣은 식사·관광 장소의 설명은 서버가 뒤에서 만든다: 만들어지는 동안만 잠깐씩 다시 불러온다
    refetchInterval: (q) => (awaitingDescription(q.state.data ?? []) ? 5_000 : false),
  });
  // 다른 날로 옮기기 (되돌리기도 같은 API). 서버가 방문함을 풀고 연결된 경비 날짜도 옮기므로
  // 일정·경비·홈·하루 요약(바뀐 날은 다음에 열 때 다시 만든다)을 새로 불러온다
  const moveDay = useMutation({
    mutationFn: (v: { itemId: string; date: string; index: number }) =>
      apiSend(
        "POST",
        `/api/items/${v.itemId}/move`,
        { date: v.date, index: v.index },
        tripItemListSchema,
      ),
    onSuccess: () => invalidateAfterMove(queryClient, tripId),
  });

  if (trip.error instanceof ApiError && (trip.error.status === 404 || trip.error.status === 400)) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-10 md:px-8">
        <EmptyState
          icon={<CalendarPlus size={24} aria-hidden />}
          title="여행을 찾을 수 없어요"
          description="지워졌거나 주소가 바뀌었을 수 있어요. 여행 목록에서 다시 골라 주세요."
          action={
            <Link
              to="/trips"
              className="text-label font-semibold text-primary-ink underline underline-offset-3"
            >
              여행 목록으로
            </Link>
          }
        />
      </main>
    );
  }

  if (!trip.data) {
    return (
      <main className="mx-auto max-w-2xl px-5 py-8 md:px-8">
        {trip.isError ? (
          <Notice
            tone="danger"
            title="여행을 불러오지 못했어요"
            action={
              <Button size="sm" variant="ghost" onClick={() => trip.refetch()}>
                다시 시도
              </Button>
            }
          >
            인터넷 연결을 확인한 뒤 다시 시도해 주세요.
          </Notice>
        ) : (
          <TripSkeleton />
        )}
      </main>
    );
  }

  const t = trip.data;
  const dates = tripDates(t.startDate, t.endDate);
  const dayIndex = clampDay(day ? Number(day) : defaultDay(t, dates), dates.length);
  const date = dates[dayIndex - 1] as string;
  const dayItems = dayItemsOf(items.data ?? [], date);
  // 지도 핀: 좌표가 있는 일정만, 번호는 목록 순서
  const stops: MapStop[] = dayItems.flatMap((item, i) =>
    item.placeLat != null && item.placeLng != null
      ? [{ id: item.id, order: i + 1, title: item.title, lat: item.placeLat, lng: item.placeLng }]
      : [],
  );
  const unmapped = dayItems.length - stops.length;
  // 하루 앞뒤의 기본 숙소 줄 (DB에 없는 표시 전용, 규칙은 shared의 dayBookends)
  const bookends = dayBookends({
    startDate: t.startDate,
    endDate: t.endDate,
    date,
    dayItems,
    allItems: items.data ?? [],
    stays: stays.data ?? [],
  });
  // 일정 옮기기 모드에서 다른 날로 옮기기도 하므로 일정이 하나여도 켤 수 있다 (끌기는 둘 이상일 때 의미가 있다)
  const reorderable = items.isSuccess && dayItems.length > 0;

  function moveToDay(item: TripItem, toDate: string, where: MoveWhere) {
    const fromIndex = dayItemsOf(items.data ?? [], item.date).findIndex((i) => i.id === item.id);
    moveDay.mutate(
      { itemId: item.id, date: toDate, index: where === "first" ? 0 : Number.MAX_SAFE_INTEGER },
      {
        onSuccess: () => {
          setMoving(null);
          setMoved({ itemId: item.id, title: item.title, fromDate: item.date, fromIndex, toDate });
        },
      },
    );
  }

  function undoMove(m: MovedNotice) {
    moveDay.mutate(
      { itemId: m.itemId, date: m.fromDate, index: Math.max(m.fromIndex, 0) },
      { onSuccess: () => setMoved(null) },
    );
  }
  const destination =
    t.destinationLat != null && t.destinationLng != null
      ? { lat: t.destinationLat, lng: t.destinationLng }
      : null;

  const base = view === "expenses" ? `/trips/${t.id}/expenses` : `/trips/${t.id}`;
  const showSummary = view === "expenses" && summary;
  const showPrep = view === "expenses" && prep;
  const tabValue = showSummary ? "all" : showPrep ? "prep" : String(dayIndex);
  // 일정 행에 보일 연결된 경비 합계 (통화별)
  const spentByItem = new Map<string, Map<CurrencyCode, number>>();
  for (const e of expenses.data ?? []) {
    if (!e.tripItemId) continue;
    const m = spentByItem.get(e.tripItemId) ?? new Map<CurrencyCode, number>();
    m.set(e.currency, (m.get(e.currency) ?? 0) + e.amount);
    spentByItem.set(e.tripItemId, m);
  }
  const spentText = (id: string) => {
    const m = spentByItem.get(id);
    return m ? [...m].map(([c, n]) => formatMoney(n, c)).join(" · ") : undefined;
  };

  function selectFromMap(id: string) {
    setActiveId(id);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    document
      .querySelector(`[data-item-id="${id}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <main
      className={cn("mx-auto max-w-2xl px-5 pt-4 pb-10 md:px-8 md:pt-8", mapOn && "lg:max-w-6xl")}
    >
      <Link
        to="/trips"
        className="-ml-2 inline-flex items-center gap-0.5 rounded-sm px-2 py-1.5 text-label font-semibold text-ink-3 hover:text-ink"
      >
        <ChevronLeft size={18} aria-hidden />
        여행 목록
      </Link>
      <header className="mt-2 flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-headline font-bold text-ink">{t.name}</h1>
          <p className="tabular mt-0.5 text-label text-ink-3">
            {formatDate(t.startDate, false)} – {formatDate(t.endDate, false)} · {t.destinationName}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <Button
            variant="ghost"
            icon={BedDouble}
            onClick={() => setStaysOpen(true)}
            aria-label={`숙소 ${stays.data?.length ?? 0}곳`}
          >
            숙소
            {(stays.data?.length ?? 0) > 0 && (
              <span className="tabular text-ink-3">{stays.data?.length}</span>
            )}
          </Button>
          <TripActions trip={t} itemCount={items.data?.length ?? null} />
        </div>
      </header>

      <nav aria-label="보기" className="mt-5 flex w-full gap-1 rounded-md bg-subtle p-1 sm:w-96">
        {(
          [
            ["plan", "일정", CalendarDays, `/trips/${t.id}/day/${dayIndex}`],
            ["expenses", "경비", WalletCards, `/trips/${t.id}/expenses/day/${dayIndex}`],
            ["packing", "준비물", Luggage, `/trips/${t.id}/packing`],
          ] as const
        ).map(([v, label, Icon, to]) => (
          <Link
            key={v}
            to={to}
            replace
            aria-current={view === v ? "page" : undefined}
            onClick={() => setReordering(false)}
            className={cn(
              "inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-sm text-label font-semibold transition-colors duration-150",
              view === v ? "bg-bg text-ink shadow-raised" : "text-ink-3 hover:text-ink",
            )}
          >
            <Icon size={16} aria-hidden />
            {label}
          </Link>
        ))}
      </nav>

      {view === "packing" ? (
        <section aria-label="준비물" className="mt-6">
          <PackingView trip={t} leg={packingLeg ?? defaultPackingLeg(t)} />
        </section>
      ) : (
        <>
          <div className="mt-4">
            <DayTabs
              idPrefix="trip"
              label="여행 날짜"
              value={tabValue}
              onChange={(id) => {
                setReordering(false);
                navigate(id === "all" || id === "prep" ? `${base}/${id}` : `${base}/day/${id}`, {
                  replace: true,
                });
              }}
              tabs={[
                ...(view === "expenses"
                  ? [
                      { id: "all", label: "전체", sublabel: "요약" },
                      { id: "prep", label: "준비", sublabel: "여행 전" },
                    ]
                  : []),
                ...dates.map((d, i) => ({
                  id: String(i + 1),
                  label: `${i + 1}일차`,
                  sublabel: formatShortDate(d),
                })),
              ]}
            />
          </div>

          <section
            id={`trip-panel-${tabValue}`}
            role="tabpanel"
            aria-labelledby={`trip-tab-${tabValue}`}
            className={cn(
              "mt-6",
              mapOn &&
                "lg:grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:items-start lg:gap-8",
            )}
          >
            {mapOn && (
              <div className="mb-5 lg:sticky lg:top-20 lg:mb-0">
                <TripMap
                  key={date}
                  stops={stops}
                  center={destination}
                  activeId={activeId}
                  onSelect={selectFromMap}
                  className="h-56 md:h-72 lg:h-[calc(100dvh-8rem)]"
                />
                {unmapped > 0 && dayItems.length > 0 && (
                  <p className="mt-2 text-caption text-ink-3">
                    장소 좌표가 없는 일정 {unmapped}개는 지도에 없어요. 일정을 눌러 장소를 검색해
                    고르면 보여요.
                  </p>
                )}
              </div>
            )}
            {view === "expenses" ? (
              showSummary ? (
                <ExpensesSummary trip={t} dates={dates} />
              ) : (
                <ExpensesDay
                  trip={t}
                  dates={dates}
                  date={showPrep ? null : date}
                  items={items.data ?? []}
                />
              )
            ) : (
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  <h2 className="text-subtitle font-semibold whitespace-nowrap text-ink">
                    {formatDate(date)}
                    {dayItems.length > 0 && (
                      <span className="tabular ml-1.5 text-label font-normal text-ink-3">
                        · {dayItems.length}개
                      </span>
                    )}
                  </h2>
                  {/* 좁은 화면에서 다음 줄로 넘어가도 오른쪽에 붙인다 */}
                  <div className="ml-auto flex items-center gap-1">
                    {reorderable && reordering ? (
                      <Button icon={Check} onClick={() => setReordering(false)}>
                        완료
                      </Button>
                    ) : (
                      <>
                        {reorderable && (
                          <Button
                            variant="ghost"
                            icon={ArrowUpDown}
                            onClick={() => setReordering(true)}
                          >
                            일정 옮기기
                          </Button>
                        )}
                        <Button icon={Plus} onClick={() => setAdding(true)}>
                          일정 추가
                        </Button>
                      </>
                    )}
                  </div>
                </div>
                {reorderable && reordering && (
                  <p className="mb-2 text-caption text-ink-3" role="status">
                    손잡이를 끌어 순서를 바꾸고, 오른쪽 달력 버튼으로 다른 날로 옮겨요.
                  </p>
                )}
                {moved && moved.fromDate === date && (
                  <div className="mb-3">
                    <Notice
                      tone={moveDay.isError && !moving ? "danger" : "success"}
                      title={`'${moved.title}'을(를) ${dates.indexOf(moved.toDate) + 1}일차로 옮겼어요`}
                      action={
                        <div className="flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            icon={Undo2}
                            loading={moveDay.isPending && !moving}
                            onClick={() => undoMove(moved)}
                          >
                            되돌리기
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => {
                              setMoved(null);
                              navigate(`/trips/${t.id}/day/${dates.indexOf(moved.toDate) + 1}`);
                            }}
                          >
                            그날 보기
                          </Button>
                        </div>
                      }
                    >
                      {moveDay.isError && !moving
                        ? "되돌리지 못했어요. 잠시 후 다시 시도해 주세요."
                        : "방문함 체크는 풀리고, 연결된 경비도 그날로 옮겨졌어요."}
                    </Notice>
                  </div>
                )}

                {items.isPending ? (
                  <ListSkeleton />
                ) : items.isError ? (
                  <Notice
                    tone="danger"
                    title="일정을 불러오지 못했어요"
                    action={
                      <Button size="sm" variant="ghost" onClick={() => items.refetch()}>
                        다시 시도
                      </Button>
                    }
                  />
                ) : dayItems.length === 0 ? (
                  <EmptyState
                    icon={<CalendarPlus size={24} aria-hidden />}
                    title="이 날은 아직 일정이 없어요"
                    description="위의 '일정 추가'에서 가고 싶은 곳을 여러 개 골라 한 번에 넣을 수 있어요. 순서는 나중에 끌어서 바꿀 수 있어요."
                  />
                ) : (
                  <>
                    {/* 옮기는 동안은 숨긴다: 끌 때마다 다시 만들지 않고, 완료 뒤 한 번만 새로 받는다 */}
                    {!(reorderable && reordering) && hasSummaryItems(dayItems) && (
                      <DaySummaryCard
                        tripId={t.id}
                        date={date}
                        loadingText="AI가 이 날 일정을 요약하는 중이에요"
                        className="mb-3"
                      />
                    )}
                    {bookends.depart && (
                      <StayBookendRow
                        kind="depart"
                        tripId={t.id}
                        place={bookends.depart.place}
                        linksHidden={reorderable && reordering}
                      />
                    )}
                    <SortableDay
                      key={date}
                      tripId={t.id}
                      date={date}
                      items={dayItems}
                      onOpen={setEditing}
                      activeId={activeId}
                      onActive={setActiveId}
                      reordering={reorderable && reordering}
                      spentText={spentText}
                      onMoveDay={(item) => {
                        moveDay.reset();
                        setMoving(item);
                      }}
                    />
                    {bookends.return && (
                      <StayBookendRow
                        kind="return"
                        tripId={t.id}
                        place={bookends.return.place}
                        linksHidden={reorderable && reordering}
                      />
                    )}
                  </>
                )}
              </div>
            )}
          </section>
        </>
      )}

      <StaysSheet trip={t} open={staysOpen} onClose={() => setStaysOpen(false)} />
      <MoveDaySheet
        item={moving}
        dates={dates}
        items={items.data ?? []}
        pending={moveDay.isPending}
        error={
          moving && moveDay.isError
            ? moveDay.error instanceof ApiError
              ? moveDay.error.message
              : "인터넷 연결을 확인한 뒤 다시 시도해 주세요."
            : null
        }
        onPick={(d, where) => moving && moveToDay(moving, d, where)}
        onClose={() => {
          setMoving(null);
          // 시트에서 난 오류가 옮긴 뒤 알림의 '되돌리지 못했어요'로 보이지 않게
          moveDay.reset();
        }}
      />
      <EditSheet
        trip={t}
        dates={dates}
        item={editing}
        onClose={() => setEditing(null)}
        onRecordExpense={(item) => {
          setEditing(null);
          setExpenseTarget({
            expense: null,
            draft: {
              date: item.date,
              title: item.title,
              category: expenseCategoryOfItem(item.category),
              tripItemId: item.id,
            },
          });
        }}
      />
      <ExpenseSheet
        trip={t}
        dates={dates}
        date={date}
        items={items.data ?? []}
        target={expenseTarget}
        onClose={() => setExpenseTarget(null)}
      />
      <BulkAddSheet
        open={adding}
        onClose={() => setAdding(false)}
        trip={t}
        date={date}
        dayIndex={dayIndex}
      />
    </main>
  );
}

/* ── 여행 관리 (케밥 ⋯ 메뉴) ─────────────────────────────────────── */

/**
 * 제목 옆 케밥(⋯) → 버튼 아래 메뉴: 여행 수정(/trips/:id/edit), 여행 삭제.
 * 삭제는 되돌릴 수 없으니 무엇이 지워지는지 보여 주는 확인 창을 한 번 더 띄운다.
 */
function TripActions({ trip, itemCount }: { trip: Trip; itemCount: number | null }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);

  const remove = useMutation({
    mutationFn: () => apiSend("DELETE", `/api/trips/${trip.id}`),
    onSuccess: () => {
      queryClient.removeQueries({ queryKey: ["trip", trip.id] });
      queryClient.removeQueries({ queryKey: itemsKey(trip.id) });
      void queryClient.invalidateQueries({ queryKey: ["home"] });
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
      navigate("/", { replace: true });
    },
  });

  function close() {
    setConfirming(false);
    remove.reset();
  }

  return (
    <>
      <Menu
        label="여행 관리"
        icon={EllipsisVertical}
        items={[
          {
            label: "여행 수정",
            icon: Pencil,
            hint: "이름·기간·여행지",
            to: `/trips/${trip.id}/edit`,
          },
          { label: "여행 삭제", icon: Trash2, tone: "danger", onSelect: () => setConfirming(true) },
        ]}
      />
      <Dialog open={confirming} onClose={close} label="여행 삭제 확인">
        <div className="pt-2">
          <p className="pr-8 text-title font-bold text-ink">이 여행을 삭제할까요?</p>
          <p className="mt-2 text-body text-ink-2">
            <span className="font-semibold text-ink">‘{trip.name}’</span> 여행을 지우면{" "}
            {itemCount ? `일정 ${itemCount}개와 ` : "이 여행의 "}경비·숙소·준비물도 함께 지워져요.
            되돌릴 수 없어요.
          </p>
          {remove.isError && (
            <div className="mt-4">
              <Notice tone="danger" title="여행을 삭제하지 못했어요">
                잠시 후 다시 시도해 주세요.
              </Notice>
            </div>
          )}
          <div className="mt-6 flex flex-col gap-2">
            <Button
              variant="danger"
              icon={Trash2}
              block
              size="lg"
              loading={remove.isPending}
              onClick={() => remove.mutate()}
            >
              여행 삭제
            </Button>
            <Button variant="ghost" block onClick={close}>
              취소
            </Button>
          </div>
        </div>
      </Dialog>
    </>
  );
}

/* ── 끌어서 순서 바꾸기 ──────────────────────────────────────────── */

function SortableDay({
  tripId,
  date,
  items,
  onOpen,
  activeId,
  onActive,
  reordering,
  spentText,
  onMoveDay,
}: {
  spentText?: (itemId: string) => string | undefined;
  /** 일정 옮기기 모드의 '다른 날로 옮기기' */
  onMoveDay: (item: TripItem) => void;
  /** 일정 옮기기 모드 (손잡이 보이기·끌기) */
  reordering: boolean;
  tripId: string;
  date: string;
  items: TripItem[];
  onOpen: (item: TripItem) => void;
  /** 지도와 함께 강조할 일정 */
  activeId: string | null;
  onActive: (id: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const [error, setError] = useState(false);
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const move = useMutation({
    mutationFn: (v: { itemId: string; index: number }) =>
      apiSend("POST", `/api/items/${v.itemId}/move`, { date, index: v.index }, tripItemListSchema),
    onMutate: async ({ itemId, index }) => {
      setError(false);
      await queryClient.cancelQueries({ queryKey: itemsKey(tripId) });
      const prev = queryClient.getQueryData<TripItem[]>(itemsKey(tripId));
      const from = items.findIndex((i) => i.id === itemId);
      const reordered = arrayMove(items, from, index).map((i, position) => ({ ...i, position }));
      queryClient.setQueryData<TripItem[]>(itemsKey(tripId), (all = []) => [
        ...all.filter((i) => i.date !== date),
        ...reordered,
      ]);
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(itemsKey(tripId), ctx.prev);
      setError(true);
    },
    onSuccess: (res) => {
      queryClient.setQueryData<TripItem[]>(itemsKey(tripId), (all = []) => [
        ...all.filter((i) => i.date !== date),
        ...res.items,
      ]);
      void queryClient.invalidateQueries({ queryKey: ["home"] });
      // 요약은 일정 순서를 따른다
      void queryClient.invalidateQueries({ queryKey: ["day-summary", tripId, date] });
    },
  });

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return;
    const index = items.findIndex((i) => i.id === over.id);
    move.mutate({ itemId: String(active.id), index });
  }

  const titleOf = (id: string | number) => items.find((i) => i.id === id)?.title ?? "일정";
  const positionOf = (id: string | number) => items.findIndex((i) => i.id === id) + 1;

  return (
    <>
      {error && (
        <div className="mb-3">
          <Notice tone="danger" title="순서를 저장하지 못했어요">
            원래 순서로 되돌렸어요. 잠시 후 다시 시도해 주세요.
          </Notice>
        </div>
      )}
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        modifiers={[restrictToVerticalAxis, restrictToParentElement]}
        onDragEnd={onDragEnd}
        accessibility={{
          screenReaderInstructions: {
            draggable:
              "순서를 바꾸려면 스페이스바를 누르고, 위·아래 화살표로 옮긴 뒤 스페이스바로 놓으세요. 취소하려면 Esc를 누르세요.",
          },
          announcements: {
            onDragStart: ({ active }) =>
              `${titleOf(active.id)}을(를) 들었어요. ${positionOf(active.id)}번째.`,
            onDragOver: ({ active, over }) =>
              over
                ? `${titleOf(active.id)}: ${positionOf(over.id)}번째 자리`
                : `${titleOf(active.id)}: 목록 밖`,
            onDragEnd: ({ active, over }) =>
              over
                ? `${titleOf(active.id)}을(를) ${positionOf(over.id)}번째에 놓았어요.`
                : "놓지 않았어요.",
            onDragCancel: ({ active }) => `${titleOf(active.id)} 옮기기를 취소했어요.`,
          },
        }}
      >
        <SortableContext items={items.map((i) => i.id)} strategy={verticalListSortingStrategy}>
          <ol className="flex flex-col">
            {items.map((item, i) => (
              <SortableRow
                key={item.id}
                item={item}
                order={i + 1}
                active={item.id === activeId}
                onActive={onActive}
                reordering={reordering}
                spent={spentText?.(item.id)}
                onOpen={() => onOpen(item)}
                onMoveDay={() => onMoveDay(item)}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </>
  );
}

/**
 * 하루 앞뒤의 기본 숙소 줄 ("숙소에서 출발" / "숙소로 돌아가기"). DB에 없는 표시 전용이라
 * 번호·편집·순서 바꾸기·지도 핀이 없고, 지도·길찾기만 있다. 숙소를 모르면 '숙소 미정'.
 */
function StayBookendRow({
  kind,
  tripId,
  place,
  linksHidden,
}: {
  kind: "depart" | "return";
  tripId: string;
  place: StayPlace | null;
  linksHidden: boolean;
}) {
  const title = kind === "depart" ? "숙소에서 출발" : "숙소로 돌아가기";
  // 지도·길찾기는 일정 항목 모양을 받는다: 표시 전용 가짜 항목
  const asItem: TripItem | null = place && {
    ...place,
    id: `${kind}-${tripId}`,
    tripId,
    date: "",
    position: 0,
    category: "stay",
    placeDescription: null,
    memo: null,
    visitedAt: null,
    updatedAt: "",
    title: `${title}: ${place.title}`,
  };
  return (
    <div
      className={cn(
        "flex items-center gap-1 border-line",
        kind === "depart" ? "border-b" : "border-t",
      )}
    >
      <div className="flex min-w-0 flex-1 items-start gap-3 py-3 pr-1 pl-1">
        <span aria-hidden className="w-5 shrink-0" />
        <span className="mt-0.5">
          <CategoryIcon category="stay" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold text-ink-2">{title}</span>
          <span className="mt-0.5 block truncate text-label text-ink-3">
            {place ? place.title : "숙소 미정"}
          </span>
        </span>
      </div>
      {asItem && !linksHidden && <PlaceLinks item={asItem} />}
    </div>
  );
}

function SortableRow({
  item,
  order,
  active,
  onActive,
  onOpen,
  reordering,
  spent,
  onMoveDay,
}: {
  reordering: boolean;
  onMoveDay: () => void;
  /** 이 일정에 연결된 경비 합계 (통화별 글자) */
  spent?: string;
  item: TripItem;
  /** 목록 순서 = 지도 핀 번호 */
  order: number;
  active: boolean;
  onActive: (id: string | null) => void;
  onOpen: () => void;
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: item.id, disabled: !reordering });

  return (
    <li
      ref={setNodeRef}
      data-item-id={item.id}
      onMouseEnter={() => onActive(item.id)}
      onMouseLeave={() => onActive(null)}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "relative flex items-center gap-1 border-b border-line bg-bg transition-colors duration-150 last:border-b-0",
        active && "bg-subtle",
        isDragging && "z-10 rounded-md border-transparent shadow-overlay",
      )}
    >
      {reordering && (
        <button
          ref={setActivatorNodeRef}
          type="button"
          aria-label={`${item.title} 순서 바꾸기`}
          className="flex h-12 w-8 shrink-0 cursor-grab touch-none items-center justify-center rounded-sm text-ink-3 hover:text-ink active:cursor-grabbing"
          {...attributes}
          {...listeners}
        >
          <GripVertical size={18} aria-hidden />
        </button>
      )}
      <button
        type="button"
        onClick={onOpen}
        disabled={reordering}
        className={cn(
          "flex min-w-0 flex-1 items-start gap-3 rounded-md py-3 pr-1 text-left transition-colors duration-150",
          reordering ? "pl-0" : "pl-1 hover:bg-subtle",
        )}
      >
        <span
          aria-hidden
          className={cn(
            "tabular mt-1.5 w-5 shrink-0 whitespace-nowrap text-right text-caption font-semibold",
            item.placeLat != null ? "text-primary-ink" : "text-ink-3",
          )}
        >
          {order}
        </span>
        <span className="mt-0.5">
          <CategoryIcon category={item.category} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block text-body font-semibold text-ink">{item.title}</span>
          <ItemPlaceLine item={item} />
          {item.memo && (
            <span className="mt-1 line-clamp-2 block text-label text-ink-2">{item.memo}</span>
          )}
          {spent && (
            <span className="tabular mt-1 flex items-center gap-1 text-caption text-ink-3">
              <WalletCards size={12} aria-hidden />
              <span className="sr-only">쓴 돈</span>
              {spent}
            </span>
          )}
        </span>
      </button>
      {reordering ? (
        <IconButton
          label={`${item.title} 다른 날로 옮기기`}
          icon={CalendarSync}
          onClick={onMoveDay}
        />
      ) : (
        <PlaceLinks item={item} />
      )}
    </li>
  );
}

/* ── 편집 시트 (추가는 bulk-add.tsx의 '일정 추가' 시트) ─────────────────── */

/** 방문함 체크박스 */
function VisitedCheckbox({
  visited: checked,
  pending,
  failed,
  onChange,
}: {
  visited: boolean;
  pending: boolean;
  failed: boolean;
  onChange: (visited: boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <label
        className={cn(
          "flex min-h-12 items-center gap-3 rounded-md border px-3.5 py-2.5 transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary",
          checked ? "border-primary bg-primary-soft" : "border-line-control hover:border-ink-3",
          pending && "opacity-70",
        )}
      >
        <input
          type="checkbox"
          className="sr-only"
          checked={checked}
          disabled={pending}
          onChange={(e) => onChange(e.target.checked)}
        />
        <span
          aria-hidden
          className={cn(
            "flex size-5 shrink-0 items-center justify-center rounded-sm border-2 transition-colors duration-150",
            checked ? "border-primary bg-primary text-white" : "border-ink-3 bg-bg",
          )}
        >
          {checked && <Check size={14} strokeWidth={3} />}
        </span>
        <span className="text-label font-semibold text-ink">방문함</span>
      </label>
      {failed && (
        <p role="alert" className="text-caption text-danger-ink">
          방문함을 저장하지 못했어요. 잠시 후 다시 눌러 주세요.
        </p>
      )}
    </div>
  );
}

function EditSheet({
  trip,
  dates,
  item,
  onClose,
  onRecordExpense,
}: {
  trip: Trip;
  dates: string[];
  item: TripItem | null;
  onClose: () => void;
  onRecordExpense: (item: TripItem) => void;
}) {
  return (
    <Sheet open={item !== null} onClose={onClose} title="일정 편집">
      {item && (
        <EditForm
          key={item.id}
          trip={trip}
          dates={dates}
          editing={item}
          onDone={onClose}
          onRecordExpense={() => onRecordExpense(item)}
        />
      )}
    </Sheet>
  );
}

function EditForm({
  trip,
  dates,
  editing,
  onDone,
  onRecordExpense,
}: {
  /** '이 일정 경비 기록': 이 시트를 닫고 이 일정이 연결된 경비 시트를 연다 */
  onRecordExpense: () => void;
  trip: Trip;
  dates: string[];
  editing: TripItem;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const stays = useStays(trip.id);
  const [title, setTitle] = useState(editing.title);
  const [category, setCategory] = useState<ItemCategory | null>(editing.category);
  const [place, setPlace] = useState<PlaceValue>({
    placeName: editing.placeName,
    address: editing.address,
    placeLat: editing.placeLat,
    placeLng: editing.placeLng,
    mapUrl: editing.mapUrl,
    description: editing.placeDescription,
  });
  const [memo, setMemo] = useState(editing.memo ?? "");
  const [itemDate, setItemDate] = useState(editing.date);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const done = () => {
    invalidateAfterMove(queryClient, trip.id);
    onDone();
  };

  const save = useMutation({
    mutationFn: async () => {
      const fields = {
        title: title.trim(),
        category,
        ...placeFields(place),
        memo: memo.trim() || null,
      };
      await apiSend("PATCH", `/api/items/${editing.id}`, fields, tripItemSchema);
      if (itemDate !== editing.date) {
        // 다른 날로 옮기면 그날 맨 뒤로
        await apiSend(
          "POST",
          `/api/items/${editing.id}/move`,
          { date: itemDate, index: 9999 },
          tripItemListSchema,
        );
      }
    },
    onSuccess: done,
  });

  const remove = useMutation({
    mutationFn: () => apiSend("DELETE", `/api/items/${editing.id}`),
    onSuccess: done,
  });

  // 방문함: 저장 버튼과 따로 바로 반영한다 (체크 PUT·해제 DELETE, 둘 다 멱등)
  // 서버는 체크하면 그날 앞순서의 체크 안 된 일정도, 해제하면 뒷순서의 체크된 일정도 함께 바꾼다:
  // 그런 일정이 있으면 먼저 묻는다
  const [visitedAt, setVisitedAt] = useState(editing.visitedAt);
  const [confirmVisit, setConfirmVisit] = useState<{
    visited: boolean;
    items: TripItem[];
  } | null>(null);
  /** 함께 바뀔 같은 날 일정: 체크면 앞순서의 체크 안 된 것, 해제면 뒷순서의 체크된 것 (목록 순서 = 서버 정렬) */
  function alsoChanged(visited: boolean): TripItem[] {
    const day = (queryClient.getQueryData<TripItem[]>(itemsKey(trip.id)) ?? []).filter(
      (i) => i.date === editing.date,
    );
    const at = day.findIndex((i) => i.id === editing.id);
    if (at < 0) return [];
    return visited
      ? day.slice(0, at).filter((i) => i.visitedAt === null)
      : day.slice(at + 1).filter((i) => i.visitedAt !== null);
  }
  const visit = useMutation({
    mutationFn: (visited: boolean) =>
      apiSend(
        visited ? "PUT" : "DELETE",
        `/api/items/${editing.id}/visit`,
        undefined,
        tripItemSchema,
      ),
    onMutate: (visited) => {
      const prev = visitedAt;
      setVisitedAt(visited ? new Date().toISOString() : null);
      return { prev };
    },
    onError: (_err, _visited, ctx) => setVisitedAt(ctx?.prev ?? null),
    onSuccess: (item) => {
      setVisitedAt(item.visitedAt);
      void queryClient.invalidateQueries({ queryKey: itemsKey(trip.id) });
      void queryClient.invalidateQueries({ queryKey: ["home"] });
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!title.trim()) {
      setTitleError("일정 이름을 입력해 주세요.");
      return;
    }
    save.mutate();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <TextField
        label="일정 이름"
        value={title}
        onChange={(e) => {
          setTitle(e.target.value);
          setTitleError(null);
        }}
        error={titleError ?? undefined}
        placeholder="예: 한림공원 산책"
        maxLength={200}
      />

      <VisitedCheckbox
        visited={visitedAt !== null}
        pending={visit.isPending}
        failed={visit.isError}
        onChange={(visited) => {
          const items = alsoChanged(visited);
          if (items.length > 0) setConfirmVisit({ visited, items });
          else visit.mutate(visited);
        }}
      />
      <Dialog
        open={confirmVisit !== null}
        onClose={() => setConfirmVisit(null)}
        label={confirmVisit?.visited ? "방문함 체크 확인" : "방문함 해제 확인"}
      >
        {confirmVisit && (
          <div className="pt-2">
            <p className="pr-8 text-title font-bold text-ink">
              {confirmVisit.visited ? "방문함으로 체크할까요?" : "방문함을 해제할까요?"}
            </p>
            <p className="mt-2 text-body text-ink-2">
              {confirmVisit.visited
                ? `그날 앞 일정 ${confirmVisit.items.length}개도 함께 방문함으로 체크돼요.`
                : `그날 뒤 일정 ${confirmVisit.items.length}개의 방문함도 함께 해제돼요.`}
            </p>
            <ul className="mt-3 flex flex-col gap-1 rounded-md bg-subtle px-4 py-3">
              {confirmVisit.items.map((i) => (
                <li key={i.id} className="truncate text-label text-ink-2">
                  {i.title}
                </li>
              ))}
            </ul>
            <div className="mt-6 flex flex-col gap-2">
              <Button
                block
                size="lg"
                onClick={() => {
                  const { visited } = confirmVisit;
                  setConfirmVisit(null);
                  visit.mutate(visited);
                }}
              >
                {confirmVisit.visited ? "함께 체크" : "함께 해제"}
              </Button>
              <Button variant="ghost" block onClick={() => setConfirmVisit(null)}>
                취소
              </Button>
            </div>
          </div>
        )}
      </Dialog>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-label font-medium text-ink-2">분류</legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => {
            const selected = category === c.value;
            return (
              <label
                key={c.label}
                className={cn(
                  "flex h-10 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-label font-semibold transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary",
                  selected
                    ? "border-primary bg-primary-soft text-primary-ink"
                    : "border-line-control text-ink-2 hover:border-ink-3 hover:text-ink",
                )}
              >
                <input
                  type="radio"
                  name="category"
                  className="sr-only"
                  checked={selected}
                  onChange={() => setCategory(c.value)}
                />
                <c.Icon size={16} aria-hidden />
                {c.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      <PlaceField
        value={place}
        onChange={setPlace}
        tripId={trip.id}
        onCategory={(c) => setCategory((current) => current ?? c)}
      />
      <StayPresets
        stays={stays.data ?? []}
        label="저장한 숙소로 설정"
        hint="장소를 그 숙소로 바꾸고 분류를 '숙소'로 해요."
        onPick={(s) => {
          setPlace(stayPlace(s));
          setCategory("stay");
          if (!title.trim()) setTitle(stayLabel(s));
        }}
      />

      <TextArea
        label="메모"
        optional
        value={memo}
        onChange={(e) => setMemo(e.target.value)}
        maxLength={2000}
        placeholder="가족에게 남길 메모"
      />

      <div className="flex flex-col gap-1.5 rounded-md bg-subtle px-4 py-3">
        <p className="flex flex-wrap items-center justify-between gap-2 text-label text-ink-2">
          여기서 쓴 돈을 이 일정에 연결해 기록해요.
          <Button size="sm" variant="secondary" icon={WalletCards} onClick={onRecordExpense}>
            이 일정 경비 기록
          </Button>
        </p>
        <p className="text-caption text-ink-3">고친 내용은 저장하지 않고 넘어가요.</p>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className="text-label font-medium text-ink-2">날짜</span>
        <SelectMenu
          block
          label="날짜"
          value={itemDate}
          onChange={setItemDate}
          options={dates.map((d, i) => ({ value: d, label: `${i + 1}일차 · ${formatDate(d)}` }))}
        />
      </div>

      {(save.isError || remove.isError) && (
        <Notice
          tone="danger"
          title={remove.isError ? "일정을 지우지 못했어요" : "일정을 저장하지 못했어요"}
        >
          {(save.error ?? remove.error) instanceof ApiError
            ? (save.error ?? remove.error)?.message
            : "인터넷 연결을 확인한 뒤 다시 시도해 주세요."}
        </Notice>
      )}

      <div className="flex flex-col gap-2 pt-2">
        <Button type="submit" size="lg" block loading={save.isPending}>
          저장
        </Button>
        {confirmDelete ? (
          <div className="flex items-center gap-2">
            <Button
              variant="danger"
              icon={Trash2}
              block
              loading={remove.isPending}
              onClick={() => remove.mutate()}
            >
              정말 지우기
            </Button>
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              취소
            </Button>
          </div>
        ) : (
          <Button variant="ghost" icon={Trash2} block onClick={() => setConfirmDelete(true)}>
            일정 지우기
          </Button>
        )}
      </div>
    </form>
  );
}

/* ── 보조 ────────────────────────────────────────────────────────── */

/** 오늘(여행지 시간대)이 여행 기간 안이면 그날, 아니면 1일차 */
/** 준비물 기본 단계: 여행지 오늘이 첫날 전이면 출발할 때, 아니면 돌아올 때 */
function defaultPackingLeg(trip: Trip): PackingLeg {
  return tripToday(trip) < trip.startDate ? "out" : "return";
}

/** 여행지 시간대의 오늘 (YYYY-MM-DD) */
function tripToday(trip: Trip): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: trip.timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function defaultDay(trip: Trip, dates: string[]): number {
  const i = dates.indexOf(tripToday(trip));
  return i >= 0 ? i + 1 : 1;
}

function clampDay(n: number, count: number): number {
  return Number.isInteger(n) && n >= 1 && n <= count ? n : 1;
}

function TripSkeleton() {
  return (
    <div role="status" aria-label="여행을 불러오는 중">
      <Skeleton className="h-8 w-1/2" />
      <Skeleton className="mt-2 h-4 w-1/3" />
      <div className="mt-6 flex gap-1.5">
        {[0, 1, 2, 3].map((i) => (
          <Skeleton key={i} className="h-14 w-16 rounded-md" />
        ))}
      </div>
      <div className="mt-6">
        <ListSkeleton />
      </div>
    </div>
  );
}

function ListSkeleton() {
  return (
    <div className="flex flex-col">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex gap-3 border-b border-line py-3 pl-9 last:border-b-0">
          <Skeleton className="size-8" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
