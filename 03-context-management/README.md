# Module 03: Context Management

> Master token optimization and session continuity

## Learning Objectives

By the end of this module, you'll understand:
- How context windows work and their limits
- Automatic compaction and when it triggers
- Session management (resume, fork, continue)
- Token optimization strategies
- Memory persistence patterns

## Concepts

### The Context Window

Everything the agent "knows" during a conversation lives in the context window:

```
┌─────────────────────────────────────────────────┐
│                  CONTEXT WINDOW                  │
├─────────────────────────────────────────────────┤
│  System Prompt          ~1,500 tokens           │
│  Tool Definitions       ~100 tokens/tool        │
│  Conversation History   varies                  │
│  File Contents Read     ~1 token/4 chars        │
│  Tool Results           varies                  │
│  Current Turn           varies                  │
├─────────────────────────────────────────────────┤
│  TOTAL LIMIT: 200K (Sonnet) / 1M (beta)         │
└─────────────────────────────────────────────────┘
```

### Why Context Matters

| Context Usage | Impact |
|---------------|--------|
| More context | Higher cost, slower responses |
| Less context | Agent "forgets" important info |
| Near limit | Risk of truncation or errors |

### Automatic Compaction

The SDK monitors context size and compacts when needed:

```
Turn 1: 10K tokens
Turn 2: 25K tokens
Turn 3: 45K tokens
...
Turn 10: 180K tokens (approaching 200K limit)

[COMPACTION TRIGGERED]
- Old messages summarized
- Semantic meaning preserved
- Context reduced to ~50K tokens

Turn 11: 60K tokens (fresh room)
```

**When compaction triggers:**
- ~80% of context window used
- Long conversations
- Many tool results accumulated

### Session Management

Three ways to handle session state:

#### 1. Resume (Continue Exact Session)

```typescript
// Save the session ID
let sessionId;
for await (const msg of query({ prompt: "Start task" })) {
  if (msg.type === 'system' && msg.session_id) {
    sessionId = msg.session_id;  // Save this!
  }
}

// Later: resume exactly where you left off
for await (const msg of query({
  prompt: "Continue the task",
  options: { resume: sessionId }
})) {
  // Full context restored
}
```

#### 2. Fork (Branch from Session)

```typescript
// Create a new branch from existing session
for await (const msg of query({
  prompt: "Try a different approach",
  options: {
    resume: sessionId,
    forkSession: true  // Creates new branch
  }
})) {
  // Has all context but changes won't affect original
}
```

#### 3. Continue (Most Recent)

```typescript
// Just continue the last session
for await (const msg of query({
  prompt: "Keep going",
  options: { continue: true }
})) {
  // Picks up most recent session automatically
}
```

### Token Optimization Strategies

#### 1. Limit Thinking Tokens

```typescript
options: {
  maxThinkingTokens: 5000  // Cap extended thinking
}
```

#### 2. Use Efficient Tools

```typescript
// ❌ Expensive: Bash + full output
"cat entire_file.ts"  // Returns everything

// ✅ Cheaper: Read with limits
Read: { file: "file.ts", limit: 100 }  // First 100 lines
```

#### 3. Specific Prompts

```typescript
// ❌ Vague: Agent explores everything
"Tell me about this codebase"

// ✅ Specific: Targeted response
"List the exported functions in src/api/auth.ts"
```

#### 4. Clear Context When Done

```typescript
// Between unrelated tasks, start fresh
// Don't carry context you don't need
```

### Memory Persistence

Beyond session context, data persists in:

1. **Session Transcripts** - `.claude/transcripts/`
2. **CLAUDE.md** - Project-level instructions
3. **Todo Lists** - Via TodoWrite tool
4. **Files** - Agent-created files

## Key Patterns

### Pattern 1: Long-Running Task with Checkpoints

```typescript
// Write progress to file for session bridging
await query({
  prompt: `
    Task: Refactor the entire codebase
    Progress file: claude-progress.txt

    Steps:
    1. Read progress file if exists
    2. Continue from last checkpoint
    3. After each file: update progress
    4. Commit after each major change
  `
});
```

### Pattern 2: Context-Aware Continuation

```typescript
// Store important context externally
const context = {
  goal: "Implement auth system",
  completed: ["database schema", "models"],
  current: "API endpoints",
  decisions: ["using JWT", "refresh tokens enabled"]
};

await query({
  prompt: `Continue work. Context: ${JSON.stringify(context)}`
});
```

### Pattern 3: Subagent for Isolation

```typescript
// Heavy research in subagent = doesn't pollute main context
query({
  prompt: "Research best auth libraries",
  options: {
    agents: {
      'researcher': {
        description: 'Research specialist',
        tools: ['WebSearch', 'WebFetch']
        // Runs in isolated context
      }
    }
  }
});
```

## Exercises

1. **Context Monitor** - Build a wrapper that logs context usage
2. **Session Manager** - Implement save/resume for multi-session tasks
3. **Compaction Observer** - Log when compaction occurs

## Common Gotchas

1. **Large file reads** - A 10K line file = ~2,500+ tokens
2. **Tool results accumulate** - Each result stays in context
3. **Compaction loses details** - Important specifics may be summarized
4. **Session IDs are ephemeral** - Store them if you need them

## Next Steps

Once comfortable with context, move to [Module 04: Subagents](../04-subagents/) for multi-agent orchestration.
