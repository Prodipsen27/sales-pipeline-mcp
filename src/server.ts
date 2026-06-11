import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { readDeals, writeDeals } from './data.js';
import { STAGES, Stage, Deal } from './types.js';

const server = new McpServer({
  name: 'sales-pipeline',
  version: '1.0.0',
});

// Helper: Calculate days between a YYYY-MM-DD date and today
export function getDaysInStage(lastStageChange: string): number {
  const today = new Date();
  const [year, month, day] = lastStageChange.split('-').map(Number);
  const changeDate = new Date(year, month - 1, day);
  const diffTime = today.getTime() - changeDate.getTime();
  const days = Math.floor(diffTime / (1000 * 60 * 60 * 24));
  return Math.max(0, days);
}

// Handler 1: get_deal
export async function getDealHandler({ company_name }: { company_name: string }) {
  const deals = readDeals();
  const query = company_name.toLowerCase();
  const match = deals.find((d) => d.company.toLowerCase().includes(query));

  if (!match) {
    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify({ error: `No deal found for '${company_name}'` }, null, 2),
        },
      ],
    };
  }

  const computedDeal = {
    ...match,
    days_in_stage: getDaysInStage(match.last_stage_change),
  };

  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(computedDeal, null, 2),
      },
    ],
  };
}

// Handler 2: update_deal_stage
export async function updateDealStageHandler({ company_name, new_stage }: { company_name: string; new_stage: string }) {
  // Validate stage against STAGES
  if (!STAGES.includes(new_stage as Stage)) {
    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(
            {
              success: false,
              error: `Invalid stage: '${new_stage}'. Allowed stages are: ${STAGES.join(', ')}`,
            },
            null,
            2
          ),
        },
      ],
    };
  }

    const deals = readDeals();
    const query = company_name.toLowerCase();
    const index = deals.findIndex((d) => d.company.toLowerCase().includes(query));

    if (index === -1) {
      return {
        content: [
          {
            type: 'text' as const,
            text: JSON.stringify({ success: false, error: `No deal found for '${company_name}'` }, null, 2),
          },
        ],
      };
    }

    const deal = deals[index];
    const oldStage = deal.stage;
    const todayStr = new Date().toISOString().split('T')[0];

    // Update deal
    deal.stage = new_stage as Stage;
    deal.last_stage_change = todayStr;
    deals[index] = deal;

    writeDeals(deals);

    const diff = {
      success: true,
      company: deal.company,
      old_stage: oldStage,
      new_stage: new_stage,
      updated_at: todayStr,
    };

    return {
      content: [
        {
          type: 'text' as const,
          text: JSON.stringify(diff, null, 2),
        },
      ],
    };
}

// Handler 3: list_stalled_deals
export async function listStalledDealsHandler({ days }: { days?: number }) {
  const threshold = days ?? 30;
  const deals = readDeals();

  const stalled = deals
    .filter((d) => d.stage !== 'Closed Won' && d.stage !== 'Closed Lost')
    .map((d) => {
      const daysStuck = getDaysInStage(d.last_stage_change);
      return {
        company: d.company,
        stage: d.stage,
        owner: d.owner,
        value: d.value,
        days_stuck: daysStuck,
      };
    })
    .filter((d) => d.days_stuck >= threshold)
    .sort((a, b) => b.days_stuck - a.days_stuck);

  const result = {
    threshold_days: threshold,
    count: stalled.length,
    stalled_deals: stalled,
  };

  return {
    content: [
      {
        type: 'text' as const,
        text: JSON.stringify(result, null, 2),
      },
    ],
  };
}

// Tool registrations
server.registerTool(
  'get_deal',
  {
    description: 'Query a deal by company name (fuzzy, case-insensitive match). Returns the full record with computed days in stage.',
    inputSchema: {
      company_name: z.string().describe('The name of the company to query'),
    },
  },
  getDealHandler
);

server.registerTool(
  'update_deal_stage',
  {
    description: 'Move a deal to a new pipeline stage. Validates stage and returns before/after diff.',
    inputSchema: {
      company_name: z.string().describe('The name of the company to update'),
      new_stage: z.string().describe('The new pipeline stage'),
    },
  },
  updateDealStageHandler
);

server.registerTool(
  'list_stalled_deals',
  {
    description: 'Find open deals that have not moved in N days (default 30). Excludes Closed Won/Lost, ranks worst first.',
    inputSchema: {
      days: z.number().optional().default(30).describe('Threshold of days in stage to consider stalled'),
    },
  },
  listStalledDealsHandler
);

async function main() {
  if (process.argv.includes('--test-only')) {
    // Exiting early in test/compile mode if running through build/test files directly
    return;
  }
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('Sales Pipeline MCP Server running on stdio');
}

main().catch((error) => {
  console.error('Server error:', error);
  process.exit(1);
});
