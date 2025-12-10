/**
 * 01-hello-agent.ts
 *
 * Your first Claude Agent SDK interaction.
 * This example shows the basic query() pattern and message handling.
 *
 * Run: bun run 01-fundamentals/examples/01-hello-agent.ts
 */

import { query } from '@anthropic-ai/claude-code';

async function main() {
  console.log('🚀 Starting your first agent interaction...\n');

  // The simplest possible query
  // query() returns an async iterator - we MUST use `for await`
  for await (const message of query({
    prompt: "What is the Claude Agent SDK? Answer in 2 sentences."
  })) {

    // Every message has a `type` field
    switch (message.type) {
      case 'system':
        // System messages: initialization, compaction notices
        console.log('[SYSTEM]', message.subtype);
        break;

      case 'assistant':
        // Assistant messages: the agent's response
        // Can contain text, tool calls, or thinking
        if (message.content) {
          process.stdout.write(message.content);
        }
        break;

      case 'result':
        // Result message: final outcome with metrics
        // This is CRITICAL for automation - always capture it
        console.log('\n\n--- Result ---');
        console.log(`Status: ${message.subtype}`);
        console.log(`Duration: ${message.duration_ms}ms`);
        console.log(`Cost: $${message.total_cost_usd.toFixed(4)}`);
        console.log(`Tokens: ${message.usage.input_tokens} in / ${message.usage.output_tokens} out`);
        break;

      default:
        // Always handle unknown types gracefully
        console.log('[UNKNOWN]', message.type);
    }
  }
}

// Error handling wrapper
main().catch((error) => {
  console.error('Agent error:', error.message);
  process.exit(1);
});
