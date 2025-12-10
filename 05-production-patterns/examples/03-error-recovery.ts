/**
 * 03-error-recovery.ts
 *
 * Production-grade error handling and recovery patterns.
 * Build resilient agents that handle real-world failures.
 *
 * Run: bun run 05-production-patterns/examples/03-error-recovery.ts
 */

import { query, type SDKMessage } from '@anthropic-ai/claude-code';

// ============================================
// RETRY UTILITIES
// ============================================

interface RetryOptions {
  maxRetries: number;
  baseDelay: number;
  maxDelay: number;
  shouldRetry?: (error: any) => boolean;
}

const defaultRetryOptions: RetryOptions = {
  maxRetries: 3,
  baseDelay: 1000,
  maxDelay: 30000,
  shouldRetry: (error) => {
    // Retry on transient errors
    const retryable = [
      'ECONNRESET',
      'ETIMEDOUT',
      'ENOTFOUND',
      'rate_limit',
      'overloaded'
    ];
    return retryable.some(code =>
      error.message?.includes(code) || error.code === code
    );
  }
};

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function withRetry<T>(
  fn: () => Promise<T>,
  options: Partial<RetryOptions> = {}
): Promise<T> {
  const opts = { ...defaultRetryOptions, ...options };

  for (let attempt = 0; attempt < opts.maxRetries; attempt++) {
    try {
      return await fn();
    } catch (error: any) {
      const isLastAttempt = attempt === opts.maxRetries - 1;
      const shouldRetry = opts.shouldRetry?.(error) ?? true;

      if (isLastAttempt || !shouldRetry) {
        throw error;
      }

      // Exponential backoff with jitter
      const delay = Math.min(
        opts.baseDelay * Math.pow(2, attempt) + Math.random() * 1000,
        opts.maxDelay
      );

      console.log(`⚠️  Retry ${attempt + 1}/${opts.maxRetries} in ${Math.round(delay)}ms`);
      console.log(`   Error: ${error.message}`);

      await sleep(delay);
    }
  }

  throw new Error('Unreachable');
}

// ============================================
// CHECKPOINT SYSTEM
// ============================================

interface Checkpoint {
  id: string;
  step: number;
  data: any;
  timestamp: string;
  canResume: boolean;
}

class CheckpointManager {
  private checkpoints: Map<string, Checkpoint> = new Map();

  save(taskId: string, step: number, data: any): void {
    this.checkpoints.set(taskId, {
      id: taskId,
      step,
      data,
      timestamp: new Date().toISOString(),
      canResume: true
    });
    console.log(`💾 Checkpoint saved: step ${step}`);
  }

  load(taskId: string): Checkpoint | null {
    return this.checkpoints.get(taskId) || null;
  }

  invalidate(taskId: string): void {
    const cp = this.checkpoints.get(taskId);
    if (cp) {
      cp.canResume = false;
    }
  }

  clear(taskId: string): void {
    this.checkpoints.delete(taskId);
  }
}

// ============================================
// GRACEFUL DEGRADATION
// ============================================

interface AnalysisResult {
  type: 'full' | 'quick' | 'partial' | 'failed';
  findings: string[];
  coverage: number;
}

async function analyzeWithDegradation(
  files: string[],
  maxBudget: number
): Promise<AnalysisResult> {

  // Try full analysis
  try {
    console.log('🔍 Attempting full analysis...');

    const findings: string[] = [];
    for await (const msg of query({
      prompt: `Perform comprehensive analysis of these files: ${files.join(', ')}`,
      options: {
        cwd: process.cwd(),
        maxBudgetUsd: maxBudget,
        maxTurns: 20
      }
    })) {
      if (msg.type === 'result') {
        if (msg.subtype === 'success') {
          return {
            type: 'full',
            findings: [msg.result],
            coverage: 100
          };
        }
      }
    }
  } catch (error: any) {
    console.log(`⚠️  Full analysis failed: ${error.message}`);
  }

  // Fall back to quick analysis
  try {
    console.log('🔍 Falling back to quick analysis...');

    for await (const msg of query({
      prompt: `Quick scan of: ${files.slice(0, 3).join(', ')}. List major issues only.`,
      options: {
        cwd: process.cwd(),
        maxBudgetUsd: maxBudget * 0.3,
        maxTurns: 5,
        model: 'haiku'
      }
    })) {
      if (msg.type === 'result' && msg.subtype === 'success') {
        return {
          type: 'quick',
          findings: [msg.result],
          coverage: Math.round((3 / files.length) * 100)
        };
      }
    }
  } catch (error: any) {
    console.log(`⚠️  Quick analysis failed: ${error.message}`);
  }

  // Return partial results
  console.log('⚠️  Returning partial results');
  return {
    type: 'partial',
    findings: ['Analysis incomplete due to errors'],
    coverage: 0
  };
}

// ============================================
// CIRCUIT BREAKER
// ============================================

enum CircuitState {
  CLOSED = 'CLOSED',     // Normal operation
  OPEN = 'OPEN',         // Failing, reject calls
  HALF_OPEN = 'HALF_OPEN' // Testing if recovered
}

class CircuitBreaker {
  private state: CircuitState = CircuitState.CLOSED;
  private failures: number = 0;
  private lastFailure: number = 0;

  constructor(
    private failureThreshold: number = 3,
    private resetTimeout: number = 60000
  ) {}

  async execute<T>(fn: () => Promise<T>): Promise<T> {
    // Check if we should reset
    if (this.state === CircuitState.OPEN) {
      const elapsed = Date.now() - this.lastFailure;
      if (elapsed >= this.resetTimeout) {
        console.log('🔄 Circuit breaker: attempting reset');
        this.state = CircuitState.HALF_OPEN;
      } else {
        throw new Error(`Circuit breaker OPEN. Retry in ${Math.round((this.resetTimeout - elapsed) / 1000)}s`);
      }
    }

    try {
      const result = await fn();

      // Success - reset state
      if (this.state === CircuitState.HALF_OPEN) {
        console.log('✅ Circuit breaker: reset to CLOSED');
      }
      this.state = CircuitState.CLOSED;
      this.failures = 0;

      return result;
    } catch (error) {
      this.failures++;
      this.lastFailure = Date.now();

      if (this.failures >= this.failureThreshold) {
        console.log(`🔴 Circuit breaker: OPEN after ${this.failures} failures`);
        this.state = CircuitState.OPEN;
      }

      throw error;
    }
  }

  getState(): CircuitState {
    return this.state;
  }
}

// ============================================
// DEMO
// ============================================

async function demoRetryPattern() {
  console.log('📌 Demo 1: Retry with Exponential Backoff\n');

  let attempts = 0;

  try {
    await withRetry(async () => {
      attempts++;
      console.log(`Attempt ${attempts}...`);

      // Simulate transient failure
      if (attempts < 3) {
        throw new Error('ECONNRESET: Connection reset');
      }

      return 'Success!';
    }, {
      maxRetries: 5,
      baseDelay: 500
    });

    console.log('✅ Operation succeeded after retries\n');
  } catch (error: any) {
    console.log(`❌ Operation failed: ${error.message}\n`);
  }
}

async function demoCheckpointPattern() {
  console.log('📌 Demo 2: Checkpoint-Based Recovery\n');

  const checkpoints = new CheckpointManager();
  const taskId = 'analysis-task-001';

  // Simulate multi-step task
  const steps = ['discover', 'analyze', 'report'];

  // Check for existing checkpoint
  let checkpoint = checkpoints.load(taskId);
  let startStep = checkpoint?.canResume ? checkpoint.step : 0;

  if (checkpoint?.canResume) {
    console.log(`📂 Resuming from step ${startStep + 1}\n`);
  }

  for (let i = startStep; i < steps.length; i++) {
    console.log(`  Step ${i + 1}: ${steps[i]}...`);

    // Save checkpoint after each step
    checkpoints.save(taskId, i + 1, { completedSteps: steps.slice(0, i + 1) });
  }

  checkpoints.clear(taskId);
  console.log('✅ Task complete, checkpoint cleared\n');
}

async function demoGracefulDegradation() {
  console.log('📌 Demo 3: Graceful Degradation\n');

  const files = ['file1.ts', 'file2.ts', 'file3.ts', 'file4.ts', 'file5.ts'];

  console.log(`Analyzing ${files.length} files with degradation fallbacks...`);

  // This would make actual API calls in real usage
  const result: AnalysisResult = {
    type: 'quick',
    findings: ['Demo: Would analyze files with fallback'],
    coverage: 60
  };

  console.log(`Result type: ${result.type}`);
  console.log(`Coverage: ${result.coverage}%\n`);
}

async function demoCircuitBreaker() {
  console.log('📌 Demo 4: Circuit Breaker\n');

  const breaker = new CircuitBreaker(3, 5000);

  for (let i = 0; i < 5; i++) {
    try {
      await breaker.execute(async () => {
        // Simulate failures
        if (i < 3) throw new Error('Service unavailable');
        return 'ok';
      });
      console.log(`  Call ${i + 1}: Success`);
    } catch (error: any) {
      console.log(`  Call ${i + 1}: ${error.message}`);
    }

    console.log(`  Circuit state: ${breaker.getState()}`);
  }
}

async function main() {
  console.log('🛡️  Error Recovery Patterns\n');
  console.log('═'.repeat(60));

  await demoRetryPattern();
  console.log('─'.repeat(60));

  await demoCheckpointPattern();
  console.log('─'.repeat(60));

  await demoGracefulDegradation();
  console.log('─'.repeat(60));

  await demoCircuitBreaker();

  console.log('\n' + '═'.repeat(60));
  console.log('\n📊 PATTERN SUMMARY:');
  console.log(`
  RETRY:           Transient failures (network, rate limits)
  CHECKPOINT:      Long tasks, session interruptions
  DEGRADATION:     Budget/time constraints, partial results OK
  CIRCUIT BREAKER: Prevent cascade failures, protect resources
  `);
}

main().catch(console.error);
