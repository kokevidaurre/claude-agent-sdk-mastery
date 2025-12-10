# Claude Agent SDK Mastery

> From zero to hero with the Claude Agent SDK. Build production-ready AI agents with multi-agent orchestration, context optimization, and real-world deployment patterns.

## Why This Repo?

The Claude Agent SDK gives you the same agent harness that powers Claude Code. This course teaches you to build autonomous AI systems that can:
- Execute complex multi-step tasks
- Orchestrate multiple specialized agents
- Manage context efficiently across long sessions
- Deploy to production with proper error handling

## Prerequisites

- Basic TypeScript/Python knowledge
- Anthropic API key ([get one here](https://console.anthropic.com))
- Node.js 18+ or Bun runtime
- Claude Code CLI installed (`npm install -g @anthropic-ai/claude-code`)

## Learning Path

### Phase 1: Foundation (Start Here)

| Module | Topic | What You'll Learn |
|--------|-------|-------------------|
| [01-fundamentals](./01-fundamentals/) | Core SDK | `query()` vs `ClaudeSDKClient`, message types, streaming |
| [02-tools](./02-tools/) | Tool System | Built-in tools, custom MCP tools, tool restrictions |
| [03-context-management](./03-context-management/) | Context | Compaction, sessions, memory, token optimization |

### Phase 2: Multi-Agent Systems

| Module | Topic | What You'll Learn |
|--------|-------|-------------------|
| [04-subagents](./04-subagents/) | Orchestration | Defining subagents, parallel execution, communication patterns |
| [05-production-patterns](./05-production-patterns/) | Real-World | Initializer+worker pattern, TDD agents, progress tracking |

### Phase 3: Production Ready

| Module | Topic | What You'll Learn |
|--------|-------|-------------------|
| [06-deployment](./06-deployment/) | Deploy | Docker, serverless, AWS Bedrock, Vertex AI |
| [07-advanced](./07-advanced/) | Advanced | Hooks, permissions, structured outputs, sandboxing |
| [08-case-studies](./08-case-studies/) | Examples | Complete real-world implementations |

## Quick Start

```bash
# Clone the repo
git clone https://github.com/yourusername/claude-agent-sdk-mastery.git
cd claude-agent-sdk-mastery

# Install dependencies
bun install

# Set your API key
export ANTHROPIC_API_KEY=your-key-here

# Run your first example
bun run 01-fundamentals/examples/01-hello-agent.ts
```

## Key Concepts Overview

### The Two APIs

```typescript
// One-off tasks
import { query } from '@anthropic-ai/claude-code';
for await (const msg of query({ prompt: "Hello" })) {
  console.log(msg);
}

// Multi-turn conversations
import { ClaudeSDKClient } from '@anthropic-ai/claude-code';
const client = new ClaudeSDKClient();
await client.connect("Start a conversation");
await client.query("Continue the conversation");
```

### Subagents (Multi-Agent)

```typescript
query({
  prompt: "Review this code",
  options: {
    agents: {
      'security-scanner': {
        description: 'Security vulnerability expert',
        tools: ['Read', 'Grep'],
        model: 'sonnet'
      },
      'performance-reviewer': {
        description: 'Performance optimization specialist',
        tools: ['Read', 'Bash'],
        model: 'haiku'
      }
    }
  }
});
```

### Custom Tools (MCP)

```typescript
import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";

const myTools = createSdkMcpServer({
  name: "my-tools",
  tools: [
    tool("get_weather", "Get weather for location",
      { city: z.string() },
      async ({ city }) => ({ content: [{ type: "text", text: `Weather in ${city}: Sunny` }] })
    )
  ]
});
```

## Known Limitations

Understanding what the SDK **can't** do is as important as what it can:

| Limitation | Impact | Workaround |
|------------|--------|------------|
| Context windows | Long tasks need session bridging | Progress files + git commits |
| Tool overhead | +245-700 tokens per tool call | Batch operations, minimize calls |
| No direct agent-to-agent comms | All flows through orchestrator | Design with hub-spoke pattern |
| Streaming required for custom tools | Can't use simple string prompts | Use async generators |
| Test vs production gap | 10/10 test → 60% prod common | Test with real messy data |

## Cost Awareness

| Model | Input | Output | Best For |
|-------|-------|--------|----------|
| Haiku 3.5 | $0.25/M | $1.25/M | 90% of subagents |
| Sonnet 4 | $3/M | $15/M | Orchestration, complex tasks |
| Opus 4 | $15/M | $75/M | Critical reasoning |

**Tip**: Tool overhead adds up fast. A 10-step agent loop with Bash calls = ~2,450 extra tokens.

## Resources

- [Official SDK Docs](https://docs.anthropic.com/claude/docs/agent-sdk)
- [Claude Code Best Practices](https://www.anthropic.com/engineering/claude-code-best-practices)
- [MCP Protocol Spec](https://modelcontextprotocol.io/)
- [Anthropic Cookbook](https://github.com/anthropics/anthropic-cookbook)

## Contributing

Found an issue or want to add an example? PRs welcome!

1. Fork the repo
2. Create a feature branch (`module/XX-improvement`)
3. Follow the code standards in [CLAUDE.md](./CLAUDE.md)
4. Submit a PR

## License

MIT - Use these patterns to build amazing things.
