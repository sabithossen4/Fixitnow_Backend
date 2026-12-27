import app from "./app";
import config from "./app/config";

const server = app.listen(config.port, () => {
  console.log(
    `FixItNow server is running on port ${config.port}`
  );

  console.log(
    `Environment: ${config.nodeEnv}`
  );

  console.log(
    `API URL: http://localhost:${config.port}/api/v1`
  );
});

server.on("error", (error) => {
  console.error("Server failed to start:", error);
  process.exit(1);
});