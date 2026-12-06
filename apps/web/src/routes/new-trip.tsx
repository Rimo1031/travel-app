import { useMutation, useQueryClient } from "@tanstack/react-query";
import { tripSchema } from "@travel/shared";
import { ChevronLeft } from "lucide-react";
import { Link, useNavigate } from "react-router";
import { ApiError, apiSend } from "../api.ts";
import { Notice } from "../ui/feedback.tsx";
import { TripForm } from "./trip-form.tsx";

/* 새 여행: /trips/new — 만들면 그 여행의 1일차 일정 화면으로 간다. */

export function NewTripPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useMutation({
    mutationFn: (input: unknown) => apiSend("POST", "/api/trips", input, tripSchema),
    onSuccess: (trip) => {
      void queryClient.invalidateQueries({ queryKey: ["home"] });
      void queryClient.invalidateQueries({ queryKey: ["trips"] });
      navigate(`/trips/${trip.id}/day/1`, { replace: true });
    },
  });

  return (
    <main className="mx-auto max-w-xl px-5 pt-4 pb-10 md:px-8 md:pt-8">
      <Link
        to="/trips"
        className="-ml-2 inline-flex items-center gap-0.5 rounded-sm px-2 py-1.5 text-label font-semibold text-ink-3 hover:text-ink"
      >
        <ChevronLeft size={18} aria-hidden />
        여행 목록
      </Link>
      <h1 className="mt-2 text-headline font-bold text-ink">새 여행</h1>
      <TripForm
        submitLabel="여행 만들기"
        withStays
        pending={create.isPending}
        onSubmit={(input) => create.mutate(input)}
        notice={
          create.isError && (
            <Notice tone="danger" title="여행을 만들지 못했어요">
              {create.error instanceof ApiError
                ? create.error.message
                : "인터넷 연결을 확인한 뒤 다시 시도해 주세요."}
            </Notice>
          )
        }
      />
    </main>
  );
}
