import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  type FamilyMember,
  familySchema,
  type PackingImport,
  type PackingItem,
  type PackingItemInput,
  type PackingItemPatch,
  type PackingLeg,
  type PackingTemplateItem,
  packingClearResultSchema,
  packingImportResultSchema,
  packingItemSchema,
  packingListSchema,
  packingOnReturn,
  packingTemplateSchema,
  packingTitleKey,
  packingUncheckResultSchema,
  recommendedPacking,
  type Trip,
  tripListSchema,
} from "@travel/shared";
import {
  BookmarkPlus,
  Check,
  ChevronRight,
  Download,
  EllipsisVertical,
  History,
  ListPlus,
  ListRestart,
  Luggage,
  Plus,
  RotateCcw,
  Trash2,
  Users,
} from "lucide-react";
import { type FormEvent, useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { ApiError, apiGet, apiSend } from "../api.ts";
import { Avatar } from "../ui/avatar.tsx";
import { Button, IconButton } from "../ui/button.tsx";
import { ChoiceChip } from "../ui/choice-chip.tsx";
import { cn } from "../ui/cn.ts";
import { Dialog } from "../ui/dialog.tsx";
import { EmptyState, Notice, Skeleton } from "../ui/feedback.tsx";
import { TextArea, TextField } from "../ui/field.tsx";
import { Menu } from "../ui/menu.tsx";
import {
  fromCategoryValue,
  type PackingCategoryValue,
  packingCategories,
  packingCategoryOf,
  packingCategorySelectOptions,
  QuantityMark,
  QuantityStepper,
} from "../ui/packing.tsx";
import { SelectMenu } from "../ui/select-menu.tsx";
import { Sheet } from "../ui/sheet.tsx";
import { formatDate } from "../ui/trip-item.tsx";

/*
 * 여행 준비물 (/trips/:tripId/packing, 설계는 docs/packing.md).
 * 가족 공용 목록을 분류별로 묶어 보여 주고, 체크는 누르는 즉시 저장한다. 챙길 사람은 항목마다 선택.
 * 가족 기본 목록(템플릿)은 가족 화면에서 고치고, 여기서는 가져오기·지금 목록으로 바꾸기만 한다.
 */

export const packingKey = (tripId: string) => ["trip-packing", tripId] as const;
export const packingTemplateKey = ["packing-template"] as const;

export function usePacking(tripId: string) {
  return useQuery({
    queryKey: packingKey(tripId),
    queryFn: async () => (await apiGet(`/api/trips/${tripId}/packing`, packingListSchema)).items,
  });
}

function usePackingTemplate() {
  return useQuery({
    queryKey: packingTemplateKey,
    queryFn: async () =>
      (await apiGet("/api/family/packing-template", packingTemplateSchema)).items,
  });
}

/** 가족 구성원 (챙길 사람 고르기·표시). 가족 화면과 같은 쿼리 */
function useFamilyMembers(): FamilyMember[] {
  const family = useQuery({
    queryKey: ["family"],
    queryFn: () => apiGet("/api/family", familySchema),
    staleTime: 5 * 60_000,
  });
  return family.data?.members ?? [];
}

type ImportNotice = { tone: "success" | "info"; text: string };

/** 초기화할 출처와 문장에 넣을 이름 ("가족 기본 목록으로") */
type ResetTarget = { source: PackingImport; withName: string };

/** '내 준비물만 보기'를 이 기기에 기억한다 (기본 켬이라 끈 것만 저장) */
const MINE_ONLY_KEY = "tripin:packing-mine-only";

function rememberedMineOnly(): boolean {
  try {
    return localStorage.getItem(MINE_ONLY_KEY) !== "0";
  } catch {
    return true;
  }
}

function rememberMineOnly(on: boolean) {
  try {
    if (on) localStorage.removeItem(MINE_ONLY_KEY);
    else localStorage.setItem(MINE_ONLY_KEY, "0");
  } catch {
    // 저장소를 못 쓰면 다음에 다시 켜진 채로 연다
  }
}

/** 단계별 이름: 출발할 때 챙기기 / 돌아올 때 다시 챙기기 */
const legLabels: Record<PackingLeg, string> = { out: "출발할 때", return: "돌아올 때" };

/** 이 단계에서 체크했는지 */
function checkedIn(item: PackingItem, leg: PackingLeg): boolean {
  return (leg === "out" ? item.checkedAt : item.returnCheckedAt) !== null;
}

export function PackingView({ trip, leg }: { trip: Trip; leg: PackingLeg }) {
  const queryClient = useQueryClient();
  const packing = usePacking(trip.id);
  const template = usePackingTemplate();
  const members = useFamilyMembers();
  const me = members.find((m) => m.isMe);
  // 내 준비물만 보기 (기본 켬, 기기에 기억): 챙길 사람이 공용이거나 나인 것만
  const [mineOnly, setMineOnlyState] = useState(rememberedMineOnly);
  const setMineOnly = (on: boolean) => {
    setMineOnlyState(on);
    rememberMineOnly(on);
  };
  const [editing, setEditing] = useState<PackingItem | null>(null);
  // 지난 여행 고르기 시트: add = 덧붙이기(빈 목록), reset = 초기화
  const [pickingTrip, setPickingTrip] = useState<"add" | "reset" | null>(null);
  // 초기화 확인을 기다리는 출처 (지금 목록이 있을 때만 묻는다)
  const [resetting, setResetting] = useState<ResetTarget | null>(null);
  const [confirmSave, setConfirmSave] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const [notice, setNotice] = useState<ImportNotice | null>(null);
  const [checkFailed, setCheckFailed] = useState(false);
  const [confirmUncheck, setConfirmUncheck] = useState(false);

  const key = packingKey(trip.id);
  const refreshHome = () => void queryClient.invalidateQueries({ queryKey: ["home"] });

  // 체크는 화면에 먼저 반영하고, 실패하면 되돌린다
  const toggle = useMutation({
    mutationFn: (v: { id: string; checked: boolean }) =>
      apiSend(
        v.checked ? "PUT" : "DELETE",
        `/api/packing/${v.id}/check?leg=${leg}`,
        undefined,
        packingItemSchema,
      ),
    onMutate: async (v) => {
      setCheckFailed(false);
      await queryClient.cancelQueries({ queryKey: key });
      const prev = queryClient.getQueryData<PackingItem[]>(key);
      queryClient.setQueryData<PackingItem[]>(key, (items) =>
        items?.map((i) =>
          i.id === v.id
            ? {
                ...i,
                [leg === "out" ? "checkedAt" : "returnCheckedAt"]: v.checked
                  ? new Date().toISOString()
                  : null,
                [leg === "out" ? "checkedById" : "returnCheckedById"]: v.checked
                  ? (me?.userId ?? null)
                  : null,
              }
            : i,
        ),
      );
      return { prev };
    },
    onError: (_e, _v, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(key, ctx.prev);
      setCheckFailed(true);
    },
    onSuccess: (item) =>
      queryClient.setQueryData<PackingItem[]>(key, (items) =>
        items?.map((i) => (i.id === item.id ? item : i)),
      ),
    onSettled: refreshHome,
  });

  const importFrom = useMutation({
    mutationFn: (source: PackingImport) =>
      apiSend("POST", `/api/trips/${trip.id}/packing/import`, source, packingImportResultSchema),
    onSuccess: (r) => {
      queryClient.setQueryData(key, r.items);
      refreshHome();
      setPickingTrip(null);
      setResetting(null);
      setNotice(
        r.removed > 0
          ? {
              tone: "success",
              text: `준비물 ${r.removed}개를 지우고 ${r.added}개로 다시 채웠어요.`,
            }
          : r.added === 0
            ? {
                tone: "info",
                text: `가져올 새 준비물이 없어요. ${r.skipped}개는 이미 목록에 있어요.`,
              }
            : {
                tone: "success",
                text: `준비물 ${r.added}개를 가져왔어요.${r.skipped > 0 ? ` 이미 있는 ${r.skipped}개는 건너뛰었어요.` : ""}`,
              },
      );
    },
  });

  const saveTemplate = useMutation({
    mutationFn: () =>
      apiSend(
        "POST",
        `/api/trips/${trip.id}/packing/save-as-template`,
        undefined,
        packingTemplateSchema,
      ),
    onSuccess: (r) => {
      queryClient.setQueryData(packingTemplateKey, r.items);
      setConfirmSave(false);
      setNotice({
        tone: "success",
        text: `가족 기본 목록을 준비물 ${r.items.length}개로 바꿨어요.`,
      });
    },
  });

  // 비우기: 여행의 준비물을 모두 지운다 (기본 목록은 그대로)
  const clear = useMutation({
    mutationFn: () =>
      apiSend("DELETE", `/api/trips/${trip.id}/packing`, undefined, packingClearResultSchema),
    onSuccess: (r) => {
      queryClient.setQueryData<PackingItem[]>(key, []);
      refreshHome();
      setConfirmClear(false);
      setNotice({ tone: "success", text: `준비물 ${r.deleted}개를 비웠어요.` });
    },
  });

  // 이 단계의 체크를 모두 푼다 (숙소를 옮길 때 돌아올 때 체크를 다시 하려고 등)
  const uncheckAll = useMutation({
    mutationFn: () =>
      apiSend(
        "DELETE",
        `/api/trips/${trip.id}/packing/checks?leg=${leg}`,
        undefined,
        packingUncheckResultSchema,
      ),
    onSuccess: (r) => {
      void queryClient.invalidateQueries({ queryKey: key });
      refreshHome();
      setConfirmUncheck(false);
      setNotice({ tone: "success", text: `${legLabels[leg]} 체크 ${r.unchecked}개를 풀었어요.` });
    },
  });

  const all = packing.data ?? [];

  /** 초기화: 지금 목록이 있으면 확인을 받고, 비어 있으면 바로 채운다 */
  function startReset(target: ResetTarget) {
    setNotice(null);
    importFrom.reset();
    if (all.length === 0) importFrom.mutate({ ...target.source, replace: true });
    else setResetting(target);
  }

  // 돌아올 때는 '할 일'을 빼고 물건만
  const inLeg = leg === "return" ? all.filter(packingOnReturn) : all;
  const checked = inLeg.filter((i) => checkedIn(i, leg)).length;
  // 가족 정보를 아직 못 받아 내가 누군지 모르면 거르지 않는다 (내 것이 숨겨지지 않게)
  const shown =
    mineOnly && me
      ? inLeg.filter((i) => i.assigneeId === null || i.assigneeId === me.userId)
      : inLeg;
  const hidden = inLeg.length - shown.length;
  const memberOf = (id: string | null) => (id ? members.find((m) => m.userId === id) : undefined);
  const templateCount = template.data?.length ?? 0;

  return (
    <div>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-subtitle font-semibold whitespace-nowrap text-ink">
          준비물
          {all.length > 0 && (
            <span className="tabular ml-1.5 text-label font-normal text-ink-3">
              · {all.length}개
            </span>
          )}
        </h2>
        <Menu
          label="준비물 관리"
          icon={EllipsisVertical}
          items={[
            {
              label: "준비물 초기화",
              icon: ListRestart,
              items: [
                {
                  label: "기본 목록에서",
                  icon: Download,
                  hint: templateCount > 0 ? `${templateCount}개` : "비어 있음",
                  onSelect: () =>
                    templateCount > 0
                      ? startReset({ source: { from: "template" }, withName: "가족 기본 목록으로" })
                      : setNotice({
                          tone: "info",
                          text: "가족 기본 목록이 비어 있어요. 가족 정보 화면의 '기본 준비물'에서 먼저 만들어 주세요.",
                        }),
                },
                {
                  label: "추천 목록에서",
                  icon: ListPlus,
                  hint: `${recommendedPacking.length}개`,
                  onSelect: () =>
                    startReset({ source: { from: "recommended" }, withName: "추천 목록으로" }),
                },
                {
                  label: "지난 여행에서",
                  icon: History,
                  onSelect: () => setPickingTrip("reset"),
                },
              ],
            },
            {
              label: "기본 목록으로 저장",
              icon: BookmarkPlus,
              hint: "지금 목록으로 바꾸기",
              onSelect: () => setConfirmSave(true),
            },
            ...(checked > 0
              ? [
                  {
                    label: "체크 모두 풀기",
                    icon: RotateCcw,
                    hint: legLabels[leg],
                    onSelect: () => setConfirmUncheck(true),
                  },
                ]
              : []),
            ...(all.length > 0
              ? [
                  {
                    label: "준비물 비우기",
                    icon: Trash2,
                    tone: "danger" as const,
                    onSelect: () => setConfirmClear(true),
                  },
                ]
              : []),
          ]}
        />
      </div>

      <nav aria-label="챙길 때" className="mb-2 flex w-full gap-1 rounded-md bg-subtle p-1 sm:w-72">
        {(["out", "return"] as const).map((l) => (
          <Link
            key={l}
            to={`/trips/${trip.id}/packing/${l}`}
            replace
            aria-current={leg === l ? "page" : undefined}
            onClick={() => setNotice(null)}
            className={cn(
              "inline-flex h-9 flex-1 items-center justify-center rounded-sm text-label font-semibold transition-colors duration-150",
              leg === l ? "bg-bg text-ink shadow-raised" : "text-ink-3 hover:text-ink",
            )}
          >
            {legLabels[l]}
          </Link>
        ))}
      </nav>
      <p className="mb-4 text-caption text-ink-3">
        {leg === "out"
          ? "떠나기 전에 할 일과 챙길 물건을 체크해요."
          : "숙소를 떠날 때·돌아올 때 빠뜨린 게 없는지 다시 체크해요. 숙소를 옮기면 메뉴의 '체크 모두 풀기'로 다시 시작해요."}
      </p>

      {notice && (
        <div className="mb-3">
          <Notice
            tone={notice.tone}
            title={notice.text}
            action={
              <Button size="sm" variant="ghost" onClick={() => setNotice(null)}>
                닫기
              </Button>
            }
          />
        </div>
      )}
      {importFrom.isError && (
        <div className="mb-3">
          <Notice tone="danger" title="준비물을 가져오지 못했어요">
            {importFrom.error instanceof ApiError &&
            importFrom.error.code === "too_many_packing_items"
              ? importFrom.error.message
              : "잠시 후 다시 시도해 주세요."}
          </Notice>
        </div>
      )}

      {packing.isPending ? (
        <div className="flex flex-col gap-3" role="status" aria-label="준비물을 불러오는 중">
          <Skeleton className="h-24 w-full rounded-lg" />
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="h-12 w-full rounded-md" />
        </div>
      ) : packing.isError ? (
        <Notice
          tone="danger"
          title="준비물을 불러오지 못했어요"
          action={
            <Button size="sm" variant="ghost" onClick={() => packing.refetch()}>
              다시 시도
            </Button>
          }
        />
      ) : all.length === 0 ? (
        <EmptyState
          icon={<Luggage size={24} aria-hidden />}
          title="아직 준비물이 없어요"
          description={
            templateCount > 0
              ? "가족 기본 목록이나 지난 여행 목록으로 시작하고, 아래에서 하나씩 더해요."
              : "여권·충전기·상비약처럼 흔히 챙기는 추천 목록으로 시작하고 고쳐 써요. 다 만든 목록은 기본 목록으로 저장해 두면 다음 여행에 써요."
          }
          action={
            <div className="flex flex-col items-center gap-2">
              {templateCount > 0 ? (
                <Button
                  variant="secondary"
                  icon={Download}
                  loading={importFrom.isPending && importFrom.variables?.from === "template"}
                  onClick={() => importFrom.mutate({ from: "template" })}
                >
                  기본 목록으로 시작 ({templateCount}개)
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  icon={ListPlus}
                  loading={importFrom.isPending && importFrom.variables?.from === "recommended"}
                  onClick={() => importFrom.mutate({ from: "recommended" })}
                >
                  추천 목록으로 시작 ({recommendedPacking.length}개)
                </Button>
              )}
              <Button variant="ghost" icon={History} onClick={() => setPickingTrip("add")}>
                지난 여행에서 가져오기
              </Button>
            </div>
          }
        />
      ) : (
        <>
          <PackingProgress
            label={leg === "out" ? "준비 완료" : "다시 챙긴 짐"}
            checked={shown.filter((i) => checkedIn(i, leg)).length}
            total={shown.length}
          />

          <MineOnlySwitch checked={mineOnly} onChange={setMineOnly} hidden={hidden} />

          {checkFailed && (
            <p role="alert" className="mt-3 text-caption text-danger-ink">
              체크를 저장하지 못했어요. 잠시 후 다시 눌러 주세요.
            </p>
          )}

          {inLeg.length === 0 ? (
            <p className="mt-6 rounded-md bg-subtle px-4 py-3 text-label text-ink-2">
              돌아올 때 다시 챙길 물건이 없어요. '할 일'은 출발할 때만 보여요.
            </p>
          ) : shown.length === 0 ? (
            <p className="mt-6 rounded-md bg-subtle px-4 py-3 text-label text-ink-2">
              공용이거나 내가 챙길 준비물이 없어요. 다른 가족의 준비물은 '내 준비물만 보기'를 끄면
              보여요.
            </p>
          ) : (
            packingCategories.map((c) => {
              const group = shown.filter((i) => i.category === c.value);
              if (group.length === 0) return null;
              const done = group.filter((i) => checkedIn(i, leg)).length;
              return (
                <section key={c.label} aria-label={c.label} className="mt-6">
                  <h3 className="flex items-center gap-2 text-label font-semibold text-ink-2">
                    <c.Icon size={16} aria-hidden className="text-ink-3" />
                    {c.label}
                    <span className="tabular font-normal text-ink-3">
                      {done}/{group.length}
                    </span>
                  </h3>
                  <ul className="mt-1 flex flex-col">
                    {group.map((item) => (
                      <PackingRow
                        key={item.id}
                        item={item}
                        assignee={memberOf(item.assigneeId)}
                        checked={checkedIn(item, leg)}
                        checkWord={
                          leg === "return"
                            ? "다시 챙김"
                            : item.category === "todo"
                              ? "완료"
                              : "챙김"
                        }
                        onToggle={(v) => toggle.mutate({ id: item.id, checked: v })}
                        onOpen={() => setEditing(item)}
                      />
                    ))}
                  </ul>
                </section>
              );
            })
          )}
        </>
      )}

      {!packing.isError && <QuickAdd tripId={trip.id} />}

      <PackingItemSheet
        tripId={trip.id}
        item={editing}
        members={members}
        onClose={() => setEditing(null)}
      />

      <TripPickSheet
        open={pickingTrip !== null}
        reset={pickingTrip === "reset"}
        currentTripId={trip.id}
        pending={importFrom.isPending}
        onClose={() => setPickingTrip(null)}
        onPick={(picked) => {
          const source = { from: "trip", tripId: picked.id } as const;
          if (pickingTrip === "reset") {
            setPickingTrip(null);
            startReset({ source, withName: `‘${picked.name}’ 준비물로` });
          } else importFrom.mutate(source);
        }}
      />

      <Dialog open={confirmSave} onClose={() => setConfirmSave(false)} label="기본 목록 저장 확인">
        <div className="pt-2">
          <p className="pr-8 text-title font-bold text-ink">기본 목록을 바꿀까요?</p>
          <p className="mt-2 text-body text-ink-2">
            지금 준비물 {all.length}개로 가족 기본 목록을 바꿔요.
            {templateCount > 0 && ` 지금 기본 목록(${templateCount}개)은 지워져요.`} 챙길 사람과
            체크는 저장하지 않아요.
          </p>
          {saveTemplate.isError && (
            <div className="mt-4">
              <Notice tone="danger" title="기본 목록을 저장하지 못했어요">
                잠시 후 다시 시도해 주세요.
              </Notice>
            </div>
          )}
          <div className="mt-6 flex flex-col gap-2">
            <Button
              block
              size="lg"
              icon={BookmarkPlus}
              disabled={all.length === 0}
              loading={saveTemplate.isPending}
              onClick={() => saveTemplate.mutate()}
            >
              기본 목록으로 저장
            </Button>
            <Button variant="ghost" block onClick={() => setConfirmSave(false)}>
              취소
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={resetting !== null}
        onClose={() => setResetting(null)}
        label="준비물 초기화 확인"
      >
        <div className="pt-2">
          <p className="pr-8 text-title font-bold text-ink">준비물을 초기화할까요?</p>
          <p className="mt-2 text-body text-ink-2">
            지금 준비물 {all.length}개를 모두 지우고{" "}
            <span className="font-semibold text-ink">{resetting?.withName}</span> 다시 채워요. 챙길
            사람과 체크도 모두 비워져요. 되돌릴 수 없어요.
          </p>
          {importFrom.isError && (
            <div className="mt-4">
              <Notice tone="danger" title="초기화하지 못했어요">
                지금 준비물은 그대로예요. 잠시 후 다시 시도해 주세요.
              </Notice>
            </div>
          )}
          <div className="mt-6 flex flex-col gap-2">
            <Button
              variant="danger"
              icon={ListRestart}
              block
              size="lg"
              loading={importFrom.isPending}
              onClick={() => resetting && importFrom.mutate({ ...resetting.source, replace: true })}
            >
              초기화
            </Button>
            <Button variant="ghost" block onClick={() => setResetting(null)}>
              취소
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog open={confirmClear} onClose={() => setConfirmClear(false)} label="준비물 비우기 확인">
        <div className="pt-2">
          <p className="pr-8 text-title font-bold text-ink">준비물을 모두 비울까요?</p>
          <p className="mt-2 text-body text-ink-2">
            <span className="font-semibold text-ink">‘{trip.name}’</span>의 준비물 {all.length}개
            {checked > 0 && `(체크한 ${checked}개 포함)`}를 모두 지워요. 가족 기본 목록은
            그대로예요. 되돌릴 수 없어요.
          </p>
          {clear.isError && (
            <div className="mt-4">
              <Notice tone="danger" title="준비물을 비우지 못했어요">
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
              loading={clear.isPending}
              onClick={() => clear.mutate()}
            >
              준비물 비우기
            </Button>
            <Button variant="ghost" block onClick={() => setConfirmClear(false)}>
              취소
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={confirmUncheck}
        onClose={() => setConfirmUncheck(false)}
        label="체크 모두 풀기 확인"
      >
        <div className="pt-2">
          <p className="pr-8 text-title font-bold text-ink">{legLabels[leg]} 체크를 모두 풀까요?</p>
          <p className="mt-2 text-body text-ink-2">
            체크한 {checked}개를 다시 안 챙긴 것으로 돌려요.{" "}
            {leg === "return" ? "출발할 때" : "돌아올 때"} 체크와 준비물 목록은 그대로예요.
          </p>
          {uncheckAll.isError && (
            <div className="mt-4">
              <Notice tone="danger" title="체크를 풀지 못했어요">
                잠시 후 다시 시도해 주세요.
              </Notice>
            </div>
          )}
          <div className="mt-6 flex flex-col gap-2">
            <Button
              block
              size="lg"
              icon={RotateCcw}
              loading={uncheckAll.isPending}
              onClick={() => uncheckAll.mutate()}
            >
              체크 모두 풀기
            </Button>
            <Button variant="ghost" block onClick={() => setConfirmUncheck(false)}>
              취소
            </Button>
          </div>
        </div>
      </Dialog>
    </div>
  );
}

/** 내 준비물만 보기 스위치 (공용 + 내가 챙길 것). 켜져 있으면 숨긴 개수를 알려 준다 */
function MineOnlySwitch({
  checked,
  onChange,
  hidden,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  hidden: number;
}) {
  return (
    <label className="mt-4 flex min-h-12 cursor-pointer items-center justify-between gap-3 rounded-md px-1 has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary">
      <span className="min-w-0">
        <span className="block text-label font-semibold text-ink">내 준비물만 보기</span>
        <span className="block text-caption text-ink-3">
          {checked
            ? hidden > 0
              ? `공용과 내가 챙길 것만 보여요 · 다른 가족 것 ${hidden}개 숨김`
              : "공용과 내가 챙길 것만 보여요"
            : "가족 모두의 준비물을 보여요"}
        </span>
      </span>
      <input
        type="checkbox"
        role="switch"
        aria-checked={checked}
        className="sr-only"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
      />
      <span
        aria-hidden
        className={cn(
          "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors duration-150",
          checked ? "bg-primary" : "bg-line-control",
        )}
      >
        <span
          className={cn(
            "absolute left-0.5 size-6 rounded-full bg-white shadow-raised transition-transform duration-150",
            checked && "translate-x-5",
          )}
        />
      </span>
    </label>
  );
}

function PackingProgress({
  label,
  checked,
  total,
}: {
  label: string;
  checked: number;
  total: number;
}) {
  const ratio = total === 0 ? 0 : checked / total;
  return (
    <section aria-label={label} className="rounded-lg bg-subtle px-5 py-4">
      <p className="text-label font-semibold text-ink-2">{label}</p>
      <p className="tabular mt-1 text-headline font-bold text-ink">
        {checked}
        <span className="text-title font-semibold text-ink-3"> / {total}</span>
      </p>
      <div
        role="progressbar"
        aria-label="준비한 비율"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={checked}
        className="mt-3 h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className="h-full rounded-full bg-primary transition-[width] duration-300"
          style={{ width: `${ratio * 100}%` }}
        />
      </div>
      {checked === total && total > 0 && (
        <p className="mt-3 flex items-center gap-1.5 text-label font-semibold text-success">
          <Check size={16} aria-hidden />다 챙겼어요
        </p>
      )}
    </section>
  );
}

function PackingRow({
  item,
  assignee,
  checked,
  checkWord,
  onToggle,
  onOpen,
}: {
  item: PackingItem;
  assignee: FamilyMember | undefined;
  /** 지금 단계(출발할 때·돌아올 때)에서 체크했는지 */
  checked: boolean;
  /** 화면 읽기용 체크 이름 (챙김·완료·다시 챙김) */
  checkWord: string;
  onToggle: (checked: boolean) => void;
  onOpen: () => void;
}) {
  return (
    <li className="flex items-center gap-1 border-b border-line last:border-b-0">
      <label className="flex size-12 shrink-0 items-center justify-center rounded-md transition-colors duration-150 hover:bg-subtle has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-primary">
        <input
          type="checkbox"
          className="sr-only"
          checked={checked}
          onChange={(e) => onToggle(e.target.checked)}
          aria-label={`${item.title}${item.quantity > 1 ? ` ${item.quantity}개` : ""} ${checkWord}`}
        />
        <span
          aria-hidden
          className={cn(
            "flex size-5 items-center justify-center rounded-sm border-2 transition-colors duration-150",
            checked ? "border-primary bg-primary text-white" : "border-ink-3 bg-bg",
          )}
        >
          {checked && <Check size={14} strokeWidth={3} />}
        </span>
      </label>
      <button
        type="button"
        onClick={onOpen}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-md py-3 pr-2 pl-1 text-left transition-colors duration-150 hover:bg-subtle"
      >
        <span className="min-w-0 flex-1">
          <span className="flex items-baseline gap-1.5">
            <span
              className={cn(
                "min-w-0 truncate text-body font-semibold",
                checked ? "text-ink-3 line-through" : "text-ink",
              )}
            >
              {item.title}
            </span>
            <QuantityMark quantity={item.quantity} />
          </span>
          {item.memo && (
            <span className="mt-0.5 line-clamp-2 block text-label text-ink-3">{item.memo}</span>
          )}
        </span>
        {assignee && (
          <span className="flex shrink-0 items-center">
            <Avatar name={assignee.displayName} url={assignee.avatarUrl} size={24} />
            <span className="sr-only">챙길 사람 {assignee.displayName}</span>
          </span>
        )}
      </button>
    </li>
  );
}

/** 목록 아래 빠른 추가: 이름 + 분류, 수량 1·공용 (고치려면 항목을 눌러 시트에서) */
function QuickAdd({ tripId }: { tripId: string }) {
  const queryClient = useQueryClient();
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PackingCategoryValue>("none");
  const add = useMutation({
    mutationFn: (input: PackingItemInput) =>
      apiSend("POST", `/api/trips/${tripId}/packing`, input, packingItemSchema),
    onSuccess: (item) => {
      queryClient.setQueryData<PackingItem[]>(packingKey(tripId), (items) => [
        ...(items ?? []),
        item,
      ]);
      void queryClient.invalidateQueries({ queryKey: ["home"] });
      setTitle("");
      inputRef.current?.focus();
    },
  });

  function submit(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    add.mutate({ title: t, category: fromCategoryValue(category) });
  }

  return (
    <form onSubmit={submit} className="mt-6 border-t border-line pt-4">
      <label htmlFor={inputId} className="text-label font-medium text-ink-2">
        준비물 추가
      </label>
      <div className="mt-1.5 flex items-center gap-2">
        <SelectMenu
          label="새 준비물 분류"
          size="field"
          value={category}
          options={packingCategorySelectOptions}
          onChange={setCategory}
        />
        <input
          ref={inputRef}
          id={inputId}
          value={title}
          maxLength={100}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="예: 여권, 충전기"
          enterKeyHint="done"
          className="h-12 min-w-0 flex-1 rounded-md border border-line-control bg-bg px-3.5 text-body text-ink transition-colors duration-150 placeholder:text-ink-3 hover:border-ink-3 focus:border-primary focus:ring-3 focus:ring-primary-soft-hover focus:outline-none"
        />
        <Button
          type="submit"
          size="lg"
          icon={Plus}
          loading={add.isPending}
          disabled={!title.trim()}
        >
          추가
        </Button>
      </div>
      {add.isError && (
        <p role="alert" className="mt-1.5 text-caption text-danger-ink">
          {add.error instanceof ApiError && add.error.status === 400
            ? add.error.message
            : "추가하지 못했어요. 잠시 후 다시 시도해 주세요."}
        </p>
      )}
    </form>
  );
}

/** 준비물 고치기 시트: 이름·수량·분류·챙길 사람·메모, 지우기 */
function PackingItemSheet({
  tripId,
  item,
  members,
  onClose,
}: {
  tripId: string;
  item: PackingItem | null;
  members: FamilyMember[];
  onClose: () => void;
}) {
  return (
    <Sheet open={item !== null} onClose={onClose} title="준비물 고치기">
      {item && (
        <PackingItemForm
          key={item.id}
          tripId={tripId}
          item={item}
          members={members}
          onDone={onClose}
        />
      )}
    </Sheet>
  );
}

function PackingItemForm({
  tripId,
  item,
  members,
  onDone,
}: {
  tripId: string;
  item: PackingItem;
  members: FamilyMember[];
  onDone: () => void;
}) {
  const queryClient = useQueryClient();
  const [title, setTitle] = useState(item.title);
  const [quantity, setQuantity] = useState(item.quantity);
  const [category, setCategory] = useState(item.category);
  const [assigneeId, setAssigneeId] = useState(item.assigneeId);
  const [memo, setMemo] = useState(item.memo ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [tried, setTried] = useState(false);
  const key = packingKey(tripId);

  const save = useMutation({
    mutationFn: (patch: PackingItemPatch) =>
      apiSend("PATCH", `/api/packing/${item.id}`, patch, packingItemSchema),
    onSuccess: (saved) => {
      queryClient.setQueryData<PackingItem[]>(key, (items) =>
        items?.map((i) => (i.id === saved.id ? saved : i)),
      );
      onDone();
    },
  });
  const remove = useMutation({
    mutationFn: () => apiSend("DELETE", `/api/packing/${item.id}`),
    onSuccess: () => {
      queryClient.setQueryData<PackingItem[]>(key, (items) =>
        items?.filter((i) => i.id !== item.id),
      );
      void queryClient.invalidateQueries({ queryKey: ["home"] });
      onDone();
    },
  });

  const titleError = tried && !title.trim() ? "준비물 이름을 입력해 주세요" : undefined;

  function submit(e: FormEvent) {
    e.preventDefault();
    setTried(true);
    if (!title.trim()) return;
    save.mutate({ title: title.trim(), quantity, category, assigneeId, memo: memo.trim() || null });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-5">
      <TextField
        label="준비물 이름"
        value={title}
        maxLength={100}
        onChange={(e) => setTitle(e.target.value)}
        error={titleError}
      />

      <div className="flex flex-col gap-1.5">
        <span className="text-label font-medium text-ink-2">수량</span>
        <QuantityStepper value={quantity} onChange={setQuantity} name={title.trim() || undefined} />
      </div>

      <fieldset>
        <legend className="mb-1.5 text-label font-medium text-ink-2">분류</legend>
        <div className="flex flex-wrap gap-2">
          {packingCategories.map((c) => (
            <ChoiceChip
              key={c.label}
              name="packing-category"
              checked={category === c.value}
              onChange={() => setCategory(c.value)}
              icon={c.Icon}
              label={c.label}
            />
          ))}
        </div>
      </fieldset>

      {members.length > 0 && (
        <fieldset>
          <legend className="mb-1.5 text-label font-medium text-ink-2">챙길 사람</legend>
          <div className="flex flex-wrap gap-2">
            <ChoiceChip
              name="packing-assignee"
              checked={assigneeId === null}
              onChange={() => setAssigneeId(null)}
              icon={Users}
              label="공용"
            />
            {members.map((m) => (
              <ChoiceChip
                key={m.userId}
                name="packing-assignee"
                checked={assigneeId === m.userId}
                onChange={() => setAssigneeId(m.userId)}
                label={m.isMe ? `${m.displayName} (나)` : m.displayName}
              />
            ))}
          </div>
        </fieldset>
      )}

      <TextArea
        label="메모"
        optional
        rows={2}
        maxLength={500}
        value={memo}
        onChange={(e) => setMemo(e.target.value)}
        placeholder="예: 유효기간 6개월 이상 남았는지 확인"
      />

      {save.isError && (
        <Notice tone="danger" title="저장하지 못했어요">
          {save.error instanceof ApiError && save.error.status === 400
            ? save.error.message
            : "잠시 후 다시 시도해 주세요."}
        </Notice>
      )}

      <div className="flex flex-col gap-2">
        <Button type="submit" size="lg" block loading={save.isPending}>
          저장
        </Button>
        {confirmDelete ? (
          <div className="flex gap-2">
            <Button
              variant="danger"
              icon={Trash2}
              block
              loading={remove.isPending}
              onClick={() => remove.mutate()}
            >
              정말 지우기
            </Button>
            <Button variant="ghost" block onClick={() => setConfirmDelete(false)}>
              취소
            </Button>
          </div>
        ) : (
          <Button variant="ghost" icon={Trash2} block onClick={() => setConfirmDelete(true)}>
            준비물 지우기
          </Button>
        )}
        {remove.isError && (
          <p role="alert" className="text-caption text-danger-ink">
            지우지 못했어요. 잠시 후 다시 시도해 주세요.
          </p>
        )}
      </div>
    </form>
  );
}

/** 준비물을 가져올 다른 여행 고르기 (같은 가족의 여행, 최근 순) */
function TripPickSheet({
  open,
  reset,
  currentTripId,
  pending,
  onClose,
  onPick,
}: {
  open: boolean;
  /** 초기화로 여는지 (안내 문구만 다르다) */
  reset: boolean;
  currentTripId: string;
  pending: boolean;
  onClose: () => void;
  onPick: (trip: { id: string; name: string }) => void;
}) {
  const trips = useQuery({
    queryKey: ["trips"],
    queryFn: async () => (await apiGet("/api/trips", tripListSchema)).trips,
    enabled: open,
  });
  const others = (trips.data ?? [])
    .filter((t) => t.id !== currentTripId)
    .sort((a, b) => b.startDate.localeCompare(a.startDate));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={reset ? "지난 여행으로 초기화" : "지난 여행에서 가져오기"}
    >
      <p className="text-label text-ink-2">
        {reset
          ? "고른 여행의 준비물로 이 여행 준비물을 다시 채워요. 챙길 사람과 체크는 비워요."
          : "고른 여행의 준비물을 이 여행에 더해요. 이미 있는 이름은 건너뛰고, 챙길 사람과 체크는 비워요."}
      </p>
      <div className="mt-4">
        {trips.isPending ? (
          <div className="flex flex-col gap-2" role="status" aria-label="여행을 불러오는 중">
            <Skeleton className="h-14 w-full rounded-md" />
            <Skeleton className="h-14 w-full rounded-md" />
          </div>
        ) : trips.isError ? (
          <Notice
            tone="danger"
            title="여행 목록을 불러오지 못했어요"
            action={
              <Button size="sm" variant="ghost" onClick={() => trips.refetch()}>
                다시 시도
              </Button>
            }
          />
        ) : others.length === 0 ? (
          <p className="rounded-md bg-subtle px-4 py-3 text-label text-ink-2">
            가져올 다른 여행이 없어요.
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {others.map((t) => (
              <li key={t.id}>
                <button
                  type="button"
                  disabled={pending}
                  onClick={() => onPick({ id: t.id, name: t.name })}
                  className="flex min-h-14 w-full items-center justify-between gap-3 rounded-md border border-line px-4 py-2.5 text-left transition-colors duration-150 hover:bg-subtle disabled:opacity-60"
                >
                  <span className="min-w-0">
                    <span className="block truncate text-body font-semibold text-ink">
                      {t.name}
                    </span>
                    <span className="tabular block text-caption text-ink-3">
                      {formatDate(t.startDate, false)} – {formatDate(t.endDate, false)} ·{" "}
                      {t.destinationName}
                    </span>
                  </span>
                  <ChevronRight size={18} aria-hidden className="shrink-0 text-ink-3" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

/* ── 가족 기본 목록 고치기 (가족 화면) ─────────────────────────────── */

type Draft = Pick<PackingTemplateItem, "title" | "quantity" | "category" | "memo"> & {
  key: string;
};

const toDraft = (items: PackingTemplateItem[]): Draft[] =>
  items.map((i) => ({
    key: i.id,
    title: i.title,
    quantity: i.quantity,
    category: i.category,
    memo: i.memo,
  }));

const sameDraft = (a: Draft[], b: Draft[]) =>
  a.length === b.length &&
  a.every(
    (d, i) =>
      d.title === b[i]?.title && d.quantity === b[i]?.quantity && d.category === b[i]?.category,
  );

/**
 * 가족 기본 준비물: 새 여행의 준비물을 채울 때 복사하는 목록. 고친 뒤 '기본 목록 저장'으로 통째로 저장한다.
 * 담당자·체크는 여행마다 정하므로 여기에는 없다.
 */
export function PackingTemplateEditor() {
  const queryClient = useQueryClient();
  const template = usePackingTemplate();
  const [draft, setDraft] = useState<Draft[] | null>(null);
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PackingCategoryValue>("none");
  const [dupe, setDupe] = useState(false);
  const [saved, setSaved] = useState(false);
  const inputId = useId();

  // 서버 값이 바뀌면(처음 불러옴·저장) 고치던 것이 없을 때만 따라간다
  useEffect(() => {
    if (template.data && draft === null) setDraft(toDraft(template.data));
  }, [template.data, draft]);

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(t);
  }, [saved]);

  const save = useMutation({
    mutationFn: (items: Draft[]) =>
      apiSend(
        "PUT",
        "/api/family/packing-template",
        {
          items: items.map(({ title, quantity, category, memo }) => ({
            title,
            quantity,
            category,
            memo,
          })),
        },
        packingTemplateSchema,
      ),
    onSuccess: (r) => {
      queryClient.setQueryData(packingTemplateKey, r.items);
      setDraft(toDraft(r.items));
      setSaved(true);
    },
  });

  const items = draft ?? [];
  const dirty = template.data ? !sameDraft(items, toDraft(template.data)) : false;

  function add(e: FormEvent) {
    e.preventDefault();
    const t = title.trim();
    if (!t) return;
    if (items.some((d) => packingTitleKey(d.title) === packingTitleKey(t))) {
      setDupe(true);
      return;
    }
    setDraft([
      ...items,
      {
        key: crypto.randomUUID(),
        title: t,
        quantity: 1,
        category: fromCategoryValue(category),
        memo: null,
      },
    ]);
    setTitle("");
    setDupe(false);
  }

  // 추천 목록 중 아직 없는 것 (이름은 공백·대소문자 무시로 비교)
  const missing = recommendedPacking.filter(
    (r) => !items.some((d) => packingTitleKey(d.title) === packingTitleKey(r.title)),
  );
  const addRecommended = () =>
    setDraft([
      ...items,
      ...missing.map((r) => ({
        key: crypto.randomUUID(),
        title: r.title,
        quantity: 1,
        category: r.category,
        memo: null,
      })),
    ]);

  const update = (key: string, patch: Partial<Draft>) =>
    setDraft(items.map((d) => (d.key === key ? { ...d, ...patch } : d)));

  return (
    <section
      id="packing-template"
      aria-labelledby="packing-template-title"
      className="scroll-mt-20"
    >
      <h2 id="packing-template-title" className="text-subtitle font-semibold text-ink">
        기본 준비물
        {items.length > 0 && (
          <span className="tabular ml-1.5 text-label font-normal text-ink-3">
            · {items.length}개
          </span>
        )}
      </h2>
      <p className="mt-1 text-label text-ink-2">
        여행마다 늘 챙기는 것을 적어 두면, 여행의 준비물 화면에서 한 번에 가져올 수 있어요.
      </p>

      {template.isPending ? (
        <div
          className="mt-4 flex flex-col gap-2"
          role="status"
          aria-label="기본 준비물을 불러오는 중"
        >
          <Skeleton className="h-12 w-full rounded-md" />
          <Skeleton className="h-12 w-full rounded-md" />
        </div>
      ) : template.isError ? (
        <div className="mt-4">
          <Notice
            tone="danger"
            title="기본 준비물을 불러오지 못했어요"
            action={
              <Button size="sm" variant="ghost" onClick={() => template.refetch()}>
                다시 시도
              </Button>
            }
          />
        </div>
      ) : (
        <>
          {items.length === 0 ? (
            <div className="mt-4 flex flex-col items-start gap-3 rounded-md bg-subtle px-4 py-3">
              <p className="text-label text-ink-2">
                아직 없어요. 추천 목록으로 채운 뒤 고치거나, 아래에서 하나씩 더해요.
              </p>
              <Button variant="secondary" size="sm" icon={ListPlus} onClick={addRecommended}>
                추천 목록으로 채우기 ({missing.length}개)
              </Button>
            </div>
          ) : (
            <ul className="mt-3 flex flex-col">
              {items.map((d) => {
                const c = packingCategoryOf(d.category);
                return (
                  <li
                    key={d.key}
                    className="flex items-center gap-3 border-b border-line py-2 last:border-b-0"
                  >
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-subtle text-ink-2">
                      <c.Icon size={16} aria-hidden />
                      <span className="sr-only">{c.label}</span>
                    </span>
                    <span className="min-w-0 flex-1 truncate text-body font-semibold text-ink">
                      {d.title}
                    </span>
                    <QuantityStepper
                      size="sm"
                      name={d.title}
                      value={d.quantity}
                      onChange={(quantity) => update(d.key, { quantity })}
                    />
                    <IconButton
                      label={`${d.title} 빼기`}
                      icon={Trash2}
                      size="sm"
                      onClick={() => setDraft(items.filter((x) => x.key !== d.key))}
                    />
                  </li>
                );
              })}
            </ul>
          )}

          {items.length > 0 && missing.length > 0 && (
            <Button
              variant="ghost"
              size="sm"
              icon={ListPlus}
              className="mt-2"
              onClick={addRecommended}
            >
              추천 목록에서 {missing.length}개 더하기
            </Button>
          )}

          <form onSubmit={add} className="mt-4">
            <label htmlFor={inputId} className="text-label font-medium text-ink-2">
              기본 준비물 더하기
            </label>
            <div className="mt-1.5 flex items-center gap-2">
              <SelectMenu
                label="더할 준비물 분류"
                size="field"
                value={category}
                options={packingCategorySelectOptions}
                onChange={setCategory}
              />
              <input
                id={inputId}
                value={title}
                maxLength={100}
                onChange={(e) => {
                  setTitle(e.target.value);
                  setDupe(false);
                }}
                placeholder="예: 여권"
                aria-invalid={dupe || undefined}
                className={cn(
                  "h-12 min-w-0 flex-1 rounded-md border bg-bg px-3.5 text-body text-ink transition-colors duration-150 placeholder:text-ink-3 focus:border-primary focus:ring-3 focus:ring-primary-soft-hover focus:outline-none",
                  dupe ? "border-danger" : "border-line-control hover:border-ink-3",
                )}
              />
              <Button
                type="submit"
                variant="secondary"
                size="lg"
                icon={Plus}
                disabled={!title.trim()}
              >
                더하기
              </Button>
            </div>
            {dupe && (
              <p role="alert" className="mt-1.5 text-caption text-danger-ink">
                이미 있는 준비물이에요. 수량을 늘리려면 목록의 + 를 눌러요.
              </p>
            )}
          </form>

          {save.isError && (
            <div className="mt-4">
              <Notice tone="danger" title="기본 준비물을 저장하지 못했어요">
                {save.error instanceof ApiError && save.error.status === 400
                  ? save.error.message
                  : "잠시 후 다시 시도해 주세요."}
              </Notice>
            </div>
          )}
          <div className="mt-4 flex items-center gap-3">
            <Button
              size="lg"
              disabled={!dirty}
              loading={save.isPending}
              onClick={() => save.mutate(items)}
            >
              기본 목록 저장
            </Button>
            {dirty && (
              <Button
                variant="ghost"
                onClick={() => template.data && setDraft(toDraft(template.data))}
              >
                되돌리기
              </Button>
            )}
            {saved && !dirty && (
              <span role="status" className="text-label font-semibold text-success">
                저장했어요
              </span>
            )}
          </div>
        </>
      )}
    </section>
  );
}
