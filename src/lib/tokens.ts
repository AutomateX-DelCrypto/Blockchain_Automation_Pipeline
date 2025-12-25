import type { Address } from "viem";
import type { TokenInfo } from "../types/index.js";

// ========================================
// Common Token Addresses by Chain
// ========================================

export const TOKENS: Record<number, Record<string, TokenInfo>> = {
  // Ethereum Mainnet
  1: {
    ETH: {
      address: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE" as Address,
      symbol: "ETH",
      name: "Ether",
      decimals: 18,
      chainId: 1,
    },
    WETH: {
      address: "0xC02aaA39b223FE8D0A0e5C4F27eAD9083C756Cc2" as Address,
      symbol: "WETH",
      name: "Wrapped Ether",
      decimals: 18,
      chainId: 1,
    },
    USDC: {
      address: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48" as Address,
      symbol: "USDC",
      name: "USD Coin",
      decimals: 6,
      chainId: 1,
    },
    USDT: {
      address: "0xdAC17F958D2ee523a2206206994597C13D831ec7" as Address,
      symbol: "USDT",
      name: "Tether USD",
      decimals: 6,
      chainId: 1,
    },
    DAI: {
      address: "0x6B175474E89094C44Da98b954EescdeCB5BE0823" as Address,
      symbol: "DAI",
      name: "Dai Stablecoin",
      decimals: 18,
      chainId: 1,
    },
  },
  // Arbitrum
  42161: {
    ETH: {
      address: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE" as Address,
      symbol: "ETH",
      name: "Ether",
      decimals: 18,
      chainId: 42161,
    },
    WETH: {
      address: "0x82aF49447D8a07e3bd95BD0d56f35241523fBab1" as Address,
      symbol: "WETH",
      name: "Wrapped Ether",
      decimals: 18,
      chainId: 42161,
    },
    USDC: {
      address: "0xaf88d065e77c8cC2239327C5EDb3A432268e5831" as Address,
      symbol: "USDC",
      name: "USD Coin",
      decimals: 6,
      chainId: 42161,
    },
    "USDC.e": {
      address: "0xFF970A61A04b1cA14834A43f5dE4533eBDDB5CC8" as Address,
      symbol: "USDC.e",
      name: "Bridged USDC",
      decimals: 6,
      chainId: 42161,
    },
    USDT: {
      address: "0xFd086bC7CD5C481DCC9C85ebE478A1C0b69FCbb9" as Address,
      symbol: "USDT",
      name: "Tether USD",
      decimals: 6,
      chainId: 42161,
    },
  },
  // Optimism
  10: {
    ETH: {
      address: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE" as Address,
      symbol: "ETH",
      name: "Ether",
      decimals: 18,
      chainId: 10,
    },
    WETH: {
      address: "0x4200000000000000000000000000000000000006" as Address,
      symbol: "WETH",
      name: "Wrapped Ether",
      decimals: 18,
      chainId: 10,
    },
    USDC: {
      address: "0x0b2C639c533813f4Aa9D7837CAf62653d097Ff85" as Address,
      symbol: "USDC",
      name: "USD Coin",
      decimals: 6,
      chainId: 10,
    },
    "USDC.e": {
      address: "0x7F5c764cBc14f9669B88837ca1490cCa17c31607" as Address,
      symbol: "USDC.e",
      name: "Bridged USDC",
      decimals: 6,
      chainId: 10,
    },
  },
  // Base
  8453: {
    ETH: {
      address: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE" as Address,
      symbol: "ETH",
      name: "Ether",
      decimals: 18,
      chainId: 8453,
    },
    WETH: {
      address: "0x4200000000000000000000000000000000000006" as Address,
      symbol: "WETH",
      name: "Wrapped Ether",
      decimals: 18,
      chainId: 8453,
    },
    USDC: {
      address: "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913" as Address,
      symbol: "USDC",
      name: "USD Coin",
      decimals: 6,
      chainId: 8453,
    },
  },
  // Polygon
  137: {
    MATIC: {
      address: "0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE" as Address,
      symbol: "MATIC",
      name: "Polygon",
      decimals: 18,
      chainId: 137,
    },
    WMATIC: {
      address: "0x0d500B1d8E8eF31E21C99d1Db9A6444d3ADf1270" as Address,
      symbol: "WMATIC",
      name: "Wrapped Matic",
      decimals: 18,
      chainId: 137,
    },
    USDC: {
      address: "0x3c499c542cEF5E3811e1192ce70d8cC03d5c3359" as Address,
      symbol: "USDC",
      name: "USD Coin",
      decimals: 6,
      chainId: 137,
    },
    "USDC.e": {
      address: "0x2791Bca1f2de4661ED88A30C99A7a9449Aa84174" as Address,
      symbol: "USDC.e",
      name: "Bridged USDC",
      decimals: 6,
      chainId: 137,
    },
    USDT: {
      address: "0xc2132D05D31c914a87C6611C10748AEb04B58e8F" as Address,
      symbol: "USDT",
      name: "Tether USD",
      decimals: 6,
      chainId: 137,
    },
  },
};

// ========================================
// Token Helpers
// ========================================

export function getToken(chainId: number, symbol: string): TokenInfo | undefined {
  return TOKENS[chainId]?.[symbol.toUpperCase()];
}

export function getTokenByAddress(chainId: number, address: Address): TokenInfo | undefined {
  const chainTokens = TOKENS[chainId];
  if (!chainTokens) return undefined;

  return Object.values(chainTokens).find(
    (token) => token.address.toLowerCase() === address.toLowerCase()
  );
}

export function getNativeToken(chainId: number): TokenInfo | undefined {
  const chainTokens = TOKENS[chainId];
  if (!chainTokens) return undefined;

  // Native tokens use the special 0xEeee... address
  return Object.values(chainTokens).find(
    (token) => token.address.toLowerCase() === "0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee"
  );
}

export function getWrappedNativeToken(chainId: number): TokenInfo | undefined {
  const symbols = chainId === 137 ? "WMATIC" : "WETH";
  return TOKENS[chainId]?.[symbols];
}

export function listTokens(chainId: number): TokenInfo[] {
  return Object.values(TOKENS[chainId] || {});
}
