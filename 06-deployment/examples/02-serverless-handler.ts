/**
 * 02-serverless-handler.ts
 *
 * AWS Lambda handler for Claude Agent.
 * Designed for event-driven serverless execution.
 *
 * Deploy with: serverless deploy
 */

import { query, type SDKMessage } from '@anthropic-ai/claude-code';

// ============================================
// TYPES
// ============================================

interface LambdaEvent {
  body?: string;
  queryStringParameters?: Record<string, string>;
  headers?: Record<string, string>;
}

interface LambdaResponse {
  statusCode: number;
  headers: Record<string, string>;
  body: string;
}

interface AgentRequest {
  prompt: string;
  maxTurns?: number;
  maxBudget?: number;
  model?: 'haiku' | 'sonnet' | 'opus';
  tools?: string[];
}

interface AgentResponse {
  success: boolean;
  result?: string;
  error?: string;
  metrics?: {
    turns: number;
    cost: number;
    durationMs: number;
  };
}

// ============================================
// LAMBDA HANDLER
// ============================================

export async function handler(event: LambdaEvent): Promise<LambdaResponse> {
  const startTime = Date.now();

  // CORS headers for API Gateway
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization'
  };

  // Handle preflight
  if (event.headers?.['httpMethod'] === 'OPTIONS') {
    return { statusCode: 200, headers, body: '' };
  }

  try {
    // Parse request
    if (!event.body) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'Request body required' })
      };
    }

    const request: AgentRequest = JSON.parse(event.body);

    // Validate
    if (!request.prompt) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ error: 'prompt is required' })
      };
    }

    // Apply limits for Lambda
    const maxTurns = Math.min(request.maxTurns || 10, 15);  // Cap at 15 for timeout
    const maxBudget = Math.min(request.maxBudget || 1.0, 5.0);  // Cap at $5

    console.log('Starting agent query', {
      promptLength: request.prompt.length,
      maxTurns,
      maxBudget
    });

    // Run agent
    const result = await runAgentWithTimeout(
      request.prompt,
      {
        maxTurns,
        maxBudget,
        model: request.model,
        allowedTools: request.tools
      },
      270000  // 4.5 minute timeout (Lambda max is 15 min, but API Gateway is 29s)
    );

    const response: AgentResponse = {
      success: result.success,
      result: result.result,
      metrics: {
        turns: result.turns || 0,
        cost: result.cost || 0,
        durationMs: Date.now() - startTime
      }
    };

    return {
      statusCode: 200,
      headers,
      body: JSON.stringify(response)
    };

  } catch (error: any) {
    console.error('Handler error:', error);

    const response: AgentResponse = {
      success: false,
      error: error.message || 'Internal server error',
      metrics: {
        turns: 0,
        cost: 0,
        durationMs: Date.now() - startTime
      }
    };

    return {
      statusCode: error.statusCode || 500,
      headers,
      body: JSON.stringify(response)
    };
  }
}

// ============================================
// AGENT RUNNER WITH TIMEOUT
// ============================================

interface AgentOptions {
  maxTurns: number;
  maxBudget: number;
  model?: 'haiku' | 'sonnet' | 'opus';
  allowedTools?: string[];
}

interface AgentResult {
  success: boolean;
  result?: string;
  turns?: number;
  cost?: number;
}

async function runAgentWithTimeout(
  prompt: string,
  options: AgentOptions,
  timeoutMs: number
): Promise<AgentResult> {

  return new Promise(async (resolve, reject) => {
    // Set timeout
    const timeout = setTimeout(() => {
      reject(new Error('Agent execution timeout'));
    }, timeoutMs);

    try {
      const messages: SDKMessage[] = [];

      for await (const msg of query({
        prompt,
        options: {
          maxTurns: options.maxTurns,
          maxBudgetUsd: options.maxBudget,
          model: options.model,
          allowedTools: options.allowedTools
        }
      })) {
        messages.push(msg);
      }

      clearTimeout(timeout);

      const result = messages.find(m => m.type === 'result');

      if (result?.type === 'result') {
        resolve({
          success: result.subtype === 'success',
          result: result.result,
          turns: result.num_turns,
          cost: result.total_cost_usd
        });
      } else {
        resolve({ success: false });
      }

    } catch (error) {
      clearTimeout(timeout);
      reject(error);
    }
  });
}

// ============================================
// STEP FUNCTIONS HANDLER (For longer tasks)
// ============================================

/**
 * For tasks that exceed Lambda timeout, use Step Functions:
 *
 * 1. Start task, return task ID
 * 2. Poll for completion
 * 3. Return results when done
 */

interface StepFunctionInput {
  taskId: string;
  action: 'start' | 'poll' | 'result';
  prompt?: string;
  options?: AgentOptions;
}

export async function stepFunctionHandler(
  event: StepFunctionInput
): Promise<any> {

  switch (event.action) {
    case 'start':
      // Store task in DynamoDB, start processing
      const taskId = `task-${Date.now()}`;
      // await dynamodb.put({ taskId, status: 'RUNNING', prompt: event.prompt });
      // Trigger async processing (SQS, EventBridge, etc.)
      return { taskId, status: 'STARTED' };

    case 'poll':
      // Check task status
      // const task = await dynamodb.get({ taskId: event.taskId });
      // return { status: task.status };
      return { status: 'RUNNING' };

    case 'result':
      // Return final result
      // const result = await dynamodb.get({ taskId: event.taskId });
      // return result;
      return { status: 'COMPLETED', result: '...' };

    default:
      throw new Error(`Unknown action: ${event.action}`);
  }
}

/**
 * serverless.yml for this handler:
 *
 * service: claude-agent
 *
 * provider:
 *   name: aws
 *   runtime: nodejs20.x
 *   timeout: 300
 *   memorySize: 1024
 *   environment:
 *     ANTHROPIC_API_KEY: ${ssm:/claude/api-key}
 *
 * functions:
 *   query:
 *     handler: dist/02-serverless-handler.handler
 *     events:
 *       - http:
 *           path: /query
 *           method: post
 *           cors: true
 *
 *   stepFunction:
 *     handler: dist/02-serverless-handler.stepFunctionHandler
 *
 * stepFunctions:
 *   stateMachines:
 *     longRunningTask:
 *       definition:
 *         StartAt: Start
 *         States:
 *           Start:
 *             Type: Task
 *             Resource: !GetAtt StepFunctionLambdaFunction.Arn
 *             Parameters:
 *               action: start
 *               prompt.$: $.prompt
 *             Next: Poll
 *           Poll:
 *             Type: Wait
 *             Seconds: 30
 *             Next: CheckStatus
 *           CheckStatus:
 *             Type: Task
 *             Resource: !GetAtt StepFunctionLambdaFunction.Arn
 *             Parameters:
 *               action: poll
 *               taskId.$: $.taskId
 *             Next: IsComplete
 *           IsComplete:
 *             Type: Choice
 *             Choices:
 *               - Variable: $.status
 *                 StringEquals: COMPLETED
 *                 Next: GetResult
 *             Default: Poll
 *           GetResult:
 *             Type: Task
 *             Resource: !GetAtt StepFunctionLambdaFunction.Arn
 *             Parameters:
 *               action: result
 *               taskId.$: $.taskId
 *             End: true
 */
