import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { formatUnits, parseUnits, isAddress, encodeFunctionData } from "viem";
import { getPublicClient } from "../../lib/clients.js";
import { getChainName, isChainSupported, getProtocolAddress } from "../../lib/chains.js";
import { createToolResponse, createJsonResponse } from "../../types/index.js";

// Aave V3 Pool ABI (simplified for key functions)
const AAVE_POOL_ABI = [
  {
    name: "getUserAccountData",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "user", type: "address" }],
    outputs: [
      { name: "totalCollateralBase", type: "uint256" },
      { name: "totalDebtBase", type: "uint256" },
      { name: "availableBorrowsBase", type: "uint256" },
      { name: "currentLiquidationThreshold", type: "uint256" },
      { name: "ltv", type: "uint256" },
      { name: "healthFactor", type: "uint256" },
    ],
  },
  {
    name: "supply",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "asset", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "onBehalfOf", type: "address" },
      { name: "referralCode", type: "uint16" },
    ],
    outputs: [],
  },
  {
    name: "withdraw",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "asset", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "to", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "borrow",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "asset", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "interestRateMode", type: "uint256" },
      { name: "referralCode", type: "uint16" },
      { name: "onBehalfOf", type: "address" },
    ],
    outputs: [],
  },
  {
    name: "repay",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "asset", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "interestRateMode", type: "uint256" },
      { name: "onBehalfOf", type: "address" },
    ],
    outputs: [{ name: "", type: "uint256" }],
  },
] as const;

// ========================================
// Aave Tools
// ========================================

const getUserData = tool(
  "aave_user_data",
  "Get a user's Aave V3 account data including collateral, debt, and health factor",
  {
    userAddress: z.string().describe("User wallet address"),
    chainId: z.number().default(1).describe("Chain ID (1=Ethereum, 42161=Arbitrum, 10=Optimism, 8453=Base, 137=Polygon)"),
  },
  async ({ userAddress, chainId }) => {
    try {
      if (!isAddress(userAddress)) {
        return createToolResponse("Invalid user address", true);
      }
      if (!isChainSupported(chainId)) {
        return createToolResponse(`Unsupported chain: ${chainId}`, true);
      }

      const poolAddress = getProtocolAddress(chainId, "AAVE_POOL");
      if (!poolAddress) {
        return createToolResponse(`Aave not available on chain ${chainId}`, true);
      }

      const client = getPublicClient(chainId);
      const result = await client.readContract({
        address: poolAddress,
        abi: AAVE_POOL_ABI,
        functionName: "getUserAccountData",
        args: [userAddress as `0x${string}`],
      });

      const [
        totalCollateralBase,
        totalDebtBase,
        availableBorrowsBase,
        currentLiquidationThreshold,
        ltv,
        healthFactor,
      ] = result as [bigint, bigint, bigint, bigint, bigint, bigint];

      // Aave uses 8 decimals for USD values
      const formatUsd = (value: bigint) => formatUnits(value, 8);

      // Health factor has 18 decimals
      const hf = formatUnits(healthFactor, 18);

      return createJsonResponse({
        chain: getChainName(chainId),
        user: userAddress,
        account: {
          totalCollateralUSD: formatUsd(totalCollateralBase),
          totalDebtUSD: formatUsd(totalDebtBase),
          availableBorrowsUSD: formatUsd(availableBorrowsBase),
          liquidationThreshold: (Number(currentLiquidationThreshold) / 100).toFixed(2) + "%",
          loanToValue: (Number(ltv) / 100).toFixed(2) + "%",
          healthFactor: hf,
        },
        status: parseFloat(hf) < 1.1 ? "AT RISK" : parseFloat(hf) < 1.5 ? "LOW" : "HEALTHY",
        warning: parseFloat(hf) < 1.1 ? "Health factor below 1.1 - at risk of liquidation!" : undefined,
      });
    } catch (error) {
      return createToolResponse(`Error getting Aave data: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const buildSupplyTx = tool(
  "aave_supply",
  "Build a transaction to supply assets to Aave V3 as collateral",
  {
    asset: z.string().describe("Token address to supply"),
    amount: z.string().describe("Amount to supply (human readable, e.g., '100')"),
    decimals: z.number().default(18).describe("Token decimals"),
    onBehalfOf: z.string().describe("Address to credit (usually same as sender)"),
    chainId: z.number().default(1).describe("Chain ID"),
  },
  async ({ asset, amount, decimals, onBehalfOf, chainId }) => {
    try {
      if (!isAddress(asset) || !isAddress(onBehalfOf)) {
        return createToolResponse("Invalid address", true);
      }

      const poolAddress = getProtocolAddress(chainId, "AAVE_POOL");
      if (!poolAddress) {
        return createToolResponse(`Aave not available on chain ${chainId}`, true);
      }

      const amountWei = parseUnits(amount, decimals);

      const calldata = encodeFunctionData({
        abi: AAVE_POOL_ABI,
        functionName: "supply",
        args: [asset as `0x${string}`, amountWei, onBehalfOf as `0x${string}`, 0],
      });

      return createJsonResponse({
        chain: getChainName(chainId),
        action: "supply",
        asset,
        amount,
        transaction: {
          to: poolAddress,
          data: calldata,
          value: "0",
        },
        note: "Remember to approve the token first if not already approved!",
      });
    } catch (error) {
      return createToolResponse(`Error building supply tx: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const buildWithdrawTx = tool(
  "aave_withdraw",
  "Build a transaction to withdraw supplied assets from Aave V3",
  {
    asset: z.string().describe("Token address to withdraw"),
    amount: z.string().describe("Amount to withdraw (human readable). Use 'max' for full balance"),
    decimals: z.number().default(18).describe("Token decimals"),
    to: z.string().describe("Address to receive the withdrawn tokens"),
    chainId: z.number().default(1).describe("Chain ID"),
  },
  async ({ asset, amount, decimals, to, chainId }) => {
    try {
      if (!isAddress(asset) || !isAddress(to)) {
        return createToolResponse("Invalid address", true);
      }

      const poolAddress = getProtocolAddress(chainId, "AAVE_POOL");
      if (!poolAddress) {
        return createToolResponse(`Aave not available on chain ${chainId}`, true);
      }

      // Use max uint256 for full withdrawal
      const amountWei = amount.toLowerCase() === "max"
        ? BigInt("0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff")
        : parseUnits(amount, decimals);

      const calldata = encodeFunctionData({
        abi: AAVE_POOL_ABI,
        functionName: "withdraw",
        args: [asset as `0x${string}`, amountWei, to as `0x${string}`],
      });

      return createJsonResponse({
        chain: getChainName(chainId),
        action: "withdraw",
        asset,
        amount: amount === "max" ? "MAX (full balance)" : amount,
        to,
        transaction: {
          to: poolAddress,
          data: calldata,
          value: "0",
        },
      });
    } catch (error) {
      return createToolResponse(`Error building withdraw tx: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const buildBorrowTx = tool(
  "aave_borrow",
  "Build a transaction to borrow assets from Aave V3",
  {
    asset: z.string().describe("Token address to borrow"),
    amount: z.string().describe("Amount to borrow (human readable)"),
    decimals: z.number().default(18).describe("Token decimals"),
    onBehalfOf: z.string().describe("Address taking on the debt"),
    interestRateMode: z.number().default(2).describe("1 = Stable, 2 = Variable"),
    chainId: z.number().default(1).describe("Chain ID"),
  },
  async ({ asset, amount, decimals, onBehalfOf, interestRateMode, chainId }) => {
    try {
      if (!isAddress(asset) || !isAddress(onBehalfOf)) {
        return createToolResponse("Invalid address", true);
      }

      const poolAddress = getProtocolAddress(chainId, "AAVE_POOL");
      if (!poolAddress) {
        return createToolResponse(`Aave not available on chain ${chainId}`, true);
      }

      const amountWei = parseUnits(amount, decimals);

      const calldata = encodeFunctionData({
        abi: AAVE_POOL_ABI,
        functionName: "borrow",
        args: [
          asset as `0x${string}`,
          amountWei,
          BigInt(interestRateMode),
          0,
          onBehalfOf as `0x${string}`,
        ],
      });

      return createJsonResponse({
        chain: getChainName(chainId),
        action: "borrow",
        asset,
        amount,
        interestRateMode: interestRateMode === 1 ? "Stable" : "Variable",
        transaction: {
          to: poolAddress,
          data: calldata,
          value: "0",
        },
        warning: "Ensure you have sufficient collateral before borrowing!",
      });
    } catch (error) {
      return createToolResponse(`Error building borrow tx: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const buildRepayTx = tool(
  "aave_repay",
  "Build a transaction to repay borrowed assets on Aave V3",
  {
    asset: z.string().describe("Token address to repay"),
    amount: z.string().describe("Amount to repay (human readable). Use 'max' for full repayment"),
    decimals: z.number().default(18).describe("Token decimals"),
    onBehalfOf: z.string().describe("Address whose debt to repay"),
    interestRateMode: z.number().default(2).describe("1 = Stable, 2 = Variable"),
    chainId: z.number().default(1).describe("Chain ID"),
  },
  async ({ asset, amount, decimals, onBehalfOf, interestRateMode, chainId }) => {
    try {
      if (!isAddress(asset) || !isAddress(onBehalfOf)) {
        return createToolResponse("Invalid address", true);
      }

      const poolAddress = getProtocolAddress(chainId, "AAVE_POOL");
      if (!poolAddress) {
        return createToolResponse(`Aave not available on chain ${chainId}`, true);
      }

      const amountWei = amount.toLowerCase() === "max"
        ? BigInt("0xffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffffff")
        : parseUnits(amount, decimals);

      const calldata = encodeFunctionData({
        abi: AAVE_POOL_ABI,
        functionName: "repay",
        args: [
          asset as `0x${string}`,
          amountWei,
          BigInt(interestRateMode),
          onBehalfOf as `0x${string}`,
        ],
      });

      return createJsonResponse({
        chain: getChainName(chainId),
        action: "repay",
        asset,
        amount: amount === "max" ? "MAX (full debt)" : amount,
        interestRateMode: interestRateMode === 1 ? "Stable" : "Variable",
        transaction: {
          to: poolAddress,
          data: calldata,
          value: "0",
        },
        note: "Remember to approve the token first if not already approved!",
      });
    } catch (error) {
      return createToolResponse(`Error building repay tx: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

// ========================================
// Export MCP Server
// ========================================

export const aaveServer = createSdkMcpServer({
  name: "aave-v3",
  version: "1.0.0",
  tools: [getUserData, buildSupplyTx, buildWithdrawTx, buildBorrowTx, buildRepayTx],
});
