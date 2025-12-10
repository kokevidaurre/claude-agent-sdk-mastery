/**
 * 02-structured-outputs.ts
 *
 * Get type-safe, validated JSON responses from agents.
 * Essential for building reliable integrations.
 *
 * Run: bun run 07-advanced/examples/02-structured-outputs.ts
 */

import { query } from '@anthropic-ai/claude-code';

// ============================================
// EXAMPLE 1: Code Analysis Output
// ============================================

interface CodeAnalysisResult {
  filename: string;
  language: string;
  metrics: {
    lines: number;
    functions: number;
    complexity: 'low' | 'medium' | 'high';
  };
  issues: Array<{
    severity: 'error' | 'warning' | 'info';
    line: number;
    message: string;
    suggestion?: string;
  }>;
  summary: string;
}

const codeAnalysisSchema = {
  type: 'object',
  properties: {
    filename: { type: 'string' },
    language: { type: 'string' },
    metrics: {
      type: 'object',
      properties: {
        lines: { type: 'number' },
        functions: { type: 'number' },
        complexity: { type: 'string', enum: ['low', 'medium', 'high'] }
      },
      required: ['lines', 'functions', 'complexity']
    },
    issues: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          severity: { type: 'string', enum: ['error', 'warning', 'info'] },
          line: { type: 'number' },
          message: { type: 'string' },
          suggestion: { type: 'string' }
        },
        required: ['severity', 'line', 'message']
      }
    },
    summary: { type: 'string' }
  },
  required: ['filename', 'language', 'metrics', 'issues', 'summary']
};

async function analyzeCode(filename: string): Promise<CodeAnalysisResult | null> {
  console.log(`📊 Analyzing: ${filename}\n`);

  for await (const msg of query({
    prompt: `Analyze the file ${filename} and provide a structured analysis.
Include:
- File metrics (lines, functions, complexity)
- Any issues found (with severity, line number, message)
- A brief summary`,
    options: {
      cwd: process.cwd(),
      outputFormat: {
        type: 'json_schema',
        schema: codeAnalysisSchema
      },
      maxTurns: 5
    }
  })) {
    if (msg.type === 'result' && msg.structured_output) {
      return msg.structured_output as CodeAnalysisResult;
    }
  }

  return null;
}

// ============================================
// EXAMPLE 2: Entity Extraction
// ============================================

interface ExtractedEntities {
  people: Array<{
    name: string;
    role?: string;
    organization?: string;
  }>;
  organizations: Array<{
    name: string;
    type?: string;
  }>;
  locations: Array<{
    name: string;
    type: 'city' | 'country' | 'region' | 'address';
  }>;
  dates: Array<{
    text: string;
    normalized?: string;
  }>;
  technologies: string[];
}

const entityExtractionSchema = {
  type: 'object',
  properties: {
    people: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          role: { type: 'string' },
          organization: { type: 'string' }
        },
        required: ['name']
      }
    },
    organizations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          type: { type: 'string' }
        },
        required: ['name']
      }
    },
    locations: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          type: { type: 'string', enum: ['city', 'country', 'region', 'address'] }
        },
        required: ['name', 'type']
      }
    },
    dates: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          normalized: { type: 'string' }
        },
        required: ['text']
      }
    },
    technologies: {
      type: 'array',
      items: { type: 'string' }
    }
  },
  required: ['people', 'organizations', 'locations', 'dates', 'technologies']
};

async function extractEntities(text: string): Promise<ExtractedEntities | null> {
  console.log('🔍 Extracting entities...\n');

  for await (const msg of query({
    prompt: `Extract all entities from this text:

"${text}"

Find: people (with roles if mentioned), organizations, locations, dates, and technologies.`,
    options: {
      outputFormat: {
        type: 'json_schema',
        schema: entityExtractionSchema
      },
      maxTurns: 3,
      model: 'haiku'  // Fast extraction
    }
  })) {
    if (msg.type === 'result' && msg.structured_output) {
      return msg.structured_output as ExtractedEntities;
    }
  }

  return null;
}

// ============================================
// EXAMPLE 3: Decision Output
// ============================================

interface Decision {
  recommendation: 'approve' | 'reject' | 'needs_review';
  confidence: number;  // 0-1
  reasoning: string;
  pros: string[];
  cons: string[];
  alternatives?: string[];
}

const decisionSchema = {
  type: 'object',
  properties: {
    recommendation: {
      type: 'string',
      enum: ['approve', 'reject', 'needs_review']
    },
    confidence: {
      type: 'number',
      minimum: 0,
      maximum: 1
    },
    reasoning: { type: 'string' },
    pros: {
      type: 'array',
      items: { type: 'string' }
    },
    cons: {
      type: 'array',
      items: { type: 'string' }
    },
    alternatives: {
      type: 'array',
      items: { type: 'string' }
    }
  },
  required: ['recommendation', 'confidence', 'reasoning', 'pros', 'cons']
};

async function makeDecision(question: string): Promise<Decision | null> {
  console.log('🤔 Analyzing decision...\n');

  for await (const msg of query({
    prompt: `Analyze this decision and provide a structured recommendation:

"${question}"

Consider pros, cons, and alternatives. Provide a confidence score (0-1).`,
    options: {
      outputFormat: {
        type: 'json_schema',
        schema: decisionSchema
      },
      maxTurns: 5,
      model: 'sonnet'
    }
  })) {
    if (msg.type === 'result' && msg.structured_output) {
      return msg.structured_output as Decision;
    }
  }

  return null;
}

// ============================================
// DEMO
// ============================================

async function main() {
  console.log('📋 Structured Outputs Demo\n');
  console.log('═'.repeat(60));

  // Example 1: Code Analysis
  console.log('\n📌 Example 1: Code Analysis\n');
  const analysis = await analyzeCode('package.json');
  if (analysis) {
    console.log('Result:', JSON.stringify(analysis, null, 2));
  }

  // Example 2: Entity Extraction
  console.log('\n' + '─'.repeat(60));
  console.log('\n📌 Example 2: Entity Extraction\n');

  const entities = await extractEntities(
    "Dario Amodei, CEO of Anthropic in San Francisco, announced on January 15, 2024 " +
    "that they're expanding their team. The company uses Python and TypeScript for their Claude AI."
  );
  if (entities) {
    console.log('Result:', JSON.stringify(entities, null, 2));
  }

  // Example 3: Decision
  console.log('\n' + '─'.repeat(60));
  console.log('\n📌 Example 3: Decision Making\n');

  const decision = await makeDecision(
    "Should we migrate our Node.js backend to Deno? We have 50k lines of code and 10 developers."
  );
  if (decision) {
    console.log('Result:', JSON.stringify(decision, null, 2));
  }

  console.log('\n' + '═'.repeat(60));
  console.log('✨ All structured outputs received!');
}

main().catch(console.error);

/**
 * STRUCTURED OUTPUT TIPS:
 *
 * 1. DESIGN SCHEMAS CAREFULLY
 *    - Required fields should be truly required
 *    - Use enums for known value sets
 *    - Add descriptions for complex fields
 *
 * 2. HANDLE MISSING DATA
 *    - Schema validation may fail if data unavailable
 *    - Use optional fields appropriately
 *
 * 3. CHECK FOR NULL
 *    - structured_output may be null on failure
 *    - Always handle the null case
 *
 * 4. USE APPROPRIATE MODELS
 *    - Simple extraction: Haiku
 *    - Complex analysis: Sonnet
 *    - Critical decisions: Opus
 */
