import Fastify from "fastify";

import { accountRoutes } from "./routes/accounts.js";
import { transactionRoutes } from "./routes/transactions.js";

export function buildServer() {
  const app = Fastify({ logger: true });

  app.register(accountRoutes, { prefix: "/api/accounts" });
  app.register(transactionRoutes, { prefix: "/api/transactions" });

  return app;
}
