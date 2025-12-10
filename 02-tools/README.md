# Module 02: Tools

> Extend agent capabilities with built-in and custom tools

## Learning Objectives

By the end of this module, you'll understand:
- All built-in tools and when to use them
- How to create custom tools with MCP
- Tool restrictions and permissions
- The tool execution lifecycle
- Cost implications of tool usage

## Concepts

### What Are Tools?

Tools are the "hands" of your agent. Without tools, Claude can only think and respond. With tools, Claude can:
- Read and write files
- Execute commands
- Search the web
- Query databases
- Call your APIs

### Built-in Tools

The SDK provides these tools out of the box:

| Tool | Purpose | Token Overhead |
|------|---------|----------------|
| `Bash` | Execute shell commands | +245 tokens |
| `Read` | Read file contents | +50 tokens |
| `Write` | Create new files | +50 tokens |
| `Edit` | Modify existing files | +50 tokens |
| `Glob` | Find files by pattern | +30 tokens |
| `Grep` | Search file contents | +30 tokens |
| `WebSearch` | Search the web | +100 tokens |
| `WebFetch` | Fetch URL content | +100 tokens |
| `TodoWrite` | Task tracking | +50 tokens |
| `Task` | Spawn subagents | varies |

### The MCP Protocol

Tools are defined using the **Model Context Protocol (MCP)**:

```
┌─────────────┐     MCP      ┌─────────────┐
│   Claude    │◄────────────►│  MCP Server │
│   Agent     │   JSON-RPC   │  (Tools)    │
└─────────────┘              └─────────────┘
```

MCP servers can run:
- **In-process** - Same Node.js/Python process (lowest latency)
- **Local subprocess** - Separate process on same machine
- **Remote HTTP/SSE** - Network-accessible servers

### Creating Custom Tools

Two approaches:

#### 1. In-Process (Recommended for SDK)

```typescript
import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

const myTools = createSdkMcpServer({
  name: "my-tools",
  version: "1.0.0",
  tools: [
    tool(
      "calculate",                    // Tool name
      "Perform arithmetic",           // Description
      {                               // Input schema (Zod)
        expression: z.string().describe("Math expression like '2+2'")
      },
      async ({ expression }) => {     // Handler
        const result = eval(expression);  // Don't do this in prod!
        return {
          content: [{ type: "text", text: String(result) }]
        };
      }
    )
  ]
});
```

#### 2. External MCP Server

```typescript
// Connect to existing MCP server
query({
  prompt: "...",
  options: {
    mcpServers: {
      "external-tools": {
        command: "npx",
        args: ["-y", "@modelcontextprotocol/server-filesystem"]
      }
    }
  }
});
```

### Tool Naming Convention

Custom tools follow the pattern: `mcp__{server}__{tool}`

```typescript
// Server: "my-tools", Tool: "calculate"
// Full name: mcp__my-tools__calculate

options: {
  allowedTools: [
    "mcp__my-tools__calculate",
    "mcp__my-tools__fetch_data"
  ]
}
```

### Tool Restrictions

Control which tools the agent can use:

```typescript
options: {
  // Allowlist - only these tools available
  allowedTools: ["Read", "Grep", "Glob"],

  // Or blocklist - everything except these
  // disallowedTools: ["Bash", "Write"],
}
```

### The Tool Execution Lifecycle

```
1. Agent decides to use a tool
2. PreToolUse hook (optional) - validate/modify/block
3. Tool executes
4. PostToolUse hook (optional) - log/transform result
5. Agent receives result
6. Agent continues or responds
```

## Key Patterns

### Pattern 1: Read-Only Agent

```typescript
// Agent that can explore but not modify
const readOnlyAgent = {
  allowedTools: ["Read", "Glob", "Grep", "WebSearch", "WebFetch"]
};
```

### Pattern 2: Sandboxed Execution

```typescript
// Allow commands but in sandbox
options: {
  sandbox: {
    enabled: true,
    autoAllowBashIfSandboxed: true
  }
}
```

### Pattern 3: Domain-Specific Tools

```typescript
// Give agent only relevant tools
const dataAgent = createSdkMcpServer({
  name: "data-tools",
  tools: [
    tool("query_database", "Run SQL query", ...),
    tool("export_csv", "Export to CSV", ...),
    tool("create_chart", "Generate chart", ...)
  ]
});
```

## Exercises

1. **Tool Inspector** - Log all tool calls and their results
2. **Calculator Tool** - Build a safe math evaluation tool
3. **API Tool** - Create a tool that calls an external API
4. **Restricted Agent** - Build a read-only code reviewer

## Common Gotchas

1. **Streaming required for custom tools** - Must use async generators
2. **Tool overhead adds up** - 10 Bash calls = 2,450 extra tokens
3. **Tool descriptions matter** - Agent uses them to decide when to call
4. **Error handling in tools** - Return errors gracefully, don't throw

## Next Steps

Once comfortable with tools, move to [Module 03: Context Management](../03-context-management/) to learn about token optimization.
