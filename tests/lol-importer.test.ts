import { afterAll, describe, expect, it, vi } from "vitest";

import { accountKey, timelineToLedger } from "../src/lol/transform.js";
import { ValidationError } from "../src/utils/errors.js";
import { createTestDatabase } from "./support/database.js";
import { buildTimeline, items, LONG_SWORD } from "./support/timeline.js";

// importMatch's Riot calls return the hand-built timeline instead.
vi.mock("../src/lol/riotClient.js", async () => {
  const fixture = await import("./support/timeline.js");
  return {
    getMatch: vi.fn(async (matchId: string) => ({
      metadata: { matchId },
      info: { gameVersion: "16.23.634.1234" },
    })),
    getTimeline: vi.fn(async (matchId: string) => fixture.buildTimeline(matchId)),
    getItemCatalog: vi.fn(async () => fixture.items),
  };
});

const database = createTestDatabase();
const { db } = await import("../src/prisma/db.js");
const { importMatch, isMatchImported, saveMatchLedger } = await import(
  "../src/lol/importer.js"
);
const { queryAccountBalance } = await import("../src/service/query.js");
const riot = await import("../src/lol/riotClient.js");

afterAll(async () => {
  await db.close();
  database.remove();
});

const GAME_VERSION = "16.23.634.1234";

function prepare(matchId: string) {
  const timeline = buildTimeline(matchId);
  return { timeline, ledger: timelineToLedger(timeline, items) };
}

async function savedRows(matchId: string) {
  const match = await db.orm.Match.where({ match_id: matchId }).first();
  const accounts = await db.orm.Account.where({ match_id: matchId }).all();
  const transactions = await db.orm.Transaction.where({ match_id: matchId }).all();
  const accountIds = new Set(accounts.map((account) => account.account_id));
  const postings = (await db.orm.Postings.all()).filter((posting) =>
    accountIds.has(posting.accountId),
  );
  return { match, accounts, transactions, postings };
}

async function accountId(matchId: string, key: string) {
  const account = await db.orm.Account.where({
    match_id: matchId,
    account_code: key,
  }).firstOrThrow();
  return account.account_id;
}

describe("saveMatchLedger", () => {
  it("saves the match, its accounts and every transaction", async () => {
    const { timeline, ledger } = prepare("NA1_SAVE");

    await saveMatchLedger(timeline, GAME_VERSION, ledger);

    const rows = await savedRows("NA1_SAVE");
    expect(rows.match?.game_version).toBe(GAME_VERSION);
    expect(JSON.parse(rows.match!.timeline_json)).toEqual(timeline);
    // A mint account plus 7 accounts for each of the 2 players.
    expect(rows.accounts).toHaveLength(15);
    expect(rows.transactions).toHaveLength(ledger.transactions.length);
    expect(rows.postings).toHaveLength(
      ledger.transactions.reduce((n, tx) => n + tx.postings.length, 0),
    );
    expect(rows.transactions).toContainEqual(
      expect.objectContaining({
        event_type: "CHAMPION_KILL",
        game_timestamp_ms: 90000,
        status: "POSTED",
      }),
    );
    expect(await isMatchImported("NA1_SAVE")).toBe(true);
  });

  it("keeps the trial balance at zero and ends on Riot's gold", async () => {
    const { timeline, ledger } = prepare("NA1_BALANCE");
    await saveMatchLedger(timeline, GAME_VERSION, ledger);

    const { postings } = await savedRows("NA1_BALANCE");
    const net = postings.reduce(
      (sum, p) => sum + (p.direction === "DEBIT" ? p.amountCents : -p.amountCents),
      0n,
    );
    expect(net).toBe(0n);

    const lastFrame = timeline.info.frames.at(-1)!;
    for (const participantId of [1, 2]) {
      const wallet = await accountId("NA1_BALANCE", accountKey(participantId, "WALLET"));
      expect(await queryAccountBalance(wallet)).toBe(
        BigInt(lastFrame.participantFrames[String(participantId)].currentGold),
      );
    }
  });

  it("voids the purchase an ITEM_UNDO reverses", async () => {
    const { timeline, ledger } = prepare("NA1_UNDO");
    await saveMatchLedger(timeline, GAME_VERSION, ledger);

    const { transactions } = await savedRows("NA1_UNDO");
    const undone = transactions.filter(
      (tx) => tx.event_type === "ITEM_PURCHASED" && tx.game_timestamp_ms === 7000,
    );
    expect(undone).toHaveLength(1);
    expect(undone[0].description).toContain(`bought item ${LONG_SWORD}`);
    expect(undone[0].status).toBe("VOIDED");
    expect(transactions.filter((tx) => tx.status === "VOIDED")).toHaveLength(1);
    expect(transactions.find((tx) => tx.event_type === "ITEM_UNDO")?.status).toBe(
      "POSTED",
    );
  });

  it("refuses to import the same match twice", async () => {
    const { timeline, ledger } = prepare("NA1_TWICE");
    await saveMatchLedger(timeline, GAME_VERSION, ledger);
    const before = await savedRows("NA1_TWICE");

    await expect(saveMatchLedger(timeline, GAME_VERSION, ledger)).rejects.toThrow(
      ValidationError,
    );

    const after = await savedRows("NA1_TWICE");
    expect(after.accounts).toHaveLength(before.accounts.length);
    expect(after.transactions).toHaveLength(before.transactions.length);
  });

  it("writes nothing when a transaction fails partway through", async () => {
    const { timeline, ledger } = prepare("NA1_BROKEN");
    // An unbalanced transaction after every valid one has been written.
    ledger.transactions.push({
      eventType: "BROKEN",
      timestampMs: 999999,
      description: "debit with no credit",
      postings: [{ accountKey: accountKey(1, "WALLET"), amount: 10, direction: "DEBIT" }],
    });

    await expect(saveMatchLedger(timeline, GAME_VERSION, ledger)).rejects.toThrow(
      "Debits do not equal credits",
    );

    const rows = await savedRows("NA1_BROKEN");
    expect(rows.match).toBeNull();
    expect(rows.accounts).toHaveLength(0);
    expect(rows.transactions).toHaveLength(0);
    expect(await isMatchImported("NA1_BROKEN")).toBe(false);
  });
});

describe("importMatch", () => {
  it("fetches, transforms and saves a match, then reports reconciliation", async () => {
    const result = await importMatch("NA1_FETCHED");

    expect(result).toMatchObject({
      matchId: "NA1_FETCHED",
      gameVersion: GAME_VERSION,
      accounts: 15,
      mismatches: [],
      warnings: [],
    });
    expect(riot.getItemCatalog).toHaveBeenCalledWith(GAME_VERSION);
    expect((await savedRows("NA1_FETCHED")).transactions).toHaveLength(
      result.transactions,
    );
  });

  it("does not call Riot for a match that is already imported", async () => {
    vi.mocked(riot.getTimeline).mockClear();

    await expect(importMatch("NA1_FETCHED")).rejects.toThrow(/already been imported/);
    expect(riot.getTimeline).not.toHaveBeenCalled();
  });
});
