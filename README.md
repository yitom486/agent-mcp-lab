# agent-mcp-lab

Interactive teaching web lab for Agent loops, Function Calling, Model Context Protocol (MCP), and Sandboxing, grounded in two complementary read-only reference codebases:

- `../pi`: Agent runtime (`pi-agent-core`), native tools and `ExtensionAPI` (`pi.registerTool`), multi-transport MCP Client, and QuickJS-WASI `codemode` sandbox engine (`pi-codemode`).
- `../montree`: Desktop product implementing an MCP 2.0 Server (stdio-to-pipe bridge, layered catalog, Resources/Prompts) and consuming `@earendil-works/pi-codemode` (`montree_codemode`).

## Course Progression

1. **Function Calling Essence & Native Tools (`../pi`)**: Why LLMs need tools, structured output + inversion of control, tool design principles distilled from `write` / `read` / `bash`, and a hands-on "AI Ops on `agent-mcp-lab` itself" toolset injected natively via `pi.registerTool()`.
2. **MCP Evolution, Namespaces & Dual-Case Engineering (`../pi` + `../montree`)**: JSON-RPC 2.0 prerequisite (30-line raw server vs official MCP SDK contrast), transport evolution (Stdio, legacy HTTP+SSE deprecation, Streamable HTTP) and stateful-to-stateless `2026-07-28` progression, namespace & task-scoped bundle isolation, and `pi`/`montree` client/server engineering.
3. **Context Optimization, Code Mode & Security**: Resolving MCP flat-context bloat (`Skills + CLI` vs `Code Mode`) via `montree` task-scoped bundles and layered catalogs (`38` tools across `3` scopes / `~50.5 KB`: main `33` tools / `46.9 KB` -> reader + read-only Code Mode `10` tools / `20.5 KB`; `montree-toc` `4` / `2.7 KB`; `translation` `1` / `0.9 KB`) and `pi` `exposure` + `codemode` (QuickJS-WASI, KV-cache preservation, `store`/`load`), plus the 4-layer capability stack, OAuth 2.1, and multi-layer permission gates, leading into standalone follow-up topics on **Agent Loop** and **Sandboxing**.

## Tech Stack & Current Stage

- **Frontend stack**: Bun, React 19, Vite, Tailwind CSS v4, `shadcn/ui`, `beui`, `@tanstack/markdown` (Markdown rendering), `zustand` (client/simulator state), and `@tanstack/react-query` (optional local Bun ops-telemetry API with offline fallback).
- **Governance & outline**: Technical conventions are defined in [AGENTS.md](./AGENTS.md), and the 90–120 minute dual-case course outline is documented in [docs/mcp-course-outline.md](./docs/mcp-course-outline.md).
- **Next step**: Scaffold the Bun + Vite + React + TypeScript + Tailwind CSS v4 application, install `shadcn/ui` and `beui` components via CLI, and build the interactive modules alongside the optional `demos/` ops-telemetry server.
