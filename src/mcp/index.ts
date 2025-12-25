// ========================================
// MCP Server Registry
// ========================================
// This file exports all MCP tool servers for use by the orchestrator

import { viemServer } from "./wallet/viem.js";
import { oneInchServer } from "./defi/one-inch.js";
import { aaveServer } from "./defi/aave.js";
import { graphServer } from "./data/graph.js";
import { tenderlyServer } from "./security/tenderly.js";
import { lifiServer } from "./bridge/lifi.js";

// ========================================
// Combined MCP Servers
// ========================================

export const mcpServers = {
  // Wallet operations
  "viem-wallet": viemServer,

  // DeFi protocols
  "1inch-swap": oneInchServer,
  "aave-v3": aaveServer,

  // Data & indexing
  "the-graph": graphServer,

  // Security & simulation
  "tenderly": tenderlyServer,

  // Cross-chain bridging
  "lifi-bridge": lifiServer,
};

// Re-export individual servers for direct use
export {
  viemServer,
  oneInchServer,
  aaveServer,
  graphServer,
  tenderlyServer,
  lifiServer,
};
