/**
 * 04-options-deep-dive.ts
 *
 * Comprehensive guide to SDK configuration options.
 * Understanding options is key to building production-ready agents.
 *
 * Run: bun run 01-fundamentals/examples/04-options-deep-dive.ts
 */

import { query, type QueryOptions } from '@anthropic-ai/claude-code';

// ============================================
// OPTION CATEGORIES
// ============================================

// 1. MODEL SELECTION
const modelOptions: Partial<QueryOptions> = {
  // Primary model choices
  model: 'sonnet',  // Default: balanced performance/cost
  // model: 'opus',   // Most capable, highest cost
  // model: 'haiku', // Fastest, lowest cost
};

// 2. RESOURCE LIMITS (Critical for production!)
const resourceLimits: Partial<QueryOptions> = {
  // Stop after N back-and-forth exchanges
  maxTurns: 10,

  // Stop if cost exceeds this (USD)
  // HIGHLY RECOMMENDED for automation
  maxBudgetUsd: 1.00,

  // Limit thinking tokens (extended thinking mode)
  maxThinkingTokens: 10000,
};

// 3. WORKING DIRECTORY
const directoryOptions: Partial<QueryOptions> = {
  // Where file operations happen
  cwd: '/path/to/your/project',

  // Load CLAUDE.md from project
  settingSources: ['project'],
};

// 4. PERMISSION MODES
const permissionModes: Partial<QueryOptions> = {
  // 'default' - Ask for permission on sensitive operations
  // 'acceptEdits' - Auto-approve file edits
  // 'bypassPermissions' - Allow everything (DANGEROUS!)
  permissionMode: 'default',
};

// 5. SESSION MANAGEMENT
const sessionOptions: Partial<QueryOptions> = {
  // Resume a previous session
  resume: 'session-uuid-here',

  // Fork from existing session (new branch)
  forkSession: true,

  // Continue most recent session
  continue: true,
};

// ============================================
// PRACTICAL EXAMPLES
// ============================================

async function costControlledQuery() {
  console.log('💰 Cost-Controlled Query\n');

  for await (const msg of query({
    prompt: "Analyze this codebase and suggest improvements",
    options: {
      maxTurns: 5,           // Limit iterations
      maxBudgetUsd: 0.50,    // Hard cost cap
      model: 'sonnet'        // Balanced model
    }
  })) {
    if (msg.type === 'result') {
      console.log(`\nFinal cost: $${msg.total_cost_usd.toFixed(4)}`);
      if (msg.subtype === 'error_max_budget_usd') {
        console.log('⚠️  Budget limit reached - task incomplete');
      }
    }
  }
}

async function projectAwareQuery() {
  console.log('📁 Project-Aware Query\n');

  for await (const msg of query({
    prompt: "What does this project do?",
    options: {
      cwd: process.cwd(),
      // Load CLAUDE.md for project context
      settingSources: ['project'],
    }
  })) {
    if (msg.type === 'assistant' && msg.content) {
      console.log(msg.content);
    }
  }
}

async function quickHaikuQuery() {
  console.log('⚡ Quick Haiku Query (Low Cost)\n');

  const start = Date.now();

  for await (const msg of query({
    prompt: "What is 2 + 2? Just give the number.",
    options: {
      model: 'haiku',  // Fastest, cheapest
      maxTurns: 1      // Single turn
    }
  })) {
    if (msg.type === 'result') {
      console.log(`Answer received in ${Date.now() - start}ms`);
      console.log(`Cost: $${msg.total_cost_usd.toFixed(6)}`);
    }
  }
}

// ============================================
// OPTION BUILDER PATTERN
// For reusable configurations
// ============================================

function createAgentConfig(profile: 'fast' | 'balanced' | 'thorough'): QueryOptions {
  const configs: Record<string, QueryOptions> = {
    fast: {
      model: 'haiku',
      maxTurns: 3,
      maxBudgetUsd: 0.10,
    },
    balanced: {
      model: 'sonnet',
      maxTurns: 10,
      maxBudgetUsd: 1.00,
    },
    thorough: {
      model: 'opus',
      maxTurns: 25,
      maxBudgetUsd: 10.00,
    }
  };

  return configs[profile];
}

async function main() {
  console.log('🔧 SDK Options Deep Dive\n');
  console.log('='.repeat(50));

  // Run examples
  await quickHaikuQuery();
  console.log('\n' + '='.repeat(50) + '\n');

  // Show config builder
  console.log('📋 Preset Configurations:\n');
  console.log('Fast:', createAgentConfig('fast'));
  console.log('Balanced:', createAgentConfig('balanced'));
  console.log('Thorough:', createAgentConfig('thorough'));
}

main().catch(console.error);

/**
 * KEY TAKEAWAYS:
 *
 * 1. ALWAYS set maxBudgetUsd in production
 *    - Prevents runaway costs from infinite loops
 *
 * 2. Choose model based on task complexity
 *    - Haiku: Simple tasks, high volume
 *    - Sonnet: Most tasks, best balance
 *    - Opus: Complex reasoning, critical tasks
 *
 * 3. Use maxTurns to bound iterations
 *    - Agents can loop; this prevents runaway
 *
 * 4. Set cwd for file operations
 *    - Agent needs to know where to work
 *
 * 5. Load project settings for context
 *    - CLAUDE.md provides persistent instructions
 */
