/**
 * 02-message-types.ts
 *
 * Deep dive into all SDK message types.
 * Understanding message structure is essential for building robust agents.
 *
 * Run: bun run 01-fundamentals/examples/02-message-types.ts
 */

import { query, type SDKMessage } from '@anthropic-ai/claude-code';

// Type-safe message handler
function handleMessage(message: SDKMessage): void {
  const timestamp = new Date().toISOString().split('T')[1].slice(0, 12);

  switch (message.type) {
    // ============================================
    // SYSTEM MESSAGES
    // Sent at session boundaries and during context management
    // ============================================
    case 'system':
      console.log(`\n[${timestamp}] 📋 SYSTEM (${message.subtype})`);
      if (message.subtype === 'init') {
        console.log('  → Session initialized');
        console.log(`  → Session ID: ${message.session_id || 'N/A'}`);
      } else if (message.subtype === 'compact') {
        console.log('  → Context compacted to save tokens');
      }
      break;

    // ============================================
    // USER MESSAGES
    // Your input to the agent
    // ============================================
    case 'user':
      console.log(`\n[${timestamp}] 👤 USER`);
      console.log(`  → ${message.content?.slice(0, 100)}...`);
      break;

    // ============================================
    // ASSISTANT MESSAGES
    // The agent's responses - can contain multiple content types
    // ============================================
    case 'assistant':
      console.log(`\n[${timestamp}] 🤖 ASSISTANT`);

      // Text content
      if (message.content) {
        console.log(`  → Text: ${message.content.slice(0, 200)}...`);
      }

      // Tool calls (when agent uses tools)
      if (message.tool_calls?.length) {
        for (const tool of message.tool_calls) {
          console.log(`  → Tool Call: ${tool.name}`);
          console.log(`    Input: ${JSON.stringify(tool.input).slice(0, 100)}...`);
        }
      }

      // Thinking (extended thinking mode)
      if (message.thinking) {
        console.log(`  → Thinking: ${message.thinking.slice(0, 100)}...`);
      }
      break;

    // ============================================
    // PARTIAL ASSISTANT MESSAGES (Streaming)
    // Real-time chunks during generation
    // ============================================
    case 'partial_assistant':
      // These arrive frequently during streaming
      // Usually you'd just append to a buffer
      if (message.delta?.content) {
        process.stdout.write(message.delta.content);
      }
      break;

    // ============================================
    // TOOL RESULT MESSAGES
    // Output from tool executions
    // ============================================
    case 'tool_result':
      console.log(`\n[${timestamp}] 🔧 TOOL RESULT`);
      console.log(`  → Tool: ${message.tool_name}`);
      console.log(`  → Success: ${message.success}`);
      if (message.output) {
        console.log(`  → Output: ${message.output.slice(0, 200)}...`);
      }
      break;

    // ============================================
    // RESULT MESSAGES
    // Final outcome - ALWAYS capture this for automation
    // ============================================
    case 'result':
      console.log(`\n[${timestamp}] ✅ RESULT`);
      console.log(`  → Status: ${message.subtype}`);
      console.log(`  → Duration: ${message.duration_ms}ms`);
      console.log(`  → Turns: ${message.num_turns}`);
      console.log(`  → Cost: $${message.total_cost_usd.toFixed(4)}`);
      console.log(`  → Input tokens: ${message.usage.input_tokens}`);
      console.log(`  → Output tokens: ${message.usage.output_tokens}`);

      // Per-model breakdown (useful for multi-model workflows)
      if (message.modelUsage) {
        console.log('  → Model breakdown:');
        for (const [model, usage] of Object.entries(message.modelUsage)) {
          console.log(`    - ${model}: $${usage.costUSD.toFixed(4)}`);
        }
      }
      break;

    default:
      console.log(`\n[${timestamp}] ❓ UNKNOWN: ${(message as any).type}`);
  }
}

async function main() {
  console.log('🔍 Message Type Explorer\n');
  console.log('Watch how different message types flow during a query...\n');
  console.log('='.repeat(60));

  // Use a task that will trigger tool usage
  for await (const message of query({
    prompt: "List the files in the current directory and tell me what you see.",
    options: {
      cwd: process.cwd(),
      maxTurns: 3
    }
  })) {
    handleMessage(message);
  }

  console.log('\n' + '='.repeat(60));
  console.log('✨ All message types demonstrated!');
}

main().catch(console.error);
