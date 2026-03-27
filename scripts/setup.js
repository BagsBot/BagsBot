/**
 * scripts/setup.js
 * Validates your environment and prints a pre-flight checklist.
 */

require("dotenv").config();
const { getPublicKey, getSolBalance } = require("../src/wallet");
const { LAMPORTS_PER_SOL } = require("@solana/web3.js");
const logger = require("../src/logger");

const REQUIRED_VARS = [
  "BAGS_API_KEY",
  "AGENT_PRIVATE_KEY",
  "SOLANA_RPC_URL",
  "CLAWIDITY_TOKEN_MINT",
  "TWITTER_APP_KEY",
  "TWITTER_APP_SECRET",
  "TWITTER_ACCESS_TOKEN",
  "TWITTER_ACCESS_SECRET",
];

async function main() {
  logger.info("=== Clawidity Environment Check ===\n");

  let ok = true;
  for (const v of REQUIRED_VARS) {
    const set = !!process.env[v];
    logger.info(`  ${set ? "✅" : "❌"} ${v}${set ? "" : "  ← MISSING"}`);
    if (!set) ok = false;
  }

  console.log();

  try {
    const pub = getPublicKey();
    const bal = await getSolBalance();
    logger.info(`  💳 Wallet: ${pub}`);
    logger.info(`  💰 Balance: ${(bal / LAMPORTS_PER_SOL).toFixed(6)} SOL`);
  } catch (err) {
    logger.error(`  ❌ Wallet error: ${err.message}`);
    ok = false;
  }

  console.log();
  if (ok) {
    logger.info("✅ All checks passed. Run `npm start` to launch the agent.");
  } else {
    logger.warn("⚠️  Some checks failed. Fill in your .env file and try again.");
  }
}

main().catch(console.error);
