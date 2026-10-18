# Ledger Project

This repository currently contains the SQLite infrastructure for a Node.js and
TypeScript backend.

## Database setup

Install dependencies:

```sh
npm install
```

Copy `.env.example` to `.env` if you want to override the default database
location, then apply all pending SQL migrations:

```sh
npm run migrate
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

Other modules can use the shared, lazily opened connection like this:

```ts
import { getDatabase } from "./db/connection.js";

const database = getDatabase();
const rows = database.prepare("SELECT * FROM examples").all();
```

The connection module creates the database directory, enables foreign keys and
WAL mode, and closes the shared connection when the process exits.
