# Module 01: Fundamentals

> Master the core building blocks of the Claude Agent SDK

## Learning Objectives

By the end of this module, you'll understand:
- The difference between `query()` and `ClaudeSDKClient`
- How to handle streaming messages
- Message types and their purposes
- Basic configuration options
- Cost tracking and token usage

## Concepts

### The Two APIs

The SDK provides two ways to interact with Claude agents:

#### 1. `query()` - Stateless Interactions

```typescript
import { query } from '@anthropic-ai/claude-code';

// Each call is independent - no memory between calls
for await (const message of query({ prompt: "What is 2+2?" })) {
  console.log(message);
}
```

**Use when:**
- One-off tasks
- Independent operations
- Serverless functions
- Simple automations

#### 2. `ClaudeSDKClient` - Stateful Conversations

```typescript
import { ClaudeSDKClient } from '@anthropic-ai/claude-code';

const client = new ClaudeSDKClient(options);
await client.connect("Start working on my project");

// Context preserved between queries
await client.query("Now add tests");  // Remembers previous context
await client.query("Fix the failing test");  // Still has full context
```

**Use when:**
- Multi-turn conversations
- Long-running tasks
- Interactive sessions
- Complex workflows needing context

### Message Types

Every message from the SDK has a `type` field:

| Type | Purpose | When You'll See It |
|------|---------|-------------------|
| `system` | Init, compaction boundaries | Session start, context management |
| `user` | User input | Your prompts |
| `assistant` | Agent responses | Text, thinking, tool calls |
| `result` | Final outcome | Task completion, metrics |

### The Result Message

The most important message for automation - contains everything about the completed task:

```typescript
{
  type: 'result',
  subtype: 'success' | 'error_max_turns' | 'error_max_budget_usd',
  duration_ms: 5420,
  num_turns: 3,
  total_cost_usd: 0.0234,
  usage: {
    input_tokens: 1500,
    output_tokens: 800,
    cache_tokens: 200
  },
  result: "Task completed successfully..."
}
```

### Streaming vs Buffered

The SDK always streams, but you control how you consume it:

```typescript
// Streaming - process as messages arrive
for await (const msg of query({ prompt: "..." })) {
  if (msg.type === 'assistant') {
    process.stdout.write(msg.content);  // Real-time output
  }
}

// Buffered - wait for everything
const messages = [];
for await (const msg of query({ prompt: "..." })) {
  messages.push(msg);
}
const result = messages.find(m => m.type === 'result');
```

## Key Options

```typescript
query({
  prompt: "Your task",
  options: {
    // Model selection
    model: 'sonnet',  // 'opus', 'sonnet', 'haiku'

    // Resource limits
    maxTurns: 10,           // Max back-and-forth exchanges
    maxBudgetUsd: 1.00,     // Cost cap (stops if exceeded)
    maxThinkingTokens: 5000, // Limit thinking tokens

    // Working directory
    cwd: '/path/to/project',

    // Permission handling
    permissionMode: 'default',  // or 'acceptEdits', 'bypassPermissions'
  }
});
```

## Exercises

1. **Hello Agent** - Run your first query and inspect all message types
2. **Cost Tracker** - Build a wrapper that logs costs for every query
3. **Conversation Loop** - Use ClaudeSDKClient for a multi-turn chat

## Common Gotchas

1. **Forgetting `for await`** - `query()` returns an async iterator, not a promise
2. **Not handling all message types** - Always have a default case
3. **Ignoring the result message** - Contains critical metrics and final output
4. **Using wrong model for task** - Haiku for simple, Sonnet for complex

## Next Steps

Once comfortable with fundamentals, move to [Module 02: Tools](../02-tools/) to learn about extending agent capabilities.
