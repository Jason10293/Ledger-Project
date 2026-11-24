import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

import sqlite from "@prisma/orm-sqlite/runtime";
import type { SqliteClient } from "@prisma/orm-sqlite/runtime";
import { contractFromJson } from "@prisma/orm-sqlite/static";
import { afterEach, describe, expect, it } from "vitest";

import type { Contract } from "../src/prisma/contract.d.js";
import contractJson from "../src/prisma/contract.json" with { type: "json" };

const contract = contractFromJson<Contract>(contractJson);

describe("Prisma SQLite database", () => {
  let db: SqliteClient<Contract> | undefined;
  let temporaryDirectory: string | undefined;

  afterEach(async () => {
    await db?.close();
    if (temporaryDirectory) {
      rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });

  it("stores and retrieves an account", async () => {
    temporaryDirectory = mkdtempSync(join(tmpdir(), "ledger-database-"));
    const databasePath = join(temporaryDirectory, "test.db");
    const database = new DatabaseSync(databasePath);
    database.exec(`
      CREATE TABLE "Account" (
        "account_id" TEXT NOT NULL PRIMARY KEY,
        "account_code" TEXT NOT NULL,
        "name" TEXT NOT NULL,
        "type" TEXT NOT NULL,
        "currency" TEXT NOT NULL,
        "match_id" TEXT,
        "participant_id" INTEGER,
        created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
      )
    `);
    database.close();

    db = sqlite({ contract, path: databasePath });

    const created = await db.orm.Account.create({
      account_code: "1000",
      name: "Cash",
      type: "ASSET",
      currency: "CAD",
    });
    const record = await db.orm.Account.where({
      account_id: created.account_id,
    }).firstOrThrow();

    expect(record.name).toBe("Cash");
    expect(record.created_at).toBeInstanceOf(Date);
  });
});
