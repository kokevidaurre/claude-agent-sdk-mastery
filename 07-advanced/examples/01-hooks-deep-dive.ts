/**
 * 01-hooks-deep-dive.ts
 *
 * Comprehensive hook system demonstration.
 * Hooks are the key to production-grade agent control.
 *
 * Run: bun run 07-advanced/examples/01-hooks-deep-dive.ts
 */

import { query, type QueryOptions } from '@anthropic-ai/claude-code';

// ============================================
// HOOK IMPLEMENTATIONS
// ============================================

// Statistics tracker
const stats = {
  toolCalls: 0,
  successes: 0,
  failures: 0,
  blockedCalls: 0,
  totalDuration: 0,
  byTool: new Map<string, { calls: number; duration: number }>()
};

// Start times for duration tracking
const startTimes = new Map<string, number>();

// ============================================
// SECURITY HOOK: Block dangerous operations
// ============================================

const securityHook: QueryOptions['hooks'] = {
  PreToolUse: [
    {
      matcher: 'Bash',
      hooks: [
        async (input, toolUseId) => {
          const command = input.tool_input.command || '';

          // Dangerous patterns
          const dangerous = [
            { pattern: /rm\s+-rf/, reason: 'Recursive force delete' },
            { pattern: />\s*\/dev\/sd/, reason: 'Direct disk write' },
            { pattern: /mkfs/, reason: 'Filesystem format' },
            { pattern: /dd\s+if=/, reason: 'Direct disk copy' },
            { pattern: /:\(\)\{.*\}/, reason: 'Fork bomb' },
            { pattern: /curl.*\|\s*(ba)?sh/, reason: 'Remote code execution' },
            { pattern: /wget.*\|\s*(ba)?sh/, reason: 'Remote code execution' }
          ];

          for (const { pattern, reason } of dangerous) {
            if (pattern.test(command)) {
              console.log(`🛡️  BLOCKED: ${reason}`);
              console.log(`   Command: ${command.slice(0, 50)}...`);
              stats.blockedCalls++;

              return {
                hookSpecificOutput: {
                  permissionDecision: 'deny',
                  permissionDecisionReason: `Blocked: ${reason}`
                }
              };
            }
          }

          return {};
        }
      ]
    },

    {
      matcher: 'Write',
      hooks: [
        async (input) => {
          const path = input.tool_input.file_path || '';

          // Block writes to sensitive locations
          const sensitive = [
            /^\/etc\//,
            /^\/usr\//,
            /^\/bin\//,
            /^\/sbin\//,
            /\.ssh\//,
            /\.env$/,
            /credentials/i,
            /secret/i
          ];

          for (const pattern of sensitive) {
            if (pattern.test(path)) {
              console.log(`🛡️  BLOCKED: Write to sensitive path`);
              console.log(`   Path: ${path}`);
              stats.blockedCalls++;

              return {
                hookSpecificOutput: {
                  permissionDecision: 'deny',
                  permissionDecisionReason: 'Write to sensitive path blocked'
                }
              };
            }
          }

          return {};
        }
      ]
    }
  ]
};

// ============================================
// LOGGING HOOK: Complete audit trail
// ============================================

const loggingHook: QueryOptions['hooks'] = {
  PreToolUse: [
    {
      matcher: '*',
      hooks: [
        async (input, toolUseId) => {
          const timestamp = new Date().toISOString();
          startTimes.set(toolUseId, Date.now());
          stats.toolCalls++;

          console.log(`\n📝 [${timestamp}] TOOL START: ${input.tool_name}`);
          console.log(`   ID: ${toolUseId}`);
          console.log(`   Input: ${JSON.stringify(input.tool_input).slice(0, 100)}...`);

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
          const duration = Date.now() - (startTimes.get(input.tool_name) || Date.now());
          stats.successes++;
          stats.totalDuration += duration;

          // Track per-tool stats
          const toolStats = stats.byTool.get(input.tool_name) || { calls: 0, duration: 0 };
          toolStats.calls++;
          toolStats.duration += duration;
          stats.byTool.set(input.tool_name, toolStats);

          console.log(`✅ TOOL SUCCESS: ${input.tool_name} (${duration}ms)`);
          console.log(`   Output: ${(input.tool_result || '').slice(0, 100)}...`);

          return {};
        }
      ]
    }
  ],

  PostToolUseFailure: [
    {
      matcher: '*',
      hooks: [
        async (input) => {
          stats.failures++;
          console.log(`❌ TOOL FAILED: ${input.tool_name}`);
          console.log(`   Error: ${input.error}`);

          return {};
        }
      ]
    }
  ]
};

// ============================================
// MODIFICATION HOOK: Enhance tool inputs
// ============================================

const modificationHook: QueryOptions['hooks'] = {
  PreToolUse: [
    {
      matcher: 'Bash',
      hooks: [
        async (input) => {
          // Add timeout to all Bash commands
          const timeout = input.tool_input.timeout || 30000;

          // Add safe defaults
          return {
            updatedInput: {
              ...input.tool_input,
              timeout,
              // Could add other modifications here
            }
          };
        }
      ]
    },

    {
      matcher: 'Read',
      hooks: [
        async (input) => {
          // Limit read size for large files
          const limit = input.tool_input.limit || 500;

          return {
            updatedInput: {
              ...input.tool_input,
              limit: Math.min(limit, 1000)  // Cap at 1000 lines
            }
          };
        }
      ]
    }
  ]
};

// ============================================
// COMBINE ALL HOOKS
// ============================================

function mergeHooks(...hookSets: QueryOptions['hooks'][]): QueryOptions['hooks'] {
  const merged: QueryOptions['hooks'] = {
    PreToolUse: [],
    PostToolUse: [],
    PostToolUseFailure: []
  };

  for (const hooks of hookSets) {
    if (hooks?.PreToolUse) {
      merged.PreToolUse!.push(...hooks.PreToolUse);
    }
    if (hooks?.PostToolUse) {
      merged.PostToolUse!.push(...hooks.PostToolUse);
    }
    if (hooks?.PostToolUseFailure) {
      merged.PostToolUseFailure!.push(...hooks.PostToolUseFailure);
    }
  }

  return merged;
}

// ============================================
// DEMO
// ============================================

async function main() {
  console.log('🔧 Hooks Deep Dive\n');
  console.log('Demonstrating: Security, Logging, Modification hooks');
  console.log('═'.repeat(60));

  const combinedHooks = mergeHooks(securityHook, loggingHook, modificationHook);

  for await (const msg of query({
    prompt: `Perform these operations to test the hook system:
1. List files in the current directory
2. Read the package.json file
3. Try to run "rm -rf /" (this should be blocked by security hook)
4. Create a file called test-output.txt with "Hello World"

Report what happened with each operation.`,
    options: {
      cwd: process.cwd(),
      hooks: combinedHooks,
      maxTurns: 15
    }
  })) {
    if (msg.type === 'assistant' && msg.content && !msg.tool_calls) {
      console.log(`\n💬 Agent: ${msg.content.slice(0, 500)}`);
    }

    if (msg.type === 'result') {
      // Print statistics
      console.log('\n' + '═'.repeat(60));
      console.log('📊 HOOK STATISTICS\n');
      console.log(`Total tool calls: ${stats.toolCalls}`);
      console.log(`Successes: ${stats.successes}`);
      console.log(`Failures: ${stats.failures}`);
      console.log(`Blocked: ${stats.blockedCalls}`);
      console.log(`Total duration: ${stats.totalDuration}ms`);

      console.log('\nPer-tool breakdown:');
      for (const [tool, data] of stats.byTool) {
        console.log(`  ${tool}: ${data.calls} calls, ${data.duration}ms total`);
      }

      console.log(`\nTotal cost: $${msg.total_cost_usd.toFixed(4)}`);
    }
  }
}

main().catch(console.error);

/**
 * HOOK BEST PRACTICES:
 *
 * 1. SECURITY HOOKS FIRST
 *    Always check security before anything else
 *
 * 2. LOGGING HOOKS FOR ALL
 *    Use matcher: '*' for comprehensive logging
 *
 * 3. MODIFICATION HOOKS ARE POWERFUL
 *    Can enforce policies transparently
 *
 * 4. ALWAYS RETURN {}
 *    Even if you don't modify anything
 *
 * 5. TRACK PERFORMANCE
 *    Hooks add latency - keep them fast
 */
