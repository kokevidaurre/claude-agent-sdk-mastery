# Module 05: Notes & Gotchas

## The 10/10 → 60% Problem

From Anthropic's production experience:

> "One agent had 10/10 success rate in testing but dropped to 60% in production"

### Why This Happens

| Test Environment | Production Environment |
|-----------------|----------------------|
| Clean, curated files | Messy, inconsistent files |
| Known edge cases | Unexpected edge cases |
| Stable network | Network failures |
| Unlimited time | Timeouts |
| Small files | Large files |

### How to Address

1. **Test with real data** - Use actual production files
2. **Inject failures** - Test error paths
3. **Fuzz inputs** - Random malformed data
4. **Monitor in production** - Track actual success rates

## Progress File Best Practices

### DO:
```markdown
# Task: Add user authentication
# Status: IN_PROGRESS
# Last Updated: 2024-01-15T10:30:00Z

## Completed
- [x] Create user model (commit: abc123)
- [x] Add password hashing (commit: def456)

## In Progress
- [ ] JWT token generation (40% - middleware done)

## Key Decisions
- Using RS256 for JWT (more secure than HS256)
- Refresh tokens stored in Redis (not cookies)
```

### DON'T:
```markdown
# Working on auth stuff
- did some things
- need to do more things
```

## Checkpoint Granularity

### Too Coarse:
```typescript
// Only checkpoint at end of huge task
checkpoint.save('task', 100, { everything: done });
// If fails at 99%, lose all progress
```

### Too Fine:
```typescript
// Checkpoint every tiny operation
for (const line of file) {
  checkpoint.save('task', lineNum, { line });
  // Massive overhead
}
```

### Just Right:
```typescript
// Checkpoint at meaningful boundaries
for (const file of files) {
  await processFile(file);
  checkpoint.save('task', fileIndex, { processed: files.slice(0, fileIndex + 1) });
}
```

## Git as Checkpoint System

```bash
# After each meaningful change
git add -A
git commit -m "checkpoint: completed step X"

# On resume, can see history
git log --oneline -20

# Can restore to any checkpoint
git checkout abc123
```

### Commit Message Convention

```
checkpoint: [step description]
feat: [completed feature]
fix: [bug fixed]
refactor: [what was improved]
wip: [work in progress - not stable]
```

## Retry Strategy Selection

| Error Type | Strategy |
|------------|----------|
| Network timeout | Retry with backoff |
| Rate limit | Retry with longer delay |
| Auth failure | Don't retry (fix creds) |
| Invalid input | Don't retry (fix input) |
| Budget exceeded | Degrade or stop |
| Context overflow | Compact and retry |

## Circuit Breaker Thresholds

```typescript
// Conservative (for critical services)
new CircuitBreaker({
  failureThreshold: 3,   // Open after 3 failures
  resetTimeout: 60000    // Try again after 60s
});

// Aggressive (for non-critical services)
new CircuitBreaker({
  failureThreshold: 10,  // Open after 10 failures
  resetTimeout: 10000    // Try again after 10s
});
```

## Graceful Degradation Ladder

```
1. FULL ANALYSIS (All files, Opus, 20 turns)
       ↓ budget exceeded
2. TARGETED ANALYSIS (Key files only, Sonnet, 10 turns)
       ↓ still too expensive
3. QUICK SCAN (3 files, Haiku, 5 turns)
       ↓ still failing
4. CACHED RESULTS (Return previous analysis)
       ↓ no cache
5. MINIMAL RESPONSE (Return "analysis unavailable")
```

## TDD Anti-Patterns

### 1. Test After Code
```typescript
// ❌ Wrong order
await implementer.run();
await testWriter.run();  // Tests fit the implementation, not requirements
```

### 2. Implementer Modifies Tests
```typescript
// ❌ Defeats the purpose
implementer: {
  tools: ['Read', 'Write', 'Edit']  // Can edit test files!
}

// ✅ Correct
implementer: {
  tools: ['Read', 'Edit'],  // Can only edit implementation
  prompt: 'NEVER modify files ending in .test.ts'
}
```

### 3. Skipping Red Phase
```typescript
// ❌ Tests pass immediately (they test nothing)
await testWriter.run();
// No verification that tests actually fail first
await implementer.run();

// ✅ Correct
await testWriter.run();
await testRunner.verify('fails');  // Confirm RED
await implementer.run();
await testRunner.verify('passes'); // Confirm GREEN
```

## Cost Tracking in Production

```typescript
interface CostReport {
  taskId: string;
  totalCost: number;
  breakdown: {
    model: string;
    tokens: number;
    cost: number;
  }[];
  budgetUsed: number;  // percentage
  budgetRemaining: number;
}

// Track every query
function trackCost(result: SDKMessage) {
  if (result.type === 'result') {
    costDb.insert({
      timestamp: new Date(),
      taskId: currentTask,
      cost: result.total_cost_usd,
      model: result.modelUsage
    });
  }
}
```

## Long-Running Task Patterns

### Pattern: Heartbeat
```typescript
// Report alive status periodically
setInterval(() => {
  updateStatus({
    taskId,
    status: 'running',
    lastHeartbeat: new Date()
  });
}, 30000);
```

### Pattern: Timeout with Cleanup
```typescript
const timeout = setTimeout(() => {
  console.log('Task timeout - saving state');
  checkpoint.save(taskId, currentStep, state);
  process.exit(1);
}, 600000); // 10 minute timeout

try {
  await runTask();
} finally {
  clearTimeout(timeout);
}
```

### Pattern: Distributed Lock
```typescript
// Prevent multiple workers on same task
const lock = await acquireLock(taskId);
if (!lock) {
  console.log('Task already being processed');
  return;
}

try {
  await runTask();
} finally {
  await releaseLock(taskId);
}
```

## Monitoring Checklist

Production agents should track:

- [ ] Success rate by task type
- [ ] Average cost per task
- [ ] P50/P95/P99 latency
- [ ] Token usage patterns
- [ ] Retry frequency
- [ ] Circuit breaker trips
- [ ] Budget utilization
- [ ] Error categories
