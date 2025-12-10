# Module 06: Deployment

> Take your agents from development to production

## Learning Objectives

By the end of this module, you'll understand:
- Docker containerization for agents
- Serverless deployment (AWS Lambda, Cloud Functions)
- Cloud provider integration (Bedrock, Vertex AI)
- Environment configuration
- Security best practices

## Deployment Options Overview

| Option | Best For | Latency | Cost | Complexity |
|--------|----------|---------|------|------------|
| Local | Development | Low | Free* | Low |
| Docker | Self-hosted | Low | Variable | Medium |
| Serverless | Event-driven | Medium | Pay-per-use | Medium |
| Kubernetes | High availability | Low | High | High |
| Managed (Bedrock/Vertex) | Enterprise | Low | Premium | Low |

*API costs still apply

## Option 1: Docker Deployment

### Basic Dockerfile

```dockerfile
FROM node:20-slim

# Install Claude Code CLI
RUN npm install -g @anthropic-ai/claude-code

# Set working directory
WORKDIR /app

# Copy your agent code
COPY package*.json ./
RUN npm ci --production

COPY . .

# Environment variables (set at runtime, not build time!)
# ANTHROPIC_API_KEY - set via docker run -e

# Default command
CMD ["node", "dist/agent.js"]
```

### Docker Compose for Development

```yaml
version: '3.8'
services:
  agent:
    build: .
    volumes:
      - ./src:/app/src
      - ./projects:/projects  # Mount project directories
    environment:
      - ANTHROPIC_API_KEY=${ANTHROPIC_API_KEY}
      - NODE_ENV=development
    ports:
      - "3000:3000"  # If running HTTP server
```

### Production Docker Setup

```dockerfile
FROM node:20-slim AS builder
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:20-slim
RUN npm install -g @anthropic-ai/claude-code
WORKDIR /app
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package*.json ./
RUN npm ci --production

# Security: Non-root user
RUN useradd -m agent
USER agent

CMD ["node", "dist/agent.js"]
```

## Option 2: Serverless (AWS Lambda)

### Lambda Handler

```typescript
import { query } from '@anthropic-ai/claude-code';

export async function handler(event: any) {
  const { prompt, options } = JSON.parse(event.body);

  const messages = [];
  for await (const msg of query({
    prompt,
    options: {
      ...options,
      maxTurns: 10,      // Limit for Lambda timeout
      maxBudgetUsd: 1.00 // Cost protection
    }
  })) {
    messages.push(msg);
  }

  const result = messages.find(m => m.type === 'result');

  return {
    statusCode: 200,
    body: JSON.stringify({
      success: result?.subtype === 'success',
      result: result?.result,
      cost: result?.total_cost_usd
    })
  };
}
```

### serverless.yml

```yaml
service: claude-agent

provider:
  name: aws
  runtime: nodejs20.x
  timeout: 300  # 5 minutes max
  memorySize: 1024
  environment:
    ANTHROPIC_API_KEY: ${ssm:/claude/api-key}

functions:
  agent:
    handler: dist/handler.handler
    events:
      - http:
          path: /query
          method: post
```

### Lambda Limitations

- **Timeout**: 15 minutes max (use Step Functions for longer)
- **Cold starts**: First invocation is slow
- **Stateless**: Must persist state externally
- **Package size**: 50MB zipped limit

## Option 3: Cloud Provider Integration

### AWS Bedrock

```typescript
// Use AWS Bedrock instead of Anthropic API
process.env.CLAUDE_CODE_USE_BEDROCK = '1';
process.env.AWS_REGION = 'us-east-1';
// Uses IAM credentials automatically

import { query } from '@anthropic-ai/claude-code';

// Works the same, routes through Bedrock
for await (const msg of query({ prompt: "..." })) {
  // ...
}
```

### Google Vertex AI

```typescript
// Use Google Vertex AI
process.env.CLAUDE_USE_VERTEX = '1';
process.env.GOOGLE_CLOUD_PROJECT = 'my-project';
process.env.GOOGLE_CLOUD_REGION = 'us-central1';
// Uses Application Default Credentials

import { query } from '@anthropic-ai/claude-code';
// Routes through Vertex AI
```

### Microsoft Foundry

```typescript
process.env.CLAUDE_USE_FOUNDRY = '1';
// Uses Azure credentials
```

## Environment Configuration

### Development (.env.development)

```bash
ANTHROPIC_API_KEY=sk-ant-dev-xxx
NODE_ENV=development
LOG_LEVEL=debug
MAX_BUDGET_USD=10.00
```

### Production (.env.production)

```bash
# Use secrets manager, not .env in production!
NODE_ENV=production
LOG_LEVEL=info
MAX_BUDGET_USD=100.00
RATE_LIMIT_RPM=60
```

### Configuration Module

```typescript
interface AgentConfig {
  apiKey: string;
  maxBudget: number;
  maxTurns: number;
  model: 'haiku' | 'sonnet' | 'opus';
  environment: 'development' | 'production';
}

function loadConfig(): AgentConfig {
  return {
    apiKey: process.env.ANTHROPIC_API_KEY!,
    maxBudget: parseFloat(process.env.MAX_BUDGET_USD || '1.00'),
    maxTurns: parseInt(process.env.MAX_TURNS || '10'),
    model: (process.env.DEFAULT_MODEL || 'sonnet') as AgentConfig['model'],
    environment: (process.env.NODE_ENV || 'development') as AgentConfig['environment']
  };
}
```

## Security Best Practices

### 1. Never Commit Secrets

```gitignore
# .gitignore
.env
.env.*
*.pem
credentials.json
```

### 2. Use Secrets Managers

```typescript
// AWS Secrets Manager
import { SecretsManager } from '@aws-sdk/client-secrets-manager';

async function getApiKey(): Promise<string> {
  const client = new SecretsManager({ region: 'us-east-1' });
  const secret = await client.getSecretValue({ SecretId: 'claude-api-key' });
  return secret.SecretString!;
}
```

### 3. Sandboxed Execution

```typescript
// Run with sandbox for untrusted operations
query({
  prompt: "...",
  options: {
    sandbox: {
      enabled: true,
      autoAllowBashIfSandboxed: true,
      network: {
        allowLocalBinding: false,
        allowUnixSockets: []
      }
    }
  }
});
```

### 4. Principle of Least Privilege

```typescript
// Give agents only the tools they need
options: {
  allowedTools: ['Read', 'Grep'],  // No Write, no Bash
}
```

## Health Checks & Monitoring

### Health Check Endpoint

```typescript
app.get('/health', async (req, res) => {
  try {
    // Verify API connectivity
    await anthropic.messages.create({
      model: 'claude-3-haiku-20240307',
      max_tokens: 10,
      messages: [{ role: 'user', content: 'ping' }]
    });

    res.json({
      status: 'healthy',
      timestamp: new Date().toISOString()
    });
  } catch (error) {
    res.status(503).json({
      status: 'unhealthy',
      error: error.message
    });
  }
});
```

### Metrics to Track

```typescript
// Prometheus-style metrics
const metrics = {
  queries_total: new Counter('agent_queries_total'),
  query_duration: new Histogram('agent_query_duration_seconds'),
  query_cost: new Histogram('agent_query_cost_usd'),
  errors_total: new Counter('agent_errors_total')
};
```

## Exercises

1. **Docker Deploy** - Containerize an agent
2. **Lambda Handler** - Create serverless agent
3. **Health Check** - Add monitoring endpoint
4. **Secrets Management** - Integrate with secrets manager

## Common Gotchas

1. **Lambda timeout** - Agent tasks can exceed 15 min limit
2. **Cold starts** - First Lambda invocation is slow
3. **Missing CLI** - Container needs `@anthropic-ai/claude-code` installed
4. **Sandbox restrictions** - Some operations blocked in sandbox mode

## Next Steps

Once deployed, move to [Module 07: Advanced](../07-advanced/) for hooks, permissions, and structured outputs.
