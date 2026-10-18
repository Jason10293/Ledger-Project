import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

import type Database from "better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";

import { openDatabase } from "../src/db/connection.js";
import { runMigrations } from "../src/db/migrate.js";

describe("SQLite database", () => {
  let database: Database.Database | undefined;
  let temporaryDirectory: string | undefined;

  afterEach(() => {
    database?.close();
    if (temporaryDirectory) {
      rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });

  it("runs each migration once and stores an example record", () => {
    temporaryDirectory = mkdtempSync(join(tmpdir(), "ledger-database-"));
    database = openDatabase(join(temporaryDirectory, "nested", "test.db"));

    const migrationsDirectory = resolve(process.cwd(), "migrations");
    expect(runMigrations(database, migrationsDirectory)).toEqual([
      "001_create_examples.sql",
    ]);
    expect(runMigrations(database, migrationsDirectory)).toEqual([]);

    const result = database
      .prepare("INSERT INTO examples (name) VALUES (?)")
      .run("Example record");
    const record = database
      .prepare("SELECT id, name, created_at FROM examples WHERE id = ?")
      .get(result.lastInsertRowid) as {
      id: number;
      name: string;
      created_at: string;
    };

    expect(record.name).toBe("Example record");
    expect(record.created_at).toBeTruthy();
    expect(
      database
        .prepare("SELECT COUNT(*) AS count FROM schema_migrations")
        .get(),
    ).toEqual({ count: 1 });
  });
});
