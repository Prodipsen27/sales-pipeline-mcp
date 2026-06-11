# Sales Pipeline MCP Server

A Model Context Protocol (MCP) server that exposes a sales deal pipeline as tools for an AI agent. Built using the high-level `@modelcontextprotocol/sdk` in TypeScript and integrated with Google Gemini.

## System Architecture

```
┌─────────────────────────────────────────────────────────┐
│              Google Gemini (via @google/genai)          │
│                      (MCP Host Agent)                   │
└───────────────────────────┬─────────────────────────────┘
                            │
                            │ stdio (transport)
                            ▼
┌─────────────────────────────────────────────────────────┐
│                      MCP Client                         │
│                      (agent.ts)                         │
└───────────────────────────┬─────────────────────────────┘
                            │
                            │ stdio (transport)
                            ▼
┌─────────────────────────────────────────────────────────┐
│                      MCP Server                         │
│                      (server.ts)                        │
│   ┌─────────────────┬───────────────────────────────┐   │
│   │ get_deal        │ update_deal_stage             │   │
│   ├─────────────────┴───────────────────────────────┤   │
│   │ list_stalled_deals                              │   │
│   └─────────────────────────────────────────────────┘   │
└───────────────────────────┬─────────────────────────────┘
                            │
                            │ fs read/write
                            ▼
┌─────────────────────────────────────────────────────────┐
│                      deals.json                         │
│                    (Data Storage)                       │
└─────────────────────────────────────────────────────────┘
```

---

## Features

- **Gemini Integration**: Built to work seamlessly with the new `@google/genai` SDK and the `gemini-3-flash-preview` model.
- **`get_deal`**: Query a deal by company name using fuzzy, case-insensitive matching. Calculates computed fields such as `days_in_stage` dynamically.
- **`update_deal_stage`**: Move a deal to a new pipeline stage. Automatically validates the stage transitions against defined pipeline rules, persists changes, updates timestamps, and returns a structured before/after diff.
- **`list_stalled_deals`**: Compute and list deals that have stalled (remained in a non-closed stage) for a given threshold of days (defaults to 30 days).

---

## Setup & Installation

### 1. Install Dependencies
```bash
npm install
```

### 2. Build the Project
```bash
npm run build
```

### 3. Run the Test Suite
```bash
npx tsx src/test.ts
```

---

## Configuration & Usage

Add the server to your `mcp_config.json`:

```json
{
  "mcpServers": {
    "sales-pipeline": {
      "command": "node",
      "args": ["/absolute/path/to/dist/server.js"]
    }
  }
}
```

To run the interactive Gemini CLI agent demo, ensure your `GEMINI_API_KEY` is configured in a `.env` file or exported, and execute:
```bash
npx tsx src/agent.ts
```

---

## Tool Reference

### `get_deal`
- **Arguments**:
  - `company_name` (string, required): Company name to query.
- **Response**: Full deal record including dynamically calculated `days_in_stage`.

### `update_deal_stage`
- **Arguments**:
  - `company_name` (string, required): Company name of the deal.
  - `new_stage` (string, required): New pipeline stage. One of: `Discovery`, `Qualified`, `Proposal`, `Negotiation`, `Closed Won`, `Closed Lost`.
- **Response**: Before/after stage diff.

### `list_stalled_deals`
- **Arguments**:
  - `days` (number, optional, default: 30): The threshold number of days stuck.
- **Response**: List of stalled open deals sorted descending by `days_stuck`.
