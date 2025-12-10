/**
 * 02-session-management.ts
 *
 * Master session persistence: resume, fork, and continue.
 * Critical for long-running tasks and multi-session workflows.
 *
 * Run: bun run 03-context-management/examples/02-session-management.ts
 */

import { query, type SDKMessage } from '@anthropic-ai/claude-code';
import { writeFileSync, readFileSync, existsSync } from 'fs';

// ============================================
// SESSION MANAGER
// ============================================

interface SessionState {
  sessionId: string;
  taskDescription: string;
  lastPrompt: string;
  turnCount: number;
  totalCost: number;
  createdAt: string;
  lastActiveAt: string;
}

const SESSION_FILE = '/tmp/agent-sessions.json';

function saveSessions(sessions: Record<string, SessionState>) {
  writeFileSync(SESSION_FILE, JSON.stringify(sessions, null, 2));
}

function loadSessions(): Record<string, SessionState> {
  if (!existsSync(SESSION_FILE)) return {};
  return JSON.parse(readFileSync(SESSION_FILE, 'utf-8'));
}

function saveSession(name: string, state: SessionState) {
  const sessions = loadSessions();
  sessions[name] = state;
  saveSessions(sessions);
  console.log(`💾 Session saved: ${name}`);
}

function getSession(name: string): SessionState | null {
  const sessions = loadSessions();
  return sessions[name] || null;
}

// ============================================
// DEMO 1: Save and Resume Session
// ============================================

async function demoSaveAndResume() {
  console.log('\n📌 Demo 1: Save and Resume Session');
  console.log('═'.repeat(50));

  const sessionName = 'code-review-task';
  let sessionState: Partial<SessionState> = {
    taskDescription: 'Review the codebase structure',
    turnCount: 0,
    totalCost: 0,
    createdAt: new Date().toISOString()
  };

  // First interaction - start the task
  console.log('\n▶ Starting new session...\n');

  for await (const msg of query({
    prompt: "Look at the files in this directory and describe the project structure",
    options: {
      cwd: process.cwd(),
      maxTurns: 3
    }
  })) {
    // Capture session ID
    if (msg.type === 'system' && msg.session_id) {
      sessionState.sessionId = msg.session_id;
      console.log(`🔑 Session ID: ${msg.session_id}`);
    }

    if (msg.type === 'assistant' && msg.content) {
      console.log(`💬 ${msg.content.slice(0, 300)}...`);
    }

    if (msg.type === 'result') {
      sessionState.turnCount = msg.num_turns;
      sessionState.totalCost = msg.total_cost_usd;
      sessionState.lastActiveAt = new Date().toISOString();
      sessionState.lastPrompt = "Look at files...";
    }
  }

  // Save the session
  saveSession(sessionName, sessionState as SessionState);

  // Simulate time passing...
  console.log('\n⏰ [Simulating session break...]\n');

  // Resume the session
  const savedSession = getSession(sessionName);
  if (!savedSession) {
    console.log('❌ Session not found!');
    return;
  }

  console.log(`▶ Resuming session: ${sessionName}`);
  console.log(`  Created: ${savedSession.createdAt}`);
  console.log(`  Turns so far: ${savedSession.turnCount}`);
  console.log(`  Cost so far: $${savedSession.totalCost.toFixed(4)}`);

  for await (const msg of query({
    prompt: "Based on what you just saw, what are the main components?",
    options: {
      resume: savedSession.sessionId,  // <-- Resume here!
      maxTurns: 3
    }
  })) {
    if (msg.type === 'assistant' && msg.content) {
      console.log(`\n💬 ${msg.content}`);
    }

    if (msg.type === 'result') {
      // Notice: it remembers the previous context!
      console.log(`\n✅ Session continued. Total turns: ${msg.num_turns}`);
    }
  }
}

// ============================================
// DEMO 2: Fork Session for Exploration
// ============================================

async function demoForkSession() {
  console.log('\n\n📌 Demo 2: Fork Session for Exploration');
  console.log('═'.repeat(50));

  let originalSessionId: string | null = null;

  // Start a session
  console.log('\n▶ Starting original session...\n');

  for await (const msg of query({
    prompt: "I'm thinking about adding a new feature: either A) user authentication or B) caching layer. Let's explore option A first.",
    options: { maxTurns: 2 }
  })) {
    if (msg.type === 'system' && msg.session_id) {
      originalSessionId = msg.session_id;
    }
    if (msg.type === 'assistant' && msg.content) {
      console.log(`💬 ${msg.content.slice(0, 200)}...`);
    }
  }

  if (!originalSessionId) return;

  // Fork to explore option B without affecting original
  console.log('\n▶ Forking session to explore option B...\n');

  for await (const msg of query({
    prompt: "Actually, let me explore option B (caching) instead in this branch",
    options: {
      resume: originalSessionId,
      forkSession: true  // <-- Creates a branch
    }
  })) {
    if (msg.type === 'assistant' && msg.content) {
      console.log(`💬 [FORK] ${msg.content.slice(0, 200)}...`);
    }
  }

  // Continue original session - still has option A context
  console.log('\n▶ Continuing original session (option A preserved)...\n');

  for await (const msg of query({
    prompt: "Continue with the authentication approach we were discussing",
    options: {
      resume: originalSessionId  // Original, not forked
    }
  })) {
    if (msg.type === 'assistant' && msg.content) {
      console.log(`💬 [ORIGINAL] ${msg.content.slice(0, 200)}...`);
    }
  }

  console.log('\n✅ Both branches maintained independently!');
}

// ============================================
// DEMO 3: Continue Most Recent
// ============================================

async function demoContinue() {
  console.log('\n\n📌 Demo 3: Continue Most Recent Session');
  console.log('═'.repeat(50));

  // First query
  console.log('\n▶ First query...\n');
  for await (const msg of query({
    prompt: "Remember this number: 42. It's important.",
    options: { maxTurns: 1 }
  })) {
    if (msg.type === 'assistant' && msg.content) {
      console.log(`💬 ${msg.content}`);
    }
  }

  // Continue without specifying session ID
  console.log('\n▶ Continuing (no session ID needed)...\n');
  for await (const msg of query({
    prompt: "What was the important number I told you about?",
    options: {
      continue: true  // <-- Automatically picks up most recent
    }
  })) {
    if (msg.type === 'assistant' && msg.content) {
      console.log(`💬 ${msg.content}`);
    }
  }
}

// ============================================
// RUN ALL DEMOS
// ============================================

async function main() {
  console.log('🔄 Session Management Demo\n');

  await demoSaveAndResume();
  await demoForkSession();
  await demoContinue();

  console.log('\n' + '═'.repeat(50));
  console.log('✨ All session demos complete!');
}

main().catch(console.error);

/**
 * WHEN TO USE EACH:
 *
 * RESUME: Long-running tasks across multiple sessions
 * - User closes terminal, comes back later
 * - Multi-day projects
 * - Checkpoint/restore workflows
 *
 * FORK: Exploring alternatives
 * - "What if we tried a different approach?"
 * - A/B testing ideas
 * - Non-destructive experimentation
 *
 * CONTINUE: Quick follow-ups
 * - "Actually, also do X"
 * - Iterative refinement
 * - When you don't need explicit session tracking
 */
