# Ledger Project

This repository contains a Node.js and TypeScript backend using Prisma ORM 8
with SQLite.

Prisma 8 is currently a release candidate, and its SQLite package is
experimental. This project pins both Prisma packages to exact release-candidate
versions so a future prerelease cannot change the API during installation.

## Database setup

Install dependencies:

```sh
npm install
```

Copy `.env.example` to `.env` if you want to override the default database
location, then emit the contract and update a development database:

```sh
npm run db:emit
npm run db:update
```

The default local database is stored at `data/app.db`. SQLite may also create
`data/app.db-wal` and `data/app.db-shm` while the application is running. Set
`DATABASE_PATH` to another path when needed. The runtime also accepts the old
`DATABASE_URL=file:...` setting during migration from Prisma 7.

Start the application in development mode:

```sh
npm run dev
```

The Fastify HTTP server listens on `http://localhost:3000` by default (set
`PORT` to override it). Add endpoint implementations in `src/routes/`:

```text
src/
  index.ts                  # starts the server
  server.ts                 # Fastify configuration and route mounting
  routes/
    accounts.ts             # account endpoints
    transactions.ts         # transaction endpoints
  service/                  # existing ledger business logic
```

For a production-style local run, build and start the compiled JavaScript:

```sh
npm run build
npm start
```

Other modules can use the shared Prisma runtime like this:

```ts
import { db } from "./prisma/db.js";

const accounts = await db.orm.Account.all();
```

The Prisma 8 source of truth is `src/prisma/contract.prisma`. After editing it,
create a migration package and then apply pending packages:

```sh
npm run db:migrate -- --name <migration-name>
npm run db:deploy
```

Use `npm run db:verify` to check that the live schema and Prisma 8 contract
marker agree. The old Prisma 7 SQL migration history remains under
`prisma/migrations/` as an archive; new Prisma 8 migration state lives under
`migrations/`.
