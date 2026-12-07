import { describe, expect, it } from "vitest";

import type { ItemCatalog } from "../src/lol/items.js";
import { accountKey, timelineToLedger } from "../src/lol/transform.js";
import {
  buildTimeline,
  CAULFIELDS,
  items,
  LONG_SWORD,
  POTION,
} from "./support/timeline.js";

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
