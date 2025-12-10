/**
 * 03-client-mode.ts
 *
 * Using ClaudeSDKClient for multi-turn conversations.
 * The client maintains context across multiple queries.
 *
 * Run: bun run 01-fundamentals/examples/03-client-mode.ts
 */

import { ClaudeSDKClient } from '@anthropic-ai/claude-code';

async function main() {
  console.log('💬 Multi-Turn Conversation Demo\n');

  // Create a client instance with options
  const client = new ClaudeSDKClient({
    model: 'sonnet',
    maxTurns: 5,
    cwd: process.cwd()
  });

  try {
    // ============================================
    // TURN 1: Initial connection
    // ============================================
    console.log('--- Turn 1: Starting conversation ---\n');

    await client.connect(
      "You are helping me learn the Claude Agent SDK. " +
      "Let's start with a simple question: What makes this SDK different from the regular Anthropic API?"
    );

    // Receive and display the response
    for await (const message of client.receiveMessages()) {
      if (message.type === 'assistant' && message.content) {
        console.log(message.content);
      }
    }

    // ============================================
    // TURN 2: Follow-up question (context preserved!)
    // ============================================
    console.log('\n\n--- Turn 2: Follow-up (context preserved) ---\n');

    // Notice: We don't need to repeat context - the client remembers
    await client.query("Can you give me a specific example of that?");

    for await (const message of client.receiveMessages()) {
      if (message.type === 'assistant' && message.content) {
        console.log(message.content);
      }
    }

    // ============================================
    // TURN 3: Another follow-up
    // ============================================
    console.log('\n\n--- Turn 3: Deeper dive ---\n');

    await client.query("How would I handle errors in that example?");

    let finalResult = null;
    for await (const message of client.receiveMessages()) {
      if (message.type === 'assistant' && message.content) {
        console.log(message.content);
      }
      if (message.type === 'result') {
        finalResult = message;
      }
    }

    // ============================================
    // Session Summary
    // ============================================
    if (finalResult) {
      console.log('\n\n--- Session Summary ---');
      console.log(`Total turns: ${finalResult.num_turns}`);
      console.log(`Total cost: $${finalResult.total_cost_usd.toFixed(4)}`);
      console.log(`Total duration: ${finalResult.duration_ms}ms`);
    }

  } finally {
    // IMPORTANT: Always disconnect to clean up resources
    await client.disconnect();
    console.log('\n✨ Client disconnected cleanly');
  }
}

// Why use ClaudeSDKClient over query()?
//
// 1. CONTEXT PRESERVATION
//    - query() starts fresh each time
//    - ClaudeSDKClient maintains full conversation history
//
// 2. EFFICIENCY
//    - No need to re-send context each turn
//    - Lower token usage for multi-turn workflows
//
// 3. NATURAL CONVERSATIONS
//    - Reference previous messages naturally
//    - "That example you showed" works as expected
//
// 4. SESSION MANAGEMENT
//    - Can pause and resume sessions
//    - Fork conversations for exploration

main().catch((error) => {
  console.error('Error:', error.message);
  process.exit(1);
});
