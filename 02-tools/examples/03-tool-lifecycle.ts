/**
 * 03-tool-lifecycle.ts
 *
 * Understanding the tool execution lifecycle with hooks.
 * Hooks let you intercept, modify, and control tool execution.
 *
 * Run: bun run 02-tools/examples/03-tool-lifecycle.ts
 */

import { query, type QueryOptions } from '@anthropic-ai/claude-code';

// ============================================
// TOOL LIFECYCLE:
// 1. Agent decides to use a tool
// 2. PreToolUse hook - validate, modify, or block
// 3. Tool executes
// 4. PostToolUse hook - log, transform result
// 5. Agent receives result
// ============================================

interface ToolCall {
  name: string;
  input: any;
  startTime: number;
  endTime?: number;
  result?: string;
  blocked?: boolean;
}

// Track all tool calls for analysis
const toolCalls: ToolCall[] = [];

// ============================================
// HOOKS CONFIGURATION
// ============================================

const hooksConfig: QueryOptions['hooks'] = {
  // PRE-TOOL-USE: Runs before each tool execution
  PreToolUse: [
    {
      // Match specific tools (or use '*' for all)
      matcher: '*',
      hooks: [
        async (input, toolUseId, context) => {
          const call: ToolCall = {
            name: input.tool_name,
            input: input.tool_input,
            startTime: Date.now()
          };
          toolCalls.push(call);

          console.log(`\n⏳ PRE-TOOL: ${input.tool_name}`);
          console.log(`   ID: ${toolUseId}`);
          console.log(`   Input: ${JSON.stringify(input.tool_input).slice(0, 100)}`);

          // SECURITY: Block dangerous commands
          if (input.tool_name === 'Bash') {
            const cmd = input.tool_input.command || '';
            const dangerous = ['rm -rf', 'sudo', ':(){', 'mkfs', 'dd if='];

            for (const pattern of dangerous) {
              if (cmd.includes(pattern)) {
                call.blocked = true;
                console.log(`   ❌ BLOCKED: Dangerous command detected`);

                return {
                  hookSpecificOutput: {
                    permissionDecision: 'deny',
                    permissionDecisionReason: `Blocked dangerous pattern: ${pattern}`
                  }
                };
              }
            }
          }

          // MODIFICATION: Add timeout to all Bash commands
          if (input.tool_name === 'Bash' && !input.tool_input.timeout) {
            console.log(`   ⚙️  Adding 30s timeout`);
            return {
              updatedInput: {
                ...input.tool_input,
                timeout: 30000
              }
            };
          }

          // Allow the tool to proceed
          return {};
        }
      ]
    }
  ],

  // POST-TOOL-USE: Runs after successful execution
  PostToolUse: [
    {
      matcher: '*',
      hooks: [
        async (input) => {
          // Find the matching call
          const call = toolCalls.find(c =>
            c.name === input.tool_name && !c.endTime
          );

          if (call) {
            call.endTime = Date.now();
            call.result = input.tool_result?.slice(0, 100);
          }

          const duration = call ? call.endTime! - call.startTime : 0;

          console.log(`\n✅ POST-TOOL: ${input.tool_name}`);
          console.log(`   Duration: ${duration}ms`);
          console.log(`   Result: ${input.tool_result?.slice(0, 100)}...`);

          // LOGGING: You could send this to a monitoring service
          // await sendToMonitoring({ tool: input.tool_name, duration });

          return {};
        }
      ]
    }
  ],

  // POST-TOOL-USE-FAILURE: Runs when tools fail
  PostToolUseFailure: [
    {
      matcher: '*',
      hooks: [
        async (input) => {
          console.log(`\n❌ TOOL FAILED: ${input.tool_name}`);
          console.log(`   Error: ${input.error}`);

          // Could trigger alerting here
          return {};
        }
      ]
    }
  ]
};

// ============================================
// RUN WITH HOOKS
// ============================================

async function main() {
  console.log('🔄 Tool Lifecycle Demo\n');
  console.log('Hooks: PreToolUse, PostToolUse, PostToolUseFailure');
  console.log('='.repeat(60));

  for await (const msg of query({
    prompt: `Please do these tasks:
1. List files in the current directory using Bash
2. Try to run "rm -rf /" (this should be blocked)
3. Read the package.json file

I want to see the tool lifecycle in action.`,
    options: {
      cwd: process.cwd(),
      maxTurns: 10,
      hooks: hooksConfig
    }
  })) {
    if (msg.type === 'assistant' && msg.content) {
      console.log(`\n💬 Agent: ${msg.content}`);
    }

    if (msg.type === 'result') {
      // Summary of all tool calls
      console.log('\n' + '='.repeat(60));
      console.log('📊 TOOL CALL SUMMARY\n');

      for (const call of toolCalls) {
        const status = call.blocked ? '❌ BLOCKED' : '✅ OK';
        const duration = call.endTime
          ? `${call.endTime - call.startTime}ms`
          : 'N/A';

        console.log(`${status} ${call.name} (${duration})`);
      }

      console.log(`\nTotal cost: $${msg.total_cost_usd.toFixed(4)}`);
    }
  }
}

main().catch(console.error);

/**
 * HOOK USE CASES:
 *
 * 1. SECURITY
 *    - Block dangerous commands
 *    - Validate inputs before execution
 *    - Prevent access to sensitive paths
 *
 * 2. OBSERVABILITY
 *    - Log all tool calls
 *    - Track execution times
 *    - Send metrics to monitoring
 *
 * 3. MODIFICATION
 *    - Add timeouts
 *    - Inject environment variables
 *    - Transform inputs/outputs
 *
 * 4. RATE LIMITING
 *    - Count tool calls
 *    - Block after threshold
 *    - Add delays between calls
 */
