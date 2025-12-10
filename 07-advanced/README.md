# Module 07: Advanced Features

> Hooks, permissions, structured outputs, and advanced configurations

## Learning Objectives

By the end of this module, you'll understand:
- Hook system for intercepting tool calls
- Fine-grained permission controls
- Structured outputs with JSON schemas
- System prompt customization
- Advanced sandbox configuration

## Hooks System

Hooks intercept agent actions at key points:

```
┌────────────────────────────────────────────────────┐
│                   HOOK LIFECYCLE                    │
├────────────────────────────────────────────────────┤
│                                                     │
│  Agent decides to use tool                          │
│         │                                           │
│         ▼                                           │
│  ┌─────────────────┐                               │
│  │  PreToolUse     │ ◄── Validate, modify, block   │
│  └────────┬────────┘                               │
│           │ Allow                                   │
│           ▼                                         │
│  ┌─────────────────┐                               │
│  │  Tool Executes  │                               │
│  └────────┬────────┘                               │
│           │                                         │
│     Success│Failure                                 │
│      ┌─────┴─────┐                                 │
│      ▼           ▼                                 │
│  ┌────────┐  ┌───────────────┐                     │
│  │PostTool│  │PostToolFailure│                     │
│  │  Use   │  │               │                     │
│  └────────┘  └───────────────┘                     │
│                                                     │
└────────────────────────────────────────────────────┘
```

### Hook Types

| Hook | When | Use Case |
|------|------|----------|
| `PreToolUse` | Before tool runs | Validate, modify, block |
| `PostToolUse` | After success | Log, transform result |
| `PostToolUseFailure` | After failure | Handle errors |
| `SessionStart` | Session begins | Initialize state |
| `SessionEnd` | Session ends | Cleanup, report |
| `Notification` | Agent wants to notify | Custom notifications |

### Hook Configuration

```typescript
options: {
  hooks: {
    PreToolUse: [
      {
        matcher: 'Bash',  // Or '*' for all, or ['Bash', 'Write']
        hooks: [
          async (input, toolUseId, context) => {
            // Validate
            if (isDangerous(input.tool_input.command)) {
              return {
                hookSpecificOutput: {
                  permissionDecision: 'deny',
                  permissionDecisionReason: 'Dangerous command'
                }
              };
            }

            // Modify
            return {
              updatedInput: {
                ...input.tool_input,
                timeout: 30000
              }
            };

            // Allow unchanged
            return {};
          }
        ]
      }
    ],

    PostToolUse: [
      {
        matcher: '*',
        hooks: [
          async (input) => {
            console.log(`Tool ${input.tool_name} completed`);
            return {};
          }
        ]
      }
    ]
  }
}
```

## Permissions System

### Permission Modes

```typescript
options: {
  // Default: Ask for confirmation
  permissionMode: 'default',

  // Auto-approve file edits
  permissionMode: 'acceptEdits',

  // Allow everything (DANGEROUS!)
  permissionMode: 'bypassPermissions'
}
```

### Custom Permission Handler

```typescript
options: {
  canUseTool: async (toolName, input) => {
    // Log all tool usage
    console.log(`Tool: ${toolName}`, input);

    // Block specific operations
    if (toolName === 'Bash' && input.command?.includes('rm')) {
      return {
        behavior: 'deny',
        message: 'Delete operations not allowed'
      };
    }

    // Require confirmation for writes
    if (toolName === 'Write') {
      const approved = await askUserForApproval(input.file_path);
      if (!approved) {
        return { behavior: 'deny', message: 'User declined' };
      }
    }

    // Allow with modifications
    if (toolName === 'Bash') {
      return {
        behavior: 'allow',
        updatedInput: {
          ...input,
          timeout: 30000  // Add timeout
        }
      };
    }

    // Allow as-is
    return { behavior: 'allow', updatedInput: input };
  }
}
```

## Structured Outputs

Get type-safe, validated JSON from agents:

### JSON Schema Output

```typescript
for await (const msg of query({
  prompt: 'Analyze this company: Anthropic',
  options: {
    outputFormat: {
      type: 'json_schema',
      schema: {
        type: 'object',
        properties: {
          company_name: { type: 'string' },
          founded_year: { type: 'number' },
          headquarters: { type: 'string' },
          products: {
            type: 'array',
            items: { type: 'string' }
          },
          key_people: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                name: { type: 'string' },
                role: { type: 'string' }
              },
              required: ['name', 'role']
            }
          }
        },
        required: ['company_name', 'products']
      }
    }
  }
})) {
  if (msg.type === 'result' && msg.structured_output) {
    // TypeScript knows this is the schema type
    const data = msg.structured_output;
    console.log(data.company_name);  // Type-safe!
  }
}
```

### Use Cases for Structured Output

| Use Case | Schema |
|----------|--------|
| Data extraction | Fields to extract |
| Classification | Enum of categories |
| Code analysis | List of findings |
| API responses | Response format |

## System Prompt Customization

### Using Presets

```typescript
options: {
  systemPrompt: {
    type: 'preset',
    preset: 'claude_code',  // Built-in Claude Code prompt
    append: `

Additional instructions:
- Always use TypeScript strict mode
- Prefer functional programming patterns
- Add comprehensive error handling
`
  }
}
```

### Custom System Prompt

```typescript
options: {
  systemPrompt: `You are a specialized Python code reviewer.

Focus areas:
- PEP 8 compliance
- Type hints
- Docstrings
- Error handling

Output format: Markdown with code snippets.`
}
```

### CLAUDE.md (Project-Level)

```typescript
// Load project CLAUDE.md automatically
options: {
  settingSources: ['project'],  // Loads ./CLAUDE.md
  cwd: '/path/to/project'
}
```

## Advanced Sandbox Configuration

```typescript
options: {
  sandbox: {
    // Enable sandboxing
    enabled: true,

    // Auto-approve Bash if sandboxed
    autoAllowBashIfSandboxed: true,

    // Block specific commands
    excludedCommands: [
      'rm',
      'mv',
      'curl',
      'wget',
      'ssh',
      'scp'
    ],

    // Allow some commands even without sandbox
    allowUnsandboxedCommands: false,

    // Network restrictions
    network: {
      // Allow binding to localhost
      allowLocalBinding: false,

      // Allow specific Unix sockets
      allowUnixSockets: [
        '/var/run/docker.sock'  // For Docker operations
      ]
    }
  }
}
```

## Advanced Examples

### Audit Logger Hook

```typescript
const auditLogger = {
  PreToolUse: [{
    matcher: '*',
    hooks: [async (input, toolUseId) => {
      await db.insert('audit_log', {
        id: toolUseId,
        tool: input.tool_name,
        input: JSON.stringify(input.tool_input),
        timestamp: new Date(),
        status: 'started'
      });
      return {};
    }]
  }],

  PostToolUse: [{
    matcher: '*',
    hooks: [async (input) => {
      await db.update('audit_log', {
        tool: input.tool_name,
        status: 'completed',
        output: input.tool_result?.slice(0, 1000)
      });
      return {};
    }]
  }],

  PostToolUseFailure: [{
    matcher: '*',
    hooks: [async (input) => {
      await db.update('audit_log', {
        tool: input.tool_name,
        status: 'failed',
        error: input.error
      });
      return {};
    }]
  }]
};
```

### Rate Limiter Hook

```typescript
const rateLimits: Map<string, number[]> = new Map();

const rateLimiterHook = {
  PreToolUse: [{
    matcher: ['WebSearch', 'WebFetch'],
    hooks: [async (input) => {
      const tool = input.tool_name;
      const now = Date.now();
      const window = 60000; // 1 minute
      const limit = 10;     // 10 calls per minute

      // Get call history
      const calls = rateLimits.get(tool) || [];

      // Remove old calls
      const recentCalls = calls.filter(t => now - t < window);

      // Check limit
      if (recentCalls.length >= limit) {
        return {
          hookSpecificOutput: {
            permissionDecision: 'deny',
            permissionDecisionReason: `Rate limit exceeded for ${tool}`
          }
        };
      }

      // Record this call
      recentCalls.push(now);
      rateLimits.set(tool, recentCalls);

      return {};
    }]
  }]
};
```

## Exercises

1. **Audit Trail** - Build complete audit logging
2. **Permission Gateway** - Create approval workflow
3. **Structured Extractor** - Extract data with schema validation
4. **Safe Executor** - Maximum sandboxing setup

## Common Gotchas

1. **Hooks must return objects** - Even empty `{}`
2. **Matcher is required** - Use `'*'` for all tools
3. **Structured output is in result** - Check `msg.structured_output`
4. **Sandbox has limitations** - Some operations still blocked

## Next Steps

Explore [Module 08: Case Studies](../08-case-studies/) for complete real-world implementations.
