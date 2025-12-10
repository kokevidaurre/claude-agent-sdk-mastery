/**
 * 01-ci-code-review.ts
 *
 * Complete CI/CD code review bot implementation.
 * Runs multiple review agents in parallel and posts consolidated feedback.
 *
 * Usage:
 *   bun run 01-ci-code-review.ts --pr 123
 *   bun run 01-ci-code-review.ts --files "src/*.ts"
 *
 * Environment:
 *   ANTHROPIC_API_KEY - Required
 *   GITHUB_TOKEN - For posting PR comments (optional)
 */

import { query, type QueryOptions, type SDKMessage } from '@anthropic-ai/claude-code';

// ============================================
// CONFIGURATION
// ============================================

interface ReviewConfig {
  maxBudgetPerReview: number;
  maxTurnsPerAgent: number;
  parallelAgents: boolean;
  postToGitHub: boolean;
}

const defaultConfig: ReviewConfig = {
  maxBudgetPerReview: 2.00,
  maxTurnsPerAgent: 10,
  parallelAgents: true,
  postToGitHub: false
};

// ============================================
// REVIEW AGENTS
// ============================================

const reviewAgents: QueryOptions['agents'] = {
  'security': {
    description: 'Scans for security vulnerabilities',
    prompt: `You are a security code reviewer.

## Check For
- Injection vulnerabilities (SQL, NoSQL, command, XSS)
- Authentication/authorization flaws
- Sensitive data exposure
- Security misconfigurations
- Cryptographic weaknesses
- OWASP Top 10 issues

## Output Format
For each issue:
\`\`\`
**[SEVERITY]** Issue Title
- Location: file:line
- Description: What's wrong
- Risk: What could happen
- Fix: How to fix it
\`\`\`

If no issues: "✅ No security issues found"`,
    tools: ['Read', 'Grep', 'Glob'],
    model: 'sonnet'
  },

  'performance': {
    description: 'Identifies performance bottlenecks',
    prompt: `You are a performance code reviewer.

## Check For
- N+1 query patterns
- Unnecessary iterations
- Memory leaks
- Missing caching opportunities
- Blocking operations in async code
- O(n²) or worse algorithms

## Output Format
For each issue:
\`\`\`
**[IMPACT]** Issue Title
- Location: file:line
- Problem: What's slow
- Suggestion: How to optimize
\`\`\`

If no issues: "✅ No performance concerns"`,
    tools: ['Read', 'Grep'],
    model: 'haiku'
  },

  'quality': {
    description: 'Reviews code quality and maintainability',
    prompt: `You are a code quality reviewer.

## Check For
- Code duplication
- Complex functions (>50 lines, >5 params)
- Unclear naming
- Missing error handling
- Inconsistent patterns
- Dead code

## Output Format
For each issue:
\`\`\`
**[PRIORITY]** Issue Title
- Location: file:line
- Problem: What's wrong
- Improvement: How to fix
\`\`\`

If code is clean: "✅ Code quality looks good"`,
    tools: ['Read', 'Grep'],
    model: 'haiku'
  },

  'tests': {
    description: 'Evaluates test coverage and quality',
    prompt: `You are a test coverage reviewer.

## Check For
- Missing tests for new code
- Untested error paths
- Low-quality assertions
- Missing edge cases
- Integration test gaps

## Output Format
\`\`\`
**Test Coverage Analysis**
- New code tested: Yes/No/Partial
- Missing tests:
  - [List specific cases]
- Recommendations:
  - [List improvements]
\`\`\`

If coverage is good: "✅ Test coverage is adequate"`,
    tools: ['Read', 'Grep', 'Glob'],
    model: 'haiku'
  }
};

// ============================================
// STRUCTURED OUTPUT SCHEMA
// ============================================

const reviewOutputSchema = {
  type: 'object',
  properties: {
    security: {
      type: 'object',
      properties: {
        issues: { type: 'array', items: { type: 'object' } },
        passed: { type: 'boolean' },
        summary: { type: 'string' }
      }
    },
    performance: {
      type: 'object',
      properties: {
        issues: { type: 'array', items: { type: 'object' } },
        passed: { type: 'boolean' },
        summary: { type: 'string' }
      }
    },
    quality: {
      type: 'object',
      properties: {
        issues: { type: 'array', items: { type: 'object' } },
        passed: { type: 'boolean' },
        summary: { type: 'string' }
      }
    },
    tests: {
      type: 'object',
      properties: {
        issues: { type: 'array', items: { type: 'object' } },
        passed: { type: 'boolean' },
        summary: { type: 'string' }
      }
    },
    overallVerdict: {
      type: 'string',
      enum: ['APPROVE', 'REQUEST_CHANGES', 'COMMENT']
    },
    criticalIssues: { type: 'number' },
    totalIssues: { type: 'number' }
  },
  required: ['security', 'performance', 'quality', 'tests', 'overallVerdict']
};

// ============================================
// REVIEW RUNNER
// ============================================

interface ReviewResult {
  success: boolean;
  verdict: string;
  report: string;
  cost: number;
  duration: number;
}

async function runCodeReview(
  files: string[],
  config: ReviewConfig = defaultConfig
): Promise<ReviewResult> {
  const startTime = Date.now();
  let totalCost = 0;

  console.log('🔍 Starting Code Review\n');
  console.log(`Files: ${files.length}`);
  console.log(`Budget: $${config.maxBudgetPerReview}`);
  console.log('─'.repeat(60));

  // Orchestrator prompt
  const prompt = `You are the lead code reviewer coordinating a comprehensive review.

## Files to Review
${files.map(f => `- ${f}`).join('\n')}

## Review Process
1. Run ALL review agents in ${config.parallelAgents ? 'PARALLEL' : 'SEQUENCE'}:
   - security (check for vulnerabilities)
   - performance (check for bottlenecks)
   - quality (check code quality)
   - tests (check test coverage)

2. Collect all findings

3. Create a consolidated report with:
   - Section for each reviewer
   - Critical issues highlighted
   - Overall verdict (APPROVE, REQUEST_CHANGES, or COMMENT)

## Important
- Be thorough but concise
- Prioritize actionable feedback
- Include specific file:line references`;

  let report = '';
  let verdict = 'COMMENT';

  for await (const msg of query({
    prompt,
    options: {
      cwd: process.cwd(),
      agents: reviewAgents,
      maxTurns: config.maxTurnsPerAgent * 4 + 5,
      maxBudgetUsd: config.maxBudgetPerReview
    }
  })) {
    // Track agent spawns
    if (msg.type === 'assistant' && msg.tool_calls) {
      for (const tool of msg.tool_calls) {
        if (tool.name === 'Task') {
          console.log(`🤖 Running: ${tool.input.subagent_type}`);
        }
      }
    }

    // Capture final report
    if (msg.type === 'assistant' && msg.content && !msg.tool_calls) {
      report = msg.content;
    }

    // Get result
    if (msg.type === 'result') {
      totalCost = msg.total_cost_usd;

      // Determine verdict from report
      if (report.includes('REQUEST_CHANGES') || report.includes('Critical')) {
        verdict = 'REQUEST_CHANGES';
      } else if (report.includes('APPROVE') || !report.includes('issue')) {
        verdict = 'APPROVE';
      }
    }
  }

  const duration = Date.now() - startTime;

  // Format final report
  const finalReport = formatReport(report, verdict, totalCost, duration);

  console.log('\n' + '═'.repeat(60));
  console.log(finalReport);

  return {
    success: true,
    verdict,
    report: finalReport,
    cost: totalCost,
    duration
  };
}

function formatReport(
  content: string,
  verdict: string,
  cost: number,
  duration: number
): string {
  const header = `
# 🔍 Code Review Report

**Verdict**: ${verdict === 'APPROVE' ? '✅ APPROVE' : verdict === 'REQUEST_CHANGES' ? '❌ REQUEST CHANGES' : '💬 COMMENT'}
**Duration**: ${(duration / 1000).toFixed(1)}s
**Cost**: $${cost.toFixed(4)}

---
`;

  const footer = `
---
*🤖 Generated by Claude Agent SDK Code Review Bot*
`;

  return header + content + footer;
}

// ============================================
// GITHUB INTEGRATION (Optional)
// ============================================

async function postToGitHub(
  owner: string,
  repo: string,
  prNumber: number,
  report: string
): Promise<void> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    console.log('⚠️  GITHUB_TOKEN not set, skipping PR comment');
    return;
  }

  const response = await fetch(
    `https://api.github.com/repos/${owner}/${repo}/issues/${prNumber}/comments`,
    {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${token}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({ body: report })
    }
  );

  if (response.ok) {
    console.log('✅ Posted review to PR');
  } else {
    console.error('❌ Failed to post to GitHub:', await response.text());
  }
}

// ============================================
// CLI
// ============================================

async function main() {
  const args = process.argv.slice(2);

  if (args.includes('--help') || args.length === 0) {
    console.log(`
CI Code Review Bot

Usage:
  bun run 01-ci-code-review.ts --files "src/**/*.ts"
  bun run 01-ci-code-review.ts --pr 123 --repo owner/repo

Options:
  --files <glob>     Files to review
  --pr <number>      PR number (requires --repo)
  --repo <owner/repo> Repository
  --budget <usd>     Max budget (default: 2.00)

Environment:
  ANTHROPIC_API_KEY  Required
  GITHUB_TOKEN       For posting PR comments
`);
    return;
  }

  // Parse args
  const filesIdx = args.indexOf('--files');
  const files = filesIdx >= 0 ? [args[filesIdx + 1]] : ['*.ts'];

  const budgetIdx = args.indexOf('--budget');
  const budget = budgetIdx >= 0 ? parseFloat(args[budgetIdx + 1]) : 2.00;

  // Run review
  const result = await runCodeReview(files, {
    ...defaultConfig,
    maxBudgetPerReview: budget
  });

  // Post to GitHub if requested
  const prIdx = args.indexOf('--pr');
  const repoIdx = args.indexOf('--repo');

  if (prIdx >= 0 && repoIdx >= 0) {
    const prNumber = parseInt(args[prIdx + 1]);
    const [owner, repo] = args[repoIdx + 1].split('/');
    await postToGitHub(owner, repo, prNumber, result.report);
  }

  // Exit code based on verdict
  process.exit(result.verdict === 'REQUEST_CHANGES' ? 1 : 0);
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});
