# AGENTS.md

## 1. Project Positioning

This repository (`agent-mcp-lab`) is a standalone interactive teaching web application for Agent loops, Tool Calling, Model Context Protocol (MCP), and Sandboxing.

- **Read-only reference sources**: `../pi` and `../montree` are used strictly as read-only references for real-world code excerpts, protocol traces, and architectural patterns. Never modify files inside `../pi` or `../montree` from this repository.
- **Delivery model**: Starts as a pure frontend static-buildable interactive web application driven by typed real-world traces and source excerpts. Includes an optional local Bun ops-telemetry and live demo server (exposing real-time runtime metrics, request logs, and controlled fault injection for the "AI Ops on `agent-mcp-lab` itself" hands-on case, reusable both as a native `pi` extension via `pi.registerTool()` and as a stdio MCP Server) without coupling the static teaching pages to API keys or a running backend (offline pages seamlessly fall back to built-in simulated state).

## 2. Tech Stack

- **Runtime, package manager, and task runner**: Bun (`bun install`, `bun run`, `bunx --bun ...`). Never use `npm`, `pnpm`, or `yarn` inside this repository.
- **Language**: TypeScript with strict mode mandatory.
- **Frontend framework**: React 19 + Vite.
- **Styling**: Tailwind CSS v4 with CSS variable design tokens shared via `components.json`.
- **Component libraries**:
  - **shadcn/ui**: Base UI primitives, layout containers, tabs, badges, accordions, dialogs, and controls.
  - **beui**: Animated/motion interactive components built on `motion/react`, Tailwind CSS, and shadcn tokens.
- **Icons and code presentation**: `lucide-react` for icons; syntax highlighting (e.g. `shiki` or a lightweight highlighter) for TypeScript and JSON-RPC blocks; custom SVG + `motion/react` for interactive architecture and protocol diagrams.
- **Markdown rendering**: `@tanstack/markdown` (`@tanstack/markdown/react` and `@tanstack/markdown/parser`) is the unified renderer for lecture prose, concept walkthroughs, and Markdown tool outputs, mapping elements via `components` to `shadcn/ui` typography and code-highlighting blocks. Interactive architecture and protocol diagrams remain custom SVG + `motion/react`.
- **Client UI and simulator state**: `zustand` manages cross-component client and interactive simulator state (active module/perspective, step-player playback state, permission matrix toggles, offline fault-injection simulator state). Split stores by domain under `src/stores/` with strict TypeScript interfaces and no `any`.
- **Async data and local demo API state**: `@tanstack/react-query` manages all async requests, polling (`refetchInterval`), cache invalidation, and mutations against the optional local Bun ops-telemetry / demo server, with clean fallback to built-in offline simulation when no local server is reachable. Synchronous static datasets in `src/data/` are imported directly and must not be unnecessarily wrapped in `useQuery`.

## 3. Mandatory Component CLI Policy

Every `shadcn/ui` and `beui` component MUST be installed through the CLI using Bun. Never hand-write, copy-paste, or manually recreate shadcn/ui or beui component implementations.

Standard commands:

- Initialize shadcn configuration:
  `bunx --bun shadcn@latest init`
- Install a shadcn/ui component:
  `bunx --bun shadcn@latest add <component>`
- Install a beui component:
  `bunx --bun shadcn add @beui/<slug>`
  Before installing any beui component, verify the exact component slug and install command via the `beui` MCP (`list_components` / `get_install_command`), and ensure the `@beui` registry is configured in `components.json` (verified in `../montree/components.json`):
  ```json
  "registries": {
    "@beui": "https://beui.dev/r/{name}.json"
  }
  ```

Component organization boundaries:

- `src/components/ui/`: CLI-managed shadcn/ui components.
- `src/components/motion/`: CLI-managed beui components.
- `src/components/teaching/`: Custom interactive teaching widgets (e.g. `StepPlayer`, `JsonRpcViewer`, `ExposureLab`, `PermissionGateSim`).
- Keep `shadcn/ui` and `beui` under one unified Tailwind token system (`background`, `foreground`, `card`, `border`, `muted`, `primary`, etc.) so visual styling stays consistent across static and animated surfaces.

## 4. TypeScript and Code Quality Standards

- `tsconfig.json` must enable:
  - `"strict": true`
  - `"noUnusedLocals": true`
  - `"noUnusedParameters": true`
  - `"noFallthroughCasesInSwitch": true`
  - `"noEmit": true`
- Path alias: `"@/*": ["./src/*"]` (required by shadcn/ui and beui imports such as `@/lib/utils` and `@/components/...`).
- **No `any`**: Model all simulation states, JSON-RPC messages, protocol versions, config validation results, and exposure modes with explicit interfaces and tagged/discriminated unions (`kind` or `type`). Use exhaustive `switch` statements over union tags.
- **Data vs. UI separation**: Keep typed teaching datasets, JSON-RPC traces, config examples, token comparison data, and source snippets in `src/data/`, reusable interactive widgets in `src/components/teaching/`, and chapter views in `src/pages/`.
- **Prose and style discipline**:
  - No emojis in code, docs, UI copy, or commit messages.
  - Direct technical prose only.
  - Explain non-trivial mechanisms in four steps: problem -> concrete example or trace -> mechanism -> tradeoff.
- **Focused code excerpts only (10–25 lines)**: Never dump full source files into UI views. Display only the minimal 10–25 line mechanism slice (annotated with the exact reference file path and line range) paired with interactive line-spotlight callouts (clicking/hovering an explanation highlights the relevant 2–3 lines and dims the rest) or side-by-side comparisons (e.g., ~18-line raw JSON-RPC vs ~10-line MCP SDK).
- **Interactivity far beyond slides**: Reject static "slides in a browser" or prose walls. Every module must center on a stateful, manipulable playground—live parameter toggles, sliders, fault switches, editable configs, real-time byte/token/routing recalculation, and animated SVG + `motion/react` signal paths.

## 5. Planned Directory Layout

```text
agent-mcp-lab/
├── AGENTS.md
├── README.md
├── demos/                 # Optional local Bun ops-telemetry server, pi native extension, and stdio MCP wrapper
├── docs/                  # Course outlines, lecture notes, architecture plans
├── src/
│   ├── components/
│   │   ├── ui/            # CLI-installed shadcn/ui components
│   │   ├── motion/        # CLI-installed beui components
│   │   └── teaching/      # Custom interactive teaching widgets
│   ├── data/              # Typed JSON-RPC traces, configs, token benchmarks, code snippets
│   ├── hooks/             # TanStack Query hooks and local ops API client
│   ├── pages/             # Module and chapter views
│   ├── stores/            # Domain-scoped typed Zustand stores
│   └── lib/               # Shared utilities (e.g., cn)
└── components.json        # shadcn and @beui registry configuration
```

## 6. Verification and Git Discipline

- After code changes (once the web app is scaffolded), run:
  - `bun run typecheck` (`tsc --noEmit`)
  - `bun run build`
  Fix all TypeScript errors and build warnings before finishing.
- Keep this repository's Git history clean and self-contained:
  - Stage explicit paths (`git add <path1> <path2>`).
  - Never run `git add -A`, `git add .`, `git reset --hard`, or `git commit --no-verify`.
  - Never commit unless the user explicitly asks to commit.

## 7. Read-Only Reference Map (`../pi` and `../montree`)

All course modules trace back to concrete files in two complementary repositories:

### `../pi` (MCP Client, Agent Runtime & Codemode Engine)

- **Agent loop & event stream**: `../pi/packages/agent/src/agent-loop.ts`
- **Native tools, Extensions & Codemode**:
  - `../pi/packages/coding-agent/docs/how-pi-works.md`
  - `../pi/packages/coding-agent/src/core/tools/index.ts`, `write.ts`, `read.ts`, `bash.ts`
  - `../pi/packages/coding-agent/docs/extensions.md`
  - `../pi/packages/coding-agent/examples/extensions/hello.ts`, `dynamic-tools.ts`, `permission-gate.ts`, `todo.ts`
  - `../pi/packages/coding-agent/examples/sdk/05-tools.ts`, `06-extensions.ts`
  - `../pi/packages/coding-agent/docs/codemode.md`
- **MCP client & protocol core**:
  - `../pi/packages/mcp/README.md`
  - `../pi/packages/mcp/src/client.ts`
  - `../pi/packages/mcp/src/config.ts`
  - `../pi/packages/mcp/src/naming.ts`
  - `../pi/packages/mcp/src/output-limit.ts`
  - `../pi/packages/mcp/src/input-schema.ts`
  - `../pi/packages/mcp/src/transports/stdio.ts`
  - `../pi/packages/mcp/src/transports/streamable-http.ts`
  - `../pi/packages/mcp/src/oauth/flow.ts`
- **Coding agent MCP guide**: `../pi/packages/coding-agent/docs/mcp.md`
- **End-to-end MCP + Agent + Codemode example**:
  - `../pi/packages/agent/examples/mcp-codemode/main.ts`
  - `../pi/packages/agent/examples/mcp-codemode/tools.ts`
- **Follow-up Sandbox topic**:
  - `../pi/packages/codemode/README.md`
  - `../pi/packages/coding-agent/docs/containerization.md`

### `../montree` (MCP 2.0 Server, Desktop Product & Real Codemode Consumer)

- **Architecture & evolution docs**:
  - `../montree/docs/mcp/architecture.md` (layered catalog: historical `v0.5.0` 19->9 tools / 29.9 KB->15.5 KB milestone; verified `v0.5.4-rc.1` inventory: 38 tools across 3 task scopes / ~50.5 KB total; main chat 33 tools / 46.9 KB -> reader+read-only codemode 10 tools / 20.5 KB; `montree-toc` 4 tools / 2.7 KB; `translation` 1 tool / 0.9 KB; resources/prompts, real session trace)
  - `../montree/docs/mcp/evolution.md` (4-stage real-world evolution from `get_toc` to v0.5.0)
  - `../montree/apps/desktop/electron/services/acp/mcp-endpoint-architecture.md` (multi-window stdio bridge -> named pipe/Unix socket + 5s token auth, WSL bridging, session recovery & cold start, privacy-first logging)
- **Desktop MCP server & Code Mode implementation**:
  - `../montree/apps/desktop/electron/services/acp/mcp/montree-mcp-server.ts` (`createScopedToolServer` across `full` / `toc` / `translation` scopes)
  - `../montree/apps/desktop/electron/services/acp/mcp/tool-server.ts` (official MCP TS SDK v2 tool/resource/prompt registration)
  - `../montree/apps/desktop/electron/services/acp/mcp/stdio-server.ts` (stdio server supporting `2026-07-28` + legacy `initialize`, catalog byte stats)
  - `../montree/apps/desktop/electron/services/acp/mcp/codemode-tool.ts` (`montree_codemode` using `@earendil-works/pi-codemode`, `read-only`/`full`/`off` modes, `searchTools`/`describeTool`, 12,000-char default output cap)
  - `../montree/apps/desktop/electron/services/acp/mcp/document-tools.ts` (21 multi-format document/guide/UI tools including `montree_render_ui`)
  - `../montree/apps/desktop/electron/services/acp/mcp/inkdown-mcp-toc-tools.ts` (4 isolated `toc_*` tools for scanned-PDF TOC drafting)
  - `../montree/apps/desktop/electron/services/acp/mcp/translation-tools.ts` (1 isolated `montree_translation_emit` tool for streaming translation)
  - `../montree/apps/desktop/electron/services/acp/mcp/present-guide.ts` (`montree://guides/*`, `montree://document/*`, MCP prompts)
  - `../montree/apps/desktop/electron/services/acp/mcp/connection-health.ts` & `../montree/apps/desktop/electron/services/acp/mcp-session-recovery.ts` (discovery health & recovery)
  - `../montree/apps/desktop/electron/services/acp/acp-session-ops.ts` (`createAcpSession` binding `montree` vs `montree-toc` per session)
  - `../montree/apps/desktop/electron/services/acp/acp-connection.ts` (Antigravity ACP approval scope decoupled from Code Mode scope)
