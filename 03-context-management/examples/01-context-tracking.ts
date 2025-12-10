/**
 * 01-context-tracking.ts
 *
 * Monitor and understand context usage during agent operations.
 * Essential for optimizing costs and preventing context overflow.
 *
 * Run: bun run 03-context-management/examples/01-context-tracking.ts
 */

import { query, type SDKMessage } from '@anthropic-ai/claude-code';

// ============================================
// CONTEXT TRACKER
// ============================================

interface ContextSnapshot {
  turn: number;
  inputTokens: number;
  outputTokens: number;
  cacheTokens: number;
  totalTokens: number;
  costUsd: number;
  timestamp: Date;
}

class ContextTracker {
  private snapshots: ContextSnapshot[] = [];
  private turnCount = 0;

  recordTurn(msg: SDKMessage) {
    if (msg.type !== 'result') return;

    this.turnCount++;
    const snapshot: ContextSnapshot = {
      turn: this.turnCount,
      inputTokens: msg.usage.input_tokens,
      outputTokens: msg.usage.output_tokens,
      cacheTokens: msg.usage.cache_tokens || 0,
      totalTokens: msg.usage.input_tokens + msg.usage.output_tokens,
      costUsd: msg.total_cost_usd,
      timestamp: new Date()
    };

    this.snapshots.push(snapshot);
  }

  getReport(): string {
    if (this.snapshots.length === 0) return 'No data recorded';

    const latest = this.snapshots[this.snapshots.length - 1];
    const first = this.snapshots[0];

    const growth = this.snapshots.length > 1
      ? ((latest.inputTokens - first.inputTokens) / first.inputTokens * 100).toFixed(1)
      : '0';

    return `
╔══════════════════════════════════════════════╗
║           CONTEXT USAGE REPORT               ║
╠══════════════════════════════════════════════╣
║  Total Turns:        ${String(this.turnCount).padStart(10)}         ║
║  Input Tokens:       ${String(latest.inputTokens).padStart(10)}         ║
║  Output Tokens:      ${String(latest.outputTokens).padStart(10)}         ║
║  Cache Tokens:       ${String(latest.cacheTokens).padStart(10)}         ║
║  Context Growth:     ${String(growth + '%').padStart(10)}         ║
║  Total Cost:         ${String('$' + latest.costUsd.toFixed(4)).padStart(10)}         ║
╚══════════════════════════════════════════════╝

Context Window Usage (200K limit):
${'█'.repeat(Math.floor(latest.inputTokens / 200000 * 40))}${'░'.repeat(40 - Math.floor(latest.inputTokens / 200000 * 40))} ${(latest.inputTokens / 200000 * 100).toFixed(1)}%
`;
  }

  getGrowthChart(): string {
    const maxTokens = Math.max(...this.snapshots.map(s => s.inputTokens));
    const chartHeight = 10;
    const chartWidth = Math.min(this.snapshots.length, 40);

    let chart = '\nContext Growth Over Time:\n';
    for (let row = chartHeight; row >= 0; row--) {
      const threshold = (row / chartHeight) * maxTokens;
      let line = row === 0 ? '└' : '│';

      for (let col = 0; col < chartWidth; col++) {
        const idx = Math.floor(col / chartWidth * this.snapshots.length);
        const snapshot = this.snapshots[idx];
        line += snapshot && snapshot.inputTokens >= threshold ? '█' : ' ';
      }
      chart += line + '\n';
    }
    chart += '└' + '─'.repeat(chartWidth) + '\n';
    chart += ` Turn 1${' '.repeat(chartWidth - 10)}Turn ${this.turnCount}\n`;

    return chart;
  }
}

// ============================================
// DEMO: Multi-turn conversation with tracking
// ============================================

async function main() {
  console.log('📊 Context Tracking Demo\n');

  const tracker = new ContextTracker();

  // Simulate a multi-turn conversation
  const prompts = [
    "List all TypeScript files in the current directory",
    "Read the package.json file",
    "What dependencies does this project have?",
    "Summarize what this project does based on what you've seen",
    "What improvements would you suggest?"
  ];

  for (const [index, prompt] of prompts.entries()) {
    console.log(`\n${'─'.repeat(50)}`);
    console.log(`Turn ${index + 1}: ${prompt.slice(0, 50)}...`);
    console.log('─'.repeat(50));

    for await (const msg of query({
      prompt,
      options: {
        cwd: process.cwd(),
        maxTurns: 3,
        // Continue conversation for context accumulation
        continue: index > 0
      }
    })) {
      // Track system events
      if (msg.type === 'system') {
        if (msg.subtype === 'compact') {
          console.log('\n⚠️  COMPACTION TRIGGERED - Context was compressed');
        }
      }

      // Show assistant response (truncated)
      if (msg.type === 'assistant' && msg.content) {
        console.log(`\n💬 ${msg.content.slice(0, 200)}...`);
      }

      // Record metrics
      if (msg.type === 'result') {
        tracker.recordTurn(msg);
        console.log(`\n📈 Tokens this turn: ${msg.usage.input_tokens} in / ${msg.usage.output_tokens} out`);
      }
    }
  }

  // Final report
  console.log('\n' + '═'.repeat(50));
  console.log(tracker.getReport());
  console.log(tracker.getGrowthChart());
}

main().catch(console.error);

/**
 * KEY OBSERVATIONS:
 *
 * 1. Input tokens grow with each turn (conversation accumulates)
 * 2. Cache tokens increase as prompts become similar
 * 3. Output tokens vary based on response complexity
 * 4. Watch for compaction events (context limit approaching)
 *
 * OPTIMIZATION TIPS:
 * - Start fresh between unrelated tasks
 * - Use specific prompts to reduce output
 * - Leverage caching for repeated patterns
 * - Monitor growth rate to predict costs
 */
