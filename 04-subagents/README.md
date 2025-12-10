# Module 04: Subagents & Multi-Agent Systems

> Orchestrate specialized agents for complex workflows

## Learning Objectives

By the end of this module, you'll understand:
- How to define and spawn subagents
- Communication patterns between agents
- Parallel vs sequential execution
- Tool restrictions per agent
- Model selection strategies

## Concepts

### What Are Subagents?

Subagents are specialized agents spawned by a main agent (orchestrator). Each subagent:
- Has its own **isolated context**
- Can have **restricted tools**
- Can use a **different model**
- Runs **independently** then returns results

```
┌─────────────────────────────────────────────────────┐
│                  ORCHESTRATOR                        │
│     (Main agent - coordinates everything)            │
│                                                      │
│         ┌──────┴──────┬──────┴──────┐               │
│         ▼             ▼             ▼               │
│    ┌─────────┐  ┌─────────┐  ┌─────────┐           │
│    │ Agent A │  │ Agent B │  │ Agent C │           │
│    │ Haiku   │  │ Sonnet  │  │ Haiku   │           │
│    │ ReadOnly│  │ AllTools│  │ WebOnly │           │
│    └────┬────┘  └────┬────┘  └────┬────┘           │
│         │           │           │                   │
│         └───────────┴───────────┘                   │
│                     │                               │
│                     ▼                               │
│              Combined Results                       │
└─────────────────────────────────────────────────────┘
```

### Why Use Subagents?

| Benefit | Explanation |
|---------|-------------|
| **Context Isolation** | Heavy research doesn't pollute main context |
| **Specialization** | Each agent optimized for specific tasks |
| **Parallelization** | Multiple agents run concurrently |
| **Cost Optimization** | Use cheaper models for simpler tasks |
| **Safety** | Restrict tools per agent role |

### Defining Subagents

Two approaches:

#### 1. Programmatic (in SDK code)

```typescript
query({
  prompt: "Review this PR",
  options: {
    agents: {
      'security-reviewer': {
        description: 'Security expert that checks for vulnerabilities',
        prompt: 'You are a security specialist. Focus on: injection, auth, data exposure.',
        tools: ['Read', 'Grep'],  // Read-only!
        model: 'sonnet'
      },
      'performance-reviewer': {
        description: 'Performance expert that identifies bottlenecks',
        prompt: 'You are a performance engineer. Check for: N+1, memory leaks, complexity.',
        tools: ['Read', 'Grep', 'Bash'],
        model: 'haiku'  // Simpler task, cheaper model
      }
    }
  }
});
```

#### 2. File-Based (`.claude/agents/*.md`)

```markdown
---
description: Security expert that checks for vulnerabilities
tools:
  - Read
  - Grep
model: sonnet
---

You are a security specialist reviewing code for vulnerabilities.

Focus areas:
- SQL injection
- XSS vulnerabilities
- Authentication bypasses
- Data exposure risks

Always cite specific line numbers when reporting issues.
```

### Agent Communication

Agents communicate through the orchestrator:

```
User Request
    │
    ▼
Orchestrator: "I need to review this code"
    │
    ├──► Security Agent: "Check for vulnerabilities"
    │         │
    │         └──► Returns: "Found SQL injection at line 42"
    │
    ├──► Performance Agent: "Check for bottlenecks"
    │         │
    │         └──► Returns: "N+1 query in user loop"
    │
    ▼
Orchestrator: Synthesizes results
    │
    ▼
User Response: "Found 2 issues: security (line 42) and performance (N+1)"
```

**Key insight**: Subagents don't talk to each other directly. The orchestrator coordinates.

### Parallel Execution

Subagents can run concurrently:

```typescript
// Orchestrator spawns multiple agents at once
// SDK handles parallel execution automatically
query({
  prompt: `
    Review this codebase in parallel:
    1. Use security-reviewer for security audit
    2. Use performance-reviewer for perf analysis
    3. Use style-reviewer for code style
  `,
  options: { agents: { ... } }
});
```

### Model Strategy

Match model to task complexity:

| Agent Type | Recommended Model | Why |
|------------|------------------|-----|
| Simple extraction | Haiku | Fast, cheap |
| Code review | Sonnet | Good analysis |
| Complex reasoning | Opus | Best quality |
| Orchestrator | Sonnet | Coordination |

## Key Patterns

### Pattern 1: Reviewer Pipeline

```typescript
const agents = {
  'spec-reviewer': {
    description: 'Checks if code matches requirements',
    tools: ['Read'],
    model: 'haiku'
  },
  'security-reviewer': {
    description: 'Security vulnerability scanner',
    tools: ['Read', 'Grep'],
    model: 'sonnet'
  },
  'test-reviewer': {
    description: 'Verifies test coverage',
    tools: ['Read', 'Grep', 'Bash'],
    model: 'haiku'
  }
};
```

### Pattern 2: TDD Agents

```typescript
const agents = {
  'test-writer': {
    description: 'Writes tests first (TDD)',
    prompt: 'Write failing tests before implementation',
    tools: ['Read', 'Write', 'Bash'],
    model: 'sonnet'
  },
  'implementer': {
    description: 'Implements code to pass tests',
    prompt: 'Make tests pass. Never modify tests.',
    tools: ['Read', 'Edit', 'Bash'],
    model: 'sonnet'
  }
};
```

### Pattern 3: Research + Execute

```typescript
const agents = {
  'researcher': {
    description: 'Researches best practices and options',
    tools: ['WebSearch', 'WebFetch', 'Read'],
    model: 'haiku'  // Just gathering info
  },
  'architect': {
    description: 'Designs implementation based on research',
    tools: ['Read', 'Write'],
    model: 'opus'  // Needs deep reasoning
  },
  'implementer': {
    description: 'Implements the designed solution',
    tools: ['Read', 'Write', 'Edit', 'Bash'],
    model: 'sonnet'
  }
};
```

## Exercises

1. **Code Review Pipeline** - Build a multi-agent code reviewer
2. **Research Assistant** - Create agents that research and summarize
3. **TDD Workflow** - Implement test-driven development with agents

## Common Gotchas

1. **No direct agent communication** - Must go through orchestrator
2. **Context not shared** - Each agent starts fresh
3. **Tool restrictions don't cascade** - Nested subagents get full tools
4. **Parallel execution not guaranteed** - SDK optimizes automatically

## Next Steps

Once comfortable with subagents, move to [Module 05: Production Patterns](../05-production-patterns/) for real-world architectures.
