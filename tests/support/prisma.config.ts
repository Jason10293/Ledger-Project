// Prisma config used only by tests/support/database.ts. `prisma db init`
// records a migration ref in the migrations folder it is given, so tests get
// their own temporary folder and never touch the project's migrations/.

import { defineConfig as ormConfig } from "@prisma/orm-sqlite/config";
import { definePrismaConfig } from "prisma/config";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} must be set by the test setup`);
  return value;
}

export default definePrismaConfig({
  orm: ormConfig({
    contract: required("LEDGER_TEST_CONTRACT"),
    db: { connection: required("LEDGER_TEST_DATABASE") },
    migrations: { dir: required("LEDGER_TEST_MIGRATIONS") },
  }),
});
