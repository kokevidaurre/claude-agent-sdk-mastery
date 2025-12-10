# Module 02: Notes & Gotchas

## Critical: Streaming Required for Custom Tools

The biggest gotcha in the SDK:

```typescript
// ❌ WRONG - custom tools won't work!
query({
  prompt: "Use my custom tool",
  options: { mcpServers: { "my-tools": server } }
});

// ✅ CORRECT - use async generator
async function* generatePrompt() {
  yield { role: "user", content: "Use my custom tool" };
}

query({
  prompt: generatePrompt(),
  options: { mcpServers: { "my-tools": server } }
});
```

## Tool Overhead Reference

Every tool call has overhead. Plan accordingly:

| Tool | Input Overhead | Output Overhead | Total/Call |
|------|---------------|-----------------|------------|
| Bash | +245 tokens | varies | ~300+ |
| Read | +50 tokens | file size | 50 + content |
| Write | +50 tokens | ~10 | ~60 |
| Edit | +50 tokens | ~20 | ~70 |
| Glob | +30 tokens | matches | 30 + results |
| Grep | +30 tokens | matches | 30 + results |
| WebSearch | +100 tokens | results | ~300+ |
| WebFetch | +100 tokens | page content | 100 + content |

## Tool Description Best Practices

Descriptions are how Claude decides to use tools:

```typescript
// ❌ BAD - too vague
tool("do_thing", "Does a thing", ...)

// ❌ BAD - too verbose
tool("get_weather",
  "This tool retrieves the current weather conditions including temperature, humidity, wind speed, and forecast for any location worldwide using our weather API service.",
  ...
)

// ✅ GOOD - clear and specific
tool("get_weather",
  "Get current weather for a city. Returns temperature, conditions, humidity.",
  ...
)
```

## Zod Schema Tips

Use descriptive schemas:

```typescript
// ❌ Minimal
{ city: z.string() }

// ✅ Descriptive
{
  city: z.string()
    .describe("City name, e.g., 'San Francisco' or 'Tokyo'"),
  units: z.enum(["celsius", "fahrenheit"])
    .default("fahrenheit")
    .describe("Temperature units for the response")
}
```

## Error Handling in Tools

Return errors gracefully:

```typescript
// ❌ WRONG - throws and crashes
async ({ input }) => {
  const result = riskyOperation(input);  // Might throw!
  return { content: [{ type: "text", text: result }] };
}

// ✅ CORRECT - handle errors
async ({ input }) => {
  try {
    const result = riskyOperation(input);
    return { content: [{ type: "text", text: result }] };
  } catch (error) {
    return {
      content: [{
        type: "text",
        text: `Error: ${error.message}`
      }],
      isError: true  // Tells Claude something went wrong
    };
  }
}
```

## Tool Naming Patterns

```typescript
// Built-in tools: PascalCase
"Read", "Write", "Bash", "Glob"

// Custom tools: snake_case via mcp__{server}__{tool}
"mcp__my-server__get_weather"
"mcp__db-tools__query_users"
```

## Hook Gotchas

### 1. Hooks Must Return Objects

```typescript
// ❌ WRONG
hooks: [async () => { console.log('called'); }]

// ✅ CORRECT
hooks: [async () => { console.log('called'); return {}; }]
```

### 2. Matcher Patterns

```typescript
// All tools
matcher: '*'

// Specific tool
matcher: 'Bash'

// Multiple tools (array)
matcher: ['Bash', 'Write', 'Edit']
```

### 3. Permission Decisions

```typescript
// Allow with modifications
return {
  updatedInput: { ...input, modified: true }
};

// Block completely
return {
  hookSpecificOutput: {
    permissionDecision: 'deny',
    permissionDecisionReason: 'Not allowed'
  }
};

// Allow as-is
return {};
```

## External MCP Servers

Connect to pre-built MCP servers:

```typescript
options: {
  mcpServers: {
    // Local process
    "filesystem": {
      command: "npx",
      args: ["-y", "@modelcontextprotocol/server-filesystem", "/path"]
    },

    // HTTP server
    "remote-api": {
      url: "https://api.example.com/mcp",
      headers: {
        "Authorization": `Bearer ${process.env.API_KEY}`
      }
    }
  }
}
```

## Common MCP Servers

- `@modelcontextprotocol/server-filesystem` - File operations
- `@modelcontextprotocol/server-github` - GitHub API
- `@modelcontextprotocol/server-postgres` - PostgreSQL queries
- `@modelcontextprotocol/server-sqlite` - SQLite database
- `@modelcontextprotocol/server-brave-search` - Web search

## Performance Tips

### 1. Batch Operations

```typescript
// ❌ Expensive - 5 tool calls
for (const file of files) {
  await tool.read(file);
}

// ✅ Better - single tool with multiple patterns
await glob("src/**/*.ts");  // Get all at once
```

### 2. Use Right Tool for Job

```typescript
// ❌ Expensive - Bash for simple file list
Bash: "ls -la src/"

// ✅ Cheaper - dedicated tool
Glob: "src/*"
```

### 3. Minimize Output Size

```typescript
// Tool output goes back to context
// Large outputs = more tokens = higher cost

// ❌ Returns full file
tool("get_file", ..., async () => {
  return { content: [{ type: "text", text: entireFile }] };
});

// ✅ Returns summary
tool("get_file_summary", ..., async () => {
  return { content: [{ type: "text", text: first100Lines }] };
});
```
