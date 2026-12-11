import { MongoMemoryServer } from "mongodb-memory-server";

// One real mongod for the whole test run. Rate-limit atomicity, duplicate-key
// behaviour and index semantics must be tested against a real MongoDB, not a mock.
let server: MongoMemoryServer | undefined;

export async function setup() {
  server = await MongoMemoryServer.create();
  process.env.TEST_MONGO_URI = server.getUri();
}

export async function teardown() {
  await server?.stop();
}