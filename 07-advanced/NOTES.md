# Module 07: Notes & Gotchas

## Hook Gotchas

### 1. Hooks Must Return Objects

```typescript
// ❌ WRONG - returns nothing
hooks: [async () => {
  console.log('called');
  // No return!
}]

// ❌ WRONG - returns non-object
hooks: [async () => {
  return 'ok';
}]

// ✅ CORRECT
hooks: [async () => {
  console.log('called');
  return {};  // Always return object
}]
```

### 2. Matcher Syntax

```typescript
// Single tool
matcher: 'Bash'

// All tools
matcher: '*'

// Multiple specific tools
matcher: ['Bash', 'Write', 'Edit']

// ❌ NOT SUPPORTED - no regex
matcher: /Bash|Write/
```

### 3. Permission Decision Format

```typescript
// To BLOCK a tool call:
return {
  hookSpecificOutput: {
    permissionDecision: 'deny',           // Must be 'deny'
    permissionDecisionReason: 'Reason'    // Shown to agent
  }
};

// To ALLOW with modifications:
return {
  updatedInput: {
    ...input.tool_input,
    modified: true
  }
};

// To ALLOW unchanged:
return {};
```

### 4. Hook Execution Order

```typescript
// Hooks execute in order defined:
PreToolUse: [
  { matcher: '*', hooks: [securityHook] },    // First
  { matcher: '*', hooks: [loggingHook] },     // Second
  { matcher: 'Bash', hooks: [bashHook] }      // Third (only for Bash)
]

// If any hook blocks, subsequent hooks don't run
```

## Structured Output Gotchas

### 1. Schema Must Be Valid JSON Schema

```typescript
// ❌ WRONG - TypeScript interface
outputFormat: {
  type: 'json_schema',
  schema: CodeAnalysisResult  // This is a type, not a schema!
}

// ✅ CORRECT - JSON Schema object
outputFormat: {
  type: 'json_schema',
  schema: {
    type: 'object',
    properties: {
      filename: { type: 'string' },
      // ...
    },
    required: ['filename']
  }
}
```

### 2. Structured Output Location

```typescript
// structured_output is on RESULT message, not assistant
for await (const msg of query({ ... })) {
  // ❌ WRONG
  if (msg.type === 'assistant') {
    console.log(msg.structured_output);  // undefined!
  }

  // ✅ CORRECT
  if (msg.type === 'result' && msg.structured_output) {
    console.log(msg.structured_output);
  }
}
```

### 3. Can Be Null

```typescript
// Always handle null case
const result = msg.structured_output;
if (!result) {
  console.error('Failed to get structured output');
  return;
}
// Now safe to use result
```

### 4. Validation Retries

The SDK retries if schema validation fails, but has limits:
```typescript
// May fail after multiple retries
// Handle gracefully:
try {
  const result = await getStructuredOutput();
} catch (error) {
  if (error.message.includes('schema validation')) {
    // Fall back to unstructured output
    return parseManually(rawResponse);
  }
}
```

## Permission Gotchas

### 1. canUseTool Must Return Behavior

```typescript
// ❌ WRONG
canUseTool: async (tool, input) => {
  if (dangerous) return false;  // Wrong type!
  return true;
}

// ✅ CORRECT
canUseTool: async (tool, input) => {
  if (dangerous) {
    return { behavior: 'deny', message: 'Reason' };
  }
  return { behavior: 'allow', updatedInput: input };
}
```

### 2. bypassPermissions Is Dangerous

```typescript
// ⚠️ DANGEROUS - allows EVERYTHING
permissionMode: 'bypassPermissions'

// Only use in:
// - Fully sandboxed environments
// - Containers with no network
// - Trusted automation pipelines
```

### 3. Permission Modes Stack

```typescript
// Mode + canUseTool both apply
options: {
  permissionMode: 'acceptEdits',  // Auto-approve edits
  canUseTool: async (tool, input) => {
    // This STILL runs for all tools
    // Can add additional restrictions
  }
}
```

## System Prompt Gotchas

### 1. Preset vs Custom

```typescript
// Preset includes ALL Claude Code functionality
systemPrompt: {
  type: 'preset',
  preset: 'claude_code',
  append: 'Additional instructions'
}

// Custom REPLACES everything
systemPrompt: 'You are a Python expert'
// Lost: file operations context, tool usage patterns, etc.
```

### 2. CLAUDE.md Loading

```typescript
// Must specify settingSources AND cwd
options: {
  settingSources: ['project'],
  cwd: '/path/to/project'  // Must contain CLAUDE.md
}

// Without cwd, won't find CLAUDE.md
```

### 3. Prompt Length

```typescript
// System prompts count toward context
// Long prompts = less room for conversation

// ❌ Too long
systemPrompt: `[10,000 words of instructions...]`

// ✅ Keep focused
systemPrompt: `You are X. Focus on Y. Format as Z.`
```

## Sandbox Gotchas

### 1. Sandbox Doesn't Catch Everything

```typescript
sandbox: {
  enabled: true,
  // These are ADDITIONS to sandbox, not replacements
  excludedCommands: ['dangerous']
}

// Sandbox provides:
// - Limited filesystem access
// - Network restrictions
// - Process isolation

// But doesn't prevent:
// - Reading allowed files
// - CPU/memory exhaustion
// - Malicious output parsing
```

### 2. Docker Socket Access

```typescript
// Allowing Docker socket is DANGEROUS
network: {
  allowUnixSockets: ['/var/run/docker.sock']
}
// Agent can now control Docker = essentially root access
```

### 3. excludedCommands Is Partial

```typescript
excludedCommands: ['rm']

// Blocks: rm, rm -rf, /bin/rm
// Doesn't block: unlink, find -delete, mv to /dev/null
```

## Performance Considerations

### Hook Latency

```typescript
// Hooks add latency to every tool call
// Keep hooks FAST:

// ❌ SLOW
hooks: [async () => {
  await fetch('https://slow-api.com/audit');  // Network call!
  return {};
}]

// ✅ FAST
const buffer: Event[] = [];
hooks: [async (input) => {
  buffer.push({ tool: input.tool_name, time: Date.now() });
  return {};
}]
// Flush buffer asynchronously
```

### Structured Output Cost

```typescript
// Structured output may use more tokens
// Agent must format response carefully

// Simple text: ~100 tokens
// Structured JSON: ~150-200 tokens

// Use structured output when you need:
// - Type safety
// - Validation
// - Integration with other systems
```

## Common Patterns

### Audit + Security + Logging Combined

```typescript
const productionHooks: QueryOptions['hooks'] = {
  PreToolUse: [
    { matcher: '*', hooks: [auditLog.start] },      // Always first
    { matcher: '*', hooks: [security.check] },       // Block before logging
    { matcher: 'Bash', hooks: [bash.sanitize] }     // Tool-specific
  ],
  PostToolUse: [
    { matcher: '*', hooks: [auditLog.success] }
  ],
  PostToolUseFailure: [
    { matcher: '*', hooks: [auditLog.failure, alerts.send] }
  ]
};
```

### Dynamic Schema Based on Input

```typescript
async function analyzeWith Schema(type: 'brief' | 'detailed') {
  const schema = type === 'brief'
    ? briefSchema
    : detailedSchema;

  return query({
    prompt: '...',
    options: {
      outputFormat: { type: 'json_schema', schema }
    }
  });
}
```

### Conditional Permissions

```typescript
canUseTool: async (tool, input) => {
  // Time-based restrictions
  const hour = new Date().getHours();
  if (tool === 'Write' && (hour < 9 || hour > 17)) {
    return { behavior: 'deny', message: 'No writes outside business hours' };
  }

  // User-based restrictions
  if (tool === 'Bash' && !currentUser.canRunCommands) {
    return { behavior: 'deny', message: 'User lacks permission' };
  }

  return { behavior: 'allow', updatedInput: input };
}
```
