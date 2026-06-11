# Project Checklist — Sales Pipeline MCP Server

This is my manual checklist to build and complete the Sales Pipeline MCP Server.

---

## Phase 1 — Initialization & Configuration
- [x] Create project directory and run `npm init -y`
- [x] Install dependencies:
  - `@modelcontextprotocol/sdk`
  - TypeScript, `tsx`, and `@types/node` as dev dependencies
- [x] Set up tsconfig.json with correct ES module options (`"module": "Node16"`, `"moduleResolution": "Node16"`, `"rootDir": "./src"`, `"outDir": "./dist"`)
- [x] Configure npm scripts (`build`, `start`, `dev`) in package.json
- [x] Set up `.gitignore` to exclude build files and node modules

## Phase 2 — Data Models & Mock Database
- [x] Create `src/types.ts` defining pipeline stages and the `Deal` interface
- [x] Seed `deals.json` with 8 realistic mock deals at the root directory
- [x] Implement database helper functions `readDeals()` and `writeDeals()` in `src/data.ts` with error handling

## Phase 3 — MCP Server & Tools
- [x] Initialize `McpServer` instance using stdio transport in `src/server.ts`
- [x] Implement `get_deal` tool for fuzzy, case-insensitive record queries
- [x] Implement `update_deal_stage` tool that checks input stage correctness and outputs updated stage diff
- [x] Implement `list_stalled_deals` tool calculating days in stage and filtering out closed states
- [x] Connect transport and start listening for MCP clients

## Phase 4 — Testing Suite
- [x] Write an automated test script `src/test.ts` to test all tool handlers
- [x] Verify exact/partial matching on queries, valid/invalid stage updates, and correct exclusions on stalled list
- [x] Run `npx tsx src/test.ts` to verify all tests pass (all green)

## Phase 5 — Client Integration & CLI Demo
- [x] Implement `src/agent.ts` utilizing the `@google/genai` (Gemini API) SDK to load and call MCP tools
- [x] Convert the agent to accept interactive command-line interface (CLI) input
- [x] Force the agent to respond with structured JSON output using `responseMimeType: "application/json"`
- [x] Configure local developer environment using `mcp_config.json`
- [x] Document usage, requirements, and commands in `README.md`
