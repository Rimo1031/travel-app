// fx 모듈: 외부 환율 API. DB에 접근하지 않는다.
import { createFxClient, type FxClient } from "./exchange-rate-api.ts";

export { createFxClient, type FxClient, type FxRate } from "./exchange-rate-api.ts";

export const defaultFxClient: FxClient = createFxClient();
