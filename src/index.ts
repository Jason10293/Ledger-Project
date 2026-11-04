import { db } from "./prisma/db.js";
import { buildServer } from "./server.js";

const app = buildServer();
const port = Number(process.env.PORT ?? 3000);

try {
  await app.listen({ port, host: "0.0.0.0" });
} catch (error) {
  app.log.error(error);
  await db.close();
  process.exit(1);
}

process.once("SIGINT", async () => {
  await app.close();
  await db.close();
  process.exit(130);
});

process.once("SIGTERM", async () => {
  await app.close();
  await db.close();
  process.exit(143);
});
