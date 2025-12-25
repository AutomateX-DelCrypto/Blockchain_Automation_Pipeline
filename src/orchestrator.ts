// ========================================
// Blockchain Automation Orchestrator
// ========================================
// Routes user requests to specialized subagents based on intent

import { query, type Options, type SDKResultMessage } from "@anthropic-ai/claude-agent-sdk";
import { agents, AGENT_DESCRIPTIONS, type AgentName } from "./agents/index.js";

// ========================================
// Orchestrator Configuration
// ========================================

const ORCHESTRATOR_PROMPT = `You are the Blockchain Automation Orchestrator. You route user requests to specialized subagents.

## Available Subagents

${Object.entries(AGENT_DESCRIPTIONS)
  .map(([name, desc]) => `- **${name}**: ${desc}`)
  .join("\n")}

## Routing Rules

Analyze the user's request and determine which subagent(s) should handle it:

### Route to \`defi\`
- Token swaps ("swap ETH to USDC", "trade tokens")
- Lending operations ("supply to Aave", "borrow USDC")
- DEX operations

### Route to \`data\`
- Price queries ("what's the ETH price")
- Pool information ("top Uniswap pools")
- Market data ("Aave interest rates")
- Token analytics

### Route to \`security\`
- Transaction simulation ("simulate this tx")
- Safety checks ("is this contract safe")
- Calldata decoding

### Route to \`bridge\`
- Cross-chain transfers ("bridge ETH to Arbitrum")
- Multi-chain operations
- Bridge status checks

### Route to \`wallet\`
- Balance checks ("check my balance")
- Gas estimation
- Transaction preparation
- Token lookups

## Response Format

When routing, explain:
1. What the user wants to accomplish
2. Which subagent(s) will handle it
3. The expected workflow

For multi-step operations, coordinate between agents:
- Always simulate with \`security\` before executing transactions
- Use \`data\` to fetch current prices before swaps
- Use \`wallet\` for balance checks and transaction building

## Safety First

ALWAYS route transaction-building requests through the security agent for simulation before presenting to the user.`;

// ========================================
// Cost Tracking
// ========================================

interface CostSummary {
  totalInputTokens: number;
  totalOutputTokens: number;
  totalCostUsd: number;
  agentCosts: Record<string, { input: number; output: number; cost: number }>;
}

export class CostTracker {
  private costs: CostSummary = {
    totalInputTokens: 0,
    totalOutputTokens: 0,
    totalCostUsd: 0,
    agentCosts: {},
  };

  addUsage(agent: string, input: number, output: number, cost: number): void {
    this.costs.totalInputTokens += input;
    this.costs.totalOutputTokens += output;
    this.costs.totalCostUsd += cost;

    if (!this.costs.agentCosts[agent]) {
      this.costs.agentCosts[agent] = { input: 0, output: 0, cost: 0 };
    }
    this.costs.agentCosts[agent].input += input;
    this.costs.agentCosts[agent].output += output;
    this.costs.agentCosts[agent].cost += cost;
  }

  getSummary(): CostSummary {
    return { ...this.costs };
  }

  formatSummary(): string {
    const lines: string[] = [
      "Cost Summary",
      "━".repeat(40),
      `Total Tokens: ${this.costs.totalInputTokens.toLocaleString()} in / ${this.costs.totalOutputTokens.toLocaleString()} out`,
      `Total Cost: $${this.costs.totalCostUsd.toFixed(4)}`,
    ];

    if (Object.keys(this.costs.agentCosts).length > 1) {
      lines.push("", "By Agent:");
      for (const [agent, usage] of Object.entries(this.costs.agentCosts)) {
        lines.push(`  ${agent}: $${usage.cost.toFixed(4)} (${usage.input + usage.output} tokens)`);
      }
    }

    return lines.join("\n");
  }
}

// ========================================
// Orchestrator Class
// ========================================

export interface OrchestratorOptions {
  verbose?: boolean;
  dryRun?: boolean;
  defaultChainId?: number;
}

export class Orchestrator {
  private costTracker: CostTracker;
  private options: OrchestratorOptions;

  constructor(options: OrchestratorOptions = {}) {
    this.costTracker = new CostTracker();
    this.options = options;
  }

  /**
   * Process a user request through the orchestrator
   */
  async *processRequest(
    prompt: string,
    onAgentSwitch?: (agent: string) => void
  ): AsyncGenerator<string, SDKResultMessage | undefined, unknown> {
    const agentOptions: Options = {
      model: "claude-sonnet-4-20250514",
      systemPrompt: ORCHESTRATOR_PROMPT,
      permissionMode: "default",
    };

    const queryStream = query({
      prompt,
      options: agentOptions,
    });

    let resultMessage: SDKResultMessage | undefined;

    for await (const message of queryStream) {
      if (message.type === "assistant") {
        for (const block of message.message.content) {
          if (block.type === "text") {
            yield block.text;
          }
        }
      } else if (message.type === "result") {
        resultMessage = message;
      }
    }

    if (resultMessage && resultMessage.subtype === "success") {
      this.costTracker.addUsage(
        "orchestrator",
        resultMessage.usage.input_tokens,
        resultMessage.usage.output_tokens,
        resultMessage.total_cost_usd
      );
    }

    return resultMessage;
  }

  /**
   * Execute a query on a specific subagent
   */
  async *executeSubagent(
    agentName: AgentName,
    prompt: string
  ): AsyncGenerator<string, SDKResultMessage | undefined, unknown> {
    const agent = agents[agentName];
    if (!agent) {
      yield `Error: Unknown agent "${agentName}"`;
      return undefined;
    }

    // Map agent model names to full model IDs
    const modelMap: Record<string, string> = {
      haiku: "claude-3-5-haiku-20241022",
      sonnet: "claude-sonnet-4-20250514",
      opus: "claude-opus-4-20250514",
    };

    const agentOptions: Options = {
      model: modelMap[agent.model || "sonnet"] || "claude-sonnet-4-20250514",
      systemPrompt: agent.prompt,
      permissionMode: "default",
    };

    if (this.options.verbose) {
      yield `\n[${agentName}] Processing...\n`;
    }

    const queryStream = query({
      prompt,
      options: agentOptions,
    });

    let resultMessage: SDKResultMessage | undefined;

    for await (const message of queryStream) {
      if (message.type === "assistant") {
        for (const block of message.message.content) {
          if (block.type === "text") {
            yield block.text;
          }
        }
      } else if (message.type === "result") {
        resultMessage = message;
      }
    }

    if (resultMessage && resultMessage.subtype === "success") {
      this.costTracker.addUsage(
        agentName,
        resultMessage.usage.input_tokens,
        resultMessage.usage.output_tokens,
        resultMessage.total_cost_usd
      );
    }

    return resultMessage;
  }

  /**
   * Get cost tracking summary
   */
  getCostSummary(): CostSummary {
    return this.costTracker.getSummary();
  }

  /**
   * Get formatted cost summary
   */
  getFormattedCostSummary(): string {
    return this.costTracker.formatSummary();
  }
}

// ========================================
// Quick Query Helper
// ========================================

/**
 * Simple one-shot query through the orchestrator
 */
export async function orchestrate(prompt: string): Promise<string> {
  const orchestrator = new Orchestrator();
  let result = "";

  for await (const chunk of orchestrator.processRequest(prompt)) {
    result += chunk;
  }

  return result;
}

// ========================================
// Agent Info Helpers
// ========================================

export function listAgents(): string[] {
  return Object.keys(agents);
}

export function getAgentDescription(name: AgentName): string | undefined {
  return AGENT_DESCRIPTIONS[name];
}

export function getAgentDetails(name: AgentName): { description: string; model: string } | undefined {
  const agent = agents[name];
  if (!agent) return undefined;
  return {
    description: agent.description,
    model: agent.model || "sonnet",
  };
}
