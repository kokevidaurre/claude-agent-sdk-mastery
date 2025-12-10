# Claude Agent SDK Mastery - Project Guidelines

## Project Overview
Educational repository for learning the Claude Agent SDK from zero to hero. Covers multi-agent systems, orchestration, deployments, and context optimization.

## Tech Stack
- **Primary**: TypeScript (Node.js) + Python
- **Runtime**: Bun (preferred) or Node.js 18+
- **Testing**: Vitest (TS) / Pytest (Python)
- **Package Manager**: Bun / pip

## Code Standards
- All examples must be runnable with clear setup instructions
- Include both TypeScript AND Python versions where applicable
- Use strict TypeScript (`strict: true`)
- Add inline comments explaining SDK-specific concepts
- Error handling in all examples (real-world ready)

## Module Structure
Each module follows this pattern:
```
XX-module-name/
├── README.md           # Concepts, theory, learning objectives
├── examples/
│   ├── 01-basic.ts     # Simplest example
│   ├── 02-intermediate.ts
│   └── 03-advanced.ts
├── exercises/          # Hands-on practice (optional)
└── NOTES.md           # Edge cases, gotchas, tips
```

## Learning Philosophy
1. **Concept first** - Explain WHY before HOW
2. **Progressive complexity** - Each example builds on previous
3. **Production-ready** - No toy examples; patterns that scale
4. **Limitations included** - Document what DOESN'T work

## Environment Variables
```bash
ANTHROPIC_API_KEY=your-key-here
# For cloud deployments:
# CLAUDE_CODE_USE_BEDROCK=1
# CLAUDE_USE_VERTEX=1
```

## Git Workflow
- Feature branches: `module/XX-name`
- Conventional commits: `feat(module-01):`, `fix(module-03):`
- PR for each completed module

## Running Examples
```bash
# TypeScript
bun run examples/01-basic.ts

# Python
python examples/01_basic.py
```
