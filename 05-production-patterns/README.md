# Module 05: Production Patterns

> Battle-tested architectures from real deployments

## Learning Objectives

By the end of this module, you'll understand:
- The Initializer + Worker pattern for long tasks
- TDD with agents (test-first development)
- Progress tracking for session continuity
- Error recovery and retry strategies
- Real production learnings from Anthropic's team

## The Production Reality

**Key finding from Anthropic**: 10/10 test performance → 60% production performance

Why? Real-world data is messier:
- Unexpected file formats
- Missing dependencies
- Edge cases not in tests
- Network failures
- Resource constraints

This module teaches patterns that handle reality.

## Pattern 1: Initializer + Worker

For tasks that span multiple sessions:

```
┌────────────────────────────────────────────────────────┐
│                   INITIALIZER AGENT                     │
│  (Runs once at start)                                   │
├────────────────────────────────────────────────────────┤
│  1. Creates init.sh (environment setup)                 │
│  2. Creates claude-progress.txt (task tracking)         │
│  3. Creates implementation plan                         │
│  4. Makes initial git commit                            │
└──────────────────────────┬─────────────────────────────┘
                           │
                           ▼
┌────────────────────────────────────────────────────────┐
│                    WORKER AGENT                         │
│  (Runs each session)                                    │
├────────────────────────────────────────────────────────┤
│  1. Reads claude-progress.txt                           │
│  2. Continues from last checkpoint                      │
│  3. Updates progress after each step                    │
│  4. Commits changes frequently                          │
└────────────────────────────────────────────────────────┘
```

### Progress File Format

```markdown
# Task: [Description]
# Status: IN_PROGRESS | COMPLETED | BLOCKED
# Last Updated: [ISO timestamp]

## Completed
- [x] Step 1: Description (commit: abc123)
- [x] Step 2: Description (commit: def456)

## In Progress
- [ ] Step 3: Description (50% - working on X)

## Pending
- [ ] Step 4: Description
- [ ] Step 5: Description

## Key Decisions
- Decision 1: Rationale
- Decision 2: Rationale

## Blockers
- None | Description of blocker
```

## Pattern 2: TDD Agents

Test-driven development with separate agents:

```
┌─────────────┐     ┌─────────────┐     ┌─────────────┐
│ TEST WRITER │────►│   RUNNER    │────►│IMPLEMENTER  │
│             │     │             │     │             │
│ Write tests │     │ Run tests   │     │ Make tests  │
│    first    │     │ (expect     │     │   pass      │
│             │     │   fail)     │     │             │
└─────────────┘     └──────┬──────┘     └──────┬──────┘
                          │                    │
                          └────────┬───────────┘
                                   │
                                   ▼
                          ┌─────────────┐
                          │  REVIEWER   │
                          │             │
                          │ Verify code │
                          │  quality    │
                          └─────────────┘
```

**Critical rule**: Implementer can NEVER modify tests. Only make them pass.

## Pattern 3: Checkpoint-Based Recovery

For resilient long-running tasks:

```typescript
interface Checkpoint {
  step: number;
  state: any;
  timestamp: string;
  canResume: boolean;
}

// After each significant step
await saveCheckpoint({
  step: currentStep,
  state: { /* relevant state */ },
  timestamp: new Date().toISOString(),
  canResume: true
});

// On restart
const checkpoint = await loadLatestCheckpoint();
if (checkpoint?.canResume) {
  startFromStep(checkpoint.step, checkpoint.state);
}
```

## Pattern 4: Retry with Exponential Backoff

```typescript
async function withRetry<T>(
  fn: () => Promise<T>,
  maxRetries = 3,
  baseDelay = 1000
): Promise<T> {
  for (let attempt = 0; attempt < maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error) {
      if (attempt === maxRetries - 1) throw error;

      const delay = baseDelay * Math.pow(2, attempt);
      console.log(`Retry ${attempt + 1}/${maxRetries} in ${delay}ms`);
      await sleep(delay);
    }
  }
  throw new Error('Unreachable');
}
```

## Pattern 5: Graceful Degradation

When agents can't complete a task:

```typescript
try {
  // Try full analysis
  result = await fullAnalysis();
} catch (error) {
  if (isBudgetExceeded(error)) {
    // Fall back to quick analysis
    result = await quickAnalysis();
  } else if (isContextOverflow(error)) {
    // Fall back to targeted analysis
    result = await targetedAnalysis(mostImportantFiles);
  } else {
    // Return partial results
    result = await partialResults();
  }
}
```

## Real-World Learnings

From Anthropic's production deployments:

### 1. Plan Before You Build

> "Create detailed technical plan upfront - saves thousands of tokens"

```typescript
// FIRST: Get a plan
const plan = await query({
  prompt: "Create implementation plan for: [task]",
  options: { maxTurns: 5 }
});

// THEN: Execute plan step by step
for (const step of plan.steps) {
  await query({
    prompt: `Execute: ${step}`,
    options: { continue: true }
  });
}
```

### 2. Single Responsibility

> "Give each subagent one job, let orchestrator coordinate"

```typescript
// ❌ One agent doing everything
'Analyze code, find bugs, fix them, write tests, update docs'

// ✅ Specialized agents
agents: {
  'analyzer': { /* only analyzes */ },
  'fixer': { /* only fixes */ },
  'tester': { /* only tests */ },
  'documenter': { /* only docs */ }
}
```

### 3. Commit Frequently

> "Git commits are your checkpoints"

```typescript
// After each meaningful change
await bash('git add -A && git commit -m "Step X complete"');

// On new session, can see history
await bash('git log --oneline -20');
```

### 4. Test with Real Data

> "10/10 in testing, 60% in production"

- Test with messy, real-world files
- Include edge cases from actual projects
- Simulate network failures
- Test with large files

## Exercises

1. **Initializer Script** - Build a task initializer
2. **Progress Tracker** - Implement checkpoint system
3. **TDD Pipeline** - Create test-first workflow
4. **Retry Wrapper** - Build resilient execution wrapper

## Common Gotchas

1. **No progress file** - Agent forgets between sessions
2. **Huge context plans** - Plan should be in file, not context
3. **Skipping commits** - Lose ability to recover
4. **Testing with clean data** - Production will surprise you

## Next Steps

Once comfortable with patterns, move to [Module 06: Deployment](../06-deployment/) for taking agents to production.
