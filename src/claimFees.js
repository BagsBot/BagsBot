require("dotenv").config();
const { ethers } = require("ethers");
const logger = require("./logger");
const BagsCreatorFeesABI = require("../abi/BagsCreatorFees.json");

const provider = new ethers.JsonRpcProvider(process.env.RPC_URL);
const wallet = new ethers.Wallet(process.env.PRIVATE_KEY, provider);

async function claimCreatorFees() {
  logger.info("🔍 Checking pending creator fees on BagsApp...");

  const feeContract = new ethers.Contract(
    process.env.BAGS_FEE_CLAIM_CONTRACT,
    BagsCreatorFeesABI,
    wallet
  );

  try {
    // Check pending fees first
    const pending = await feeContract.pendingFees(wallet.address);
    const pendingEth = ethers.formatEther(pending);
    logger.info(`💰 Pending fees: ${pendingEth} ETH`);

    const minClaim = parseFloat(process.env.MIN_ETH_TO_CLAIM || "0.001");
    if (parseFloat(pendingEth) < minClaim) {
      logger.info(`⏳ Pending fees (${pendingEth} ETH) below minimum threshold (${minClaim} ETH). Skipping claim.`);
      return null;
    }

    // Claim fees
    logger.info("📥 Claiming creator fees...");
    const tx = await feeContract.claimFees();
    logger.info(`⏳ Claim tx submitted: ${tx.hash}`);

    const receipt = await tx.wait();
    logger.info(`✅ Fees claimed! Tx: ${receipt.hash} | Block: ${receipt.blockNumber}`);

    return { txHash: receipt.hash, amountEth: pendingEth };
  } catch (error) {
    logger.error(`❌ Error claiming fees: ${error.message}`);
    throw error;
  }
}

// Run standalone
if (require.main === module) {
  claimCreatorFees()
    .then((result) => {
      if (result) logger.info(`🎉 Claim complete: ${JSON.stringify(result)}`);
      process.exit(0);
    })
    .catch((err) => {
      logger.error(err.message);
      process.exit(1);
    });
}

module.exports = { claimCreatorFees };
