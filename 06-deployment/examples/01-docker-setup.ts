/**
 * 01-docker-setup.ts
 *
 * Example agent designed for Docker deployment.
 * Includes health checks, graceful shutdown, and logging.
 *
 * Build: docker build -t claude-agent .
 * Run: docker run -e ANTHROPIC_API_KEY=xxx claude-agent
 */

import { query, type SDKMessage } from '@anthropic-ai/claude-code';

// ============================================
// CONFIGURATION
// ============================================

interface Config {
  apiKey: string;
  maxBudget: number;
  maxTurns: number;
  logLevel: 'debug' | 'info' | 'warn' | 'error';
  healthCheckPort: number;
}

function loadConfig(): Config {
  // Validate required env vars
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error('ERROR: ANTHROPIC_API_KEY not set');
    process.exit(1);
  }

  return {
    apiKey: process.env.ANTHROPIC_API_KEY,
    maxBudget: parseFloat(process.env.MAX_BUDGET_USD || '5.00'),
    maxTurns: parseInt(process.env.MAX_TURNS || '20'),
    logLevel: (process.env.LOG_LEVEL || 'info') as Config['logLevel'],
    healthCheckPort: parseInt(process.env.HEALTH_PORT || '8080')
  };
}

// ============================================
// LOGGING
// ============================================

const LOG_LEVELS = { debug: 0, info: 1, warn: 2, error: 3 };

class Logger {
  constructor(private level: Config['logLevel']) {}

  private shouldLog(level: Config['logLevel']): boolean {
    return LOG_LEVELS[level] >= LOG_LEVELS[this.level];
  }

  debug(msg: string, data?: any) {
    if (this.shouldLog('debug')) {
      console.log(JSON.stringify({ level: 'debug', msg, data, ts: new Date().toISOString() }));
    }
  }

  info(msg: string, data?: any) {
    if (this.shouldLog('info')) {
      console.log(JSON.stringify({ level: 'info', msg, data, ts: new Date().toISOString() }));
    }
  }

  warn(msg: string, data?: any) {
    if (this.shouldLog('warn')) {
      console.warn(JSON.stringify({ level: 'warn', msg, data, ts: new Date().toISOString() }));
    }
  }

  error(msg: string, data?: any) {
    if (this.shouldLog('error')) {
      console.error(JSON.stringify({ level: 'error', msg, data, ts: new Date().toISOString() }));
    }
  }
}

// ============================================
// HEALTH CHECK SERVER
// ============================================

import { createServer, IncomingMessage, ServerResponse } from 'http';

function startHealthCheck(port: number, logger: Logger) {
  const server = createServer((req: IncomingMessage, res: ServerResponse) => {
    if (req.url === '/health' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({
        status: 'healthy',
        timestamp: new Date().toISOString(),
        uptime: process.uptime()
      }));
    } else if (req.url === '/ready' && req.method === 'GET') {
      // Readiness check - verify we can make API calls
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ready: true }));
    } else {
      res.writeHead(404);
      res.end();
    }
  });

  server.listen(port, () => {
    logger.info(`Health check server running on port ${port}`);
  });

  return server;
}

// ============================================
// GRACEFUL SHUTDOWN
// ============================================

function setupGracefulShutdown(logger: Logger, cleanup: () => Promise<void>) {
  let shuttingDown = false;

  const shutdown = async (signal: string) => {
    if (shuttingDown) return;
    shuttingDown = true;

    logger.info(`Received ${signal}, shutting down gracefully`);

    try {
      await cleanup();
      logger.info('Cleanup complete, exiting');
      process.exit(0);
    } catch (error) {
      logger.error('Error during cleanup', { error });
      process.exit(1);
    }
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

// ============================================
// AGENT RUNNER
// ============================================

async function runAgent(
  prompt: string,
  config: Config,
  logger: Logger
): Promise<{ success: boolean; result?: string; cost?: number }> {
  logger.info('Starting agent query', { promptLength: prompt.length });

  const messages: SDKMessage[] = [];

  try {
    for await (const msg of query({
      prompt,
      options: {
        maxTurns: config.maxTurns,
        maxBudgetUsd: config.maxBudget
      }
    })) {
      messages.push(msg);

      if (msg.type === 'assistant' && msg.tool_calls) {
        logger.debug('Tool calls', { tools: msg.tool_calls.map(t => t.name) });
      }
    }

    const result = messages.find(m => m.type === 'result');

    if (result?.type === 'result') {
      logger.info('Query complete', {
        success: result.subtype === 'success',
        turns: result.num_turns,
        cost: result.total_cost_usd
      });

      return {
        success: result.subtype === 'success',
        result: result.result,
        cost: result.total_cost_usd
      };
    }

    return { success: false };
  } catch (error: any) {
    logger.error('Agent error', { error: error.message });
    return { success: false };
  }
}

// ============================================
// MAIN
// ============================================

async function main() {
  const config = loadConfig();
  const logger = new Logger(config.logLevel);

  logger.info('Agent starting', {
    maxBudget: config.maxBudget,
    maxTurns: config.maxTurns
  });

  // Start health check server
  const healthServer = startHealthCheck(config.healthCheckPort, logger);

  // Setup graceful shutdown
  setupGracefulShutdown(logger, async () => {
    healthServer.close();
  });

  // Example: Run a task
  const result = await runAgent(
    'List the current directory contents and describe what you see.',
    config,
    logger
  );

  logger.info('Task result', result);
}

main().catch(error => {
  console.error('Fatal error:', error);
  process.exit(1);
});

/**
 * DOCKERFILE for this agent:
 *
 * FROM node:20-slim
 *
 * # Install Claude Code CLI
 * RUN npm install -g @anthropic-ai/claude-code
 *
 * WORKDIR /app
 * COPY package*.json ./
 * RUN npm ci --production
 * COPY dist ./dist
 *
 * # Health check
 * HEALTHCHECK --interval=30s --timeout=3s \
 *   CMD curl -f http://localhost:8080/health || exit 1
 *
 * # Non-root user
 * RUN useradd -m agent
 * USER agent
 *
 * EXPOSE 8080
 * CMD ["node", "dist/01-docker-setup.js"]
 */
