// trips 모듈: 여행과 일정 항목. 모든 함수는 auth가 만든 FamilyScope를 받아 그 가족의 데이터만 다룬다.
// 이후 MCP 엔드포인트도 이 함수들을 재사용한다.
export type { Trip, TripItem } from "@travel/shared";
export { localNow } from "./clock.ts";
export { getDaySummary, type StoredDaySummary, saveDaySummary } from "./day-summaries.ts";
export { TripsRuleError } from "./errors.ts";
export {
  createExpense,
  deleteExpense,
  getFxQuote,
  listExpenses,
  type MarketRate,
  updateExpense,
} from "./expenses.ts";
export { getHome } from "./home.ts";
export {
  createItem,
  createItems,
  deleteItem,
  listItems,
  moveItem,
  setItemVisited,
  updateItem,
} from "./items.ts";
export {
  clearPacking,
  createPackingItem,
  deletePackingItem,
  getPackingTemplate,
  importPacking,
  listPacking,
  reorderPacking,
  savePackingAsTemplate,
  setPackingChecked,
  setPackingTemplate,
  uncheckAllPacking,
  updatePackingItem,
} from "./packing.ts";
export {
  addPlaceDescriptionIfMissing,
  deletePlaceDescription,
  getPlaceDescription,
  setPlaceDescription,
} from "./places.ts";
export { createStay, deleteStay, listStays, updateStay } from "./stays.ts";
export { createTrip, deleteTrip, getTrip, listTrips, updateTrip } from "./trips.ts";
