import { prisma } from "./db/prisma.js";

console.log("Prisma client ready");

process.once("SIGINT", async () => {
  await prisma.$disconnect();
  process.exit(130);
});

process.once("SIGTERM", async () => {
  await prisma.$disconnect();
  process.exit(143);
});
