import "dotenv/config";

import { defineConfig as ormConfig } from "@prisma/orm-sqlite/config";
import { definePrismaConfig } from "prisma/config";

const configuredPath =
  process.env.DATABASE_PATH ?? process.env.DATABASE_URL ?? "./data/app.db";
const databasePath = configuredPath.startsWith("file:")
  ? configuredPath.slice("file:".length)
  : configuredPath;

export default definePrismaConfig({
  orm: ormConfig({
    contract: "./src/prisma/contract.prisma",
    db: {
      connection: databasePath,
    },
    migrations: {
      dir: "./migrations",
    },
  }),
});
