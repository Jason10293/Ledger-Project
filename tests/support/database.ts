import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../..", import.meta.url));

/**
 * Creates an empty SQLite database with the current contract applied, and
 * points DATABASE_PATH at it. Call it before the first import of
 * src/prisma/db.ts, which opens the database named there:
 *
 *   const database = createTestDatabase();
 *   const { db } = await import("../src/prisma/db.js");
 */
export function createTestDatabase() {
  const directory = mkdtempSync(join(tmpdir(), "ledger-test-"));
  const path = join(directory, "test.db");

  execFileSync(
    join(root, "node_modules/.bin/prisma"),
    ["db", "init", "--config", join(root, "tests/support/prisma.config.ts"), "--quiet"],
    {
      cwd: root,
      stdio: "pipe",
      env: {
        ...process.env,
        LEDGER_TEST_CONTRACT: join(root, "src/prisma/contract.prisma"),
        LEDGER_TEST_DATABASE: path,
        LEDGER_TEST_MIGRATIONS: join(directory, "migrations"),
      },
    },
  );

  process.env.DATABASE_PATH = path;
  return {
    path,
    remove: () => rmSync(directory, { recursive: true, force: true }),
  };
}
