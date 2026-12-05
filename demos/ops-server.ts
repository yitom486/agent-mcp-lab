import { createServer } from "node:http";
import { createLabOpsController } from "./ops-core.ts";

const PORT = Number(process.env.PORT ?? "39410");
const HOST = "127.0.0.1";
const controller = createLabOpsController({
  selfBaseUrl: `http://${HOST}:${PORT}`,
  runtimeLabel: "local-bun",
});

const server = createServer((req, res) => {
  void controller.handleNodeRequest(req, res).then((handled) => {
    if (!handled) {
      res.writeHead(404, { "Content-Type": "application/json; charset=utf-8" });
      res.end(JSON.stringify({ error: "Not found" }));
    }
  });
});

function shutdown(): void {
  controller.shutdown();
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

server.listen(PORT, HOST, () => {
  console.log(
    `[ops-server] listening on http://${HOST}:${PORT} (pi=${controller.piPath ?? "unavailable"}${controller.piVersion ? ` v${controller.piVersion}` : ""})`,
  );
});
