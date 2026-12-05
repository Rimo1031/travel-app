import { useState } from "react";
import { cn } from "./cn.ts";

/**
 * 프로필 사진. 사진이 없거나 못 불러오면 이름 첫 글자.
 * Google 사진은 리퍼러를 보내지 않고 불러온다.
 */
export function Avatar({
  name,
  url,
  size = 32,
  className,
}: {
  name: string;
  url: string | null | undefined;
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const style = { width: size, height: size };
  if (url && !failed) {
    return (
      <img
        src={url}
        alt=""
        width={size}
        height={size}
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        style={style}
        className={cn("shrink-0 rounded-full bg-muted object-cover", className)}
      />
    );
  }
  return (
    <span
      aria-hidden
      style={{ ...style, fontSize: Math.round(size * 0.42) }}
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-primary-soft font-semibold text-primary-ink",
        className,
      )}
    >
      {Array.from(name.trim())[0] ?? "?"}
    </span>
  );
}
