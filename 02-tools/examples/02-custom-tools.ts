/**
 * 02-custom-tools.ts
 *
 * Create custom tools using the MCP protocol.
 * This is where the SDK becomes truly powerful.
 *
 * Run: bun run 02-tools/examples/02-custom-tools.ts
 */

import { query, type SDKMessage } from '@anthropic-ai/claude-code';
import { tool, createSdkMcpServer } from '@anthropic-ai/claude-code';
import { z } from 'zod';

// ============================================
// CUSTOM TOOL: Weather Service
// ============================================

const weatherTool = tool(
  "get_weather",
  "Get current weather for a city. Returns temperature, conditions, and humidity.",
  {
    city: z.string().describe("City name, e.g., 'San Francisco'"),
    units: z.enum(["celsius", "fahrenheit"]).default("fahrenheit")
      .describe("Temperature units")
  },
  async ({ city, units }) => {
    // In production, this would call a real weather API
    const mockWeather = {
      city,
      temperature: units === "celsius" ? 18 : 64,
      units,
      conditions: "Partly Cloudy",
      humidity: 65
    };

    return {
      content: [{
        type: "text",
        text: JSON.stringify(mockWeather, null, 2)
      }]
    };
  }
);

// ============================================
// CUSTOM TOOL: Database Query
// ============================================

const databaseTool = tool(
  "query_users",
  "Query the user database. Returns user records matching the criteria.",
  {
    filter: z.object({
      name: z.string().optional().describe("Filter by name (partial match)"),
      role: z.enum(["admin", "user", "guest"]).optional()
        .describe("Filter by role"),
      active: z.boolean().optional().describe("Filter by active status")
    }).describe("Query filters")
  },
  async ({ filter }) => {
    // Mock database
    const users = [
      { id: 1, name: "Alice", role: "admin", active: true },
      { id: 2, name: "Bob", role: "user", active: true },
      { id: 3, name: "Charlie", role: "user", active: false },
      { id: 4, name: "Diana", role: "guest", active: true }
    ];

    let results = users;

    if (filter.name) {
      results = results.filter(u =>
        u.name.toLowerCase().includes(filter.name!.toLowerCase())
      );
    }
    if (filter.role) {
      results = results.filter(u => u.role === filter.role);
    }
    if (filter.active !== undefined) {
      results = results.filter(u => u.active === filter.active);
    }

    return {
      content: [{
        type: "text",
        text: `Found ${results.length} users:\n${JSON.stringify(results, null, 2)}`
      }]
    };
  }
);

// ============================================
// CUSTOM TOOL: Calculator (Safe!)
// ============================================

const calculatorTool = tool(
  "calculate",
  "Perform safe arithmetic calculations. Supports +, -, *, /, ^, sqrt, sin, cos, tan.",
  {
    expression: z.string()
      .describe("Math expression, e.g., '2 + 2' or 'sqrt(16)'")
  },
  async ({ expression }) => {
    // Safe math evaluation (no eval!)
    const safeEval = (expr: string): number => {
      // Remove whitespace
      expr = expr.replace(/\s/g, '');

      // Only allow safe characters
      if (!/^[\d+\-*/().^sqrt sincota]+$/.test(expr)) {
        throw new Error("Invalid characters in expression");
      }

      // Replace math functions
      expr = expr.replace(/sqrt\(([^)]+)\)/g, 'Math.sqrt($1)');
      expr = expr.replace(/sin\(([^)]+)\)/g, 'Math.sin($1)');
      expr = expr.replace(/cos\(([^)]+)\)/g, 'Math.cos($1)');
      expr = expr.replace(/tan\(([^)]+)\)/g, 'Math.tan($1)');
      expr = expr.replace(/\^/g, '**');

      // Evaluate with Function (safer than eval)
      return new Function(`return ${expr}`)();
    };

    try {
      const result = safeEval(expression);
      return {
        content: [{
          type: "text",
          text: `${expression} = ${result}`
        }]
      };
    } catch (error) {
      return {
        content: [{
          type: "text",
          text: `Error: ${error.message}`
        }],
        isError: true
      };
    }
  }
);

// ============================================
// CREATE MCP SERVER
// ============================================

const customToolsServer = createSdkMcpServer({
  name: "custom-tools",
  version: "1.0.0",
  tools: [weatherTool, databaseTool, calculatorTool]
});

// ============================================
// USE CUSTOM TOOLS
// ============================================

async function* generatePrompt() {
  // IMPORTANT: Custom MCP tools require streaming input (async generator)
  yield {
    role: "user",
    content: `You have access to custom tools. Please:
1. Get the weather in Tokyo (in celsius)
2. Find all active admin users in the database
3. Calculate: sqrt(144) + 2^3

Use the tools to complete these tasks.`
  };
}

async function main() {
  console.log('🔧 Custom Tools Demo\n');
  console.log('Tools: get_weather, query_users, calculate');
  console.log('='.repeat(50) + '\n');

  for await (const msg of query({
    prompt: generatePrompt(),  // Must be async generator for custom tools!
    options: {
      mcpServers: {
        "custom-tools": customToolsServer
      },
      // Specify which custom tools to allow
      allowedTools: [
        "mcp__custom-tools__get_weather",
        "mcp__custom-tools__query_users",
        "mcp__custom-tools__calculate"
      ],
      maxTurns: 10
    }
  })) {
    handleMessage(msg);
  }
}

function handleMessage(msg: SDKMessage) {
  if (msg.type === 'assistant' && msg.tool_calls) {
    for (const tool of msg.tool_calls) {
      console.log(`\n🔧 Calling: ${tool.name}`);
      console.log(`   Input: ${JSON.stringify(tool.input, null, 2)}`);
    }
  }

  if (msg.type === 'tool_result') {
    console.log(`   ✓ Result: ${msg.output}`);
  }

  if (msg.type === 'assistant' && msg.content) {
    console.log(`\n💬 Agent: ${msg.content}`);
  }

  if (msg.type === 'result') {
    console.log(`\n${'='.repeat(50)}`);
    console.log(`✅ Complete: ${msg.num_turns} turns, $${msg.total_cost_usd.toFixed(4)}`);
  }
}

main().catch(console.error);

/**
 * KEY LEARNINGS:
 *
 * 1. Use Zod for type-safe input schemas
 * 2. Descriptions are CRITICAL - they guide tool selection
 * 3. Return { content: [{ type: "text", text: "..." }] }
 * 4. Set isError: true for error responses
 * 5. MUST use async generator for prompts with custom tools
 * 6. Tool names: mcp__{server}__{tool}
 */
