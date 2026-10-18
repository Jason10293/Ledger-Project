import "dotenv/config";

import Database from "better-sqlite3";
import { mkdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const DEFAULT_DATABASE_PATH = join("data", "app.db");

let applicationDatabase: Database.Database | undefined;
let shutdownHandlersRegistered = false;

export function getDatabasePath(): string {
  const configuredPath = process.env.DATABASE_PATH ?? DEFAULT_DATABASE_PATH;
  return configuredPath === ":memory:"
    ? configuredPath
    : resolve(process.cwd(), configuredPath);
}

export function openDatabase(databasePath = getDatabasePath()): Database.Database {
  if (databasePath !== ":memory:") {
    mkdirSync(dirname(resolve(databasePath)), { recursive: true });
  }

  const database = new Database(databasePath);
  database.pragma("foreign_keys = ON");
  database.pragma("journal_mode = WAL");

  return database;
}

export function getDatabase(): Database.Database {
  if (!applicationDatabase?.open) {
    applicationDatabase = openDatabase();
    registerShutdownHandlers();
  }

  return applicationDatabase;
}

export function closeDatabase(): void {
  if (applicationDatabase?.open) {
    applicationDatabase.close();
  }

  applicationDatabase = undefined;
}

function registerShutdownHandlers(): void {
  if (shutdownHandlersRegistered) {
    return;
  }

  shutdownHandlersRegistered = true;
  process.once("exit", closeDatabase);
  process.once("SIGINT", () => {
    closeDatabase();
    process.exit(130);
  });
  process.once("SIGTERM", () => {
    closeDatabase();
    process.exit(143);
  });
}
