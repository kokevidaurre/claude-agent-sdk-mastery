/**
 * 01-built-in-tools.ts
 *
 * Explore the built-in tools available in the Claude Agent SDK.
 * Understanding these tools is essential before building custom ones.
 *
 * Run: bun run 02-tools/examples/01-built-in-tools.ts
 */

import { query } from '@anthropic-ai/claude-code';

// ============================================
// BUILT-IN TOOLS REFERENCE
// ============================================

const BUILT_IN_TOOLS = {
  // FILE OPERATIONS
  Read: "Read file contents - supports text, images, PDFs, notebooks",
  Write: "Create a new file (overwrites if exists)",
  Edit: "Modify existing file with precise replacements",
  Glob: "Find files matching a pattern (e.g., '**/*.ts')",
  Grep: "Search file contents with regex",
  NotebookEdit: "Edit Jupyter notebook cells",

  // EXECUTION
  Bash: "Execute shell commands (+245 tokens overhead!)",

  // WEB
  WebSearch: "Search the web for information",
  WebFetch: "Fetch and process URL content",

  // PRODUCTIVITY
  TodoWrite: "Create and manage task lists",
  Task: "Spawn subagents for complex tasks",

  // SPECIAL
  AskUserQuestion: "Ask the user for clarification",
};

async function demonstrateFileTools() {
  console.log('📁 File Tools Demo\n');

  // Let the agent explore the current directory
  for await (const msg of query({
    prompt: `
      Use the file tools to:
      1. Use Glob to find all .ts files in this directory
      2. Use Read to read the first file you find
      3. Use Grep to search for "query" in the examples folder

      Show me what you find at each step.
    `,
    options: {
      cwd: process.cwd(),
      maxTurns: 10,
      // Only allow file reading tools (no modifications)
      allowedTools: ["Glob", "Grep", "Read"]
    }
  })) {
    // Track tool usage
    if (msg.type === 'assistant' && msg.tool_calls) {
      for (const tool of msg.tool_calls) {
        console.log(`\n🔧 Tool: ${tool.name}`);
        console.log(`   Input: ${JSON.stringify(tool.input).slice(0, 100)}...`);
      }
    }

    if (msg.type === 'tool_result') {
      console.log(`   ✓ Result: ${msg.output?.slice(0, 100)}...`);
    }

    if (msg.type === 'assistant' && msg.content) {
      console.log(`\n💬 ${msg.content}`);
    }

    if (msg.type === 'result') {
      console.log(`\n📊 Stats: ${msg.num_turns} turns, $${msg.total_cost_usd.toFixed(4)}`);
    }
  }
}

async function demonstrateBashTool() {
  console.log('\n💻 Bash Tool Demo\n');

  for await (const msg of query({
    prompt: "Use Bash to show the current directory and list its contents",
    options: {
      cwd: process.cwd(),
      maxTurns: 3,
      allowedTools: ["Bash"]
    }
  })) {
    if (msg.type === 'assistant' && msg.tool_calls) {
      for (const tool of msg.tool_calls) {
        console.log(`🔧 Bash command: ${tool.input.command}`);
      }
    }

    if (msg.type === 'tool_result') {
      console.log(`📄 Output:\n${msg.output}`);
    }

    if (msg.type === 'result') {
      // Note the token overhead from Bash
      console.log(`\n⚠️  Bash overhead: ~245 tokens per call`);
      console.log(`   Total tokens: ${msg.usage.input_tokens + msg.usage.output_tokens}`);
    }
  }
}

async function demonstrateToolRestrictions() {
  console.log('\n🔒 Tool Restrictions Demo\n');

  // Try to use a tool that's not allowed
  for await (const msg of query({
    prompt: "Write a file called test.txt with 'hello world'",
    options: {
      cwd: process.cwd(),
      maxTurns: 3,
      // Only read tools - no Write!
      allowedTools: ["Read", "Glob"]
    }
  })) {
    if (msg.type === 'assistant' && msg.content) {
      // Agent should explain it can't write files
      console.log(`Agent response: ${msg.content}`);
    }
  }
}

async function main() {
  console.log('🛠️  Built-in Tools Explorer\n');
  console.log('Available tools:', Object.keys(BUILT_IN_TOOLS).join(', '));
  console.log('\n' + '='.repeat(60) + '\n');

  await demonstrateFileTools();
  console.log('\n' + '='.repeat(60));

  await demonstrateBashTool();
  console.log('\n' + '='.repeat(60));

  await demonstrateToolRestrictions();
}

main().catch(console.error);

/**
 * KEY INSIGHTS:
 *
 * 1. Tools have token overhead - use wisely
 * 2. Glob/Grep are cheaper than Bash for file operations
 * 3. Use allowedTools to create safe, focused agents
 * 4. Agent will explain when it can't use needed tools
 */
