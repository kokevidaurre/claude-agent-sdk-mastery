/**
 * 01-basic-subagents.ts
 *
 * Introduction to spawning and using subagents.
 * Learn the fundamentals before building complex orchestrations.
 *
 * Run: bun run 04-subagents/examples/01-basic-subagents.ts
 */

import { query, type SDKMessage, type QueryOptions } from '@anthropic-ai/claude-code';

// ============================================
// DEFINE SUBAGENTS
// ============================================

const subagentDefinitions: QueryOptions['agents'] = {
  // AGENT 1: File Explorer (Read-only, fast)
  'file-explorer': {
    description: 'Explores directory structure and finds files. Use for navigation and discovery.',
    prompt: `You are a file system explorer. Your job is to:
- Navigate directory structures
- Find files matching patterns
- Report on project organization

Be concise. List findings as bullet points.`,
    tools: ['Glob', 'Read'],  // Read-only tools
    model: 'haiku'            // Fast and cheap
  },

  // AGENT 2: Code Analyzer (Read + Search)
  'code-analyzer': {
    description: 'Analyzes code patterns, dependencies, and structure. Use for understanding codebases.',
    prompt: `You are a code analysis expert. Your job is to:
- Identify code patterns and anti-patterns
- Analyze dependencies and imports
- Understand architecture from code

Provide structured analysis with specific examples.`,
    tools: ['Read', 'Grep', 'Glob'],
    model: 'sonnet'  // Needs better reasoning
  },

  // AGENT 3: Documentation Writer
  'doc-writer': {
    description: 'Writes documentation and explanations. Use after analysis is complete.',
    prompt: `You are a technical documentation writer. Your job is to:
- Write clear, concise documentation
- Create helpful examples
- Explain complex concepts simply

Format output as Markdown.`,
    tools: ['Read'],  // Can only read (orchestrator writes)
    model: 'haiku'    // Writing is straightforward
  }
};

// ============================================
// DEMO: Using a Single Subagent
// ============================================

async function demoSingleSubagent() {
  console.log('📌 Demo 1: Single Subagent\n');
  console.log('Task: Use file-explorer to find TypeScript files\n');

  for await (const msg of query({
    prompt: `Use the file-explorer agent to find all TypeScript files in this project
             and describe the project structure.`,
    options: {
      cwd: process.cwd(),
      agents: subagentDefinitions,
      maxTurns: 5
    }
  })) {
    logMessage(msg);
  }
}

// ============================================
// DEMO: Multiple Subagents (Sequential)
// ============================================

async function demoMultipleAgentsSequential() {
  console.log('\n\n📌 Demo 2: Multiple Subagents (Sequential)\n');
  console.log('Task: Explore → Analyze → Document\n');

  for await (const msg of query({
    prompt: `Complete these tasks in order:

1. Use file-explorer to find the main source files
2. Use code-analyzer to analyze one interesting file
3. Use doc-writer to create a brief summary

Coordinate the work and report final results.`,
    options: {
      cwd: process.cwd(),
      agents: subagentDefinitions,
      maxTurns: 15
    }
  })) {
    logMessage(msg);
  }
}

// ============================================
// DEMO: Parallel Subagents
// ============================================

async function demoParallelAgents() {
  console.log('\n\n📌 Demo 3: Parallel Subagents\n');
  console.log('Task: Run file-explorer and code-analyzer simultaneously\n');

  for await (const msg of query({
    prompt: `I need two tasks done at the same time:

1. Use file-explorer to list the project structure
2. Use code-analyzer to analyze the README.md

Run these in parallel and combine the results.`,
    options: {
      cwd: process.cwd(),
      agents: subagentDefinitions,
      maxTurns: 10
    }
  })) {
    logMessage(msg);
  }
}

// ============================================
// HELPER: Message Logger
// ============================================

function logMessage(msg: SDKMessage) {
  switch (msg.type) {
    case 'assistant':
      if (msg.tool_calls) {
        for (const tool of msg.tool_calls) {
          if (tool.name === 'Task') {
            console.log(`\n🤖 Spawning subagent: ${tool.input.subagent_type || 'unknown'}`);
            console.log(`   Task: ${tool.input.description || 'N/A'}`);
          }
        }
      }
      if (msg.content) {
        console.log(`\n💬 Orchestrator: ${msg.content.slice(0, 300)}...`);
      }
      break;

    case 'tool_result':
      if (msg.tool_name === 'Task') {
        console.log(`\n📦 Subagent result received (${msg.output?.length || 0} chars)`);
      }
      break;

    case 'result':
      console.log(`\n${'─'.repeat(50)}`);
      console.log(`✅ Complete: ${msg.num_turns} turns, $${msg.total_cost_usd.toFixed(4)}`);

      // Show model breakdown
      if (msg.modelUsage) {
        console.log('\nModel usage:');
        for (const [model, usage] of Object.entries(msg.modelUsage)) {
          console.log(`  ${model}: $${usage.costUSD.toFixed(4)}`);
        }
      }
      break;
  }
}

// ============================================
// RUN DEMOS
// ============================================

async function main() {
  console.log('🎭 Subagent Fundamentals\n');
  console.log('Learn how subagents work through hands-on examples.\n');
  console.log('═'.repeat(50));

  await demoSingleSubagent();
  // Uncomment to run additional demos:
  // await demoMultipleAgentsSequential();
  // await demoParallelAgents();

  console.log('\n' + '═'.repeat(50));
  console.log('✨ Demo complete!');
}

main().catch(console.error);

/**
 * KEY TAKEAWAYS:
 *
 * 1. Subagents run in isolated contexts
 * 2. The orchestrator coordinates all communication
 * 3. Each agent can have different tools and models
 * 4. Results flow back to orchestrator for synthesis
 * 5. Parallel execution is handled automatically
 */
