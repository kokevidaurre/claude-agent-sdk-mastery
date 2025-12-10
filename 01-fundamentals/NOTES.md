# Module 01: Notes & Gotchas

## Common Mistakes

### 1. Forgetting `for await`

```typescript
// ❌ WRONG - query() returns an async iterator
const result = query({ prompt: "Hello" });  // This is NOT a promise!

// ✅ CORRECT
for await (const msg of query({ prompt: "Hello" })) {
  // handle messages
}
```

### 2. Not Handling the Result Message

```typescript
// ❌ WRONG - losing critical information
for await (const msg of query({ prompt: "..." })) {
  if (msg.type === 'assistant') {
    console.log(msg.content);
  }
  // What about metrics? Errors? Final status?
}

// ✅ CORRECT - always capture result
let result = null;
for await (const msg of query({ prompt: "..." })) {
  if (msg.type === 'result') {
    result = msg;
  }
}
console.log(`Cost: $${result.total_cost_usd}`);
```

### 3. Ignoring Error Subtypes

```typescript
// The result message tells you WHY it finished
if (result.subtype === 'success') {
  // Task completed normally
} else if (result.subtype === 'error_max_turns') {
  // Hit turn limit - task may be incomplete!
} else if (result.subtype === 'error_max_budget_usd') {
  // Hit cost limit - task incomplete
}
```

### 4. Not Setting Resource Limits

```typescript
// ❌ DANGEROUS in production
query({ prompt: "Refactor all files" })
// Could run indefinitely, cost $$$

// ✅ SAFE
query({
  prompt: "Refactor all files",
  options: {
    maxTurns: 20,
    maxBudgetUsd: 5.00
  }
})
```

## Performance Tips

### 1. Use Haiku for Simple Tasks

```typescript
// Haiku is 10-20x cheaper than Sonnet
// Use it for:
// - Simple Q&A
// - Data extraction
// - Format conversion
// - Validation tasks

query({
  prompt: "Extract the email from this text: ...",
  options: { model: 'haiku' }
})
```

### 2. Batch When Possible

```typescript
// ❌ Expensive - 10 separate queries
for (const file of files) {
  await query({ prompt: `Analyze ${file}` });
}

// ✅ Cheaper - single query
await query({
  prompt: `Analyze these files: ${files.join(', ')}`
});
```

### 3. Be Specific to Reduce Turns

```typescript
// ❌ Vague - may take many turns
"Look at the code and tell me about it"

// ✅ Specific - likely single turn
"List the exported functions in src/utils.ts with one-line descriptions"
```

## Edge Cases

### Empty Response

Sometimes the agent has nothing to say:
```typescript
for await (const msg of query({ prompt: "..." })) {
  if (msg.type === 'assistant' && msg.content === '') {
    // This can happen! Handle gracefully
  }
}
```

### Partial Messages

During streaming, you get fragments:
```typescript
let buffer = '';
for await (const msg of query({ prompt: "..." })) {
  if (msg.type === 'partial_assistant') {
    buffer += msg.delta?.content || '';
  }
}
```

### Connection Drops

Network issues happen:
```typescript
try {
  for await (const msg of query({ prompt: "..." })) {
    // ...
  }
} catch (error) {
  if (error.code === 'ECONNRESET') {
    // Retry logic here
  }
}
```

## Token Accounting

Understanding where tokens go:

| Component | Approx. Tokens |
|-----------|---------------|
| System prompt | 1000-2000 |
| Your prompt | varies |
| Tool definitions | ~100 per tool |
| Bash tool overhead | +245 per call |
| Read tool overhead | +50 per call |
| Context from files | ~1 token per 4 chars |

## Debugging Tips

### 1. Log All Messages

```typescript
for await (const msg of query({ prompt: "..." })) {
  console.log(JSON.stringify(msg, null, 2));
}
```

### 2. Track Turn Count

```typescript
let turnCount = 0;
for await (const msg of query({ prompt: "..." })) {
  if (msg.type === 'assistant') turnCount++;
  console.log(`Turn ${turnCount}`);
}
```

### 3. Monitor Token Usage

```typescript
if (msg.type === 'result') {
  const { input_tokens, output_tokens } = msg.usage;
  console.log(`Efficiency: ${output_tokens / input_tokens} out/in ratio`);
}
```
