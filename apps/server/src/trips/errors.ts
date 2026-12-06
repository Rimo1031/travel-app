/** trips 함수가 입력이 규칙에 맞지 않을 때 던진다. 라우트는 이를 400으로 바꾼다. */
export class TripsRuleError extends Error {
  constructor(
    readonly code:
      | "date_out_of_range"
      | "too_many_stays"
      | "fx_unavailable"
      | "item_not_in_trip"
      | "stay_out_of_range"
      | "too_many_packing_items"
      | "assignee_not_in_family"
      | "packing_order_mismatch",
    message: string,
  ) {
    super(message);
    this.name = "TripsRuleError";
  }
}
