// LOCAL DEVELOPMENT ONLY. Runs a persistent local MongoDB (no Docker, no Atlas needed).
//   Terminal 1: npm run dev:db        (keeps running; Ctrl+C to stop; data lives in .dev-data/)
//   Terminal 2: npm run db:setup      (indexes), then npm run dev
// Uses mongodb-memory-server's mongod binary (downloaded on first run).
import { mkdirSync } from "node:fs";
import { MongoMemoryServer } from "mongodb-memory-server";

const PORT = 27018;
const dbPath = new URL("../.dev-data/mongo", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
mkdirSync(dbPath, { recursive: true });

const server = await MongoMemoryServer.create({ instance: { port: PORT, dbPath, ip: "127.0.0.1" } });
console.log(`Local MongoDB ready: mongodb://127.0.0.1:${PORT}   (data: ${dbPath})`);
console.log("Press Ctrl+C to stop.");

const stop = async () => { await server.stop({ doCleanup: false }); process.exit(0); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);