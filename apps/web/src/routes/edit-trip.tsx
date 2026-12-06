import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type TripInput,
  tripItemListSchema,
  tripSchema,
  tripUpdateResultSchema,
} from "@travel/shared";
import { ChevronLeft } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { ApiError, apiGet, apiSend } from "../api.ts";
import { Button } from "../ui/button.tsx";
import { Dialog } from "../ui/dialog.tsx";
import { Notice, Skeleton } from "../ui/feedback.tsx";
import { formatDate, tripDates } from "../ui/trip-item.tsx";
import { expensesQuery } from "./expenses.tsx";
import { TripForm } from "./trip-form.tsx";

/*
 * 여행 수정: /trips/:tripId/edit
 * 새 여행과 같은 폼. 시작일을 옮기면 일정은 n일차를 따라 같이 옮겨지고(서버),
 * 기간이 짧아져 없어지는 일차의 일정은 지워진다. 지워질 일정이 있으면 저장 전에 일차별로 보여 주고 확인받는다.
 */

type Loss = { dayIndex: number; date: string; count: number; expenseCount: number };

export function EditTripPage() {
  const { tripId = "" } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [pendingInput, setPendingInput] = useState<TripInput | null>(null);
  const [losses, setLosses] = useState<Loss[]>([]);

  const trip = useQuery({
    queryKey: ["trip", tripId],
    queryFn: () => apiGet(`/api/trips/${tripId}`, tripSchema),
  });
  const items = useQuery({
    queryKey: ["trip-items", tripId],
    queryFn: async () => (await apiGet(`/api/trips/${tripId}/items`, tripItemListSchema)).items,
    enabled: trip.isSuccess,
  });
  const expenses = useQuery({
    ...expensesQuery(tripId),
    enabled: trip.isSuccess,
  });

  const save = useMutation({
    mutationFn: (input: TripInput) =>
      apiSend("PUT", `/api/trips/${tripId}`, input, tripUpdateResultSchema),
    onSuccess: (res) => {
      queryClient.setQueryData(["trip", tripId], res.trip);
      for (const key of [
        ["trip-items", tripId],
        ["trip-expenses", tripId],
        ["trip-weather", tripId],
        ["home"],
        ["trips"],
      ]) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
      navigate(`/trips/${tripId}`, { replace: true });
    },
  });

  function submit(input: TripInput) {
    const t = trip.data;
    if (!t) return;
    const lost = lostDays(
      t.startDate,
      items.data ?? [],
      // 준비 경비(날짜 없음)는 기간이 바뀌어도 남는다
      (expenses.data ?? []).flatMap((e) => (e.date ? [{ date: e.date }] : [])),
      tripDates(input.startDate, input.endDate).length,
    );
    if (lost.length > 0) {
      setLosses(lost);
      setPendingInput(input);
      return;
    }
    save.mutate(input);
  }

  const lostCount = losses.reduce((n, l) => n + l.count, 0);
  const lostExpenses = losses.reduce((n, l) => n + l.expenseCount, 0);
  const lostText = [
    lostCount > 0 && `일정 ${lostCount}개`,
    lostExpenses > 0 && `경비 ${lostExpenses}건`,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <main className="mx-auto max-w-xl px-5 pt-4 pb-10 md:px-8 md:pt-8">
      <Link
        to={`/trips/${tripId}`}
        className="-ml-2 inline-flex items-center gap-0.5 rounded-sm px-2 py-1.5 text-label font-semibold text-ink-3 hover:text-ink"
      >
        <ChevronLeft size={18} aria-hidden />
        {trip.data?.name ?? "여행"}
      </Link>
      <h1 className="mt-2 text-headline font-bold text-ink">여행 수정</h1>

      {trip.isError ? (
        <div className="mt-6">
          <Notice tone="danger" title="여행을 불러오지 못했어요">
            {trip.error instanceof ApiError && trip.error.status === 404
              ? "지워졌거나 주소가 바뀌었을 수 있어요."
              : "인터넷 연결을 확인한 뒤 다시 시도해 주세요."}
          </Notice>
        </div>
      ) : !trip.data || items.isPending || expenses.isPending ? (
        <div className="mt-6 flex flex-col gap-6" role="status" aria-label="여행을 불러오는 중">
          {[0, 1, 2, 3].map((i) => (
            <Skeleton key={i} className="h-12 w-full rounded-md" />
          ))}
        </div>
      ) : (
        <TripForm
          initial={{
            destination: {
              name: trip.data.destinationName,
              address: null,
              lat: trip.data.destinationLat,
              lng: trip.data.destinationLng,
            },
            name: trip.data.name,
            startDate: trip.data.startDate,
            endDate: trip.data.endDate,
            timeZone: trip.data.timeZone,
            currency: trip.data.currency,
            fxRate: trip.data.fxRate,
          }}
          submitLabel="저장"
          pending={save.isPending && !pendingInput}
          onSubmit={submit}
          notice={
            <>
              <p className="text-caption text-ink-3">
                시작일을 옮기면 일정도 n일차를 따라 함께 옮겨져요.
              </p>
              {save.isError && (
                <Notice tone="danger" title="여행을 저장하지 못했어요">
                  {save.error instanceof ApiError
                    ? save.error.message
                    : "인터넷 연결을 확인한 뒤 다시 시도해 주세요."}
                </Notice>
              )}
            </>
          }
        />
      )}

      <Dialog
        open={pendingInput !== null}
        onClose={() => setPendingInput(null)}
        label="지워지는 일정 확인"
      >
        {pendingInput && (
          <div className="pt-2">
            <p className="pr-8 text-title font-bold text-ink">{lostText}이(가) 지워져요</p>
            <p className="mt-2 text-body text-ink-2">
              기간이 {tripDates(pendingInput.startDate, pendingInput.endDate).length}일로 짧아져서,
              없어지는 일차의 일정과 경비가 함께 지워져요. 되돌릴 수 없어요.
            </p>
            <ul className="mt-4 flex flex-col rounded-md bg-subtle px-4 py-1">
              {losses.map((l) => (
                <li
                  key={l.dayIndex}
                  className="tabular flex items-center justify-between border-b border-line py-2.5 text-label last:border-b-0"
                >
                  <span className="text-ink">
                    {l.dayIndex}일차 <span className="text-ink-3">· {formatDate(l.date)}</span>
                  </span>
                  <span className="font-semibold text-ink">
                    {[
                      l.count > 0 && `일정 ${l.count}개`,
                      l.expenseCount > 0 && `경비 ${l.expenseCount}건`,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
            {save.isError && (
              <div className="mt-4">
                <Notice tone="danger" title="여행을 저장하지 못했어요">
                  잠시 후 다시 시도해 주세요.
                </Notice>
              </div>
            )}
            <div className="mt-6 flex flex-col gap-2">
              <Button
                variant="danger"
                size="lg"
                block
                loading={save.isPending}
                onClick={() => save.mutate(pendingInput)}
              >
                지우고 저장
              </Button>
              <Button variant="ghost" block onClick={() => setPendingInput(null)}>
                기간 다시 고르기
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </main>
  );
}

/**
 * 새 기간(newDayCount일)이 되면 없어지는 일차와 그 일차의 일정·경비 수.
 * 일정·경비는 n일차를 따라 옮겨지므로, 지금 기준 n일차가 newDayCount보다 크면 지워진다.
 */
function lostDays(
  oldStart: string,
  items: Array<{ date: string }>,
  expenses: Array<{ date: string }>,
  newDayCount: number,
): Loss[] {
  const byDay = new Map<number, Loss>();
  const add = (date: string, key: "count" | "expenseCount") => {
    const dayIndex =
      Math.round(
        (Date.parse(`${date}T00:00:00Z`) - Date.parse(`${oldStart}T00:00:00Z`)) / 86_400_000,
      ) + 1;
    if (dayIndex <= newDayCount) return;
    const l = byDay.get(dayIndex) ?? { dayIndex, date, count: 0, expenseCount: 0 };
    l[key] += 1;
    byDay.set(dayIndex, l);
  };
  for (const item of items) add(item.date, "count");
  for (const e of expenses) add(e.date, "expenseCount");
  return [...byDay.values()].sort((a, b) => a.dayIndex - b.dayIndex);
}
