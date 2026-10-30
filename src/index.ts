import { db } from "./prisma/db.js";
import type { Transaction, Posting } from "./types.js";
import { entryDirection, testTransaction } from "./types.js";

console.log("Prisma ORM ready");

function postTransaction(input: Transaction) {
  let totalDebits: bigint = 0n;
  let totalCredits: bigint = 0n;
  input.postings.forEach((entry: Posting) => {
    if (entry.direction === entryDirection.Debit) {
      totalDebits += entry.amountCents;
    } else {
      totalCredits += entry.amountCents;
    }
  });
  console.log(totalDebits + " " + totalCredits);
}

postTransaction(testTransaction);

process.once("SIGINT", async () => {
  await db.close();
  process.exit(130);
});

process.once("SIGTERM", async () => {
  await db.close();
  process.exit(143);
});
