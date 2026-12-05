import { useQuery } from "@tanstack/react-query";
import { type TripItem, tripItemSchema } from "@travel/shared";
import { fetchHealth } from "../api.ts";

// shared 스키마를 web에서 쓰는 예시. 실제 일정 데이터는 일정 기능에서 API로 받는다.
const sampleItem: TripItem = tripItemSchema.parse({
  id: "7f1c2a9e-4b7d-4c1e-9a52-0d6f3b8e1a11",
  tripId: "0b8e5d3c-2f4a-4e6b-8c1d-9a7f6e5d4c3b",
  title: "공항 도착",
  date: "2027-03-01",
  startTime: "10:30",
});

export function HomePage() {
  const health = useQuery({ queryKey: ["health"], queryFn: fetchHealth });

  return (
    <main className="mx-auto max-w-3xl space-y-6 px-5 py-8 md:px-8">
      <h1 className="text-display font-bold">Tripin</h1>
      <section className="rounded-lg border border-line p-5">
        <h2 className="mb-2 text-subtitle font-semibold">서버 상태</h2>
        {health.isPending && <p className="text-ink-3">확인 중…</p>}
        {health.isError && <p className="text-danger-ink">오류: {health.error.message}</p>}
        {health.data && (
          <pre className="rounded-sm bg-subtle p-3 text-label" data-testid="health">
            {JSON.stringify(health.data, null, 2)}
          </pre>
        )}
      </section>
      <section className="rounded-lg border border-line p-5">
        <h2 className="mb-2 text-subtitle font-semibold">일정 항목 예시</h2>
        <p className="tabular">
          {sampleItem.date} {sampleItem.startTime} · {sampleItem.title}
        </p>
      </section>
    </main>
  );
}
