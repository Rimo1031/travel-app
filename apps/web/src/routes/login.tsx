import { useState } from "react";
import { Link, useSearchParams } from "react-router";
import { type LoginError, loginUrl, parseLoginError } from "../auth/login.ts";
import { Notice } from "../ui/feedback.tsx";
import { GoogleButton } from "../ui/google-button.tsx";
import { AuthShell } from "./auth-shell.tsx";

const errorCopy: Record<
  LoginError,
  { tone: "info" | "warning" | "danger"; title: string; body: string }
> = {
  not_invited: {
    tone: "warning",
    title: "이 Google 계정은 아직 가족에 없어요",
    body: "초대받은 계정으로 다시 로그인하거나, 가족에게 이 계정으로 초대해 달라고 해 주세요.",
  },
  invite_invalid: {
    tone: "warning",
    title: "초대 링크가 만료됐거나 올바르지 않아요",
    body: "초대 링크는 만든 지 7일까지 쓸 수 있어요. 가족에게 새 초대 링크를 받아 주세요.",
  },
  cancelled: {
    tone: "info",
    title: "로그인을 취소했어요",
    body: "다시 하려면 아래 버튼을 눌러 주세요.",
  },
  failed: {
    tone: "danger",
    title: "로그인하지 못했어요",
    body: "잠시 후 다시 시도해 주세요. 계속 안 되면 인터넷 연결을 확인해 주세요.",
  },
};

export function LoginPage() {
  const [params] = useSearchParams();
  const error = parseLoginError(params.get("error"));
  const [redirecting, setRedirecting] = useState(false);
  const copy = error ? errorCopy[error] : null;

  return (
    <AuthShell
      title={
        <>
          우리 가족 여행 일정,
          <br />
          한곳에서
        </>
      }
      description="날짜별 일정을 가족과 함께 짜고, 여행 중엔 오늘 일정과 경비를 한눈에 봐요."
    >
      {copy && (
        <Notice tone={copy.tone} title={copy.title}>
          {copy.body}
        </Notice>
      )}
      <GoogleButton
        loading={redirecting}
        onClick={() => {
          setRedirecting(true);
          window.location.assign(loginUrl());
        }}
      >
        {error === "not_invited" ? "다른 Google 계정으로 계속하기" : undefined}
      </GoogleButton>
      <p className="text-center text-caption text-balance text-ink-3">
        초대받은 가족만 쓸 수 있어요. 초대 링크가 없다면 가족에게 받아 주세요.
      </p>
    </AuthShell>
  );
}

export function InvitePage({ code }: { code: string }) {
  const [redirecting, setRedirecting] = useState(false);
  return (
    <AuthShell
      title={
        <>
          가족 여행에
          <br />
          초대받았어요
        </>
      }
      description="Google 계정으로 로그인하면 가족이 만든 여행 일정을 함께 보고 고칠 수 있어요."
    >
      <GoogleButton
        loading={redirecting}
        onClick={() => {
          setRedirecting(true);
          window.location.assign(loginUrl(code));
        }}
      >
        Google 계정으로 참여하기
      </GoogleButton>
      <p className="text-center text-caption text-balance text-ink-3">
        이미 가족이라면{" "}
        <Link to="/login" className="font-semibold text-primary-ink underline">
          로그인
        </Link>
      </p>
    </AuthShell>
  );
}
