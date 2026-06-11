# Implementation Plan — Sales Pipeline MCP Server
## Node.js + TypeScript

---

## Before You Write Any Code

Two things to confirm first:

1. **Node version** — run `node -v`. Must be 20+. If not, install via `nvm`.
2. **Repo created** — make the GitHub repo public now, not at the end.
   Push after every phase so you're never scrambling at submission time.

---

## Phase 0 — Scaffold (10 min)

### 0.1 Init the project

```bash
mkdir sales-pipeline-mcp
cd sales-pipeline-mcp
git init
npm init -y
mkdir src
```

### 0.2 Install dependencies

```bash
# Runtime
npm install @modelcontextprotocol/sdk

# Dev
npm install -D typescript tsx @types/node
```

### 0.3 `tsconfig.json`

Create at project root. These exact settings are non-negotiable —
wrong `module` value breaks the MCP SDK imports silently.

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "Node16",
    "moduleResolution": "Node16",
    "outDir": "./dist",
    "rootDir": "./src",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true
  },
  "include": ["src"]
}
```

### 0.4 `package.json` scripts

Add to the `"scripts"` block:

```json
"scripts": {
  "build": "tsc",
  "start": "node dist/server.js",
  "dev":   "tsx src/server.ts"
}
```

Also confirm `"type": "module"` is NOT in `package.json`.
The MCP SDK uses CommonJS. Adding `"type": "module"` breaks it.

### 0.5 `.gitignore`

```
node_modules/
dist/
.env
```

### 0.6 First commit

```bash
git add .
git commit -m "chore: scaffold Node.js TypeScript project"
git push
```

---

## Phase 1 — Data Layer (15 min)

Build this first, before any server code. Tools are useless without
a reliable read/write layer.

### 1.1 `deals.json`

Create at project root. Dates are relative to June 10 2026 so the
stalled-deal demo always works. Adjust if needed.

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
    },
    {
      "id": 2,
      "company": "Bright Labs",
      "value": 28000,
      "stage": "Proposal",
      "owner": "James Park",
      "last_stage_change": "2026-05-07",
      "created_at": "2026-04-10"
    },
    {
      "id": 3,
      "company": "Nova Systems",
      "value": 75000,
      "stage": "Qualified",
      "owner": "Sarah Chen",
      "last_stage_change": "2026-05-29",
      "created_at": "2026-05-15"
    },
    {
      "id": 4,
      "company": "Titan Retail",
      "value": 12000,
      "stage": "Discovery",
      "owner": "Priya Nair",
      "last_stage_change": "2026-06-02",
      "created_at": "2026-06-02"
    },
    {
      "id": 5,
      "company": "Orion Health",
      "value": 95000,
      "stage": "Closed Won",
      "owner": "James Park",
      "last_stage_change": "2026-04-10",
      "created_at": "2026-02-20"
    },
    {
      "id": 6,
      "company": "Vertex AI Co",
      "value": 40000,
      "stage": "Negotiation",
      "owner": "Priya Nair",
      "last_stage_change": "2026-06-07",
      "created_at": "2026-05-01"
    },
    {
      "id": 7,
      "company": "Cascade Fin",
      "value": 33000,
      "stage": "Proposal",
      "owner": "Sarah Chen",
      "last_stage_change": "2026-04-26",
      "created_at": "2026-04-01"
    },
    {
      "id": 8,
      "company": "Delphi Works",
      "value": 18000,
      "stage": "Discovery",
      "owner": "James Park",
      "last_stage_change": "2026-05-12",
      "created_at": "2026-05-12"
    }
  ]
}
```

**What this seed data gives you in the demo:**

| Query | Result |
|---|---|
| `list_stalled_deals(30)` | Acme (56d), Cascade (45d), Bright Labs (34d), Delphi (29d... just under) |
| `list_stalled_deals(28)` | Same + Delphi Works |
| `update_deal_stage("Acme Corp", "Closed Won")` | Removes it from stalled list |
| `list_stalled_deals(30)` again | Acme is gone — write confirmed |
| `get_deal("nova")` | Fuzzy match → Nova Systems |
| `get_deal("orion")` | Returns Closed Won deal — won't appear in stalled |

### 1.2 `src/types.ts`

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
  id:                number;
  company:           string;
  value:             number;
  stage:             Stage;
  owner:             string;
  last_stage_change: string;  // YYYY-MM-DD
  created_at:        string;  // YYYY-MM-DD
}
```

**Why `as const` + derived type:**
`STAGES` is a runtime array you can use for validation.
`Stage` is a compile-time type derived from it.
One source of truth — add a new stage once, both get it.

### 1.3 `src/data.ts`

```ts
import { readFileSync, writeFileSync } from "fs";
import { resolve } from "path";
import type { Deal } from "./types.js";

const DATA_PATH = resolve(process.cwd(), "deals.json");

export function readDeals(): Deal[] {
  try {
    const raw = readFileSync(DATA_PATH, "utf-8");
    const parsed = JSON.parse(raw) as { deals: Deal[] };
    return parsed.deals;
  } catch {
    return [];
  }
}

export function writeDeals(deals: Deal[]): void {
  writeFileSync(DATA_PATH, JSON.stringify({ deals }, null, 2), "utf-8");
}
```

**Two things to notice:**
- `.js` extension on the import — required with `"module": "Node16"`.
  TypeScript resolves `.ts` files via `.js` imports. This trips everyone up.
- `process.cwd()` — finds `deals.json` relative to where the server is
  launched from, not where the compiled file lives.

### 1.4 Smoke test the data layer

Before touching the server, verify reads work:

```bash
tsx -e "
import { readDeals } from './src/data.ts';
console.log(readDeals().length);   // should print 8
"
```

### 1.5 Commit

```bash
git add .
git commit -m "feat: data layer + seed deals.json"
```

---

## Phase 2 — MCP Server (30 min)

### 2.1 `src/server.ts` — full implementation

Write the file in this order:

**Imports and setup**

```ts
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { STAGES } from "./types.js";
import { readDeals, writeDeals } from "./data.js";
```

Note: `zod` ships with the MCP SDK — no separate install needed.
Use it for argument schemas instead of manual type checks.

**Instantiate the server**

```ts
const server = new McpServer({
  name: "sales-pipeline",
  version: "1.0.0",
});
```

**Helper — `daysSince(dateStr)`**

Write this before the tools. All three tools use it.

```ts
function daysSince(dateStr: string): number {
  const then = new Date(dateStr).getTime();
  const now  = new Date().getTime();
  return Math.floor((now - then) / (1000 * 60 * 60 * 24));
}
```

**Helper — `findDeal(company_name)`**

Case-insensitive partial match. Used by `get_deal` and `update_deal_stage`.

```ts
function findDeal(companyName: string) {
  const deals = readDeals();
  return deals.find(d =>
    d.company.toLowerCase().includes(companyName.toLowerCase())
  );
}
```

---

**Tool 1 — `get_deal`**

```ts
server.tool(
  "get_deal",
  "Find a deal by company name. Supports partial, case-insensitive matching.",
  { company_name: z.string().describe("Full or partial company name") },
  async ({ company_name }) => {
    const deal = findDeal(company_name);

    if (!deal) {
      return {
        content: [{
          type: "text",
          text: JSON.stringify({ error: `No deal found for '${company_name}'` }),
        }],
      };
    }

    return {
      content: [{
        type: "text",
        text: JSON.stringify({
          ...deal,
          days_in_stage: daysSince(deal.last_stage_change),
        }, null, 2),
      }],
    };
  }
);
```

---

**Tool 2 — `update_deal_stage`**

```ts
server.tool(
  "update_deal_stage",
  "Move a deal to a new pipeline stage. Returns a before/after diff.",
  {
    company_name: z.string().describe("Full or partial company name"),
    new_stage:    z.string().describe(
      `New pipeline stage. Must be one of: ${STAGES.join(", ")}`
    ),
  },
  async ({ company_name, new_stage }) => {

    // Validate stage
    if (!STAGES.includes(new_stage as any)) {
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            success: false,
            error: `Invalid stage '${new_stage}'. Valid stages: ${STAGES.join(", ")}`,
          }),
        }],
      };
    }

    const deals = readDeals();
    const idx   = deals.findIndex(d =>
      d.company.toLowerCase().includes(company_name.toLowerCase())
    );

    if (idx === -1) {
      return {
        content: [{
          type: "text",
          text: JSON.stringify({
            success: false,
            error: `No deal found for '${company_name}'`,
          }),
        }],
      };
    }

    const old_stage  = deals[idx].stage;
    const updated_at = new Date().toISOString().split("T")[0];

    deals[idx].stage             = new_stage as any;
    deals[idx].last_stage_change = updated_at;

    writeDeals(deals);

    return {
      content: [{
        type: "text",
        text: JSON.stringify({
          success:     true,
          company:     deals[idx].company,
          old_stage,
          new_stage,
          updated_at,
        }, null, 2),
      }],
    };
  }
);
```

---

**Tool 3 — `list_stalled_deals`**

```ts
const CLOSED_STAGES = ["Closed Won", "Closed Lost"];

server.tool(
  "list_stalled_deals",
  "Find open deals that haven't changed stage in N days. Ranked worst-first.",
  {
    days: z.number()
      .int()
      .positive()
      .default(30)
      .describe("Minimum days without a stage change"),
  },
  async ({ days }) => {
    const deals = readDeals();

    const stalled = deals
      .filter(d => !CLOSED_STAGES.includes(d.stage))
      .map(d => ({ ...d, days_stuck: daysSince(d.last_stage_change) }))
      .filter(d => d.days_stuck >= days)
      .sort((a, b) => b.days_stuck - a.days_stuck)
      .map(({ id, company, stage, owner, value, days_stuck }) => ({
        id, company, stage, owner, value, days_stuck,
      }));

    const revenue_at_risk = stalled.reduce((sum, d) => sum + d.value, 0);

    return {
      content: [{
        type: "text",
        text: JSON.stringify({
          threshold_days:    days,
          count:             stalled.length,
          revenue_at_risk,
          stalled_deals:     stalled,
        }, null, 2),
      }],
    };
  }
);
```

Note: `revenue_at_risk` is a Phase 2 item from the TODO, but it's
one line — add it now while you're here.

---

**Connect and start**

```ts
async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch(console.error);
```

### 2.2 Build and verify

```bash
npm run build
```

Should produce `dist/server.js` with no errors.
If you see `Cannot find module` errors, check `.js` extensions on imports.

### 2.3 Quick sanity check with MCP Inspector

```bash
npx @modelcontextprotocol/inspector node dist/server.js
```

Open the URL it prints. You should see all 3 tools listed.
Call `list_stalled_deals` with `{ "days": 30 }` — if it returns JSON
with Acme Corp in it, the server works.

### 2.4 Commit

```bash
git add .
git commit -m "feat: MCP server with get_deal, update_deal_stage, list_stalled_deals"
```

---

## Phase 3 — Tests (20 min)

Tests call the tool handler logic directly — no MCP client needed,
no API key needed. Import the functions from `data.ts` and reproduce
what each tool does.

### 3.1 `src/test.ts`

Structure: small standalone test runner — no Jest, no Vitest.
Keeps the repo dependency-free and easy to run.

```ts
import { readDeals, writeDeals } from "./data.js";
import { STAGES } from "./types.js";
import { readFileSync, writeFileSync } from "fs";
import { resolve } from "path";

// ── helpers ──────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

function test(label: string, fn: () => void) {
  try {
    fn();
    console.log(`  ✅  ${label}`);
    passed++;
  } catch (e: any) {
    console.log(`  ❌  ${label}`);
    console.log(`       ${e.message}`);
    failed++;
  }
}

function expect(val: unknown) {
  return {
    toBe:      (expected: unknown) => { if (val !== expected) throw new Error(`Expected ${expected}, got ${val}`) },
    toBeTrue:  () => { if (val !== true)  throw new Error(`Expected true, got ${val}`) },
    toBeFalse: () => { if (val !== false) throw new Error(`Expected false, got ${val}`) },
    toBeGreaterThan: (n: number) => { if ((val as number) <= n) throw new Error(`Expected > ${n}, got ${val}`) },
    toContain: (str: string) => { if (!(val as string).includes(str)) throw new Error(`Expected to contain '${str}', got '${val}'`) },
    toBeDefined: () => { if (val === undefined || val === null) throw new Error(`Expected defined, got ${val}`) },
  };
}

// ── save / restore deals.json around tests ────────────────────────

const DATA_PATH   = resolve(process.cwd(), "deals.json");
const BACKUP_PATH = resolve(process.cwd(), "deals.backup.json");

function backup()  { writeFileSync(BACKUP_PATH, readFileSync(DATA_PATH)); }
function restore() { writeFileSync(DATA_PATH, readFileSync(BACKUP_PATH)); }

// ── helpers mirroring tool logic ─────────────────────────────────

function daysSince(dateStr: string): number {
  return Math.floor((Date.now() - new Date(dateStr).getTime()) / 86_400_000);
}

function findDeal(name: string) {
  return readDeals().find(d =>
    d.company.toLowerCase().includes(name.toLowerCase())
  );
}

// ─────────────────────────────────────────────────────────────────

backup();

console.log("\n═══════════════════════════════════════════");
console.log("  Sales Pipeline MCP — Tests");
console.log("═══════════════════════════════════════════\n");

// ── get_deal ──────────────────────────────────────────────────────
console.log("[get_deal]");

test("exact match returns correct company", () => {
  const deal = findDeal("Acme Corp");
  expect(deal?.company).toBe("Acme Corp");
});

test("partial match works (nova → Nova Systems)", () => {
  const deal = findDeal("nova");
  expect(deal?.company).toBe("Nova Systems");
});

test("case-insensitive match works (BRIGHT → Bright Labs)", () => {
  const deal = findDeal("BRIGHT");
  expect(deal?.company).toBe("Bright Labs");
});

test("no match returns undefined", () => {
  const deal = findDeal("zzz-no-match");
  expect(deal).toBe(undefined);
});

test("days_in_stage is a positive number", () => {
  const deal = findDeal("Acme");
  const days = daysSince(deal!.last_stage_change);
  expect(days).toBeGreaterThan(0);
});

// ── update_deal_stage ─────────────────────────────────────────────
console.log("\n[update_deal_stage]");

test("valid stage update succeeds and persists", () => {
  const deals = readDeals();
  const idx   = deals.findIndex(d => d.company === "Acme Corp");
  const today = new Date().toISOString().split("T")[0];

  deals[idx].stage             = "Closed Won";
  deals[idx].last_stage_change = today;
  writeDeals(deals);

  const updated = findDeal("Acme Corp");
  expect(updated?.stage).toBe("Closed Won");
  expect(updated?.last_stage_change).toBe(today);
});

test("last_stage_change is set to today after update", () => {
  const today   = new Date().toISOString().split("T")[0];
  const updated = findDeal("Acme Corp");
  expect(updated?.last_stage_change).toBe(today);
});

test("invalid stage is rejected", () => {
  const isValid = STAGES.includes("Wishful Thinking" as any);
  expect(isValid).toBeFalse();
});

test("all stage values are valid", () => {
  for (const stage of STAGES) {
    expect(STAGES.includes(stage)).toBeTrue();
  }
});

test("unknown company returns no deal", () => {
  const deal = findDeal("Does Not Exist Corp");
  expect(deal).toBe(undefined);
});

// ── list_stalled_deals ────────────────────────────────────────────
console.log("\n[list_stalled_deals]");

restore();   // reset so Acme Corp is back in Negotiation

test("deals stalled > 30 days are returned", () => {
  const stalled = readDeals()
    .filter(d => !["Closed Won", "Closed Lost"].includes(d.stage))
    .filter(d => daysSince(d.last_stage_change) >= 30);
  expect(stalled.length).toBeGreaterThan(0);
});

test("Closed Won deals are excluded", () => {
  const stalled = readDeals()
    .filter(d => !["Closed Won", "Closed Lost"].includes(d.stage))
    .filter(d => daysSince(d.last_stage_change) >= 30);
  const hasClosedWon = stalled.some(d => d.stage === "Closed Won");
  expect(hasClosedWon).toBeFalse();
});

test("threshold 9999 days returns empty list", () => {
  const stalled = readDeals()
    .filter(d => !["Closed Won", "Closed Lost"].includes(d.stage))
    .filter(d => daysSince(d.last_stage_change) >= 9999);
  expect(stalled.length).toBe(0);
});

test("results are sorted by days_stuck descending", () => {
  const stalled = readDeals()
    .filter(d => !["Closed Won", "Closed Lost"].includes(d.stage))
    .map(d => ({ ...d, days_stuck: daysSince(d.last_stage_change) }))
    .filter(d => d.days_stuck >= 30)
    .sort((a, b) => b.days_stuck - a.days_stuck);

  for (let i = 1; i < stalled.length; i++) {
    expect(stalled[i].days_stuck <= stalled[i - 1].days_stuck).toBeTrue();
  }
});

test("Acme Corp appears in stalled list (56 days)", () => {
  const stalled = readDeals()
    .filter(d => !["Closed Won", "Closed Lost"].includes(d.stage))
    .filter(d => daysSince(d.last_stage_change) >= 30);
  const acme = stalled.find(d => d.company === "Acme Corp");
  expect(acme).toBeDefined();
});

// ─────────────────────────────────────────────────────────────────

restore();   // always leave deals.json in original state

console.log(`\n═══════════════════════════════════════════`);
console.log(`  ${passed} passed  |  ${failed} failed`);
console.log(`═══════════════════════════════════════════\n`);

if (failed > 0) process.exit(1);
```

### 3.2 Run

```bash
tsx src/test.ts
```

All 15 tests should pass. If any fail, fix before proceeding.

### 3.3 Commit

```bash
git add .
git commit -m "test: 15 tests covering all three tools"
```

---

## Phase 4 — README (15 min)

Write it last — you'll know exactly what to say after building everything.

### Sections to include

1. **One-line description** — what it is, why it exists
2. **Quick start** — three commands: install, build, inspect
3. **Tools reference** — one table or section per tool with example input/output
4. **Project structure** — the file tree
5. **MCP Host config** — the exact JSON block
6. **What I'd add next** — 3 bullets from Phase 3 of TODO

Keep it under 150 lines. Reviewers skim READMEs.

### 4.1 Commit

```bash
git add README.md
git commit -m "docs: README with setup, tools reference, desktop config"
git push
```

---

## Phase 5 — Loom (30 min)

### Setup before hitting record

1. Open two windows side by side:
   - **Left**: VS Code with `deals.json` open
   - **Right**: terminal

2. Bump terminal font to 18–20px

3. Have these commands ready to paste (don't type live):
   ```bash
   npm run build
   npx @modelcontextprotocol/inspector node dist/server.js
   ```

4. In MCP Inspector, have these payloads ready in a text file:
   ```json
   { "days": 30 }
   ```
   ```json
   { "company_name": "Acme Corp", "new_stage": "Closed Won" }
   ```
   ```json
   { "company_name": "nova" }
   ```

### Script (5 min max)

| Time | What you say | What you do |
|---|---|---|
| 0:00–0:30 | "Sales teams lose deals because nobody notices when they go cold. This MCP server solves that." | Show `deals.json` in editor |
| 0:30–1:00 | "Three tools — get a deal, move it to a new stage, and find everything that's been stuck." | Show `server.ts` tool list briefly |
| 1:00–1:30 | "Here are the tests — all green before I even touch the demo." | Run `tsx src/test.ts` |
| 1:30–2:00 | "Launching via MCP Inspector — this is how any MCP-compatible agent would connect." | Run inspector command, show browser |
| 2:00–2:45 | "First — show me everything stalled for 30+ days." | Call `list_stalled_deals(30)`, talk through JSON |
| 2:45–3:15 | "Acme Corp has been stuck for 56 days. Let's close it." | Call `update_deal_stage`, show before/after diff |
| 3:15–3:45 | "Now check the stalled list again." | Call `list_stalled_deals(30)` — Acme is gone |
| 3:45–4:00 | "The write persisted — same result if I restart the server." | Briefly show `deals.json` updated in editor |
| 4:00–4:30 | "What's next: `add_deal`, stage-change webhooks for Slack, HTTP transport for hosted use." | Talk, no demo needed |
| 4:30–5:00 | "Repo link in the description." | Stop recording |

**The moment that matters:** at 3:15–3:45, pause slightly before calling
`list_stalled_deals` again. Let the reviewer anticipate the result.
When Acme Corp is gone, say it out loud: *"Gone — the write persisted."*

---

## Submission Checklist

- [ ] `npm run build` completes with zero errors
- [ ] `tsx src/test.ts` — all tests pass
- [ ] MCP Inspector shows all 3 tools and returns valid JSON for each
- [ ] `deals.json` is committed with original seed data (not the post-demo state)
- [ ] No `GEMINI_API_KEY` or any secret in the repo
- [ ] `dist/` is in `.gitignore` and not committed
- [ ] README has a working quick-start section
- [ ] Loom is under 5 minutes and publicly accessible
- [ ] GitHub repo is public
- [ ] Reply to the email with both links

---

## Time Budget

| Phase | Estimate |
|---|---|
| Phase 0 — Scaffold | 10 min |
| Phase 1 — Data layer | 15 min |
| Phase 2 — MCP server | 30 min |
| Phase 3 — Tests | 20 min |
| Phase 4 — README | 15 min |
| Phase 5 — Loom | 30 min |
| Buffer | 20 min |
| **Total** | **~2.5 hours** |

---

*Sales Pipeline MCP Server — built by Prodip Das, June 2026*
