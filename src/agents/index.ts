// ========================================
// Subagent Registry
// ========================================
// This file exports all subagent definitions for use by the orchestrator

import { defiAgent } from "./defi.js";
import { dataAgent } from "./data.js";
import { securityAgent } from "./security.js";
import { bridgeAgent } from "./bridge.js";
import { walletAgent } from "./wallet.js";
import type { AgentDefinition } from "@anthropic-ai/claude-agent-sdk";

// ========================================
// Agent Registry
// ========================================

export const agents: Record<string, AgentDefinition> = {
  // DeFi operations - swaps and lending
  "defi": defiAgent,

  // Data queries - The Graph
  "data": dataAgent,

  // Security - Tenderly simulation
  "security": securityAgent,

  // Cross-chain - Li.Fi bridging
  "bridge": bridgeAgent,

  // Wallet operations - Viem
  "wallet": walletAgent,
};

// ========================================
// Agent Routing Helper
// ========================================

export type AgentName = keyof typeof agents;

export const AGENT_DESCRIPTIONS: Record<AgentName, string> = {
  defi: "Token swaps (1inch) and lending/borrowing (Aave)",
  data: "On-chain data queries via The Graph",
  security: "Transaction simulation via Tenderly",
  bridge: "Cross-chain bridging via Li.Fi",
  wallet: "Balance checks and transaction building",
};

// Re-export individual agents
export { defiAgent, dataAgent, securityAgent, bridgeAgent, walletAgent };
