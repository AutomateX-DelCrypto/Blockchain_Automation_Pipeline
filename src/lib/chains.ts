import { mainnet, arbitrum, optimism, base, polygon } from "viem/chains";
import type { Chain } from "viem";
import type { ChainConfig } from "../types/index.js";

// ========================================
// Supported Chains
// ========================================

export const SUPPORTED_CHAINS: Record<number, Chain> = {
  1: mainnet,
  42161: arbitrum,
  10: optimism,
  8453: base,
  137: polygon,
};

export const CHAIN_IDS = Object.keys(SUPPORTED_CHAINS).map(Number);

// ========================================
// Chain Configurations
// ========================================

export function getChainConfig(chainId: number): ChainConfig {
  const chain = SUPPORTED_CHAINS[chainId];
  if (!chain) {
    throw new Error(`Unsupported chain ID: ${chainId}`);
  }

  const rpcEnvKeys: Record<number, string> = {
    1: "ETH_RPC_URL",
    42161: "ARB_RPC_URL",
    10: "OP_RPC_URL",
    8453: "BASE_RPC_URL",
    137: "POLYGON_RPC_URL",
  };

  const rpcUrl = process.env[rpcEnvKeys[chainId]] || chain.rpcUrls.default.http[0];

  return {
    id: chain.id,
    name: chain.name,
    nativeCurrency: chain.nativeCurrency,
    rpcUrl,
    blockExplorer: chain.blockExplorers?.default.url || "",
  };
}

// ========================================
// Chain Helpers
// ========================================

export function getChainName(chainId: number): string {
  return SUPPORTED_CHAINS[chainId]?.name || `Chain ${chainId}`;
}

export function isChainSupported(chainId: number): boolean {
  return chainId in SUPPORTED_CHAINS;
}

export function getBlockExplorerUrl(chainId: number, hash: string, type: "tx" | "address" = "tx"): string {
  const chain = SUPPORTED_CHAINS[chainId];
  if (!chain?.blockExplorers?.default) return "";

  const baseUrl = chain.blockExplorers.default.url;
  return `${baseUrl}/${type}/${hash}`;
}

// ========================================
// Protocol Addresses by Chain
// ========================================

export const PROTOCOL_ADDRESSES: Record<number, Record<string, `0x${string}`>> = {
  // Ethereum Mainnet
  1: {
    AAVE_POOL: "0x87870Bca3F3fD6335C3F4ce8392D69350B4fA4E2",
    AAVE_POOL_DATA_PROVIDER: "0x7B4EB56E7CD4b454BA8ff71E4518426369a138a3",
    ONEINCH_ROUTER: "0x111111125421cA6dc452d289314280a0f8842A65",
    UNISWAP_ROUTER: "0xE592427A0AEce92De3Edee1F18E0157C05861564",
  },
  // Arbitrum
  42161: {
    AAVE_POOL: "0x794a61358D6845594F94dc1DB02A252b5b4814aD",
    AAVE_POOL_DATA_PROVIDER: "0x69FA688f1Dc47d4B5d8029D5a35FB7a548310654",
    ONEINCH_ROUTER: "0x111111125421cA6dc452d289314280a0f8842A65",
    UNISWAP_ROUTER: "0xE592427A0AEce92De3Edee1F18E0157C05861564",
  },
  // Optimism
  10: {
    AAVE_POOL: "0x794a61358D6845594F94dc1DB02A252b5b4814aD",
    AAVE_POOL_DATA_PROVIDER: "0x69FA688f1Dc47d4B5d8029D5a35FB7a548310654",
    ONEINCH_ROUTER: "0x111111125421cA6dc452d289314280a0f8842A65",
    UNISWAP_ROUTER: "0xE592427A0AEce92De3Edee1F18E0157C05861564",
  },
  // Base
  8453: {
    AAVE_POOL: "0xA238Dd80C259a72e81d7e4664a9801593F98d1c5",
    AAVE_POOL_DATA_PROVIDER: "0x2d8A3C5677189723C4cB8873CfC9C8976FDF38Ac",
    ONEINCH_ROUTER: "0x111111125421cA6dc452d289314280a0f8842A65",
    UNISWAP_ROUTER: "0x2626664c2603336E57B271c5C0b26F421741e481",
  },
  // Polygon
  137: {
    AAVE_POOL: "0x794a61358D6845594F94dc1DB02A252b5b4814aD",
    AAVE_POOL_DATA_PROVIDER: "0x69FA688f1Dc47d4B5d8029D5a35FB7a548310654",
    ONEINCH_ROUTER: "0x111111125421cA6dc452d289314280a0f8842A65",
    UNISWAP_ROUTER: "0xE592427A0AEce92De3Edee1F18E0157C05861564",
  },
};

export function getProtocolAddress(chainId: number, protocol: string): `0x${string}` | undefined {
  return PROTOCOL_ADDRESSES[chainId]?.[protocol];
}
