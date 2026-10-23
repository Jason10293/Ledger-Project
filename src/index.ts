import { prisma } from "./db/prisma.js";
import type { Transaction, Entry } from "./types.js";
import { entryDirection, testTransaction } from "./types.js";

console.log("Prisma client ready");

function postTransaction(input: Transaction) {
  let totalDebits: bigint = 0n;
  let totalCredits: bigint = 0n;
  input.entries.forEach((entry: Entry) => {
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
  await prisma.$disconnect();
  process.exit(130);
});

process.once("SIGTERM", async () => {
  await prisma.$disconnect();
  process.exit(143);
});
