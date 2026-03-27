require("dotenv").config();
const cron = require("node-cron");
const logger = require("./logger");
const { claimCreatorFees } = require("./claimFees");
const { buybackAndBurn } = require("./buybackBurn");
const {
  tweetBuybackBurn,
  tweetClaimFees,
  tweetStatusUpdate,
  tweetGreeting,
} = require("./twitterBot");

logger.info("=================================================");
logger.info("     CLAWIDITY AGENT STARTING UP 🤖🔥           ");
logger.info("=================================================");

// On startup, greet the world
async function startup() {
  try {
    await tweetGreeting();
    logger.info("🚀 Clawidity is live!");
  } catch (e) {
    logger.error("Startup tweet failed: " + e.message);
  }
}

// Full claim → buyback → burn → tweet cycle
async function runClaimCycle() {
  logger.info("⚙️  Running CLAIM cycle...");
  try {
    const claimResult = await claimCreatorFees();
    if (claimResult) {
      logger.info("📢 Tweeting claim result...");
      await tweetClaimFees(claimResult);
    }
  } catch (err) {
    logger.error("Claim cycle failed: " + err.message);
  }
}

async function runBuybackCycle() {
  logger.info("⚙️  Running BUYBACK & BURN cycle...");
  try {
    const buybackResult = await buybackAndBurn();
    if (buybackResult) {
      logger.info("📢 Tweeting buyback result...");
      await tweetBuybackBurn(buybackResult);
    }
  } catch (err) {
    logger.error("Buyback cycle failed: " + err.message);
  }
}

// --- Scheduled Jobs ---

// Claim fees every 6 hours (default: "0 */6 * * *")
const claimSchedule = process.env.CRON_CLAIM_SCHEDULE || "0 */6 * * *";
cron.schedule(claimSchedule, () => {
  logger.info(`⏰ Cron triggered: CLAIM FEES`);
  runClaimCycle();
});
logger.info(`📅 Claim fees scheduled: ${claimSchedule}`);

// Buyback & burn 30 min after claim (default: "30 */6 * * *")
const buybackSchedule = process.env.CRON_BUYBACK_SCHEDULE || "30 */6 * * *";
cron.schedule(buybackSchedule, () => {
  logger.info(`⏰ Cron triggered: BUYBACK & BURN`);
  runBuybackCycle();
});
logger.info(`📅 Buyback & burn scheduled: ${buybackSchedule}`);

// Status tweet every 12 hours
const tweetSchedule = process.env.CRON_TWEET_SCHEDULE || "0 */12 * * *";
cron.schedule(tweetSchedule, () => {
  logger.info(`⏰ Cron triggered: STATUS TWEET`);
  tweetStatusUpdate();
});
logger.info(`📅 Status tweets scheduled: ${tweetSchedule}`);

// Boot
startup();

logger.info("✅ All jobs scheduled. Clawidity is running.");
