/**
 * 01-initializer-worker.ts
 *
 * The Initializer + Worker pattern for long-running tasks.
 * This is THE production pattern for multi-session work.
 *
 * Run: bun run 05-production-patterns/examples/01-initializer-worker.ts
 */

import { query, type QueryOptions } from '@anthropic-ai/claude-code';
import { existsSync, readFileSync, writeFileSync } from 'fs';

// ============================================
// CONSTANTS
// ============================================

const PROGRESS_FILE = 'claude-progress.txt';
const INIT_SCRIPT = 'init.sh';

// ============================================
// INITIALIZER AGENT
// Runs once at the start of a new task
// ============================================

const initializerPrompt = `You are the INITIALIZER AGENT. Your job is to set up everything needed for a long-running task.

## Your Responsibilities

1. **Create init.sh**
   - Environment setup commands
   - Dependency installation
   - Any pre-requisites

2. **Create claude-progress.txt**
   Use this exact format:
   \`\`\`
   # Task: [Task description]
   # Status: IN_PROGRESS
   # Last Updated: [ISO timestamp]
   # Estimated Steps: [number]

   ## Implementation Plan
   [Detailed step-by-step plan]

   ## Completed
   (none yet)

   ## In Progress
   - [ ] Step 1: [First step]

   ## Pending
   - [ ] Step 2: [Second step]
   - [ ] Step 3: [Continue...]

   ## Key Decisions
   (to be filled as work progresses)

   ## Blockers
   None
   \`\`\`

3. **Make initial git commit**
   - Stage the created files
   - Commit with message: "chore: initialize task - [brief description]"

## Important
- Be thorough in the plan - it saves time later
- Break work into small, checkpointable steps
- Each step should be completable in ~5 minutes
`;

const initializerAgents: QueryOptions['agents'] = {
  'initializer': {
    description: 'Sets up new tasks with progress file, init script, and initial commit',
    prompt: initializerPrompt,
    tools: ['Read', 'Write', 'Bash', 'Glob'],
    model: 'sonnet'
  }
};

// ============================================
// WORKER AGENT
// Runs in subsequent sessions to continue work
// ============================================

const workerPrompt = `You are the WORKER AGENT. Your job is to continue work on an existing task.

## Your Workflow

1. **Read claude-progress.txt** to understand:
   - What's been done (Completed section)
   - What you're working on (In Progress section)
   - What's next (Pending section)

2. **Continue from the current step**
   - Read any relevant files
   - Make necessary changes
   - Test your changes

3. **Update claude-progress.txt** after each step:
   - Move completed items to Completed (with commit hash)
   - Update In Progress with current status
   - Add any decisions made to Key Decisions
   - Note any blockers

4. **Commit frequently**
   - After each completed step
   - Message format: "feat/fix/refactor: brief description"

## Important Rules
- NEVER skip reading the progress file first
- ALWAYS update progress after completing a step
- COMMIT before moving to next step
- If blocked, update Blockers section and stop
`;

const workerAgents: QueryOptions['agents'] = {
  'worker': {
    description: 'Continues work on existing tasks, reads progress file, updates checkpoints',
    prompt: workerPrompt,
    tools: ['Read', 'Write', 'Edit', 'Bash', 'Glob', 'Grep'],
    model: 'sonnet'
  }
};

// ============================================
// TASK RUNNER
// ============================================

async function initializeTask(taskDescription: string) {
  console.log('🚀 INITIALIZER AGENT\n');
  console.log(`Task: ${taskDescription}\n`);
  console.log('═'.repeat(60));

  for await (const msg of query({
    prompt: `Initialize a new task: "${taskDescription}"

Use the initializer agent to:
1. Create init.sh with any setup needed
2. Create claude-progress.txt with detailed plan
3. Make initial git commit

Be thorough - this plan guides all future work.`,
    options: {
      cwd: process.cwd(),
      agents: initializerAgents,
      maxTurns: 10
    }
  })) {
    if (msg.type === 'assistant' && msg.content) {
      console.log(`\n${msg.content}`);
    }

    if (msg.type === 'result') {
      console.log(`\n✅ Initialization complete: $${msg.total_cost_usd.toFixed(4)}`);
    }
  }
}

async function continueTask() {
  console.log('👷 WORKER AGENT\n');
  console.log('Continuing existing task...\n');
  console.log('═'.repeat(60));

  // Check for progress file
  if (!existsSync(PROGRESS_FILE)) {
    console.log('❌ No progress file found. Run initializer first.');
    return;
  }

  // Show current status
  const progress = readFileSync(PROGRESS_FILE, 'utf-8');
  const statusMatch = progress.match(/# Status: (\w+)/);
  const status = statusMatch ? statusMatch[1] : 'UNKNOWN';
  console.log(`Current status: ${status}\n`);

  if (status === 'COMPLETED') {
    console.log('✅ Task already completed!');
    return;
  }

  for await (const msg of query({
    prompt: `Continue working on the task.

Use the worker agent to:
1. Read claude-progress.txt
2. Continue from the current step
3. Update progress and commit

Work on ONE step, then report status.`,
    options: {
      cwd: process.cwd(),
      agents: workerAgents,
      maxTurns: 15
    }
  })) {
    if (msg.type === 'assistant' && msg.content) {
      console.log(`\n${msg.content}`);
    }

    if (msg.type === 'result') {
      console.log(`\n✅ Work session complete: $${msg.total_cost_usd.toFixed(4)}`);
    }
  }
}

async function checkStatus() {
  console.log('📊 TASK STATUS\n');

  if (!existsSync(PROGRESS_FILE)) {
    console.log('No active task. Run with --init to start.');
    return;
  }

  const progress = readFileSync(PROGRESS_FILE, 'utf-8');
  console.log(progress);
}

// ============================================
// CLI INTERFACE
// ============================================

async function main() {
  const args = process.argv.slice(2);
  const command = args[0];

  switch (command) {
    case '--init':
      const task = args.slice(1).join(' ') || 'Refactor the codebase for better maintainability';
      await initializeTask(task);
      break;

    case '--continue':
      await continueTask();
      break;

    case '--status':
      await checkStatus();
      break;

    default:
      console.log(`
Initializer + Worker Pattern

Usage:
  bun run 01-initializer-worker.ts --init <task description>
  bun run 01-initializer-worker.ts --continue
  bun run 01-initializer-worker.ts --status

Examples:
  --init "Add user authentication to the app"
  --init "Migrate database to PostgreSQL"
  --continue  (resumes current task)
  --status    (shows progress)
`);
  }
}

main().catch(console.error);

/**
 * WHY THIS PATTERN WORKS:
 *
 * 1. PERSISTENCE: Progress file survives session ends
 * 2. CHECKPOINTS: Git commits allow recovery
 * 3. CLARITY: Worker always knows where to start
 * 4. EFFICIENCY: Plan is in file, not context
 * 5. RELIABILITY: Can resume after crashes/interruptions
 */
