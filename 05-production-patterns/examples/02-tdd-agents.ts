/**
 * 02-tdd-agents.ts
 *
 * Test-Driven Development with specialized agents.
 * Tests are written first, then implementation makes them pass.
 *
 * Run: bun run 05-production-patterns/examples/02-tdd-agents.ts
 */

import { query, type QueryOptions } from '@anthropic-ai/claude-code';

// ============================================
// TDD AGENTS
// ============================================

const tddAgents: QueryOptions['agents'] = {
  // AGENT 1: Test Writer
  // Writes tests BEFORE implementation exists
  'test-writer': {
    description: 'Writes comprehensive tests before implementation. Use to define expected behavior.',
    prompt: `You are a TEST WRITER following strict TDD principles.

## Your Rules
1. Write tests for functionality that DOES NOT EXIST YET
2. Tests should define expected behavior clearly
3. Cover happy path, edge cases, and error cases
4. Use descriptive test names: "should [expected behavior] when [condition]"
5. Tests must be runnable and will initially FAIL

## Output Format
Provide complete test file with:
- Clear describe/it blocks
- Good test isolation
- Meaningful assertions
- Comments explaining each test case

## Important
- NEVER implement the actual functionality
- Tests define the CONTRACT for implementer
- Be thorough - implementation will ONLY do what tests require`,
    tools: ['Read', 'Write', 'Glob'],
    model: 'sonnet'
  },

  // AGENT 2: Test Runner
  // Runs tests and reports results
  'test-runner': {
    description: 'Runs test suite and reports pass/fail status. Use to verify implementation.',
    prompt: `You are a TEST RUNNER.

## Your Job
1. Run the test suite
2. Report results clearly:
   - Number passing
   - Number failing
   - Details of failures

## Output Format
\`\`\`
Tests: X passing, Y failing

Failures:
1. [test name]: [error message]
2. [test name]: [error message]
\`\`\`

## Important
- Run ALL tests, not just new ones
- Report exact error messages
- Don't fix anything - just report`,
    tools: ['Bash', 'Read'],
    model: 'haiku'
  },

  // AGENT 3: Implementer
  // Makes tests pass WITHOUT modifying tests
  'implementer': {
    description: 'Implements code to make failing tests pass. NEVER modifies tests.',
    prompt: `You are an IMPLEMENTER following strict TDD principles.

## Your Rules
1. Read the failing tests to understand requirements
2. Implement ONLY what's needed to make tests pass
3. NEVER modify test files - they are the contract
4. Keep implementation simple - no premature optimization
5. If tests are unclear, implement the simplest solution

## Workflow
1. Read test file to understand expected behavior
2. Implement the minimum code to pass tests
3. Request test-runner to verify

## Important
- Tests define the contract - follow it exactly
- If a test seems wrong, still make it pass (flag for review)
- Don't add features not covered by tests`,
    tools: ['Read', 'Write', 'Edit', 'Glob'],
    model: 'sonnet'
  },

  // AGENT 4: Reviewer
  // Reviews the final implementation
  'reviewer': {
    description: 'Reviews implementation for code quality after tests pass.',
    prompt: `You are a CODE REVIEWER for TDD implementations.

## Review Checklist
1. All tests pass
2. Implementation is clean and readable
3. No unnecessary complexity
4. Proper error handling
5. Good naming conventions
6. No obvious bugs

## Output Format
Provide:
- APPROVED or NEEDS CHANGES
- List of issues (if any)
- Suggestions for improvement

## Important
- Tests are the source of truth
- Focus on quality, not features
- Be constructive`,
    tools: ['Read', 'Grep'],
    model: 'sonnet'
  }
};

// ============================================
// TDD ORCHESTRATOR
// ============================================

async function runTDDCycle(featureDescription: string, testFile: string, implFile: string) {
  console.log('🔴🟢🔵 TDD Cycle\n');
  console.log(`Feature: ${featureDescription}`);
  console.log(`Test file: ${testFile}`);
  console.log(`Implementation: ${implFile}\n`);
  console.log('═'.repeat(60));

  // Phase 1: RED - Write failing tests
  console.log('\n📍 PHASE 1: RED (Write Failing Tests)\n');

  for await (const msg of query({
    prompt: `TDD Phase 1: Write tests

Feature: "${featureDescription}"
Test file: ${testFile}

Use test-writer to create comprehensive tests for this feature.
Tests should initially FAIL because implementation doesn't exist.

After writing tests, use test-runner to confirm they fail.`,
    options: {
      cwd: process.cwd(),
      agents: tddAgents,
      maxTurns: 10
    }
  })) {
    logPhaseOutput(msg, '🔴');
  }

  // Phase 2: GREEN - Make tests pass
  console.log('\n📍 PHASE 2: GREEN (Make Tests Pass)\n');

  for await (const msg of query({
    prompt: `TDD Phase 2: Implement to pass tests

Test file: ${testFile}
Implementation file: ${implFile}

Use implementer to:
1. Read the test file
2. Create implementation that makes tests pass
3. NEVER modify the test file

After implementing, use test-runner to verify all tests pass.`,
    options: {
      cwd: process.cwd(),
      agents: tddAgents,
      maxTurns: 15
    }
  })) {
    logPhaseOutput(msg, '🟢');
  }

  // Phase 3: REFACTOR - Review and improve
  console.log('\n📍 PHASE 3: REFACTOR (Review & Improve)\n');

  for await (const msg of query({
    prompt: `TDD Phase 3: Review implementation

Test file: ${testFile}
Implementation file: ${implFile}

Use reviewer to:
1. Check all tests still pass
2. Review code quality
3. Suggest improvements

If changes needed, use implementer to refactor (tests must still pass).`,
    options: {
      cwd: process.cwd(),
      agents: tddAgents,
      maxTurns: 10
    }
  })) {
    logPhaseOutput(msg, '🔵');
  }

  console.log('\n' + '═'.repeat(60));
  console.log('✅ TDD Cycle Complete!');
}

function logPhaseOutput(msg: any, emoji: string) {
  if (msg.type === 'assistant' && msg.tool_calls) {
    for (const tool of msg.tool_calls) {
      if (tool.name === 'Task') {
        console.log(`${emoji} Using: ${tool.input.subagent_type}`);
      }
    }
  }

  if (msg.type === 'assistant' && msg.content && !msg.tool_calls) {
    console.log(`\n${msg.content.slice(0, 500)}...`);
  }

  if (msg.type === 'result') {
    console.log(`\nPhase cost: $${msg.total_cost_usd.toFixed(4)}`);
  }
}

// ============================================
// EXAMPLE USAGE
// ============================================

async function main() {
  // Example: Implement a string utility
  await runTDDCycle(
    'A StringUtils class with methods: capitalize(), reverse(), and isPalindrome()',
    'src/string-utils.test.ts',
    'src/string-utils.ts'
  );
}

main().catch(console.error);

/**
 * TDD BENEFITS WITH AGENTS:
 *
 * 1. SEPARATION OF CONCERNS
 *    - Test writer focuses on requirements
 *    - Implementer focuses on making tests pass
 *    - Reviewer focuses on quality
 *
 * 2. CLEAR CONTRACT
 *    - Tests ARE the specification
 *    - No ambiguity in requirements
 *
 * 3. QUALITY ASSURANCE
 *    - Tests exist before code
 *    - Implementation is verified immediately
 *
 * 4. REVIEWABLE PROCESS
 *    - Each phase is auditable
 *    - Easy to see what was decided and why
 */
