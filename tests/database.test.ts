import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { afterEach, describe, expect, it } from "vitest";

import { PrismaClient } from "../src/generated/prisma/client.js";

describe("Prisma SQLite database", () => {
  let prisma: PrismaClient | undefined;
  let temporaryDirectory: string | undefined;

  afterEach(async () => {
    await prisma?.$disconnect();
    if (temporaryDirectory) {
      rmSync(temporaryDirectory, { recursive: true, force: true });
    }
  });

  it("stores and retrieves an example record", async () => {
    temporaryDirectory = mkdtempSync(join(tmpdir(), "ledger-database-"));
    const databasePath = join(temporaryDirectory, "test.db");
    const adapter = new PrismaBetterSqlite3({ url: `file:${databasePath}` });
    prisma = new PrismaClient({ adapter });

    await prisma.$executeRawUnsafe(`
      CREATE TABLE examples (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
      )
    `);

    const created = await prisma.example.create({
      data: { name: "Example record" },
    });
    const record = await prisma.example.findUniqueOrThrow({
      where: { id: created.id },
    });

    expect(record.name).toBe("Example record");
    expect(record.createdAt).toBeInstanceOf(Date);
  });
});
