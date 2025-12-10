/**
 * 02-doc-generator.ts
 *
 * Automated documentation generator using initializer-worker pattern.
 * Generates and maintains documentation from source code.
 *
 * Usage:
 *   bun run 02-doc-generator.ts init        # Initialize new doc project
 *   bun run 02-doc-generator.ts generate    # Generate/update docs
 *   bun run 02-doc-generator.ts status      # Check progress
 */

import { query, type QueryOptions } from '@anthropic-ai/claude-code';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'fs';

// ============================================
// CONFIGURATION
// ============================================

const DOCS_DIR = './docs';
const PROGRESS_FILE = './docs/.doc-progress.json';

interface DocProgress {
  status: 'not_started' | 'in_progress' | 'completed';
  lastRun: string;
  filesProcessed: string[];
  filesPending: string[];
  sections: {
    name: string;
    status: 'pending' | 'done';
    file: string;
  }[];
}

// ============================================
// DOC AGENTS
// ============================================

const docAgents: QueryOptions['agents'] = {
  'scanner': {
    description: 'Scans codebase to understand structure and identify documentable items',
    prompt: `You are a codebase scanner. Your job:

1. Find all source files
2. Identify:
   - Public APIs (exported functions, classes)
   - Configuration files
   - Entry points
   - Key abstractions

3. Output a structured list of what needs documentation

Format: JSON list of items with:
- path: file path
- type: 'api' | 'config' | 'guide' | 'example'
- priority: 1-5 (1 = highest)
- description: what it does`,
    tools: ['Glob', 'Read', 'Grep'],
    model: 'haiku'
  },

  'api-documenter': {
    description: 'Generates API documentation for functions and classes',
    prompt: `You are an API documentation writer. Given a source file:

1. Extract all public exports
2. Document each with:
   - Description
   - Parameters (with types)
   - Return value
   - Example usage
   - Related functions

Format: Markdown with code blocks

Be concise but complete. Include practical examples.`,
    tools: ['Read'],
    model: 'sonnet'
  },

  'guide-writer': {
    description: 'Writes conceptual guides and tutorials',
    prompt: `You are a technical guide writer. Given a topic:

1. Explain the concept clearly
2. Provide step-by-step instructions
3. Include code examples
4. Address common questions
5. Link to related topics

Format: Markdown with headers, code blocks, and notes.

Write for developers who are new to this codebase.`,
    tools: ['Read', 'Glob'],
    model: 'sonnet'
  },

  'example-creator': {
    description: 'Creates runnable code examples',
    prompt: `You are an example code writer. Your job:

1. Create minimal, complete examples
2. Add comments explaining key lines
3. Show common use cases
4. Include error handling
5. Make examples copy-paste ready

Format: Markdown with runnable code blocks.

Examples should work immediately when copied.`,
    tools: ['Read'],
    model: 'sonnet'
  }
};

// ============================================
// PROGRESS MANAGEMENT
// ============================================

function loadProgress(): DocProgress {
  if (existsSync(PROGRESS_FILE)) {
    return JSON.parse(readFileSync(PROGRESS_FILE, 'utf-8'));
  }
  return {
    status: 'not_started',
    lastRun: '',
    filesProcessed: [],
    filesPending: [],
    sections: []
  };
}

function saveProgress(progress: DocProgress): void {
  progress.lastRun = new Date().toISOString();
  writeFileSync(PROGRESS_FILE, JSON.stringify(progress, null, 2));
}

// ============================================
// INITIALIZER
// ============================================

async function initializeDocs(): Promise<void> {
  console.log('📚 Initializing Documentation Project\n');

  // Create docs directory
  if (!existsSync(DOCS_DIR)) {
    mkdirSync(DOCS_DIR, { recursive: true });
  }

  const progress = loadProgress();

  if (progress.status !== 'not_started') {
    console.log('⚠️  Documentation already initialized. Use "generate" to continue.');
    return;
  }

  // Scan codebase
  console.log('🔍 Scanning codebase...\n');

  for await (const msg of query({
    prompt: `Initialize documentation for this project.

Use the scanner agent to:
1. Analyze the codebase structure
2. Identify what needs documentation
3. Create a documentation plan

Create these files in ./docs/:
1. README.md - Documentation home page
2. .doc-progress.json - Track progress

The plan should include:
- API reference sections
- Getting started guide
- Examples section
- Configuration guide`,
    options: {
      cwd: process.cwd(),
      agents: docAgents,
      maxTurns: 15,
      maxBudgetUsd: 1.00
    }
  })) {
    if (msg.type === 'assistant' && msg.content && !msg.tool_calls) {
      console.log(msg.content.slice(0, 500));
    }

    if (msg.type === 'result') {
      progress.status = 'in_progress';
      saveProgress(progress);

      console.log(`\n✅ Initialized. Cost: $${msg.total_cost_usd.toFixed(4)}`);
      console.log('\nRun "generate" to create documentation.');
    }
  }
}

// ============================================
// GENERATOR
// ============================================

async function generateDocs(): Promise<void> {
  console.log('📝 Generating Documentation\n');

  const progress = loadProgress();

  if (progress.status === 'not_started') {
    console.log('⚠️  Run "init" first to initialize the project.');
    return;
  }

  // Find pending sections
  const pendingSections = progress.sections.filter(s => s.status === 'pending');

  if (pendingSections.length === 0) {
    // Scan for new content
    console.log('Scanning for documentation updates...');
  }

  for await (const msg of query({
    prompt: `Continue generating documentation.

Current progress:
${JSON.stringify(progress, null, 2)}

Your tasks:
1. Read the progress file to see what's done
2. Generate documentation for ONE pending section
3. Use the appropriate agent:
   - api-documenter for API reference
   - guide-writer for conceptual guides
   - example-creator for examples
4. Save the generated docs to ./docs/
5. Update the progress file

Focus on quality. Generate one section completely before moving on.`,
    options: {
      cwd: process.cwd(),
      agents: docAgents,
      maxTurns: 20,
      maxBudgetUsd: 2.00
    }
  })) {
    if (msg.type === 'assistant' && msg.tool_calls) {
      for (const tool of msg.tool_calls) {
        if (tool.name === 'Task') {
          console.log(`🤖 Using: ${tool.input.subagent_type}`);
        } else if (tool.name === 'Write') {
          console.log(`📄 Writing: ${tool.input.file_path}`);
        }
      }
    }

    if (msg.type === 'result') {
      console.log(`\n✅ Generation complete. Cost: $${msg.total_cost_usd.toFixed(4)}`);

      // Check if more work needed
      const newProgress = loadProgress();
      const remaining = newProgress.sections.filter(s => s.status === 'pending').length;

      if (remaining > 0) {
        console.log(`\n📋 ${remaining} sections remaining. Run "generate" again to continue.`);
      } else {
        console.log('\n🎉 All documentation complete!');
        newProgress.status = 'completed';
        saveProgress(newProgress);
      }
    }
  }
}

// ============================================
// STATUS
// ============================================

function showStatus(): void {
  const progress = loadProgress();

  console.log('📊 Documentation Status\n');
  console.log('═'.repeat(50));

  console.log(`\nStatus: ${progress.status.toUpperCase()}`);
  console.log(`Last run: ${progress.lastRun || 'Never'}`);

  if (progress.sections.length > 0) {
    const done = progress.sections.filter(s => s.status === 'done').length;
    const total = progress.sections.length;

    console.log(`\nProgress: ${done}/${total} sections`);
    console.log('─'.repeat(50));

    for (const section of progress.sections) {
      const icon = section.status === 'done' ? '✅' : '⏳';
      console.log(`${icon} ${section.name} (${section.file})`);
    }
  }

  console.log('\n' + '═'.repeat(50));
}

// ============================================
// CLI
// ============================================

async function main() {
  const command = process.argv[2];

  switch (command) {
    case 'init':
      await initializeDocs();
      break;

    case 'generate':
      await generateDocs();
      break;

    case 'status':
      showStatus();
      break;

    default:
      console.log(`
Documentation Generator

Usage:
  bun run 02-doc-generator.ts init      Initialize documentation project
  bun run 02-doc-generator.ts generate  Generate/update documentation
  bun run 02-doc-generator.ts status    Show current progress

The generator uses the initializer-worker pattern:
1. "init" scans the codebase and creates a plan
2. "generate" works through the plan incrementally
3. Progress is saved, so you can stop and resume

Output is written to ./docs/
`);
  }
}

main().catch(error => {
  console.error('Error:', error);
  process.exit(1);
});
