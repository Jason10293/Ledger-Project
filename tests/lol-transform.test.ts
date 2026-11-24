import { describe, expect, it } from "vitest";

import type { ItemCatalog } from "../src/lol/items.js";
import type { RiotFrame, RiotTimeline } from "../src/lol/riotTypes.js";
import { accountKey, timelineToLedger } from "../src/lol/transform.js";

const LONG_SWORD = 1036;
const CAULFIELDS = 3133; // Long Sword + Long Sword + 400g
const POTION = 2003;
const DORANS_BLADE = 1055;

const items: ItemCatalog = new Map([
  [LONG_SWORD, { total: 350, sell: 245, from: [] }],
  [CAULFIELDS, { total: 1100, sell: 770, from: [LONG_SWORD, LONG_SWORD] }],
  [POTION, { total: 50, sell: 20, from: [] }],
  [DORANS_BLADE, { total: 450, sell: 180, from: [] }],
]);

function frame(
  timestamp: number,
  gold: Record<number, [current: number, total: number]>,
  events: RiotFrame["events"] = [],
): RiotFrame {
  const participantFrames: RiotFrame["participantFrames"] = {};
  for (const [id, [currentGold, totalGold]] of Object.entries(gold)) {
    participantFrames[id] = { participantId: Number(id), currentGold, totalGold };
  }
  return { timestamp, participantFrames, events };
}

const buy = (timestamp: number, participantId: number, itemId: number) => ({
  type: "ITEM_PURCHASED", timestamp, participantId, itemId,
});

function buildTimeline(): RiotTimeline {
  return {
    metadata: { matchId: "NA1_TEST", participants: ["p1", "p2"] },
    info: {
      frameInterval: 60000,
      frames: [
        frame(0, { 1: [500, 500], 2: [500, 500] }),
        frame(60000, { 1: [0, 500], 2: [100, 500] }, [
          buy(5000, 1, DORANS_BLADE),
          buy(6000, 1, POTION),
          buy(5000, 2, LONG_SWORD),
          buy(7000, 2, LONG_SWORD),
          { type: "ITEM_UNDO", timestamp: 8000, participantId: 2, beforeId: LONG_SWORD, afterId: 0, goldGain: 350 },
          buy(9000, 2, POTION),
        ]),
        frame(120000, { 1: [500, 1000], 2: [750, 1150] }, [
          { type: "CHAMPION_KILL", timestamp: 90000, killerId: 1, victimId: 2, bounty: 300, shutdownBounty: 0 },
          { type: "ITEM_DESTROYED", timestamp: 100000, participantId: 2, itemId: POTION },
        ]),
        frame(180000, { 1: [780, 1100], 2: [0, 1150] }, [
          buy(130000, 2, LONG_SWORD),
          // Riot reports the consumed components as destroyed alongside the purchase.
          { type: "ITEM_DESTROYED", timestamp: 131000, participantId: 2, itemId: LONG_SWORD },
          { type: "ITEM_DESTROYED", timestamp: 131000, participantId: 2, itemId: LONG_SWORD },
          buy(131000, 2, CAULFIELDS),
          { type: "ITEM_SOLD", timestamp: 140000, participantId: 1, itemId: DORANS_BLADE },
        ]),
      ],
    },
  };
}

function balance(ledger: ReturnType<typeof timelineToLedger>, key: string) {
  let total = 0;
  for (const tx of ledger.transactions) {
    for (const p of tx.postings) {
      if (p.accountKey === key) total += p.direction === "DEBIT" ? p.amount : -p.amount;
    }
  }
  return total;
}

describe("timelineToLedger", () => {
  it("reconciles every wallet against Riot's currentGold", () => {
    const ledger = timelineToLedger(buildTimeline(), items);

    expect(ledger.warnings).toEqual([]);
    expect(ledger.checks).toHaveLength(6);
    expect(ledger.checks.filter((check) => check.diff !== 0)).toEqual([]);
  });

  it("keeps the trial balance at zero", () => {
    const ledger = timelineToLedger(buildTimeline(), items);
    const keys = ledger.accounts.map((account) => account.key);
    const sum = keys.reduce((total, key) => total + balance(ledger, key), 0);

    expect(sum).toBe(0);
  });

  it("books gold by source", () => {
    const ledger = timelineToLedger(buildTimeline(), items);

    expect(balance(ledger, accountKey(1, "INCOME_KILLS"))).toBe(-300);
    expect(balance(ledger, accountKey(1, "INCOME_UNATTRIBUTED"))).toBe(-300);
    expect(balance(ledger, accountKey(2, "INCOME_UNATTRIBUTED"))).toBe(-650);
  });

  it("builds recipes from owned components and carries items at full price", () => {
    const ledger = timelineToLedger(buildTimeline(), items);
    const caulfields = ledger.transactions.find((tx) =>
      tx.description.includes(`bought item ${CAULFIELDS}`),
    );

    expect(caulfields?.postings[0].amount).toBe(400);
    expect(balance(ledger, accountKey(2, "INVENTORY"))).toBe(1100);
    expect(balance(ledger, accountKey(2, "EXPENSE_CONSUMED"))).toBe(50);
  });

  it("records the value lost when selling an item", () => {
    const ledger = timelineToLedger(buildTimeline(), items);

    expect(balance(ledger, accountKey(1, "LOSS_ITEM_SALES"))).toBe(270);
    expect(balance(ledger, accountKey(1, "INVENTORY"))).toBe(50);
  });

  it("reverses an undone purchase instead of deleting it", () => {
    const ledger = timelineToLedger(buildTimeline(), items);
    const undo = ledger.transactions.find((tx) => tx.eventType === "ITEM_UNDO");

    expect(undo?.reverses).toBeDefined();
    const original = ledger.transactions[undo!.reverses!];
    expect(original.description).toContain(`bought item ${LONG_SWORD}`);
    expect(original.timestampMs).toBe(7000);
  });

  it("flags a wrong item price through reconciliation", () => {
    const wrongPrices: ItemCatalog = new Map(items);
    wrongPrices.set(POTION, { total: 60, sell: 20, from: [] });

    const ledger = timelineToLedger(buildTimeline(), wrongPrices);
    const firstMismatch = ledger.checks.find((check) => check.diff !== 0);

    expect(firstMismatch).toMatchObject({
      timestampMs: 60000,
      participantId: 1,
      diff: -10,
    });
  });
});
