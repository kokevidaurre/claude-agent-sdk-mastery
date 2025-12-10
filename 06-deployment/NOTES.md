# Module 06: Notes & Gotchas

## Docker Gotchas

### 1. Claude Code CLI Must Be Installed

```dockerfile
# ❌ WRONG - CLI not installed
FROM node:20-slim
COPY . .
CMD ["node", "agent.js"]
# Error: claude-code command not found

# ✅ CORRECT
FROM node:20-slim
RUN npm install -g @anthropic-ai/claude-code
COPY . .
CMD ["node", "agent.js"]
```

### 2. Working Directory Matters

```typescript
// Agent operates on cwd
query({
  prompt: "List files",
  options: {
    cwd: '/app/projects'  // Must exist in container
  }
});
```

```dockerfile
# Mount projects directory
docker run -v /host/projects:/app/projects claude-agent
```

### 3. Non-Root User Security

```dockerfile
# Create non-root user
RUN useradd -m agent
USER agent
# Now running as 'agent', not 'root'
```

## Serverless Gotchas

### 1. Lambda Timeout

```yaml
# Lambda max: 15 minutes
# API Gateway max: 29 seconds!

# For quick tasks
functions:
  quickAgent:
    timeout: 30  # 30 seconds

# For longer tasks - use async pattern
functions:
  startTask:
    timeout: 30  # Just starts task
  processTask:
    timeout: 900  # 15 min, triggered by SQS
```

### 2. Cold Starts

First invocation includes:
- Container creation: ~500ms
- Node.js startup: ~200ms
- SDK initialization: ~300ms

Total cold start: ~1-2 seconds

**Mitigation:**
```yaml
# Provisioned concurrency (costs more)
functions:
  agent:
    provisionedConcurrency: 2

# Or use warming
events:
  - schedule:
      rate: rate(5 minutes)
      input:
        warmup: true
```

### 3. Package Size

```bash
# Check size
du -sh node_modules/
# If > 50MB, you need to:
# 1. Use Lambda layers
# 2. Exclude dev dependencies
# 3. Bundle with esbuild/webpack
```

## Cloud Provider Integration

### AWS Bedrock Setup

```bash
# Required IAM permissions
{
  "Version": "2012-10-17",
  "Statement": [{
    "Effect": "Allow",
    "Action": [
      "bedrock:InvokeModel",
      "bedrock:InvokeModelWithResponseStream"
    ],
    "Resource": "arn:aws:bedrock:*::foundation-model/anthropic.*"
  }]
}
```

```typescript
// Enable Bedrock
process.env.CLAUDE_CODE_USE_BEDROCK = '1';
process.env.AWS_REGION = 'us-east-1';
// Uses IAM credentials (instance role, env vars, or config file)
```

### Vertex AI Setup

```bash
# Required GCP permissions
roles/aiplatform.user

# Or specific:
aiplatform.endpoints.predict
```

```typescript
process.env.CLAUDE_USE_VERTEX = '1';
process.env.GOOGLE_CLOUD_PROJECT = 'my-project';
process.env.GOOGLE_CLOUD_REGION = 'us-central1';
// Uses Application Default Credentials
```

## Security Checklist

### Secrets Management

```typescript
// ❌ NEVER
const API_KEY = 'sk-ant-xxx';  // Hardcoded
process.env.ANTHROPIC_API_KEY = 'sk-ant-xxx';  // In code

// ✅ ALWAYS
// AWS: SSM Parameter Store or Secrets Manager
const ssm = new SSMClient();
const apiKey = await ssm.send(new GetParameterCommand({
  Name: '/claude/api-key',
  WithDecryption: true
}));

// GCP: Secret Manager
// Azure: Key Vault
```

### API Key Rotation

```typescript
// Support rotation without restart
class ApiKeyProvider {
  private key: string;
  private lastFetch: number = 0;
  private ttl: number = 3600000; // 1 hour

  async getKey(): Promise<string> {
    if (Date.now() - this.lastFetch > this.ttl) {
      this.key = await fetchFromSecretsManager();
      this.lastFetch = Date.now();
    }
    return this.key;
  }
}
```

### Sandboxing in Production

```typescript
// For untrusted inputs
query({
  prompt: userInput,  // Could be malicious
  options: {
    sandbox: {
      enabled: true,
      // Restrict network
      network: {
        allowLocalBinding: false,
        allowUnixSockets: []
      },
      // Block dangerous commands
      excludedCommands: ['rm', 'mv', 'curl', 'wget']
    },
    // Restrict tools
    allowedTools: ['Read', 'Grep']  // No Write, no Bash
  }
});
```

## Monitoring Setup

### CloudWatch Metrics (AWS)

```typescript
import { CloudWatch } from '@aws-sdk/client-cloudwatch';

const cw = new CloudWatch();

async function recordMetrics(result: any) {
  await cw.putMetricData({
    Namespace: 'ClaudeAgent',
    MetricData: [
      {
        MetricName: 'QueryCost',
        Value: result.total_cost_usd,
        Unit: 'None'
      },
      {
        MetricName: 'QueryDuration',
        Value: result.duration_ms,
        Unit: 'Milliseconds'
      },
      {
        MetricName: 'QuerySuccess',
        Value: result.subtype === 'success' ? 1 : 0,
        Unit: 'Count'
      }
    ]
  });
}
```

### Structured Logging

```typescript
// JSON logs for CloudWatch/Datadog/etc.
console.log(JSON.stringify({
  level: 'info',
  event: 'query_complete',
  taskId: taskId,
  turns: result.num_turns,
  cost: result.total_cost_usd,
  success: result.subtype === 'success',
  timestamp: new Date().toISOString()
}));
```

### Alerting Rules

```yaml
# CloudWatch Alarm
- AlarmName: HighAgentCost
  MetricName: QueryCost
  Namespace: ClaudeAgent
  Threshold: 10.00
  ComparisonOperator: GreaterThanThreshold
  EvaluationPeriods: 1
  Period: 3600  # 1 hour

- AlarmName: HighErrorRate
  MetricName: QuerySuccess
  Namespace: ClaudeAgent
  Threshold: 0.9  # 90% success
  ComparisonOperator: LessThanThreshold
  Statistic: Average
```

## Cost Control

### Budget Alerts

```typescript
// In-code budget tracking
class BudgetTracker {
  private spent: number = 0;
  private budget: number;

  constructor(dailyBudget: number) {
    this.budget = dailyBudget;
    // Reset at midnight
    setInterval(() => this.spent = 0, 86400000);
  }

  async canSpend(estimated: number): Promise<boolean> {
    return this.spent + estimated < this.budget;
  }

  recordSpend(amount: number) {
    this.spent += amount;
    if (this.spent > this.budget * 0.8) {
      console.warn('Budget 80% consumed');
    }
  }
}
```

### Rate Limiting

```typescript
import Bottleneck from 'bottleneck';

const limiter = new Bottleneck({
  maxConcurrent: 5,       // Max parallel queries
  minTime: 200,           // Min 200ms between queries
  reservoir: 100,         // Max 100 queries
  reservoirRefreshAmount: 100,
  reservoirRefreshInterval: 60000  // Per minute
});

// Use limiter
const result = await limiter.schedule(() =>
  runAgent(prompt)
);
```

## Kubernetes Deployment

```yaml
# deployment.yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: claude-agent
spec:
  replicas: 3
  selector:
    matchLabels:
      app: claude-agent
  template:
    metadata:
      labels:
        app: claude-agent
    spec:
      containers:
      - name: agent
        image: your-registry/claude-agent:latest
        env:
        - name: ANTHROPIC_API_KEY
          valueFrom:
            secretKeyRef:
              name: claude-secrets
              key: api-key
        resources:
          requests:
            memory: "512Mi"
            cpu: "250m"
          limits:
            memory: "1Gi"
            cpu: "1000m"
        livenessProbe:
          httpGet:
            path: /health
            port: 8080
        readinessProbe:
          httpGet:
            path: /ready
            port: 8080
```
