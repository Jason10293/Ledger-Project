import { afterAll, describe, expect, it } from "vitest";

import type { CreatePostingInput } from "../src/types.js";
import { NotFoundError, ValidationError } from "../src/utils/errors.js";
import { createTestDatabase } from "./support/database.js";

const database = createTestDatabase();
const { db } = await import("../src/prisma/db.js");
const { postTransaction, reverseTransaction } = await import(
  "../src/service/transactions.js"
);
const { queryAccountBalance } = await import("../src/service/query.js");

afterAll(async () => {
  await db.close();
  database.remove();
});

const debit = (accountId: string, amountCents: bigint): CreatePostingInput => ({
  accountId,
  amountCents,
  direction: "DEBIT",
});
const credit = (accountId: string, amountCents: bigint): CreatePostingInput => ({
  accountId,
  amountCents,
  direction: "CREDIT",
});

// Each test opens its own accounts so balances start at zero.
async function openAccounts() {
  const cash = await db.orm.Account.create({
    account_code: "1000",
    name: "Cash",
    type: "ASSET",
    currency: "CAD",
  });
  const sales = await db.orm.Account.create({
    account_code: "4000",
    name: "Sales",
    type: "REVENUE",
    currency: "CAD",
  });
  return { cash: cash.account_id, sales: sales.account_id };
}

async function rowCounts() {
  return {
    transactions: (await db.orm.Transaction.all()).length,
    postings: (await db.orm.Postings.all()).length,
  };
}

describe("postTransaction", () => {
  it("posts a balanced transaction and updates both balances", async () => {
    const { cash, sales } = await openAccounts();

    await postTransaction({
      description: "Sale",
      postings: [debit(cash, 500n), credit(sales, 500n)],
    });

    expect(await queryAccountBalance(cash)).toBe(500n);
    expect(await queryAccountBalance(sales)).toBe(500n);
  });

  it("rejects postings whose debits and credits differ", async () => {
    const { cash, sales } = await openAccounts();
    const before = await rowCounts();

    await expect(
      postTransaction({
        description: "Unbalanced",
        postings: [debit(cash, 500n), credit(sales, 499n)],
      }),
    ).rejects.toThrow(ValidationError);

    expect(await rowCounts()).toEqual(before);
  });

  it("rejects zero, negative and missing postings", async () => {
    const { cash, sales } = await openAccounts();

    await expect(
      postTransaction({ description: "Zero", postings: [debit(cash, 0n), credit(sales, 0n)] }),
    ).rejects.toThrow(/must be positive/);
    await expect(
      postTransaction({ description: "Negative", postings: [debit(cash, -5n), credit(sales, -5n)] }),
    ).rejects.toThrow(/must be positive/);
    await expect(
      postTransaction({ description: "Empty", postings: [] }),
    ).rejects.toThrow(ValidationError);
  });

  it("writes nothing when a posting fails partway through", async () => {
    const { cash } = await openAccounts();
    const before = await rowCounts();

    // The debit is written first, then the credit fails its foreign key.
    await expect(
      postTransaction({
        description: "Credit to a missing account",
        postings: [debit(cash, 100n), credit("no-such-account", 100n)],
      }),
    ).rejects.toThrow(/FOREIGN KEY/);

    expect(await rowCounts()).toEqual(before);
    expect(await queryAccountBalance(cash)).toBe(0n);
  });
});

describe("reverseTransaction", () => {
  it("posts the mirror image and voids the original", async () => {
    const { cash, sales } = await openAccounts();
    const { createdTransaction } = await postTransaction({
      description: "Sale",
      postings: [debit(cash, 300n), credit(sales, 300n)],
    });

    const { reversedTransaction } = await reverseTransaction(
      createdTransaction.transaction_id,
    );

    const original = await db.orm.Transaction.where({
      transaction_id: createdTransaction.transaction_id,
    }).firstOrThrow();
    expect(original.status).toBe("VOIDED");
    expect(reversedTransaction.status).toBe("POSTED");
    expect(await queryAccountBalance(cash)).toBe(0n);
    expect(await queryAccountBalance(sales)).toBe(0n);
  });

  it("refuses to reverse the same transaction twice", async () => {
    const { cash, sales } = await openAccounts();
    const { createdTransaction } = await postTransaction({
      description: "Sale",
      postings: [debit(cash, 200n), credit(sales, 200n)],
    });
    await reverseTransaction(createdTransaction.transaction_id);
    const before = await rowCounts();

    await expect(
      reverseTransaction(createdTransaction.transaction_id),
    ).rejects.toThrow(/is VOIDED/);

    expect(await rowCounts()).toEqual(before);
    expect(await queryAccountBalance(cash)).toBe(0n);
  });

  it("reports a transaction that does not exist", async () => {
    await expect(reverseTransaction("no-such-transaction")).rejects.toThrow(
      NotFoundError,
    );
  });
});
