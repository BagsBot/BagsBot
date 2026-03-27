/**
 * scripts/launch-token.js
 * One-time script to launch the $CLAWIDITY token on Bags.fm.
 *
 * Usage:
 *   node scripts/launch-token.js
 *
 * After running, copy the token mint address into your .env as CLAWIDITY_TOKEN_MINT.
 */

require("dotenv").config();
const axios  = require("axios");
const fs     = require("fs");
const path   = require("path");
const { getPublicKey, signTransaction } = require("../src/wallet");
const { sendTransaction } = require("../src/bagsClient");
const { announceLaunch }  = require("../src/twitter");
const logger = require("../src/logger");

const BAGS_BASE = process.env.BAGS_BASE_URL || "https://public-api-v2.bags.fm/api/v1";
const API_KEY   = process.env.BAGS_API_KEY;

const headers = { "x-api-key": API_KEY, "Content-Type": "application/json" };

async function main() {
  const walletPubkey = getPublicKey();
  logger.info(`[launch] Launching $CLAWIDITY from wallet: ${walletPubkey}`);

  // ── 1. Create token metadata ──────────────────────────────────────────────
  logger.info("[launch] Step 1: Creating token info & metadata...");

  // Read logo if exists
  let logoBase64 = null;
  const logoPath = path.join(__dirname, "../config/clawidity-logo.png");
  if (fs.existsSync(logoPath)) {
    logoBase64 = fs.readFileSync(logoPath).toString("base64");
    logger.info("[launch] Logo found, attaching...");
  } else {
    logger.warn("[launch] No logo found at config/clawidity-logo.png — launching without logo");
  }

  const metaPayload = {
    name:        "Clawidity",
    symbol:      "CLAWIDITY",
    description: "Clawidity is an autonomous AI agent on Bags.fm. Every trade earns creator fees that are automatically claimed, used to buy back $CLAWIDITY, and burned forever. Deflationary by design.",
    twitter:     "https://x.com/ClawididtyAgent",   // update with your real handle
    website:     "https://bags.fm",
    ...(logoBase64 && { logo: logoBase64 }),
  };

  const metaRes = await axios.post(`${BAGS_BASE}/token/create-token-info`, metaPayload, { headers });
  if (!metaRes.data.success) throw new Error(`Metadata failed: ${metaRes.data.error}`);
  const { metadataUri, tokenMint } = metaRes.data.response;
  logger.info(`[launch] Token mint: ${tokenMint}`);
  logger.info(`[launch] Metadata URI: ${metadataUri}`);

  // ── 2. Build launch transaction ───────────────────────────────────────────
  logger.info("[launch] Step 2: Building launch transaction...");

  const launchPayload = {
    wallet:        walletPubkey,
    tokenMint,
    metadataUri,
    initialBuyLamports: 50_000_000,  // 0.05 SOL initial buy (adjust as you like)
  };

  const launchRes = await axios.post(`${BAGS_BASE}/token/create-launch-transaction`, launchPayload, { headers });
  if (!launchRes.data.success) throw new Error(`Launch tx failed: ${launchRes.data.error}`);
  const { transaction } = launchRes.data.response;

  // ── 3. Sign & send ────────────────────────────────────────────────────────
  logger.info("[launch] Step 3: Signing and broadcasting...");
  const signed = await signTransaction(transaction);
  const sig    = await sendTransaction(signed);
  logger.info(`[launch] ✅ Token launched! Tx: ${sig}`);
  logger.info(`[launch] 🔗 View on Bags: https://bags.fm/token/${tokenMint}`);

  // ── 4. Save mint to .env reminder ─────────────────────────────────────────
  logger.info(`\n\n⚠️  ACTION REQUIRED:\nAdd to your .env:\n  CLAWIDITY_TOKEN_MINT=${tokenMint}\n`);

  // ── 5. Tweet about it ─────────────────────────────────────────────────────
  await announceLaunch({ tokenMint });
}

main().catch((err) => {
  logger.error(`[launch] Fatal: ${err.message}`);
  process.exit(1);
});
