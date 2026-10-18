import type Database from "better-sqlite3";
import { readdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";

import { closeDatabase, getDatabase } from "./connection.js";

const MIGRATION_FILE_PATTERN = /^\d+.*\.sql$/;

export function runMigrations(
  database: Database.Database,
  migrationsDirectory = resolve(process.cwd(), "migrations"),
): string[] {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const appliedMigrations = new Set(
    database
      .prepare("SELECT filename FROM schema_migrations")
      .all()
      .map((row) => (row as { filename: string }).filename),
  );

  const migrationFiles = readdirSync(migrationsDirectory)
    .filter((filename) => MIGRATION_FILE_PATTERN.test(filename))
    .sort();
  const newlyApplied: string[] = [];

  for (const filename of migrationFiles) {
    if (appliedMigrations.has(filename)) {
      continue;
    }

    const sql = readFileSync(resolve(migrationsDirectory, filename), "utf8");
    const applyMigration = database.transaction(() => {
      database.exec(sql);
      database
        .prepare("INSERT INTO schema_migrations (filename) VALUES (?)")
        .run(filename);
    });

    applyMigration();
    newlyApplied.push(filename);
  }

  return newlyApplied;
}

function migrateFromCommandLine(): void {
  try {
    const applied = runMigrations(getDatabase());
    console.log(
      applied.length === 0
        ? "Database is already up to date."
        : `Applied migrations: ${applied.join(", ")}`,
    );
  } finally {
    closeDatabase();
  }
}

const entryPoint = process.argv[1];
if (entryPoint && import.meta.url === pathToFileURL(entryPoint).href) {
  migrateFromCommandLine();
}
