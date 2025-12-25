#!/usr/bin/env node
// ========================================
// Blockchain Automation Pipeline CLI
// ========================================
// Interactive CLI for blockchain operations with specialized subagents

import * as readline from "readline";
import { Orchestrator, listAgents, getAgentDescription } from "./orchestrator.js";
import type { AgentName } from "./agents/index.js";

// ========================================
// CLI Configuration
// ========================================

interface CLIOptions {
  verbose: boolean;
  dryRun: boolean;
  chainId: number;
}

function parseArgs(): CLIOptions {
  const args = process.argv.slice(2);
  const options: CLIOptions = {
    verbose: false,
    dryRun: false,
    chainId: 1, // Default to Ethereum mainnet
  };

  for (let i = 0; i < args.length; i++) {
    switch (args[i]) {
      case "-v":
      case "--verbose":
        options.verbose = true;
        break;
      case "--dry-run":
        options.dryRun = true;
        break;
      case "--chain":
        options.chainId = parseInt(args[++i], 10) || 1;
        break;
      case "-h":
      case "--help":
        printHelp();
        process.exit(0);
    }
  }

  return options;
}

function printHelp(): void {
  console.log(`
Blockchain Automation Pipeline

Usage: bun start [options]

Options:
  -v, --verbose    Show detailed agent routing info
  --dry-run        Simulate without executing transactions
  --chain <id>     Default chain ID (1=Ethereum, 42161=Arbitrum, etc.)
  -h, --help       Show this help message

Commands:
  /agents          List available subagents
  /agent <name>    Show agent details
  /cost            Show session cost summary
  /clear           Clear the screen
  /exit, /quit     Exit the CLI

Examples:
  > Check my ETH balance on 0x1234...
  > Swap 1 ETH to USDC on Arbitrum
  > What are the best Uniswap pools?
  > Bridge 100 USDC from Ethereum to Base
`);
}

// ========================================
// Display Helpers
// ========================================

function printBanner(): void {
  console.log(`
  ____  _            _        _           _
 | __ )| | ___   ___| | _____| |__   __ _(_)_ __
 |  _ \\| |/ _ \\ / __| |/ / __| '_ \\ / _\` | | '_ \\
 | |_) | | (_) | (__|   < (__| | | | (_| | | | | |
 |____/|_|\\___/ \\___|_|\\_\\___|_| |_|\\__,_|_|_| |_|

     _         _                        _   _
    / \\  _   _| |_ ___  _ __ ___   __ _| |_(_) ___  _ __
   / _ \\| | | | __/ _ \\| '_ \` _ \\ / _\` | __| |/ _ \\| '_ \\
  / ___ \\ |_| | || (_) | | | | | | (_| | |_| | (_) | | | |
 /_/   \\_\\__,_|\\__\\___/|_| |_| |_|\\__,_|\\__|_|\\___/|_| |_|
`);
  console.log("━".repeat(60));
  console.log("  Minimal Killer Stack: Claude + Viem + 1inch + Aave + Tenderly");
  console.log("                       + The Graph + Li.Fi");
  console.log("━".repeat(60));
  console.log("");
}

function printAgents(): void {
  console.log("\nAvailable Subagents:");
  console.log("━".repeat(40));
  for (const name of listAgents()) {
    const desc = getAgentDescription(name as AgentName);
    console.log(`  ${name.padEnd(12)} ${desc}`);
  }
  console.log("");
}

// ========================================
// Main CLI Loop
// ========================================

async function main(): Promise<void> {
  // Validate API key
  if (!process.env.ANTHROPIC_API_KEY) {
    console.error("Error: ANTHROPIC_API_KEY environment variable is required");
    console.error("Set it with: export ANTHROPIC_API_KEY=your_key_here");
    process.exit(1);
  }

  const options = parseArgs();

  printBanner();

  if (options.verbose) {
    console.log(`Mode: ${options.dryRun ? "Dry Run" : "Live"}`);
    console.log(`Default Chain: ${options.chainId}`);
    console.log("");
  }

  console.log("Type your request or /help for commands.\n");

  const orchestrator = new Orchestrator({
    verbose: options.verbose,
    dryRun: options.dryRun,
    defaultChainId: options.chainId,
  });

  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  const prompt = (): void => {
    rl.question("> ", async (input) => {
      const trimmed = input.trim();

      if (!trimmed) {
        prompt();
        return;
      }

      // Handle commands
      if (trimmed.startsWith("/")) {
        await handleCommand(trimmed, orchestrator, rl);
        prompt();
        return;
      }

      // Process user request
      console.log("");

      try {
        for await (const chunk of orchestrator.processRequest(trimmed)) {
          process.stdout.write(chunk);
        }
        console.log("\n");
      } catch (error) {
        if (error instanceof Error) {
          console.error(`\nError: ${error.message}\n`);
        } else {
          console.error("\nUnknown error occurred\n");
        }
      }

      prompt();
    });
  };

  // Handle CTRL+C gracefully
  rl.on("close", () => {
    console.log("\n");
    console.log(orchestrator.getFormattedCostSummary());
    console.log("\nGoodbye!");
    process.exit(0);
  });

  prompt();
}

// ========================================
// Command Handler
// ========================================

async function handleCommand(
  input: string,
  orchestrator: Orchestrator,
  rl: readline.Interface
): Promise<void> {
  const [command, ...args] = input.slice(1).split(" ");

  switch (command.toLowerCase()) {
    case "help":
      printHelp();
      break;

    case "agents":
      printAgents();
      break;

    case "agent":
      if (args[0]) {
        const desc = getAgentDescription(args[0] as AgentName);
        if (desc) {
          console.log(`\n${args[0]}: ${desc}\n`);
        } else {
          console.log(`\nUnknown agent: ${args[0]}`);
          printAgents();
        }
      } else {
        printAgents();
      }
      break;

    case "cost":
      console.log("\n" + orchestrator.getFormattedCostSummary() + "\n");
      break;

    case "clear":
      console.clear();
      printBanner();
      break;

    case "exit":
    case "quit":
      rl.close();
      break;

    default:
      console.log(`\nUnknown command: ${command}`);
      console.log("Type /help for available commands\n");
  }
}

// ========================================
// Entry Point
// ========================================

main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
