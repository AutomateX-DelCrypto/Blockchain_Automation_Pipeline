import { tool, createSdkMcpServer } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import { getChainName } from "../../lib/chains.js";
import { createToolResponse, createJsonResponse } from "../../types/index.js";

// ========================================
// Tenderly API Helper
// ========================================

async function tenderlyFetch(endpoint: string, method: "GET" | "POST" = "GET", body?: unknown): Promise<unknown> {
  const accessKey = process.env.TENDERLY_ACCESS_KEY;
  const account = process.env.TENDERLY_ACCOUNT;
  const project = process.env.TENDERLY_PROJECT;

  if (!accessKey || !account || !project) {
    throw new Error("TENDERLY_ACCESS_KEY, TENDERLY_ACCOUNT, and TENDERLY_PROJECT environment variables are required");
  }

  const url = `https://api.tenderly.co/api/v1/account/${account}/project/${project}${endpoint}`;

  const response = await fetch(url, {
    method,
    headers: {
      "X-Access-Key": accessKey,
      "Content-Type": "application/json",
    },
    body: body ? JSON.stringify(body) : undefined,
  });

  if (!response.ok) {
    const error = await response.text();
    throw new Error(`Tenderly API error: ${response.status} - ${error}`);
  }

  return response.json();
}

// ========================================
// Tenderly Tools
// ========================================

const simulateTransaction = tool(
  "tenderly_simulate",
  "Simulate a transaction on Tenderly to preview its effects before execution",
  {
    chainId: z.number().describe("Chain ID (1=Ethereum, 42161=Arbitrum, etc.)"),
    from: z.string().describe("Sender address"),
    to: z.string().describe("Destination address"),
    data: z.string().optional().describe("Transaction calldata (hex)"),
    value: z.string().optional().describe("Value in wei"),
    gasLimit: z.number().optional().describe("Gas limit"),
  },
  async ({ chainId, from, to, data, value, gasLimit }) => {
    try {
      const simulation = await tenderlyFetch("/simulate", "POST", {
        network_id: chainId.toString(),
        from,
        to,
        input: data || "0x",
        value: value || "0",
        gas: gasLimit || 8000000,
        save: true,
        save_if_fails: true,
        simulation_type: "quick",
      }) as {
        simulation: {
          id: string;
          status: boolean;
          gas_used: number;
          error_message?: string;
          transaction_info?: {
            call_trace?: {
              calls?: Array<{
                to: string;
                function_name?: string;
              }>;
            };
          };
        };
      };

      const sim = simulation.simulation;

      if (!sim.status) {
        return createJsonResponse({
          success: false,
          chain: getChainName(chainId),
          error: sim.error_message || "Transaction would fail",
          simulationId: sim.id,
          gasUsed: sim.gas_used,
          viewUrl: `https://dashboard.tenderly.co/simulation/${sim.id}`,
        });
      }

      // Extract contract calls for summary
      const calls = sim.transaction_info?.call_trace?.calls || [];
      const contractCalls = calls
        .filter((c) => c.function_name)
        .map((c) => ({
          contract: c.to,
          function: c.function_name,
        }));

      return createJsonResponse({
        success: true,
        chain: getChainName(chainId),
        gasUsed: sim.gas_used,
        simulationId: sim.id,
        contractCalls: contractCalls.slice(0, 10), // Limit to 10
        viewUrl: `https://dashboard.tenderly.co/simulation/${sim.id}`,
      });
    } catch (error) {
      return createToolResponse(`Simulation error: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const simulateBundle = tool(
  "tenderly_bundle",
  "Simulate multiple transactions as a bundle to preview combined effects",
  {
    chainId: z.number().describe("Chain ID"),
    transactions: z.string().describe("JSON array of transactions [{from, to, data, value}]"),
  },
  async ({ chainId, transactions }) => {
    try {
      const txs = JSON.parse(transactions) as Array<{
        from: string;
        to: string;
        data?: string;
        value?: string;
      }>;

      const simulations = await tenderlyFetch("/simulate-bundle", "POST", {
        simulations: txs.map((tx) => ({
          network_id: chainId.toString(),
          from: tx.from,
          to: tx.to,
          input: tx.data || "0x",
          value: tx.value || "0",
          gas: 8000000,
          save: true,
        })),
      }) as {
        simulation_results: Array<{
          simulation: {
            id: string;
            status: boolean;
            gas_used: number;
            error_message?: string;
          };
        }>;
      };

      const results = simulations.simulation_results.map((r, i) => ({
        index: i,
        success: r.simulation.status,
        gasUsed: r.simulation.gas_used,
        error: r.simulation.error_message,
        simulationId: r.simulation.id,
      }));

      const allSuccess = results.every((r) => r.success);
      const totalGas = results.reduce((sum, r) => sum + r.gasUsed, 0);

      return createJsonResponse({
        chain: getChainName(chainId),
        bundleSuccess: allSuccess,
        totalGasUsed: totalGas,
        transactionCount: txs.length,
        results,
      });
    } catch (error) {
      return createToolResponse(`Bundle simulation error: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

const decodeCalldata = tool(
  "tenderly_decode",
  "Decode transaction calldata to understand what a transaction will do",
  {
    chainId: z.number().describe("Chain ID"),
    to: z.string().describe("Contract address"),
    data: z.string().describe("Transaction calldata (hex)"),
  },
  async ({ chainId, to, data }) => {
    try {
      // Use Tenderly's decoding endpoint
      const decoded = await tenderlyFetch(`/contracts/${chainId}/${to}/decode`, "POST", {
        input: data,
      }) as {
        function_name?: string;
        inputs?: Array<{
          name: string;
          type: string;
          value: unknown;
        }>;
      };

      if (!decoded.function_name) {
        return createToolResponse("Could not decode calldata. Contract ABI may not be verified.", false);
      }

      return createJsonResponse({
        chain: getChainName(chainId),
        contract: to,
        function: decoded.function_name,
        parameters: decoded.inputs?.map((input) => ({
          name: input.name,
          type: input.type,
          value: String(input.value),
        })),
      });
    } catch (error) {
      // If decoding fails, provide raw info
      return createJsonResponse({
        chain: getChainName(chainId),
        contract: to,
        calldata: data,
        note: "Decoding failed - contract may not be verified on Tenderly",
        selector: data.slice(0, 10),
      });
    }
  }
);

const getContractInfo = tool(
  "tenderly_contract",
  "Get contract information including verification status and ABI",
  {
    chainId: z.number().describe("Chain ID"),
    address: z.string().describe("Contract address"),
  },
  async ({ chainId, address }) => {
    try {
      const contract = await tenderlyFetch(`/contracts/${chainId}/${address}`) as {
        contract: {
          address: string;
          network_id: string;
          contract_name?: string;
          verified?: boolean;
          evm_version?: string;
        };
      };

      return createJsonResponse({
        chain: getChainName(chainId),
        address: contract.contract.address,
        name: contract.contract.contract_name || "Unknown",
        verified: contract.contract.verified || false,
        evmVersion: contract.contract.evm_version,
      });
    } catch (error) {
      return createToolResponse(`Error getting contract info: ${error instanceof Error ? error.message : String(error)}`, true);
    }
  }
);

// ========================================
// Export MCP Server
// ========================================

export const tenderlyServer = createSdkMcpServer({
  name: "tenderly",
  version: "1.0.0",
  tools: [simulateTransaction, simulateBundle, decodeCalldata, getContractInfo],
});
