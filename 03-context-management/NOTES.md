# Module 03: Notes & Gotchas

## Context Window Limits

| Model | Standard | Extended (Beta) |
|-------|----------|-----------------|
| Haiku 3.5 | 200K | - |
| Sonnet 4 | 200K | 1M |
| Opus 4 | 200K | 1M |

**Rule of thumb**: 1 token ≈ 4 characters of English text

## Token Cost by Content Type

| Content | Tokens/Unit |
|---------|-------------|
| Plain text | 1 token / 4 chars |
| Code | 1 token / 3-4 chars |
| JSON | 1 token / 3 chars (more structure) |
| Minified code | 1 token / 2-3 chars (dense) |

## Compaction Behavior

### What Gets Summarized
- Detailed tool outputs → Summary of results
- Long code snippets → Key findings
- Verbose explanations → Core points

### What Gets Preserved
- Recent messages (last 2-3 turns)
- Key decisions and conclusions
- Error messages and important warnings
- Current task context

### Compaction Triggers
```
Context usage > 80% of window
OR
Explicit compaction request
OR
Long conversation (20+ turns typically)
```

## Session ID Lifecycle

```
┌──────────────────────────────────────────┐
│              SESSION LIFECYCLE            │
├──────────────────────────────────────────┤
│                                          │
│  query() called                          │
│      ↓                                   │
│  Session ID generated (or resumed)       │
│      ↓                                   │
│  Stored in .claude/transcripts/          │
│      ↓                                   │
│  Available for resume/fork               │
│      ↓                                   │
│  Eventually cleaned up (TTL varies)      │
│                                          │
└──────────────────────────────────────────┘
```

## Resume vs Fork vs Continue

| Feature | Resume | Fork | Continue |
|---------|--------|------|----------|
| Needs session ID | Yes | Yes | No |
| Modifies original | Yes | No | Yes |
| Creates new branch | No | Yes | No |
| Use case | Continue task | Explore alternative | Quick follow-up |

## Cost Estimation Formula

```typescript
// Rough cost estimation
function estimateCost(inputTokens: number, outputTokens: number, model: string): number {
  const rates: Record<string, [number, number]> = {
    'haiku': [0.25 / 1_000_000, 1.25 / 1_000_000],     // $0.25/$1.25 per M
    'sonnet': [3 / 1_000_000, 15 / 1_000_000],         // $3/$15 per M
    'opus': [15 / 1_000_000, 75 / 1_000_000]           // $15/$75 per M
  };

  const [inputRate, outputRate] = rates[model] || rates['sonnet'];
  return inputTokens * inputRate + outputTokens * outputRate;
}
```

## Memory Persistence Locations

```
.claude/
├── transcripts/          # Session history (auto-managed)
│   ├── session-abc123.json
│   └── session-def456.json
├── settings.json         # SDK settings
└── memory/               # Persistent memory (if enabled)

Project/
├── CLAUDE.md             # Project instructions (manual)
├── claude-progress.txt   # Task progress (your pattern)
└── .git/                 # Commits as checkpoints
```

## Common Pitfalls

### 1. Reading Large Files

```typescript
// ❌ BAD: Reads entire file into context
"Read the entire codebase and analyze it"

// ✅ GOOD: Targeted reading
"Read only the function named 'handleAuth' in src/auth.ts"
```

### 2. Accumulating Tool Results

```typescript
// Each tool call adds to context:
Turn 1: Read file1.ts      (+500 tokens)
Turn 2: Read file2.ts      (+500 tokens)
Turn 3: Read file3.ts      (+500 tokens)
Turn 4: Grep for pattern   (+200 tokens)
Turn 5: Read file4.ts      (+500 tokens)
// By turn 5: ~2,200 tokens just from tool results!

// Better: Batch operations
"Read these 3 specific functions and compare them"
```

### 3. Not Clearing Between Tasks

```typescript
// Context from Task A carries into Task B (unnecessary)
await query({ prompt: "Refactor auth module" });
await query({ prompt: "Write tests for payment module", options: { continue: true } });
// ^ Task B has Task A context it doesn't need!

// Better: Fresh context for unrelated tasks
await query({ prompt: "Refactor auth module" });
await query({ prompt: "Write tests for payment module" }); // No continue
```

### 4. Ignoring Compaction Events

```typescript
// WRONG: No compaction handling
for await (const msg of query({ ... })) {
  // Process messages
}

// BETTER: Detect and handle compaction
for await (const msg of query({ ... })) {
  if (msg.type === 'system' && msg.subtype === 'compact') {
    console.log('⚠️ Context was compacted - some details may be summarized');
    // Consider re-stating important context
  }
}
```

## Progress File Pattern

For tasks spanning multiple sessions:

```typescript
// claude-progress.txt format
`
## Task: Refactor authentication system
## Status: IN_PROGRESS
## Last Updated: 2024-01-15T10:30:00Z

### Completed
- [x] Extracted auth middleware (src/middleware/auth.ts)
- [x] Created JWT service (src/services/jwt.ts)
- [x] Updated user model

### In Progress
- [ ] Migrate session handling (50% done)

### Pending
- [ ] Write integration tests
- [ ] Update API documentation

### Key Decisions
- Using RS256 for JWT signing
- Refresh tokens stored in Redis
- Session TTL: 7 days

### Blockers
- None currently
`
```

## Subagent Context Isolation

```
┌──────────────────────────────────────────────────┐
│               MAIN AGENT CONTEXT                 │
│                                                  │
│   System prompt + conversation + your context    │
│                                                  │
│   ┌────────────────┐  ┌────────────────┐        │
│   │  SUBAGENT A    │  │  SUBAGENT B    │        │
│   │  (isolated)    │  │  (isolated)    │        │
│   │                │  │                │        │
│   │  Own context   │  │  Own context   │        │
│   │  Own tools     │  │  Own tools     │        │
│   └───────┬────────┘  └───────┬────────┘        │
│           │                   │                  │
│           └──── Results ──────┘                  │
│                   │                              │
│                   ▼                              │
│           Main agent receives                    │
│           summarized results                     │
│           (not full subagent context)            │
└──────────────────────────────────────────────────┘
```

Use subagents for:
- Heavy research (many file reads)
- Web searches (lots of content)
- Exploratory tasks (trial and error)

Main context stays clean!
