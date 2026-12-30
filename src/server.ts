import app from "./app";
import config from "./app/config";
import { db } from "./app/db";
async function start() {
  await db.$connect();
  const server = app.listen(config.port, () =>
    console.log("FixItNow listening on", config.port),
  );
  server.on("error", () => {
    console.error("Server startup failed");
    process.exit(1);
  });
  for (const signal of ["SIGTERM", "SIGINT"])
    process.once(signal, () => server.close(() => void db.$disconnect()));
}
start().catch(() => {
  console.error("Database startup failed");
  process.exit(1);
});
