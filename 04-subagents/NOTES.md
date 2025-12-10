# Module 04: Notes & Gotchas

## Subagent Limitations

### 1. No Direct Agent-to-Agent Communication

```
❌ Agent A ──────────► Agent B
     (Not possible)

✅ Agent A ──► Orchestrator ──► Agent B
     (All communication through orchestrator)
```

### 2. Context Not Shared

Each subagent starts with a fresh context:
- Doesn't see main agent's conversation
- Doesn't see other subagents' work
- Only receives what orchestrator explicitly passes

### 3. Tool Restrictions Don't Cascade

```typescript
// Orchestrator restricts Agent A
agents: {
  'agent-a': {
    tools: ['Read'],  // Only read
    // If agent-a spawns its own subagent,
    // that nested subagent gets ALL tools!
  }
}
```

### 4. Parallel Execution Not Guaranteed

SDK optimizes execution but doesn't guarantee parallel:
- May run sequentially if resources constrained
- May batch for efficiency
- Trust the SDK to optimize

## Model Selection Strategy

| Agent Role | Model | Cost | Reasoning |
|------------|-------|------|-----------|
| Data extraction | Haiku | $ | Pattern matching |
| Code generation | Sonnet | $$ | Creativity needed |
| Code review | Sonnet | $$ | Analysis required |
| Complex reasoning | Opus | $$$ | Deep thinking |
| Orchestrator | Sonnet | $$ | Coordination |
| Simple formatting | Haiku | $ | Mechanical task |

## Agent Description Best Practices

The description is how the orchestrator decides which agent to use:

```typescript
// ❌ BAD - too vague
'security-agent': {
  description: 'Handles security'
}

// ❌ BAD - too long
'security-agent': {
  description: 'This agent is responsible for handling all security-related tasks including but not limited to SQL injection, XSS, CSRF, authentication bypass, authorization flaws, and other OWASP top 10 vulnerabilities. It should be used whenever...'
}

// ✅ GOOD - clear and actionable
'security-agent': {
  description: 'Scans code for security vulnerabilities like injection, XSS, auth bypass. Use for security audits.'
}
```

## Prompt Engineering for Subagents

### Structure Your Prompts

```typescript
prompt: `You are a [ROLE].

## Your Responsibilities
- [Task 1]
- [Task 2]

## Output Format
[Specific format requirements]

## Constraints
- [What NOT to do]
`
```

### Be Explicit About Output

```typescript
// ❌ Vague output expectation
prompt: 'Analyze the code and report findings'

// ✅ Specific output format
prompt: `Analyze the code. For each finding:
- Severity: High/Medium/Low
- Location: file:line
- Issue: One sentence
- Fix: One sentence`
```

## Cost Optimization

### 1. Use Haiku for Simple Tasks

```typescript
// These don't need Sonnet:
- File listing
- Pattern matching
- Simple formatting
- Data extraction
```

### 2. Limit Subagent Scope

```typescript
// ❌ Too broad - expensive
'Use code-analyzer to analyze the entire codebase'

// ✅ Focused - cheaper
'Use code-analyzer to check auth.ts for SQL injection'
```

### 3. Set Budget Limits

```typescript
options: {
  maxBudgetUsd: 1.00,  // Per query
  maxTurns: 10         // Prevent runaway
}
```

## Debugging Subagents

### 1. Log Agent Spawns

```typescript
for await (const msg of query({ ... })) {
  if (msg.type === 'assistant' && msg.tool_calls) {
    for (const tool of msg.tool_calls) {
      if (tool.name === 'Task') {
        console.log('Spawning:', tool.input.subagent_type);
        console.log('Prompt:', tool.input.prompt);
      }
    }
  }
}
```

### 2. Log Agent Results

```typescript
if (msg.type === 'tool_result' && msg.tool_name === 'Task') {
  console.log('Agent result:', msg.output?.slice(0, 500));
}
```

### 3. Track Model Usage

```typescript
if (msg.type === 'result' && msg.modelUsage) {
  for (const [model, usage] of Object.entries(msg.modelUsage)) {
    console.log(`${model}: $${usage.costUSD.toFixed(4)}`);
  }
}
```

## File-Based Agent Definition

Alternative to programmatic definition:

```
.claude/agents/
├── security-reviewer.md
├── performance-reviewer.md
└── code-analyzer.md
```

Each file:

```markdown
---
description: Security expert for vulnerability scanning
tools:
  - Read
  - Grep
model: sonnet
---

You are a security code reviewer.

## Focus Areas
- Injection attacks
- Authentication flaws
- Data exposure
```

## Common Patterns

### Research → Plan → Execute

```typescript
agents: {
  'researcher': { model: 'haiku', tools: ['WebSearch', 'Read'] },
  'planner': { model: 'opus', tools: ['Read'] },  // Complex reasoning
  'executor': { model: 'sonnet', tools: ['Read', 'Write', 'Edit', 'Bash'] }
}
```

### Test → Implement → Review

```typescript
agents: {
  'test-writer': { model: 'sonnet', tools: ['Read', 'Write'] },
  'implementer': { model: 'sonnet', tools: ['Read', 'Edit'] },
  'reviewer': { model: 'sonnet', tools: ['Read'] }
}
```

### Parallel Reviewers

```typescript
agents: {
  'security': { model: 'sonnet', tools: ['Read', 'Grep'] },
  'performance': { model: 'haiku', tools: ['Read', 'Grep'] },
  'style': { model: 'haiku', tools: ['Read'] },
  'tests': { model: 'haiku', tools: ['Read', 'Grep'] }
}
// All run in parallel, results combined
```

## Anti-Patterns

### 1. Over-Orchestration

```typescript
// ❌ Too many agents for simple task
'Use researcher to find info, then analyzer to analyze, then summarizer to summarize'
// For a simple question!

// ✅ Just ask directly for simple tasks
'What is X?' // No agents needed
```

### 2. Circular Dependencies

```typescript
// ❌ Agent A needs B's output, B needs A's output
// Deadlock!

// ✅ Clear linear or parallel dependencies only
```

### 3. Too Much Context Passing

```typescript
// ❌ Passing entire file contents between agents
'Pass all the code from researcher to analyzer'

// ✅ Pass summaries or references
'Pass the list of findings from researcher to analyzer'
```
