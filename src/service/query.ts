import { accountType, entryDirection } from "../types.js";
import { db } from "./transactions.js";
import { NotFoundError, ValidationError } from "../utils/errors.js";

async function getAccount(accountId: string) {
  const account = db.orm.Account.where({ account_id: accountId }).first();
  if (!account) {
    throw new NotFoundError(`Account ${accountId} not found`);
  }
  return account;
}

async function queryAccountBalance(accountId: string) {
  const account = await getAccount(accountId);
  const plan = db.sql.postings
    .select("direction")
    .select("totalCents", (field, fn) => fn.sumBigInt(field.amount_cents))
    .where((field, fn) => fn.eq(field.account_id, accountId))
    .groupBy("direction")
    .build();

  const totals = await db.query(plan);
  const debits =
    totals.find((total) => total.direction === entryDirection.Debit)
      ?.totalCents ?? 0n;
  const credits =
    totals.find((total) => total.direction === entryDirection.Credit)
      ?.totalCents ?? 0n;

  const debitNormal =
    account?.type === accountType.Debit || account?.type === accountType.Credit;

  return debitNormal ? debits - credits : credits - debits;
}
