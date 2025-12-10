/**
 * 03-orchestration-patterns.ts
 *
 * Advanced orchestration patterns for multi-agent systems.
 * Learn hub-spoke, pipeline, and swarm architectures.
 *
 * Run: bun run 04-subagents/examples/03-orchestration-patterns.ts
 */

import { query, type QueryOptions } from '@anthropic-ai/claude-code';

// ============================================
// PATTERN 1: HUB-SPOKE
// Central orchestrator coordinates independent specialists
// ============================================

const hubSpokeAgents: QueryOptions['agents'] = {
  'data-specialist': {
    description: 'Handles data extraction and transformation',
    prompt: 'You extract and transform data. Return structured JSON.',
    tools: ['Read', 'Grep'],
    model: 'haiku'
  },
  'analysis-specialist': {
    description: 'Performs analysis and generates insights',
    prompt: 'You analyze data and provide insights. Be quantitative.',
    tools: ['Read'],
    model: 'sonnet'
  },
  'report-specialist': {
    description: 'Formats findings into readable reports',
    prompt: 'You create well-formatted reports. Use Markdown.',
    tools: ['Read'],
    model: 'haiku'
  }
};

async function demoHubSpoke() {
  console.log('📌 Pattern 1: Hub-Spoke Architecture\n');
  console.log(`
    ┌─────────────────────────────────────┐
    │           ORCHESTRATOR              │
    │    (coordinates all specialists)    │
    └───────────┬───────────┬─────────────┘
                │           │
        ┌───────▼───┐ ┌─────▼─────┐ ┌─────▼─────┐
        │   Data    │ │ Analysis  │ │  Report   │
        │Specialist │ │Specialist │ │Specialist │
        └───────────┘ └───────────┘ └───────────┘
  `);

  for await (const msg of query({
    prompt: `You are the central orchestrator. Complete this analysis:

1. Use data-specialist to extract info from package.json
2. Use analysis-specialist to analyze the dependencies
3. Use report-specialist to create a summary

Coordinate the work - each specialist should focus on their domain.`,
    options: {
      cwd: process.cwd(),
      agents: hubSpokeAgents,
      maxTurns: 10
    }
  })) {
    if (msg.type === 'result') {
      console.log(`\n✅ Hub-Spoke complete: $${msg.total_cost_usd.toFixed(4)}`);
    }
  }
}

// ============================================
// PATTERN 2: PIPELINE
// Sequential stages, each builds on previous
// ============================================

const pipelineAgents: QueryOptions['agents'] = {
  'stage-1-discovery': {
    description: 'First stage: Discovers and catalogs all source files',
    prompt: `Stage 1: Discovery
- Find all source files
- Catalog by type (components, utils, tests)
- Output: JSON list of files by category`,
    tools: ['Glob', 'Read'],
    model: 'haiku'
  },
  'stage-2-analysis': {
    description: 'Second stage: Analyzes files from discovery stage',
    prompt: `Stage 2: Analysis
- Receive file list from Stage 1
- Analyze each category
- Identify patterns and issues
- Output: Analysis report with findings`,
    tools: ['Read', 'Grep'],
    model: 'sonnet'
  },
  'stage-3-recommendations': {
    description: 'Third stage: Creates recommendations from analysis',
    prompt: `Stage 3: Recommendations
- Receive analysis from Stage 2
- Prioritize findings
- Create actionable recommendations
- Output: Prioritized improvement plan`,
    tools: ['Read'],
    model: 'sonnet'
  }
};

async function demoPipeline() {
  console.log('\n\n📌 Pattern 2: Pipeline Architecture\n');
  console.log(`
    ┌───────────┐     ┌───────────┐     ┌───────────────┐
    │ Stage 1   │────►│ Stage 2   │────►│   Stage 3     │
    │ Discovery │     │ Analysis  │     │Recommendations│
    └───────────┘     └───────────┘     └───────────────┘
         │                 │                    │
         ▼                 ▼                    ▼
      Files             Findings           Action Plan
  `);

  for await (const msg of query({
    prompt: `Execute this pipeline in strict order:

STAGE 1: Use stage-1-discovery to find and catalog source files
         Wait for results before proceeding.

STAGE 2: Use stage-2-analysis with the catalog from Stage 1
         Wait for results before proceeding.

STAGE 3: Use stage-3-recommendations based on Stage 2 analysis

Each stage MUST complete before the next begins.
Pass relevant output from each stage to the next.`,
    options: {
      cwd: process.cwd(),
      agents: pipelineAgents,
      maxTurns: 15
    }
  })) {
    if (msg.type === 'assistant' && msg.tool_calls) {
      for (const tool of msg.tool_calls) {
        if (tool.name === 'Task') {
          console.log(`\n🔄 Pipeline stage: ${tool.input.subagent_type}`);
        }
      }
    }

    if (msg.type === 'result') {
      console.log(`\n✅ Pipeline complete: $${msg.total_cost_usd.toFixed(4)}`);
    }
  }
}

// ============================================
// PATTERN 3: COMPETITIVE (Best-of-N)
// Multiple agents tackle same problem, best wins
// ============================================

const competitiveAgents: QueryOptions['agents'] = {
  'approach-a': {
    description: 'Solves problems using functional programming approach',
    prompt: `You solve problems using functional programming:
- Immutable data
- Pure functions
- Composition over inheritance
Provide a solution with this approach.`,
    tools: ['Read'],
    model: 'sonnet'
  },
  'approach-b': {
    description: 'Solves problems using object-oriented approach',
    prompt: `You solve problems using object-oriented programming:
- Classes and inheritance
- Encapsulation
- Polymorphism
Provide a solution with this approach.`,
    tools: ['Read'],
    model: 'sonnet'
  },
  'approach-c': {
    description: 'Solves problems using simple procedural approach',
    prompt: `You solve problems using simple procedural code:
- Straightforward logic
- Minimal abstraction
- Easy to understand
Provide a solution with this approach.`,
    tools: ['Read'],
    model: 'haiku'
  }
};

async function demoCompetitive() {
  console.log('\n\n📌 Pattern 3: Competitive Architecture\n');
  console.log(`
                    Problem
                       │
           ┌───────────┼───────────┐
           ▼           ▼           ▼
      ┌─────────┐ ┌─────────┐ ┌─────────┐
      │Approach │ │Approach │ │Approach │
      │   A     │ │   B     │ │   C     │
      │  (FP)   │ │  (OOP)  │ │(Simple) │
      └────┬────┘ └────┬────┘ └────┬────┘
           │           │           │
           └───────────┼───────────┘
                       ▼
                   EVALUATOR
                   (picks best)
  `);

  for await (const msg of query({
    prompt: `You are an evaluator for multiple solution approaches.

Problem: How would you structure a user authentication module?

1. Run ALL THREE approaches in PARALLEL:
   - approach-a (functional)
   - approach-b (object-oriented)
   - approach-c (procedural)

2. Collect their solutions

3. Evaluate and pick the best based on:
   - Clarity
   - Maintainability
   - Testability
   - Simplicity

Declare a winner with clear reasoning.`,
    options: {
      cwd: process.cwd(),
      agents: competitiveAgents,
      maxTurns: 10
    }
  })) {
    if (msg.type === 'assistant' && msg.content && !msg.tool_calls) {
      console.log(`\n🏆 Evaluation:\n${msg.content.slice(0, 500)}...`);
    }

    if (msg.type === 'result') {
      console.log(`\n✅ Competition complete: $${msg.total_cost_usd.toFixed(4)}`);
    }
  }
}

// ============================================
// PATTERN 4: SUPERVISOR
// One agent monitors and corrects others
// ============================================

const supervisorAgents: QueryOptions['agents'] = {
  'worker': {
    description: 'Implements code based on requirements',
    prompt: 'You write code. Focus on getting it working first.',
    tools: ['Read', 'Write', 'Edit'],
    model: 'haiku'
  },
  'supervisor': {
    description: 'Reviews worker output and requests corrections',
    prompt: `You are a strict code supervisor. Your job:
- Review code from workers
- Check for correctness, edge cases, errors
- If issues found, clearly state what needs fixing
- If code is good, approve it`,
    tools: ['Read'],
    model: 'sonnet'
  }
};

async function demoSupervisor() {
  console.log('\n\n📌 Pattern 4: Supervisor Architecture\n');
  console.log(`
                    ┌────────────┐
                    │ SUPERVISOR │◄────┐
                    │ (reviews)  │     │
                    └─────┬──────┘     │
                          │            │
              Approve?    │    No      │
              ┌───────────┴─────┐      │
              │                 │      │
         Yes  ▼                 ▼      │
        ┌─────────┐        ┌─────────┐ │
        │  Done   │        │ WORKER  │─┘
        └─────────┘        │(revises)│
                           └─────────┘
  `);

  console.log('(Supervisor pattern shown - implementation uses iterative review loop)');
}

// ============================================
// RUN ALL PATTERNS
// ============================================

async function main() {
  console.log('🏗️  Multi-Agent Orchestration Patterns\n');
  console.log('═'.repeat(60));

  await demoHubSpoke();
  await demoPipeline();
  await demoCompetitive();
  await demoSupervisor();

  console.log('\n' + '═'.repeat(60));
  console.log('\n📊 PATTERN SELECTION GUIDE:');
  console.log(`
  Hub-Spoke:    Independent parallel tasks (code review, multi-aspect analysis)
  Pipeline:     Sequential dependencies (data → analysis → report)
  Competitive:  Exploring alternatives (architecture decisions, A/B solutions)
  Supervisor:   Quality assurance (code review with revisions, iterative refinement)
  `);
}

main().catch(console.error);
