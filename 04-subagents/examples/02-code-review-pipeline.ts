/**
 * 02-code-review-pipeline.ts
 *
 * Build a multi-agent code review system.
 * Real-world pattern used in production CI/CD pipelines.
 *
 * Run: bun run 04-subagents/examples/02-code-review-pipeline.ts
 */

import { query, type QueryOptions } from '@anthropic-ai/claude-code';

// ============================================
// CODE REVIEW AGENTS
// ============================================

const reviewAgents: QueryOptions['agents'] = {
  // Security Review Agent
  'security-reviewer': {
    description: 'Security expert that scans for vulnerabilities like injection, XSS, auth issues',
    prompt: `You are a security code reviewer. Your responsibilities:

## What to Check
- SQL/NoSQL injection vulnerabilities
- Cross-site scripting (XSS) risks
- Authentication/authorization flaws
- Sensitive data exposure
- Security misconfigurations
- Insecure dependencies

## Output Format
For each issue found:
1. **Severity**: Critical/High/Medium/Low
2. **Location**: file:line
3. **Issue**: Brief description
4. **Fix**: Recommended solution

If no issues found, state "No security issues detected" with brief explanation.`,
    tools: ['Read', 'Grep', 'Glob'],
    model: 'sonnet'  // Security needs good reasoning
  },

  // Performance Review Agent
  'performance-reviewer': {
    description: 'Performance expert that identifies bottlenecks, N+1 queries, memory issues',
    prompt: `You are a performance code reviewer. Your responsibilities:

## What to Check
- N+1 query patterns
- Unnecessary loops or iterations
- Memory leaks or excessive allocation
- Missing caching opportunities
- Blocking operations in async code
- Algorithmic complexity issues (O(n²) etc.)

## Output Format
For each issue:
1. **Impact**: High/Medium/Low
2. **Location**: file:line
3. **Issue**: What's slow and why
4. **Suggestion**: How to optimize

If no issues, state "No performance concerns" with brief note.`,
    tools: ['Read', 'Grep'],
    model: 'haiku'  // Performance patterns are often mechanical
  },

  // Style/Quality Review Agent
  'style-reviewer': {
    description: 'Code quality expert that checks style, patterns, maintainability',
    prompt: `You are a code quality reviewer. Your responsibilities:

## What to Check
- Code duplication
- Unclear naming
- Missing error handling
- Complex functions (too long, too many params)
- Inconsistent patterns
- Missing type annotations

## Output Format
For each issue:
1. **Category**: Duplication/Naming/Complexity/etc.
2. **Location**: file:line
3. **Issue**: What's wrong
4. **Suggestion**: How to improve

If code is clean, state "Code quality is good" with brief praise.`,
    tools: ['Read', 'Grep'],
    model: 'haiku'  // Style checks are straightforward
  },

  // Test Coverage Agent
  'test-reviewer': {
    description: 'Testing expert that checks test coverage and test quality',
    prompt: `You are a test quality reviewer. Your responsibilities:

## What to Check
- Missing test cases for edge cases
- Untested error paths
- Mock/stub quality
- Test isolation issues
- Missing integration tests
- Assertion quality

## Output Format
For each issue:
1. **Priority**: Must-have/Nice-to-have
2. **What to Test**: Description
3. **Why**: Risk of not testing

If coverage is good, state "Test coverage is adequate" with notes.`,
    tools: ['Read', 'Grep', 'Glob'],
    model: 'haiku'
  }
};

// ============================================
// ORCHESTRATOR PROMPT
// ============================================

function createReviewPrompt(targetPath: string): string {
  return `You are a senior engineering lead coordinating a code review.

## Target
Review the code in: ${targetPath}

## Review Process
1. First, use file-explorer patterns to understand the code structure
2. Run ALL review agents in parallel for efficiency:
   - security-reviewer
   - performance-reviewer
   - style-reviewer
   - test-reviewer

3. Collect all findings

## Final Report Format
Create a consolidated review report:

### 🔒 Security Review
[Findings from security-reviewer]

### ⚡ Performance Review
[Findings from performance-reviewer]

### 📝 Code Quality
[Findings from style-reviewer]

### 🧪 Test Coverage
[Findings from test-reviewer]

### Summary
- Critical issues: X
- Total findings: Y
- Recommendation: APPROVE / REQUEST CHANGES / BLOCK

Be thorough but concise. Focus on actionable feedback.`;
}

// ============================================
// RUN CODE REVIEW
// ============================================

async function runCodeReview(targetPath: string) {
  console.log('🔍 Multi-Agent Code Review Pipeline\n');
  console.log(`Target: ${targetPath}`);
  console.log('Agents: security, performance, style, test');
  console.log('═'.repeat(60) + '\n');

  const startTime = Date.now();
  let agentCount = 0;

  for await (const msg of query({
    prompt: createReviewPrompt(targetPath),
    options: {
      cwd: process.cwd(),
      agents: reviewAgents,
      maxTurns: 20,
      maxBudgetUsd: 2.00  // Cap cost for safety
    }
  })) {
    // Track subagent spawns
    if (msg.type === 'assistant' && msg.tool_calls) {
      for (const tool of msg.tool_calls) {
        if (tool.name === 'Task') {
          agentCount++;
          const agentType = tool.input.subagent_type;
          console.log(`🤖 [${agentCount}] Spawning: ${agentType}`);
        }
      }
    }

    // Show final report
    if (msg.type === 'assistant' && msg.content && !msg.tool_calls) {
      console.log('\n' + '─'.repeat(60));
      console.log('📋 CODE REVIEW REPORT');
      console.log('─'.repeat(60) + '\n');
      console.log(msg.content);
    }

    // Metrics
    if (msg.type === 'result') {
      const duration = ((Date.now() - startTime) / 1000).toFixed(1);

      console.log('\n' + '═'.repeat(60));
      console.log('📊 REVIEW METRICS');
      console.log('─'.repeat(60));
      console.log(`Duration:     ${duration}s`);
      console.log(`Agents used:  ${agentCount}`);
      console.log(`Total turns:  ${msg.num_turns}`);
      console.log(`Total cost:   $${msg.total_cost_usd.toFixed(4)}`);

      if (msg.modelUsage) {
        console.log('\nCost by model:');
        for (const [model, usage] of Object.entries(msg.modelUsage)) {
          console.log(`  ${model}: $${usage.costUSD.toFixed(4)}`);
        }
      }
    }
  }
}

// ============================================
// MAIN
// ============================================

async function main() {
  // Review the current project
  await runCodeReview('.');

  // Or specify a path:
  // await runCodeReview('./src');
}

main().catch(console.error);

/**
 * PRODUCTION TIPS:
 *
 * 1. Run in CI/CD on PR events
 * 2. Cache results by file hash
 * 3. Set strict budget limits
 * 4. Filter findings by severity
 * 5. Post results as PR comments
 *
 * INTEGRATION EXAMPLE:
 *
 * // GitHub Action
 * on: pull_request
 * steps:
 *   - run: bun run review.ts ${{ github.event.pull_request.changed_files }}
 *   - uses: actions/github-script
 *     with:
 *       script: // Post review as comment
 */
