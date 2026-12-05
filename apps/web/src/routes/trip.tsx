import { useParams } from "react-router";

export function TripsPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-8 md:px-8">
      <p className="text-body text-ink-3">여행 목록 — 준비 중</p>
    </main>
  );
}

export function TripPage() {
  const { tripId: id } = useParams();
  return (
    <main className="mx-auto max-w-3xl px-5 py-8 md:px-8">
      <p className="text-body text-ink-3">일정 {id} — 준비 중</p>
    </main>
  );
}

export function NewTripPage() {
  return (
    <main className="mx-auto max-w-3xl px-5 py-8 md:px-8">
      <p className="text-body text-ink-3">새 여행 만들기 — 준비 중</p>
    </main>
  );
}
