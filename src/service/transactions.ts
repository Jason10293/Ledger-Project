import { db } from "../prisma/db.js";
import {
  entryDirection,
  testTransaction,
  transactionStatus,
  CreateTransactionInput,
} from "../types.js";
export { db };

function calculateDebitsCredits(transaction: CreateTransactionInput) {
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

async function postTransaction(transaction: CreateTransactionInput) {
  const { debit, credit } = calculateDebitsCredits(transaction);

  if (debit != credit) {
    return Error("Debits does not equal credits");
  }

  return db.transaction(async (tx) => {
    const createdTransaction = await tx.orm.Transaction.create({
      description: transaction.description,
      status: transactionStatus.Posted,
    });

    const postings = [];

    for (const posting of transaction.postings) {
      const createdPosting = await tx.orm.Postings.create({
        transactionId: createdTransaction.transaction_id,
        accountId: posting.accountId,
        amountCents: posting.amountCents,
        direction: posting.direction,
      });
      postings.push(createdPosting);
    }

    return { transaction: createdTransaction, postings };
  });
}

await postTransaction(testTransaction);
