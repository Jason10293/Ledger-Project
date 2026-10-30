import { mapDefault } from "@prisma/orm-sqlite/family/psl-build";
import { db } from "../prisma/db.js";
import type { Transaction, Posting } from "../types.js";
import { entryDirection, testTransaction } from "../types.js";
import { datetime } from "@prisma/orm-sqlite/target/contract-free";
export { db };

function calculateDebitsCredits(transaction: Transaction) {
  const debit = transaction.postings.reduce((sum, curr) => {
    return (sum +=
      curr.direction == entryDirection.Debit ? curr.amountCents : 0n);
  }, 0n);

  const credit = transaction.postings.reduce((sum, curr) => {
    return (sum +=
      curr.direction == entryDirection.Credit ? curr.amountCents : 0n);
  }, 0n);

  return { debit, credit };
}

async function postTransaction(transaction: Transaction) {
  const { debit, credit } = calculateDebitsCredits(transaction);

  if (debit != credit) {
    return Error("Debits does not equal credits");
  }
  const createdTransaction = await db.orm.Transaction.create({
    description: transaction.description,
    status: "Posted",
  });

  for (const posting of transaction.postings) {
    await db.orm.Postings.create({
      transactionId: createdTransaction.transaction_id,
      amountCents: posting.amountCents,
      direction:
        posting.direction === entryDirection.Debit ? "DEBIT" : "CREDIT",
    });
  }

  return createdTransaction;
}

await postTransaction(testTransaction);
