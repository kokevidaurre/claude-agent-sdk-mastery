# Module 08: Notes & Implementation Tips

## Case Study Architecture Patterns

### CI/CD Code Review Bot

```
┌─────────────────────────────────────────────────────────┐
│                     CI PIPELINE                          │
│                                                          │
│  PR Event ───► Lambda/Action ───► Review Bot            │
│                                         │                │
│                    ┌────────────────────┴───────┐       │
│                    ▼                            ▼       │
│              ┌──────────┐                ┌──────────┐   │
│              │ Security │                │  Perf    │   │
│              │  Agent   │                │  Agent   │   │
│              └────┬─────┘                └────┬─────┘   │
│                   │                           │         │
│              ┌────┴───────────────────────────┘         │
│              ▼                                          │
│         Consolidated Report ───► PR Comment            │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

**Key Decisions:**
- Parallel agents for speed
- Budget cap per review ($2-5)
- Exit code based on verdict (for CI)
- Structured output for programmatic use

### Documentation Generator

```
┌─────────────────────────────────────────────────────────┐
│              INITIALIZER-WORKER PATTERN                  │
│                                                          │
│  init ───► Scanner ───► Plan ───► Progress File         │
│                                        │                 │
│  generate ───► Read Progress ◄─────────┘                │
│                     │                                    │
│                     ▼                                    │
│              ┌──────────────┐                           │
│              │ Pick Section │◄────────────┐             │
│              └──────┬───────┘             │             │
│                     │                      │             │
│                     ▼                      │             │
│              ┌──────────────┐             │             │
│              │ Doc Agent    │             │             │
│              │ (api/guide/  │             │             │
│              │  example)    │             │             │
│              └──────┬───────┘             │             │
│                     │                      │             │
│                     ▼                      │             │
│              ┌──────────────┐             │             │
│              │ Save & Update│─────────────┘             │
│              │ Progress     │  (loop until done)        │
│              └──────────────┘                           │
│                                                          │
└─────────────────────────────────────────────────────────┘
```

**Key Decisions:**
- Progress file enables resumption
- One section at a time (quality focus)
- Specialized agents for different doc types
- Incremental generation (cost control)

## Production Checklist

### Before Deploying Any Case Study

- [ ] API key in secrets manager (not env file)
- [ ] Budget limits set appropriately
- [ ] Error handling for all failure modes
- [ ] Logging configured for observability
- [ ] Rate limiting if public-facing
- [ ] Sandbox enabled if processing untrusted input
- [ ] Health check endpoint
- [ ] Graceful shutdown handler
- [ ] Cost tracking/alerting

### CI Integration Checklist

- [ ] Timeout configured (avoid hanging builds)
- [ ] Exit codes match CI expectations
- [ ] Secrets properly injected
- [ ] Output format compatible with CI
- [ ] Caching considered for repeated runs
- [ ] Parallel execution if supported

### CLI Tool Checklist

- [ ] Help text comprehensive
- [ ] Error messages actionable
- [ ] Progress visible to user
- [ ] Interruptible (Ctrl+C handling)
- [ ] Config file support for repeated use
- [ ] Output format options (text/json)

## Cost Optimization Tips

### For Code Review Bot

```typescript
// Use Haiku for simple checks
'performance': { model: 'haiku' },  // Pattern matching
'quality': { model: 'haiku' },      // Rule-based checks

// Use Sonnet for complex analysis
'security': { model: 'sonnet' },    // Needs reasoning

// Limit scope
maxTurns: 10,  // Per agent
maxBudgetUsd: 2.00,  // Total
```

### For Doc Generator

```typescript
// Scanner is cheap
'scanner': { model: 'haiku' },

// Doc writing needs quality
'api-documenter': { model: 'sonnet' },

// Process incrementally
// Generate one section per run
// Resume later if needed
```

## Extending Case Studies

### Adding a New Review Agent

```typescript
// 1. Define the agent
const newAgent = {
  'accessibility': {
    description: 'Checks for accessibility issues',
    prompt: `You are an accessibility reviewer...`,
    tools: ['Read', 'Grep'],
    model: 'haiku'
  }
};

// 2. Merge with existing
const allAgents = { ...reviewAgents, ...newAgent };

// 3. Update orchestrator prompt to include new agent
```

### Adding Output Formats

```typescript
// Support multiple output formats
function formatReport(content: string, format: 'markdown' | 'json' | 'sarif') {
  switch (format) {
    case 'markdown':
      return formatMarkdown(content);
    case 'json':
      return JSON.stringify(parseFindings(content));
    case 'sarif':
      return convertToSarif(content);  // Static analysis format
  }
}
```

### Adding Caching

```typescript
// Cache by file hash
import { createHash } from 'crypto';

function getFileHash(content: string): string {
  return createHash('sha256').update(content).digest('hex');
}

async function getCachedReview(file: string): Promise<Review | null> {
  const content = readFileSync(file, 'utf-8');
  const hash = getFileHash(content);
  return cache.get(`review:${hash}`);
}
```

## Common Issues & Solutions

### Issue: Review Takes Too Long

**Symptoms:** CI times out, costs too high
**Solutions:**
1. Reduce maxTurns per agent
2. Use Haiku for more agents
3. Limit files reviewed per run
4. Add caching for unchanged files

### Issue: Inconsistent Output Format

**Symptoms:** Parsing fails, reports vary
**Solutions:**
1. Use structured output schema
2. Add format examples to prompts
3. Post-process with regex fallbacks
4. Validate output before using

### Issue: Missing Context

**Symptoms:** Reviews miss obvious issues
**Solutions:**
1. Include more files in context
2. Add project-specific rules to prompt
3. Use CLAUDE.md for project context
4. Chain agents (analyzer → reviewer)

### Issue: Progress Lost on Crash

**Symptoms:** Restart from beginning
**Solutions:**
1. Save checkpoint after each step
2. Use atomic file writes
3. Add recovery logic on startup
4. Consider database for complex state

## Metrics to Track

```typescript
// Recommended metrics for case studies
interface CaseStudyMetrics {
  // Performance
  durationMs: number;
  turnsUsed: number;

  // Cost
  totalCostUsd: number;
  costByModel: Record<string, number>;

  // Quality
  issuesFound: number;
  falsePositiveRate?: number;

  // Reliability
  successRate: number;
  retriesNeeded: number;

  // Usage
  filesProcessed: number;
  tokensUsed: number;
}
```

## Future Enhancements

Ideas for extending these case studies:

1. **Code Review Bot**
   - Auto-fix simple issues
   - Learn from merged PRs
   - Custom rules per repository
   - Integration with issue trackers

2. **Documentation Generator**
   - Watch mode (auto-update on changes)
   - Multi-language support
   - Interactive examples (runnable)
   - Version diffing

3. **New Case Studies to Build**
   - Migration assistant (upgrade dependencies)
   - Test generator (from specifications)
   - Bug reproducer (from issue reports)
   - Code explainer (for onboarding)
