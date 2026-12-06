import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type CurrencyCode,
  currencies,
  currencyInfo,
  type Expense,
  type ExpenseCategory,
  expenseListSchema,
  expenseSchema,
  formatMoney,
  formatRate,
  fxQuoteSchema,
  krwOf,
  minorToText,
  type PaymentMethod,
  type Trip,
  toMinor,
} from "@travel/shared";
import {
  BedDouble,
  type LucideIcon,
  Plus,
  Receipt,
  ShoppingBag,
  Ticket,
  TramFront,
  Trash2,
  Utensils,
  WalletCards,
} from "lucide-react";
import { type FormEvent, useId, useState } from "react";
import { ApiError, apiGet, apiSend } from "../api.ts";
import { Button } from "../ui/button.tsx";
import { cn } from "../ui/cn.ts";
import { EmptyState, Notice, Skeleton } from "../ui/feedback.tsx";
import { TextField } from "../ui/field.tsx";
import { SelectMenu } from "../ui/select-menu.tsx";
import { Sheet } from "../ui/sheet.tsx";
import { formatDate } from "../ui/trip-item.tsx";

/*
 * 여행 경비 (docs/expenses.md): /trips/:tripId/expenses/day/:n
 * 그날 합계(원화) + 경비 목록, '경비 추가'·행 누르기로 시트에서 기록·편집.
 * 금액은 통화의 최소 단위 정수, 원화는 기록할 때의 환율로 계산해 저장한다(서버).
 */

export const expensesKey = (tripId: string) => ["trip-expenses", tripId] as const;

export const expensesQuery = (tripId: string) => ({
  queryKey: expensesKey(tripId),
  queryFn: async () => (await apiGet(`/api/trips/${tripId}/expenses`, expenseListSchema)).expenses,
});

export function useExpenses(tripId: string) {
  return useQuery(expensesQuery(tripId));
}

export const expenseCategories: Array<{
  value: ExpenseCategory | null;
  label: string;
  Icon: LucideIcon;
}> = [
  { value: "meal", label: "식비", Icon: Utensils },
  { value: "transport", label: "교통", Icon: TramFront },
  { value: "stay", label: "숙박", Icon: BedDouble },
  { value: "sight", label: "관광·입장", Icon: Ticket },
  { value: "shopping", label: "쇼핑", Icon: ShoppingBag },
  { value: null, label: "기타", Icon: Receipt },
];

function categoryOf(value: ExpenseCategory | null) {
  return (
    expenseCategories.find((c) => c.value === value) ??
    (expenseCategories[5] as (typeof expenseCategories)[number])
  );
}

const paymentLabel: Record<PaymentMethod, string> = { cash: "현금", card: "카드" };
const PAYMENT_KEY = "tripin:last-payment";

function lastPayment(): PaymentMethod {
  try {
    return localStorage.getItem(PAYMENT_KEY) === "card" ? "card" : "cash";
  } catch {
    return "cash";
  }
}

/** 통화별 합계 ("¥8,400 · 12,000원") */
function byCurrency(list: Expense[]): string {
  const sums = new Map<CurrencyCode, number>();
  for (const e of list) sums.set(e.currency, (sums.get(e.currency) ?? 0) + e.amount);
  return [...sums].map(([c, n]) => formatMoney(n, c)).join(" · ");
}

/* ── 그날 경비 ───────────────────────────────────────────────────── */

export function ExpensesDay({ trip, dates, date }: { trip: Trip; dates: string[]; date: string }) {
  const expenses = useExpenses(trip.id);
  const [sheet, setSheet] = useState<{ expense: Expense | null } | null>(null);

  const all = expenses.data ?? [];
  const day = all.filter((e) => e.date === date);
  const dayKrw = day.reduce((n, e) => n + e.krwAmount, 0);
  const tripKrw = all.reduce((n, e) => n + e.krwAmount, 0);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 className="text-subtitle font-semibold whitespace-nowrap text-ink">
          {formatDate(date)}
          {day.length > 0 && (
            <span className="tabular ml-1.5 text-label font-normal text-ink-3">
              · {day.length}건
            </span>
          )}
        </h2>
        <Button icon={Plus} onClick={() => setSheet({ expense: null })}>
          경비 추가
        </Button>
      </div>

      {expenses.isPending ? (
        <div className="flex flex-col gap-3" role="status" aria-label="경비를 불러오는 중">
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-14 w-full rounded-md" />
        </div>
      ) : expenses.isError ? (
        <Notice
          tone="danger"
          title="경비를 불러오지 못했어요"
          action={
            <Button size="sm" variant="ghost" onClick={() => expenses.refetch()}>
              다시 시도
            </Button>
          }
        />
      ) : (
        <>
          <section aria-label="이날 쓴 돈" className="rounded-lg bg-subtle px-5 py-4">
            <p className="text-label font-semibold text-ink-2">이날 쓴 돈</p>
            <p className="tabular mt-1 text-headline font-bold text-ink">
              {formatMoney(dayKrw, "KRW")}
            </p>
            {day.some((e) => e.currency !== "KRW") && (
              <p className="tabular mt-0.5 text-label text-ink-3">{byCurrency(day)}</p>
            )}
            <p className="tabular mt-3 border-t border-line pt-3 text-label text-ink-3">
              여행 전체{" "}
              <span className="font-semibold text-ink-2">{formatMoney(tripKrw, "KRW")}</span>
              {all.length > 0 && ` · ${all.length}건`}
            </p>
          </section>

          {day.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={<WalletCards size={24} aria-hidden />}
                title="이 날은 아직 기록한 경비가 없어요"
                description="'경비 추가'로 쓴 돈을 현지 통화 그대로 적으면 원화로 바꿔 합계를 내 줘요."
              />
            </div>
          ) : (
            <ul className="mt-2 flex flex-col">
              {day.map((e) => (
                <ExpenseRow key={e.id} expense={e} onOpen={() => setSheet({ expense: e })} />
              ))}
            </ul>
          )}
        </>
      )}

      <Sheet
        open={sheet !== null}
        onClose={() => setSheet(null)}
        title={sheet?.expense ? "경비 편집" : "경비 추가"}
      >
        {sheet && (
          <ExpenseForm
            key={sheet.expense?.id ?? `new-${date}`}
            trip={trip}
            dates={dates}
            date={date}
            expense={sheet.expense}
            onDone={() => setSheet(null)}
          />
        )}
      </Sheet>
    </div>
  );
}

function ExpenseRow({ expense: e, onOpen }: { expense: Expense; onOpen: () => void }) {
  const c = categoryOf(e.category);
  return (
    <li className="border-b border-line last:border-b-0">
      <button
        type="button"
        onClick={onOpen}
        className="flex w-full items-center gap-3 rounded-md px-1 py-3 text-left transition-colors duration-150 hover:bg-subtle"
      >
        <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-subtle text-ink-2">
          <c.Icon size={16} aria-hidden />
          <span className="sr-only">{c.label}</span>
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-body font-semibold text-ink">{e.title}</span>
          <span className="block text-caption text-ink-3">
            {c.label} · {paymentLabel[e.payment]}
            {e.krwManual && " · 청구 금액"}
          </span>
        </span>
        <span className="tabular shrink-0 text-right">
          <span className="block text-body font-semibold text-ink">
            {formatMoney(e.amount, e.currency)}
          </span>
          {e.currency !== "KRW" && (
            <span className="block text-caption text-ink-3">
              ≈ {formatMoney(e.krwAmount, "KRW")}
            </span>
          )}
        </span>
      </button>
    </li>
  );
}

/* ── 추가·편집 시트 ──────────────────────────────────────────────── */

function ExpenseForm({
  trip,
  dates,
  date,
  expense,
  onDone,
}: {
  trip: Trip;
  dates: string[];
  date: string;
  /** null이면 새 경비 */
  expense: Expense | null;
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const amountId = useId();
  const [currency, setCurrency] = useState<CurrencyCode>(expense?.currency ?? trip.currency);
  const [amountText, setAmountText] = useState(
    expense ? minorToText(expense.amount, expense.currency) : "",
  );
  const [title, setTitle] = useState(expense?.title ?? "");
  const [category, setCategory] = useState<ExpenseCategory | null>(expense?.category ?? null);
  const [payment, setPayment] = useState<PaymentMethod>(expense?.payment ?? lastPayment());
  const [itemDate, setItemDate] = useState(expense?.date ?? date);
  // 환율 직접 입력 (빈 글자면 자동/저장된 환율)
  const [rateText, setRateText] = useState("");
  const [editRate, setEditRate] = useState(false);
  // 원화 직접 고치기 (카드 실제 청구액, 편집 때만)
  const [krwText, setKrwText] = useState(expense?.krwManual ? String(expense.krwAmount) : "");
  const [manualKrw, setManualKrw] = useState(expense?.krwManual ?? false);
  const [showErrors, setShowErrors] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const isKrw = currency === "KRW";
  const quote = useQuery({
    queryKey: ["fx", trip.id, currency],
    queryFn: () => apiGet(`/api/trips/${trip.id}/fx?currency=${currency}`, fxQuoteSchema),
    enabled: !isKrw,
    staleTime: 10 * 60 * 1000,
  });

  const amount = toMinor(amountText, currency);
  const customRate = Number(rateText.replace(/,/g, ""));
  const hasCustomRate = editRate && rateText.trim() !== "" && customRate > 0;
  // 편집에서 통화를 그대로 두면 저장된 환율을 쓴다 (지난 기록은 그대로)
  const keptRate = expense && expense.currency === currency ? expense.fxRate : null;
  const autoRate = quote.data?.available ? quote.data.rate : null;
  const rate = isKrw ? 1 : hasCustomRate ? customRate : (keptRate ?? autoRate);
  const rateSource = isKrw
    ? null
    : hasCustomRate
      ? "직접 입력"
      : keptRate != null
        ? "기록할 때 환율"
        : quote.data?.available
          ? quote.data.source === "trip"
            ? "내 환율"
            : "오늘 환율"
          : null;
  const rateMissing = !isKrw && rate == null && !quote.isPending;
  const krwManualValue = Number(krwText.replace(/,/g, ""));
  const krw = manualKrw
    ? Number.isInteger(krwManualValue) && krwManualValue >= 0 && krwText.trim()
      ? krwManualValue
      : null
    : amount && rate
      ? krwOf(amount, currency, rate)
      : null;

  const errors = {
    amount: amount ? null : "금액을 입력해 주세요.",
    title: title.trim() ? null : "무엇에 썼는지 적어 주세요.",
    rate: rateMissing ? "환율을 받지 못했어요. 환율을 직접 입력해 주세요." : null,
    krw: manualKrw && krw == null ? "청구된 원화 금액을 입력해 주세요." : null,
  };
  const valid = Object.values(errors).every((e) => e === null) && (isKrw || rate != null);

  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: expensesKey(trip.id) });
  };

  const save = useMutation({
    mutationFn: () => {
      const body = {
        date: itemDate,
        amount: amount as number,
        currency,
        category,
        title: title.trim(),
        payment,
        ...(isKrw ? {} : { fxRate: rate as number }),
      };
      if (!expense) {
        return apiSend("POST", `/api/trips/${trip.id}/expenses`, body, expenseSchema);
      }
      return apiSend(
        "PATCH",
        `/api/expenses/${expense.id}`,
        {
          ...body,
          ...(manualKrw ? { krwAmount: krw } : expense.krwManual ? { krwAmount: null } : {}),
        },
        expenseSchema,
      );
    },
    onSuccess: () => {
      try {
        localStorage.setItem(PAYMENT_KEY, payment);
      } catch {
        // 저장 못 해도 다음에 현금으로 시작할 뿐
      }
      invalidate();
      onDone();
    },
  });

  const remove = useMutation({
    mutationFn: () => apiSend("DELETE", `/api/expenses/${expense?.id}`),
    onSuccess: () => {
      invalidate();
      onDone();
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    setShowErrors(true);
    if (valid) save.mutate();
  }

  const err = (k: keyof typeof errors) => (showErrors ? (errors[k] ?? undefined) : undefined);
  const info = currencyInfo(currency);
  const currencyOptions = [
    trip.currency,
    ...(trip.currency === "KRW" ? [] : (["KRW"] as const)),
    ...currencies.map((c) => c.code).filter((c) => c !== trip.currency && c !== "KRW"),
  ].map((code) => ({ value: code, label: `${code} · ${currencyInfo(code).name}` }));

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-6">
      {/* 금액 + 통화 */}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={amountId} className="text-label font-medium text-ink-2">
          금액
        </label>
        <div className="flex items-stretch gap-2">
          <SelectMenu
            label="통화"
            value={currency}
            options={currencyOptions}
            onChange={(c) => {
              setCurrency(c);
              setEditRate(false);
              setRateText("");
            }}
            size="lg"
          />
          <div className="relative min-w-0 flex-1">
            <span
              aria-hidden
              className="pointer-events-none absolute top-1/2 left-4 -translate-y-1/2 text-title font-semibold text-ink-3"
            >
              {info.symbol}
            </span>
            <input
              id={amountId}
              // biome-ignore lint/a11y/noAutofocus: 경비 추가는 금액부터 바로 입력
              autoFocus={!expense}
              inputMode={info.digits > 0 ? "decimal" : "numeric"}
              autoComplete="off"
              value={amountText}
              onChange={(e) => setAmountText(e.target.value)}
              placeholder="0"
              aria-invalid={err("amount") ? true : undefined}
              aria-describedby={`${amountId}-krw`}
              className={cn(
                "tabular h-14 w-full rounded-md border bg-bg pr-4 text-right text-title font-bold text-ink placeholder:text-ink-disabled focus:outline-none",
                info.symbol.length > 1 ? "pl-14" : "pl-10",
                err("amount")
                  ? "border-danger focus:border-danger"
                  : "border-line-control focus:border-primary",
              )}
            />
          </div>
        </div>
        <div id={`${amountId}-krw`} className="flex flex-wrap items-center gap-x-2 text-label">
          {err("amount") ? (
            <span className="text-caption text-danger-ink">{err("amount")}</span>
          ) : isKrw ? null : quote.isPending && keptRate == null && !hasCustomRate ? (
            <span className="text-ink-3">환율을 불러오는 중…</span>
          ) : rate != null ? (
            <>
              <span className="tabular font-semibold text-ink-2">
                ≈ {krw != null && !manualKrw ? formatMoney(krw, "KRW") : "—"}
              </span>
              <span className="tabular text-caption text-ink-3">
                {formatRate(currency, rate)} ({rateSource})
              </span>
              {rateSource === "오늘 환율" && (
                <a
                  href="https://www.exchangerate-api.com"
                  target="_blank"
                  rel="noreferrer"
                  className="text-caption text-ink-3 underline underline-offset-2 hover:text-ink-2"
                >
                  Rates By Exchange Rate API
                </a>
              )}
            </>
          ) : (
            <span className="text-caption text-danger-ink">
              환율을 받지 못했어요. 아래에 직접 입력해 주세요.
            </span>
          )}
          {!isKrw && !editRate && rate != null && (
            <button
              type="button"
              onClick={() => {
                setEditRate(true);
                setRateText(rate ? String(Math.round(rate * 10000) / 10000) : "");
              }}
              className="text-caption font-semibold text-primary-ink underline-offset-2 hover:underline"
            >
              환율 바꾸기
            </button>
          )}
        </div>
      </div>

      {!isKrw && (editRate || rateMissing) && (
        <TextField
          label={`환율: 1${info.name}는 몇 원?`}
          inputMode="decimal"
          value={rateText}
          onChange={(e) => {
            setEditRate(true);
            setRateText(e.target.value);
          }}
          placeholder="예: 9.12"
          error={err("rate")}
          hint="환전한 실제 환율을 넣으면 이 경비만 그 환율로 계산해요. 여행 전체에 쓰려면 여행 수정의 '내 환율'에 넣어요."
        />
      )}

      <TextField
        label="내용"
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        placeholder="예: 이치란 라멘"
        maxLength={200}
        error={err("title")}
      />

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-label font-medium text-ink-2">분류</legend>
        <div className="flex flex-wrap gap-2">
          {expenseCategories.map((c) => (
            <ChoiceChip
              key={c.label}
              name="expense-category"
              checked={category === c.value}
              onChange={() => setCategory(c.value)}
              icon={c.Icon}
              label={c.label}
            />
          ))}
        </div>
      </fieldset>

      <fieldset className="flex flex-col gap-1.5">
        <legend className="mb-1.5 text-label font-medium text-ink-2">결제</legend>
        <div className="flex gap-2">
          {(["cash", "card"] as const).map((p) => (
            <ChoiceChip
              key={p}
              name="expense-payment"
              checked={payment === p}
              onChange={() => setPayment(p)}
              label={paymentLabel[p]}
            />
          ))}
        </div>
      </fieldset>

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

      {/* 카드 실제 청구액 (편집, 외화) */}
      {expense && !isKrw && (
        <div className="flex flex-col gap-2 rounded-md bg-subtle px-4 py-3">
          {manualKrw ? (
            <>
              <TextField
                label="실제 청구된 원화"
                inputMode="numeric"
                value={krwText}
                onChange={(e) => setKrwText(e.target.value)}
                placeholder="예: 11250"
                error={err("krw")}
                hint="환율과 상관없이 이 금액으로 합계를 내요."
              />
              <button
                type="button"
                onClick={() => {
                  setManualKrw(false);
                  setKrwText("");
                }}
                className="self-start text-caption font-semibold text-primary-ink hover:underline"
              >
                환율로 다시 계산하기
              </button>
            </>
          ) : (
            <p className="flex flex-wrap items-center justify-between gap-2 text-label text-ink-2">
              카드 명세서의 원화 금액이 다르면 고칠 수 있어요.
              <button
                type="button"
                onClick={() => {
                  setManualKrw(true);
                  setKrwText(krw != null ? String(krw) : "");
                }}
                className="text-label font-semibold text-primary-ink hover:underline"
              >
                청구 금액 입력
              </button>
            </p>
          )}
        </div>
      )}

      {(save.isError || remove.isError) && (
        <Notice
          tone="danger"
          title={remove.isError ? "경비를 지우지 못했어요" : "경비를 저장하지 못했어요"}
        >
          {(save.error ?? remove.error) instanceof ApiError
            ? (save.error ?? remove.error)?.message
            : "인터넷 연결을 확인한 뒤 다시 시도해 주세요."}
        </Notice>
      )}

      <div className="flex flex-col gap-2 pt-2">
        <Button type="submit" size="lg" block loading={save.isPending}>
          {expense ? "저장" : "경비 추가"}
        </Button>
        {expense &&
          (confirmDelete ? (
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
              경비 지우기
            </Button>
          ))}
      </div>
    </form>
  );
}

/** 라디오 칩 (일정 편집의 분류 칩과 같은 모양) */
function ChoiceChip({
  name,
  checked,
  onChange,
  label,
  icon: Icon,
}: {
  name: string;
  checked: boolean;
  onChange: () => void;
  label: string;
  icon?: LucideIcon;
}) {
  return (
    <label
      className={cn(
        "flex h-10 cursor-pointer items-center gap-1.5 rounded-md border px-3 text-label font-semibold transition-colors duration-150 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary",
        checked
          ? "border-primary bg-primary-soft text-primary-ink"
          : "border-line-control text-ink-2 hover:border-ink-3 hover:text-ink",
      )}
    >
      <input type="radio" name={name} className="sr-only" checked={checked} onChange={onChange} />
      {Icon && <Icon size={16} aria-hidden />}
      {label}
    </label>
  );
}
