import "dotenv/config";

import sqlite from "@prisma/orm-sqlite/runtime";
import { contractFromJson } from "@prisma/orm-sqlite/static";

import type { Contract } from "./contract.d.js";
import contractJson from "./contract.json" with { type: "json" };

const configuredPath =
  process.env.DATABASE_PATH ?? process.env.DATABASE_URL ?? "./data/app.db";
const databasePath = configuredPath.startsWith("file:")
  ? configuredPath.slice("file:".length)
  : configuredPath;

export const contract = contractFromJson<Contract>(contractJson);
export const db = sqlite({ contract, path: databasePath });
