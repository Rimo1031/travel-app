import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type Family, familySchema, inviteCreatedSchema } from "@travel/shared";
import { Check, Copy, Link2, Share2 } from "lucide-react";
import { type FormEvent, useEffect, useState } from "react";
import { ApiError, apiGet, apiSend } from "../api.ts";
import { Avatar } from "../ui/avatar.tsx";
import { Button } from "../ui/button.tsx";
import { Badge, Notice, Skeleton } from "../ui/feedback.tsx";
import { TextField } from "../ui/field.tsx";
import { PackingTemplateEditor } from "./packing.tsx";

/*
 * 가족 정보: /family
 * 가족 이름 바꾸기, 구성원 보기, 초대 링크 만들기. 구성원 모두 같은 권한이다.
 * 맨 아래 내 기본 준비물(사람마다 따로)도 여기서 고친다.
 */

export function FamilyPage() {
  const family = useQuery({
    queryKey: ["family"],
    queryFn: () => apiGet("/api/family", familySchema),
  });

  return (
    <main className="mx-auto flex max-w-2xl flex-col gap-10 px-5 pt-6 pb-10 md:px-8 md:pt-10">
      <h1 className="text-headline font-bold text-ink">가족 정보</h1>

      {family.isPending && <FamilySkeleton />}
      {family.isError && (
        <Notice
          tone="danger"
          title="가족 정보를 불러오지 못했어요"
          action={
            <Button size="sm" variant="ghost" onClick={() => family.refetch()}>
              다시 시도
            </Button>
          }
        />
      )}
      {family.data && (
        <>
          <NameSection family={family.data} />
          <MembersSection family={family.data} />
          <InviteSection />
          <PackingTemplateEditor />
        </>
      )}
    </main>
  );
}

/* ── 가족 이름 ───────────────────────────────────────────────────── */

function NameSection({ family }: { family: Family }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState(family.name);
  const [saved, setSaved] = useState(false);
  const changed = name.trim() !== family.name && name.trim().length > 0;

  const save = useMutation({
    mutationFn: () => apiSend("PATCH", "/api/family", { name: name.trim() }, familySchema),
    onSuccess: (f) => {
      queryClient.setQueryData(["family"], f);
      void queryClient.invalidateQueries({ queryKey: ["me"] });
      setName(f.name);
      setSaved(true);
    },
  });

  useEffect(() => {
    if (!saved) return;
    const t = setTimeout(() => setSaved(false), 2500);
    return () => clearTimeout(t);
  }, [saved]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (changed) save.mutate();
  }

  return (
    <section aria-labelledby="family-name-title">
      <h2 id="family-name-title" className="sr-only">
        가족 이름
      </h2>
      <form onSubmit={submit} className="flex items-end gap-2">
        <div className="min-w-0 flex-1">
          <TextField
            label="가족 이름"
            value={name}
            maxLength={40}
            onChange={(e) => {
              setName(e.target.value);
              setSaved(false);
            }}
            error={
              name.trim().length === 0
                ? "가족 이름을 입력해 주세요."
                : save.isError
                  ? "저장하지 못했어요. 잠시 후 다시 시도해 주세요."
                  : undefined
            }
          />
        </div>
        <Button
          type="submit"
          size="lg"
          disabled={!changed}
          loading={save.isPending}
          className="mb-px"
        >
          저장
        </Button>
      </form>
      <p role="status" className="mt-1.5 h-5 text-caption text-success">
        {saved && (
          <span className="inline-flex items-center gap-1">
            <Check size={14} aria-hidden />
            저장했어요
          </span>
        )}
      </p>
    </section>
  );
}

/* ── 구성원 ──────────────────────────────────────────────────────── */

function MembersSection({ family }: { family: Family }) {
  return (
    <section aria-labelledby="members-title">
      <h2 id="members-title" className="text-subtitle font-semibold text-ink">
        구성원{" "}
        <span className="tabular text-label font-normal text-ink-3">{family.members.length}명</span>
      </h2>
      <ul className="mt-2 flex flex-col">
        {family.members.map((m) => (
          <li
            key={m.userId}
            className="flex items-center gap-3 border-b border-line py-3 last:border-b-0"
          >
            <Avatar name={m.displayName} url={m.avatarUrl} size={40} />
            <div className="min-w-0 flex-1">
              <p className="flex items-center gap-1.5 text-body font-semibold text-ink">
                <span className="truncate">{m.displayName}</span>
                {m.isMe && <Badge tone="primary">나</Badge>}
              </p>
              <p className="truncate text-label text-ink-3">{m.email}</p>
            </div>
            <p className="tabular shrink-0 text-caption text-ink-3">{joinedText(m.joinedAt)}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── 초대 ────────────────────────────────────────────────────────── */

function InviteSection() {
  const [copied, setCopied] = useState(false);
  const create = useMutation({
    mutationFn: () => apiSend("POST", "/api/invites", undefined, inviteCreatedSchema),
    onSuccess: () => setCopied(false),
  });
  const invite = create.data;
  const canShare = typeof navigator !== "undefined" && "share" in navigator;

  async function copy() {
    if (!invite) return;
    await navigator.clipboard.writeText(invite.url);
    setCopied(true);
  }

  async function share() {
    if (!invite) return;
    try {
      await navigator.share({
        title: "Tripin 가족 초대",
        text: "가족 여행 일정을 같이 봐요",
        url: invite.url,
      });
    } catch {
      // 사용자가 공유를 취소함
    }
  }

  return (
    <section aria-labelledby="invite-title">
      <h2 id="invite-title" className="text-subtitle font-semibold text-ink">
        가족 초대
      </h2>
      <p className="mt-1 text-label text-ink-3">
        초대 링크 하나로 7일 동안 여러 사람이 가족에 들어올 수 있어요. 가족 단톡방에 한 번 보내면
        돼요.
      </p>

      {invite ? (
        <div className="mt-4 rounded-lg bg-subtle p-4">
          <label htmlFor="invite-url" className="text-caption font-semibold text-ink-2">
            초대 링크 · {expiresText(invite.expiresAt)}까지
          </label>
          <input
            id="invite-url"
            readOnly
            value={invite.url}
            onFocus={(e) => e.currentTarget.select()}
            className="mt-1.5 h-11 w-full rounded-md border border-line-control bg-bg px-3 text-body text-ink"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            <Button icon={copied ? Check : Copy} onClick={copy}>
              {copied ? "복사했어요" : "링크 복사"}
            </Button>
            {canShare && (
              <Button variant="secondary" icon={Share2} onClick={share}>
                공유
              </Button>
            )}
            <Button variant="ghost" onClick={() => create.mutate()} loading={create.isPending}>
              새 링크 만들기
            </Button>
          </div>
        </div>
      ) : (
        <div className="mt-4">
          <Button
            variant="secondary"
            icon={Link2}
            onClick={() => create.mutate()}
            loading={create.isPending}
          >
            초대 링크 만들기
          </Button>
        </div>
      )}
      {create.isError && (
        <div className="mt-3">
          <Notice tone="danger" title="초대 링크를 만들지 못했어요">
            {create.error instanceof ApiError
              ? create.error.message
              : "잠시 후 다시 시도해 주세요."}
          </Notice>
        </div>
      )}
    </section>
  );
}

/* ── 보조 ────────────────────────────────────────────────────────── */

function joinedText(iso: string): string {
  return `${new Intl.DateTimeFormat("ko-KR", { year: "numeric", month: "short", day: "numeric" }).format(new Date(iso))} 가입`;
}

function expiresText(iso: string): string {
  return new Intl.DateTimeFormat("ko-KR", {
    month: "long",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(iso));
}

function FamilySkeleton() {
  return (
    <div role="status" aria-label="가족 정보를 불러오는 중" className="flex flex-col gap-6">
      <Skeleton className="h-12 w-full" />
      {[0, 1].map((i) => (
        <div key={i} className="flex items-center gap-3">
          <Skeleton className="size-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-5 w-1/3" />
            <Skeleton className="h-4 w-1/2" />
          </div>
        </div>
      ))}
    </div>
  );
}
