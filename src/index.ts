import { getDatabase, getDatabasePath } from "./db/connection.js";

getDatabase();
console.log(`SQLite database ready at ${getDatabasePath()}`);
