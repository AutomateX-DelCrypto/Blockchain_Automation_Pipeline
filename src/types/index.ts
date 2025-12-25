import { z } from "zod";
import type { Address, Hash } from "viem";

// ========================================
// Chain Types
// ========================================

export const ChainIdSchema = z.enum(["1", "42161", "10", "8453", "137"]);
export type ChainId = z.infer<typeof ChainIdSchema>;

export const CHAIN_NAMES: Record<ChainId, string> = {
  "1": "Ethereum",
  "42161": "Arbitrum",
  "10": "Optimism",
  "8453": "Base",
  "137": "Polygon",
};

export interface ChainConfig {
  id: number;
  name: string;
  nativeCurrency: {
    name: string;
    symbol: string;
    decimals: number;
  };
  rpcUrl: string;
  blockExplorer: string;
}

// ========================================
// Token Types
// ========================================

export interface TokenInfo {
  address: Address;
  symbol: string;
  name: string;
  decimals: number;
  chainId: number;
  logoURI?: string;
}

export const TokenAmountSchema = z.object({
  token: z.string(),
  amount: z.string(),
  decimals: z.number(),
});
export type TokenAmount = z.infer<typeof TokenAmountSchema>;

// ========================================
// Transaction Types
// ========================================

export interface TransactionRequest {
  to: Address;
  data: `0x${string}`;
  value?: bigint;
  chainId: number;
  gasLimit?: bigint;
}

export interface TransactionResult {
  hash: Hash;
  status: "pending" | "success" | "failed";
  blockNumber?: number;
  gasUsed?: bigint;
}

// ========================================
// DeFi Types
// ========================================

export const SwapQuoteSchema = z.object({
  fromToken: z.string(),
  toToken: z.string(),
  fromAmount: z.string(),
  toAmount: z.string(),
  estimatedGas: z.string(),
  protocols: z.array(z.string()),
  priceImpact: z.string().optional(),
});
export type SwapQuote = z.infer<typeof SwapQuoteSchema>;

export interface AaveUserData {
  totalCollateralBase: string;
  totalDebtBase: string;
  availableBorrowsBase: string;
  currentLiquidationThreshold: string;
  ltv: string;
  healthFactor: string;
}

export interface AaveReserve {
  symbol: string;
  address: Address;
  aTokenAddress: Address;
  variableDebtTokenAddress: Address;
  liquidityRate: string;
  variableBorrowRate: string;
  availableLiquidity: string;
}

// ========================================
// Bridge Types
// ========================================

export const BridgeQuoteSchema = z.object({
  fromChain: z.number(),
  toChain: z.number(),
  fromToken: z.string(),
  toToken: z.string(),
  fromAmount: z.string(),
  toAmount: z.string(),
  estimatedTime: z.number(), // seconds
  bridgeName: z.string(),
  gasCost: z.string(),
});
export type BridgeQuote = z.infer<typeof BridgeQuoteSchema>;

// ========================================
// Simulation Types
// ========================================

export interface SimulationResult {
  success: boolean;
  gasUsed: string;
  error?: string;
  stateChanges?: StateChange[];
}

export interface StateChange {
  address: Address;
  key: string;
  before: string;
  after: string;
}

// ========================================
// Agent Types
// ========================================

export type AgentName = "defi" | "data" | "security" | "bridge" | "wallet";

export interface AgentResponse {
  agent: AgentName;
  success: boolean;
  data?: unknown;
  error?: string;
}

// ========================================
// MCP Tool Response
// ========================================

export interface MCPToolResult {
  content: Array<{
    type: "text";
    text: string;
  }>;
  isError?: boolean;
}

export function createToolResponse(text: string, isError = false): MCPToolResult {
  return {
    content: [{ type: "text", text }],
    isError,
  };
}

export function createJsonResponse<T>(data: T): MCPToolResult {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
  };
}
