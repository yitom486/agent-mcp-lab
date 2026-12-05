import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, type Plugin } from "vite";
import { createLabOpsController } from "./demos/ops-core.ts";

function labOpsEmbeddedPlugin(): Plugin {
  return {
    name: "agent-mcp-lab-ops-embedded",
    configureServer(server) {
      const controller = createLabOpsController({ runtimeLabel: "vite-embedded" });

      server.httpServer?.once("listening", () => {
        const addr = server.httpServer?.address();
        if (addr && typeof addr === "object") {
          controller.setSelfBaseUrl(`http://127.0.0.1:${addr.port}`);
        }
      });

      server.httpServer?.once("close", () => {
        controller.shutdown();
      });

      server.middlewares.use((req, res, next) => {
        void controller
          .handleNodeRequest(req, res)
          .then((handled) => {
            if (!handled) next();
          })
          .catch(next);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), labOpsEmbeddedPlugin()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "./src"),
    },
  },
});
