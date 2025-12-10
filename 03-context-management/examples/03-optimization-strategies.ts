/**
 * 03-optimization-strategies.ts
 *
 * Practical strategies for minimizing context usage and costs.
 * These patterns can reduce costs by 50-80% on typical workflows.
 *
 * Run: bun run 03-context-management/examples/03-optimization-strategies.ts
 */

import { query, type SDKMessage } from '@anthropic-ai/claude-code';

// ============================================
// STRATEGY 1: Specific vs Vague Prompts
// ============================================

async function strategySpecificPrompts() {
  console.log('\n📌 Strategy 1: Specific vs Vague Prompts');
  console.log('─'.repeat(50));

  // VAGUE: Generates long exploratory response
  console.log('\n❌ Vague prompt:');
  let vagueTokens = 0;

  for await (const msg of query({
    prompt: "Tell me about the files here",
    options: { cwd: process.cwd(), maxTurns: 3 }
  })) {
    if (msg.type === 'result') {
      vagueTokens = msg.usage.output_tokens;
      console.log(`   Output tokens: ${vagueTokens}`);
    }
  }

  // SPECIFIC: Targeted, concise response
  console.log('\n✅ Specific prompt:');
  let specificTokens = 0;

  for await (const msg of query({
    prompt: "List only the .ts filenames in the current directory, one per line",
    options: { cwd: process.cwd(), maxTurns: 2 }
  })) {
    if (msg.type === 'result') {
      specificTokens = msg.usage.output_tokens;
      console.log(`   Output tokens: ${specificTokens}`);
    }
  }

  const savings = ((vagueTokens - specificTokens) / vagueTokens * 100).toFixed(0);
  console.log(`\n   💰 Token savings: ${savings}%`);
}

// ============================================
// STRATEGY 2: Batching Operations
// ============================================

async function strategyBatching() {
  console.log('\n\n📌 Strategy 2: Batching Operations');
  console.log('─'.repeat(50));

  const files = ['01-hello-agent.ts', '02-message-types.ts', '03-client-mode.ts'];

  // UNBATCHED: Multiple queries
  console.log('\n❌ Unbatched (3 separate queries):');
  let unbatchedCost = 0;

  for (const file of files) {
    for await (const msg of query({
      prompt: `How many lines in 01-fundamentals/examples/${file}?`,
      options: { cwd: process.cwd(), maxTurns: 2 }
    })) {
      if (msg.type === 'result') {
        unbatchedCost += msg.total_cost_usd;
      }
    }
  }
  console.log(`   Total cost: $${unbatchedCost.toFixed(4)}`);

  // BATCHED: Single query
  console.log('\n✅ Batched (1 query):');
  let batchedCost = 0;

  for await (const msg of query({
    prompt: `Count lines in these files in 01-fundamentals/examples/: ${files.join(', ')}. Give a simple list.`,
    options: { cwd: process.cwd(), maxTurns: 3 }
  })) {
    if (msg.type === 'result') {
      batchedCost = msg.total_cost_usd;
    }
  }
  console.log(`   Total cost: $${batchedCost.toFixed(4)}`);

  const savings = ((unbatchedCost - batchedCost) / unbatchedCost * 100).toFixed(0);
  console.log(`\n   💰 Cost savings: ${savings}%`);
}

// ============================================
// STRATEGY 3: Tool Selection
// ============================================

async function strategyToolSelection() {
  console.log('\n\n📌 Strategy 3: Smart Tool Selection');
  console.log('─'.repeat(50));

  // EXPENSIVE: Using Bash for file operations
  console.log('\n❌ Using Bash (high overhead):');
  let bashTokens = 0;

  for await (const msg of query({
    prompt: "Use bash to list all .ts files recursively",
    options: {
      cwd: process.cwd(),
      maxTurns: 2,
      allowedTools: ['Bash']
    }
  })) {
    if (msg.type === 'result') {
      bashTokens = msg.usage.input_tokens;
      console.log(`   Input tokens: ${bashTokens}`);
    }
  }

  // EFFICIENT: Using dedicated Glob tool
  console.log('\n✅ Using Glob (lower overhead):');
  let globTokens = 0;

  for await (const msg of query({
    prompt: "Find all .ts files recursively",
    options: {
      cwd: process.cwd(),
      maxTurns: 2,
      allowedTools: ['Glob']
    }
  })) {
    if (msg.type === 'result') {
      globTokens = msg.usage.input_tokens;
      console.log(`   Input tokens: ${globTokens}`);
    }
  }

  const savings = ((bashTokens - globTokens) / bashTokens * 100).toFixed(0);
  console.log(`\n   💰 Token savings: ${savings}%`);
}

// ============================================
// STRATEGY 4: Limiting Read Size
// ============================================

async function strategyLimitedReads() {
  console.log('\n\n📌 Strategy 4: Limiting Read Size');
  console.log('─'.repeat(50));

  // EXPENSIVE: Read entire file
  console.log('\n❌ Read entire file:');
  let fullReadTokens = 0;

  for await (const msg of query({
    prompt: "Read the README.md file completely",
    options: { cwd: process.cwd(), maxTurns: 2 }
  })) {
    if (msg.type === 'result') {
      fullReadTokens = msg.usage.input_tokens;
      console.log(`   Input tokens: ${fullReadTokens}`);
    }
  }

  // EFFICIENT: Read specific section
  console.log('\n✅ Read specific section:');
  let partialReadTokens = 0;

  for await (const msg of query({
    prompt: "Read only the first 20 lines of README.md",
    options: { cwd: process.cwd(), maxTurns: 2 }
  })) {
    if (msg.type === 'result') {
      partialReadTokens = msg.usage.input_tokens;
      console.log(`   Input tokens: ${partialReadTokens}`);
    }
  }

  const savings = ((fullReadTokens - partialReadTokens) / fullReadTokens * 100).toFixed(0);
  console.log(`\n   💰 Token savings: ${savings}%`);
}

// ============================================
// STRATEGY 5: Model Selection
// ============================================

async function strategyModelSelection() {
  console.log('\n\n📌 Strategy 5: Model Selection');
  console.log('─'.repeat(50));

  const simpleTask = "What is 2 + 2?";

  // OVERKILL: Using Opus for simple task
  console.log('\n❌ Using Opus for simple task:');
  let opusCost = 0;

  for await (const msg of query({
    prompt: simpleTask,
    options: { model: 'opus', maxTurns: 1 }
  })) {
    if (msg.type === 'result') {
      opusCost = msg.total_cost_usd;
      console.log(`   Cost: $${opusCost.toFixed(6)}`);
    }
  }

  // EFFICIENT: Using Haiku
  console.log('\n✅ Using Haiku for simple task:');
  let haikuCost = 0;

  for await (const msg of query({
    prompt: simpleTask,
    options: { model: 'haiku', maxTurns: 1 }
  })) {
    if (msg.type === 'result') {
      haikuCost = msg.total_cost_usd;
      console.log(`   Cost: $${haikuCost.toFixed(6)}`);
    }
  }

  const savings = ((opusCost - haikuCost) / opusCost * 100).toFixed(0);
  console.log(`\n   💰 Cost savings: ${savings}%`);
}

// ============================================
// SUMMARY
// ============================================

async function main() {
  console.log('💡 Context Optimization Strategies\n');
  console.log('Each strategy can reduce costs significantly.');
  console.log('Combining them leads to 50-80% savings.\n');
  console.log('═'.repeat(50));

  await strategySpecificPrompts();
  await strategyBatching();
  await strategyToolSelection();
  await strategyLimitedReads();
  await strategyModelSelection();

  console.log('\n' + '═'.repeat(50));
  console.log('\n📊 OPTIMIZATION CHECKLIST:');
  console.log('  □ Use specific prompts with clear constraints');
  console.log('  □ Batch related operations into single queries');
  console.log('  □ Use Glob/Grep instead of Bash for file ops');
  console.log('  □ Limit read sizes (first N lines, specific sections)');
  console.log('  □ Match model to task complexity');
  console.log('  □ Clear context between unrelated tasks');
  console.log('  □ Use subagents for heavy research (isolates context)');
}

main().catch(console.error);
