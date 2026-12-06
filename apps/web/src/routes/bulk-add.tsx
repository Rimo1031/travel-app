import { useMutation, useQueryClient } from "@tanstack/react-query";
import type { ItemCategory, Trip } from "@travel/shared";
import { tripItemListSchema } from "@travel/shared";
import { MapPin, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ApiError, apiSend } from "../api.ts";
import { Button, IconButton } from "../ui/button.tsx";
import { Notice } from "../ui/feedback.tsx";
import { TextArea } from "../ui/field.tsx";
import {
  type PickedPlace,
  PlaceSearchBox,
  type SearchUnavailable,
  unavailableText,
} from "../ui/place-field.tsx";
import { SelectMenu } from "../ui/select-menu.tsx";
import { Sheet } from "../ui/sheet.tsx";
import { StayPresets, stayLabel, stayPlace, useStays } from "../ui/stays.tsx";
import { CategoryIcon, categoryOptions, formatDate } from "../ui/trip-item.tsx";

/*
 * '일정 추가' 시트. 여러 개를 한 번에 추가하는 것이 기본이다.
 * 구글 지도에서 고르거나 '그대로 추가'(장소 없는 일정)할 때마다 '추가할 일정'에 쌓이고, 'n개 추가'로 그날 맨 뒤에 고른 순서대로 들어간다
 * (POST /api/trips/:id/items/bulk, 전부 들어가거나 하나도 안 들어간다).
 * 장소 검색을 쓸 수 없으면 한 줄에 하나씩 이름을 적는다.
 */

const MAX = 30;

/**
 * 추가할 일정. title은 일정 제목(처음엔 장소 이름, 고칠 수 있다).
 * placeOnly가 false면 장소 없이 이름만 있는 일정 (placeName 자리에 이름)
 */
type Pending = PickedPlace & { key: string; title: string; placeOnly?: boolean };

export function BulkAddSheet({
  open,
  onClose,
  trip,
  date,
  dayIndex,
}: {
  open: boolean;
  onClose: () => void;
  trip: Trip;
  date: string;
  dayIndex: number;
}) {
  return (
    <Sheet open={open} onClose={onClose} title={`일정 추가 · ${dayIndex}일차`}>
      {open && <BulkAddForm key={date} trip={trip} date={date} onDone={onClose} />}
    </Sheet>
  );
}

function BulkAddForm({ trip, date, onDone }: { trip: Trip; date: string; onDone: () => void }) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<Pending[]>([]);
  const stays = useStays(trip.id);
  const [unavailable, setUnavailable] = useState<SearchUnavailable | null>(null);
  const [lines, setLines] = useState("");

  const typed = lines
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, MAX);
  const count = unavailable ? typed.length : pending.length;

  const add = useMutation({
    mutationFn: () => {
      const items = unavailable
        ? typed.map((title) => ({ title }))
        : pending.map(({ key: _key, placeOnly, title, description: _description, ...p }) => {
            const t = title.trim() || p.placeName;
            return placeOnly === false ? { title: t, category: p.category } : { title: t, ...p };
          });
      return apiSend(
        "POST",
        `/api/trips/${trip.id}/items/bulk`,
        { date, items },
        tripItemListSchema,
      );
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["trip-items", trip.id] });
      void queryClient.invalidateQueries({ queryKey: ["home"] });
      onDone();
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (count > 0) add.mutate();
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
      <p className="text-label text-ink-3">
        {formatDate(date)} 맨 뒤에 고른 순서대로 들어가요. 순서는 나중에 끌어서 바꿀 수 있어요.
      </p>

      {unavailable ? (
        <div className="flex flex-col gap-2">
          <p className="text-caption text-ink-3">{unavailableText(unavailable)}</p>
          <TextArea
            label="일정 이름 (한 줄에 하나씩)"
            rows={6}
            value={lines}
            onChange={(e) => setLines(e.target.value)}
            placeholder={"한림공원\n협재 해변 카페\n오설록 티뮤지엄"}
            hint={`최대 ${MAX}개`}
          />
        </div>
      ) : (
        <>
          <PlaceSearchBox
            tripId={trip.id}
            label="장소 검색 또는 일정 이름"
            placeholder="예: 한림공원, 숙소에서 쉬기"
            onPick={(p) =>
              setPending((list) =>
                list.length >= MAX
                  ? list
                  : [...list, { ...p, title: p.placeName, key: crypto.randomUUID() }],
              )
            }
            onUnavailable={setUnavailable}
            onAddText={(title) =>
              setPending((list) =>
                list.length >= MAX
                  ? list
                  : [
                      ...list,
                      {
                        key: crypto.randomUUID(),
                        title,
                        placeName: title,
                        address: null,
                        placeLat: null,
                        placeLng: null,
                        mapUrl: null,
                        category: null,
                        placeOnly: false,
                      },
                    ],
              )
            }
          />

          {stays.isSuccess && (
            <>
              <div className="flex items-center gap-3 text-caption text-ink-3" aria-hidden>
                <span className="h-px flex-1 bg-line" />
                또는
                <span className="h-px flex-1 bg-line" />
              </div>

              <StayPresets
                stays={stays.data ?? []}
                label="저장한 숙소에서 불러오기"
                hint="누르면 '숙소' 일정으로 바로 추가돼요. 제목은 아래에서 바꿀 수 있어요."
                empty="저장한 숙소가 없어요. 일정 화면 위의 '숙소'에서 저장해 두면 여기서 바로 불러올 수 있어요."
                action="add"
                onPick={(s) =>
                  setPending((list) =>
                    list.length >= MAX
                      ? list
                      : [
                          ...list,
                          {
                            ...stayPlace(s),
                            placeName: s.name,
                            title: stayLabel(s),
                            category: "stay",
                            key: crypto.randomUUID(),
                          },
                        ],
                  )
                }
              />
            </>
          )}

          <section aria-labelledby="bulk-list-title">
            <h3 id="bulk-list-title" className="text-label font-semibold text-ink-2">
              추가할 일정 <span className="tabular font-normal text-ink-3">{pending.length}개</span>
            </h3>
            {pending.length === 0 ? (
              <p className="mt-2 rounded-md bg-subtle px-4 py-3 text-label text-ink-3">
                검색해서 고른 장소나 그대로 추가한 일정이 여기에 쌓여요.
              </p>
            ) : (
              <>
                <ol className="mt-2 flex flex-col">
                  {pending.map((p, i) => (
                    <PendingRow
                      key={p.key}
                      index={i}
                      item={p}
                      onTitle={(title) =>
                        setPending((list) =>
                          list.map((x) => (x.key === p.key ? { ...x, title } : x)),
                        )
                      }
                      onCategory={(category) =>
                        setPending((list) =>
                          list.map((x) => (x.key === p.key ? { ...x, category } : x)),
                        )
                      }
                      onRemove={() => setPending((list) => list.filter((x) => x.key !== p.key))}
                    />
                  ))}
                </ol>
                <p className="mt-1 text-caption text-ink-3">
                  제목을 누르면 바꿀 수 있어요. 장소는 그대로 남아요.
                </p>
              </>
            )}
          </section>
        </>
      )}

      {add.isError && (
        <Notice tone="danger" title="일정을 추가하지 못했어요">
          {add.error instanceof ApiError
            ? add.error.message
            : "인터넷 연결을 확인한 뒤 다시 시도해 주세요."}
        </Notice>
      )}

      <Button type="submit" size="lg" block disabled={count === 0} loading={add.isPending}>
        {count > 0 ? `${count}개 추가` : "추가할 일정을 골라 주세요"}
      </Button>
    </form>
  );
}

function PendingRow({
  index,
  item,
  onTitle,
  onCategory,
  onRemove,
}: {
  index: number;
  item: Pending;
  onTitle: (title: string) => void;
  onCategory: (c: ItemCategory | null) => void;
  onRemove: () => void;
}) {
  return (
    <li className="flex items-center gap-3 border-b border-line py-2.5 last:border-b-0">
      <span className="tabular w-5 shrink-0 whitespace-nowrap text-right text-label text-ink-3">
        {index + 1}
      </span>
      <CategoryIcon category={item.category} />
      <div className="min-w-0 flex-1">
        <input
          value={item.title}
          onChange={(e) => onTitle(e.target.value)}
          onBlur={() => {
            if (!item.title.trim()) onTitle(item.placeName);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              e.currentTarget.blur();
            }
          }}
          maxLength={200}
          aria-label={`${index + 1}번째 일정 제목`}
          title="눌러서 제목 바꾸기"
          className="-mx-1.5 w-[calc(100%+0.75rem)] truncate rounded-sm border border-transparent bg-transparent px-1.5 py-0.5 text-body font-semibold text-ink transition-colors duration-150 hover:border-line focus:border-primary focus:outline-none"
        />
        {item.placeOnly !== false && item.title.trim() !== item.placeName && (
          <p className="flex items-center gap-1 truncate text-caption text-ink-3">
            <MapPin size={12} aria-hidden className="shrink-0" />
            {item.placeName}
          </p>
        )}
      </div>
      <SelectMenu
        size="sm"
        label={`${item.title || item.placeName} 분류`}
        value={item.category ?? "other"}
        options={categoryOptions}
        onChange={(v) => onCategory(v === "other" ? null : v)}
      />
      <IconButton
        label={`${item.title || item.placeName} 빼기`}
        icon={X}
        size="sm"
        onClick={onRemove}
      />
    </li>
  );
}
