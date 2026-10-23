# Ledger Project

This repository contains a Node.js and TypeScript backend using Prisma ORM with
SQLite.

## Database setup

Install dependencies:

```sh
npm install
```

Copy `.env.example` to `.env` if you want to override the default database
location, then apply pending Prisma migrations and generate the client:

```sh
npm run db:migrate
npm run db:generate
```

The default local database is stored at `data/app.db`. SQLite may also create
`data/app.db-wal` and `data/app.db-shm` while the application is running. Set
`DATABASE_PATH` to another path when needed.

Start the application in development mode:

```sh
npm run dev
```

For a production-style local run, build and start the compiled JavaScript:

```sh
npm run build
npm start
```

Other modules can use the shared Prisma client like this:

```ts
import { prisma } from "./db/prisma.js";

const rows = await prisma.example.findMany();
```

Edit `prisma/schema.prisma` to change the data model, then create a development
migration with `npm run db:migrate -- --name <migration-name>`.
