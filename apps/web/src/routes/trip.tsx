import { useParams } from "react-router";

export function TripPage() {
  const { id } = useParams();
  return <p className="text-slate-600">일정 {id} — 준비 중</p>;
}
