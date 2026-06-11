# Architecture — Sales Pipeline MCP Server

## Overview

A lightweight MCP server that exposes a sales deal pipeline as callable
tools for an AI agent. Built to demonstrate clean MCP interface design
for a business workflow — not generic CRUD.

---

## The Core Problem This Solves

Sales teams lose revenue because deals get stuck in the pipeline and
nobody notices. A contact list tool doesn't solve that. This does.

---

## System Diagram

```
┌─────────────────────────────────────────────────────┐
│                   AI Agent / Host                   │
│      (MCP Inspector / MCP Host Client / agent.ts)   │
└────────────────────┬────────────────────────────────┘
                     │  MCP Protocol (stdio)
                     ▼
┌─────────────────────────────────────────────────────┐
│         server.ts  (@modelcontextprotocol/sdk)      │
│         compiled → dist/server.js  (Node.js)        │
│                                                     │
│   ┌─────────────────┐   ┌──────────────────────┐   │
│   │   get_deal()    │   │ update_deal_stage()  │   │
│   └─────────────────┘   └──────────────────────┘   │
│                                                     │
│             ┌────────────────────────┐              │
│             │  list_stalled_deals()  │              │
│             └────────────────────────┘              │
│                          │                          │
│                   data.ts (read/write)               │
│                          │                          │
│                          ▼                          │
│                    deals.json                       │
│               (persistent data store)               │
└─────────────────────────────────────────────────────┘
```

---

## Transport

**stdio** — the agent launches the server as a subprocess and communicates
over stdin/stdout. This is the standard MCP local transport and works
out of the box with MCP Client Hosts and MCP Inspector.

Switching to HTTP/SSE for a hosted deployment requires one change in `server.ts`:
```ts
// stdio (default — local)
const transport = new StdioServerTransport();

// SSE (hosted — swap this in for production)
const transport = new SSEServerTransport("/sse", response);
```

---

## Source File Layout

```
sales-pipeline-mcp/
├── src/
│   ├── server.ts      ← MCP server entry point, tool registration
│   ├── data.ts        ← all fs read/write logic (single responsibility)
│   └── types.ts       ← shared TypeScript interfaces + Stage union type
├── dist/              ← compiled output (git-ignored)
│   └── server.js
├── deals.json         ← persistent data store (committed with seed data)
├── package.json
├── tsconfig.json
└── README.md
```

`data.ts` is the only file that touches the filesystem. All three tools
call `readDeals()` / `writeDeals()` from there — never `fs` directly.
Swapping to SQLite later means changing one file.

---

## Stack

| Layer | Choice |
|---|---|
| Runtime | Node.js 20+ |
| Language | TypeScript (strict mode) |
| MCP SDK | `@modelcontextprotocol/sdk` (official) |
| Server style | `McpServer` + `server.tool()` (high-level API) |
| Data store | `deals.json` via `fs.readFileSync` / `writeFileSync` |
| Transport | stdio (local) |
| Build | `tsc` → `dist/` |
| Dev run | `tsx src/server.ts` (no compile step) |
| Demo harness | MCP Inspector |

---

## `types.ts` — shared contract

```ts
export const STAGES = [
  "Discovery",
  "Qualified",
  "Proposal",
  "Negotiation",
  "Closed Won",
  "Closed Lost",
] as const;

export type Stage = (typeof STAGES)[number];

export interface Deal {
  id:                 number;
  company:            string;
  value:              number;
  stage:              Stage;
  owner:              string;
  last_stage_change:  string;   // YYYY-MM-DD
  created_at:         string;   // YYYY-MM-DD
}
```

Deriving the `Stage` type from the `STAGES` const array means stage
validation at runtime uses the same source of truth as the type system —
no duplication, no drift.

---



File: `deals.json`

```json
{
  "deals": [
    {
      "id": 1,
      "company": "Acme Corp",
      "value": 50000,
      "stage": "Negotiation",
      "owner": "Sarah Chen",
      "last_stage_change": "2026-04-15",
      "created_at": "2026-03-01"
    }
  ]
}
```

### Field notes

| Field | Type | Notes |
|---|---|---|
| `id` | int | Auto-incremented on insert |
| `company` | string | Matched with case-insensitive fuzzy search |
| `value` | int | Deal value in USD |
| `stage` | string | Constrained to allowed stages (see below) |
| `owner` | string | Sales rep name |
| `last_stage_change` | date | Updated automatically by `update_deal_stage` |
| `created_at` | date | Set once on insert, never changed |

### Allowed pipeline stages

```
Discovery → Qualified → Proposal → Negotiation → Closed Won
                                               → Closed Lost
```

Any call to `update_deal_stage` with a value outside this set returns
`success: false` with a clear error message.

---

## The 3 Tools

### Tool 1 — `get_deal(company_name)`

Query a deal by company name.

- Matching: case-insensitive, partial string (so "acme" matches "Acme Corp")
- Returns: full deal record as JSON
- Edge case: no match → `{ "error": "No deal found for 'X'" }`

```json
// Example response
{
  "id": 1,
  "company": "Acme Corp",
  "value": 50000,
  "stage": "Negotiation",
  "owner": "Sarah Chen",
  "last_stage_change": "2026-04-15",
  "days_in_stage": 56
}
```

Note: `days_in_stage` is computed at query time, not stored.

---

### Tool 2 — `update_deal_stage(company_name, new_stage)`

Move a deal to a new pipeline stage.

- Validates `new_stage` against the allowed list before writing
- Writes the updated record back to `deals.json`
- Sets `last_stage_change` to today automatically
- Returns a before/after diff — this is the structured output moment

```json
// Example response
{
  "success": true,
  "company": "Acme Corp",
  "old_stage": "Negotiation",
  "new_stage": "Closed Won",
  "updated_at": "2026-06-10"
}
```

---

### Tool 3 — `list_stalled_deals(days=30)`

Find deals that haven't moved in N days.

- Computes `today - last_stage_change` for every open deal
- Filters to deals where `days_stuck >= days`
- Excludes `Closed Won` and `Closed Lost` (closed deals can't stall)
- Returns ranked by `days_stuck` descending (worst first)

```json
// Example response
{
  "threshold_days": 30,
  "count": 2,
  "stalled_deals": [
    {
      "company": "Acme Corp",
      "stage": "Negotiation",
      "owner": "Sarah Chen",
      "value": 50000,
      "days_stuck": 56
    },
    {
      "company": "Bright Labs",
      "stage": "Proposal",
      "owner": "James Park",
      "value": 28000,
      "days_stuck": 34
    }
  ]
}
```

This tool is the differentiator. It doesn't just retrieve data — it
surfaces a business insight the sales team couldn't easily see before.

---

## Key Design Decisions

### Why `last_stage_change` instead of an audit log?

An audit log would be more complete, but it adds complexity that isn't
needed to demonstrate the concept. `last_stage_change` is the minimal
field required to answer "is this deal stalled?" — exactly right for
a demo scope.

### Why fuzzy company name matching?

Real sales tools never have perfectly consistent company names. "Acme",
"Acme Corp", and "ACME CORP" are all the same company. Partial
case-insensitive matching (`toLowerCase().includes()`) makes the agent
feel natural to use.

### Why JSON file over in-memory object?

Persistence. When the agent calls `update_deal_stage`, the change
survives a server restart. This is important for the Loom demo — you
can show the state change, restart the server, and query again to prove
the write was real.

### Why `"module": "Node16"` in tsconfig?

Required by `@modelcontextprotocol/sdk`. The SDK uses ES module imports
internally. `Node16` module resolution handles both ESM and CJS correctly.
Wrong setting here breaks imports silently — the most common setup bug.

### Why `McpServer` (high-level) over `Server` (low-level)?

`McpServer` + `server.tool()` is declarative and concise. The low-level
`Server` API requires manual request handler wiring — more boilerplate
with no benefit for this scope. If custom protocol behaviour were needed,
drop down to `Server`.

---

## What Would Come Next (If This Were Production)

| Addition | Why |
|---|---|
| `add_deal(company, value, stage, owner)` | Complete the CRUD surface |
| `assign_deal(company, new_owner)` | Common sales ops action |
| Webhook on stage change | Trigger Slack / email notifications |
| SQLite instead of JSON | Concurrent writes, query performance |
| HTTP/SSE transport | Multi-user hosted deployment |
| Auth on tool calls | Per-user deal visibility |

---

*Sales Pipeline MCP Server — built by Prodip Das, June 2026*
