import { buildApp } from "./app.ts";
import { env } from "./config/env.ts";
import { disconnectDb } from "./db/index.ts";

const app = buildApp({ logger: { level: env.LOG_LEVEL } });

const shutdown = async (signal: string) => {
  app.log.info({ signal }, "shutting down");
  await app.close();
  await disconnectDb();
  process.exit(0);
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);

try {
  await app.listen({ host: env.HOST, port: env.PORT });
} catch (err) {
  app.log.error(err);
  await disconnectDb();
  process.exit(1);
}
