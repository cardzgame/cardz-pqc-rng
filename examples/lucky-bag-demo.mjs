/**
 * End-to-end Lucky Bag (福袋) / Oripa demonstration using CARDZ x Sui Spec v2.
 * Run: npm run demo:lucky-bag
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { LuckyBagSession, verifyLuckyBagDraw } from "../packages/js/lucky-bag.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vectors = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "vectors", "spec-v2-vectors.json"), "utf8")
);

const v2 = vectors.spec_v2;

console.log("=== CARDZ x Sui Post-Quantum Verifiable Lucky Bag (Spec v2) ===\n");

// 1. Pre-Draw Commitment (using the official Spec v2 + NIST FIPS 204 ML-DSA-65 test vector)
const session = new LuckyBagSession({
  title: "Pokemon PSA 10 Holiday Lucky Bag (Spec v2)",
  serverSeed: v2.server_seed,
  pqSeal: {
    pqTs: v2.pq_ts,
    pqPub: v2.pq_pub,
    pqSig: v2.pq_sig,
  },
  tiers: [
    { label: "S-Tier: PSA 10 Umbreon VMAX Alt Art (1%)", weight: 1 },
    { label: "A-Tier: PSA 10 Pikachu Promo (4%)", weight: 4 },
    { label: "B-Tier: PSA 10 Modern SAR (20%)", weight: 20 },
    { label: "C-Tier: Graded Collector Slab (75%)", weight: 75 },
  ],
});

const commitment = session.getCommitment();
console.log("1) Pre-Draw Public Commitment (locked BEFORE customer opens bag):");
console.log("   SHA-512 Server Seed Hash:", commitment.serverSeedHash);
console.log("   NIST FIPS 204 ML-DSA-65 Seal Timestamp:", commitment.pqSeal.pqTs);
console.log("   Published Tier Weights:", commitment.tiers.map((t) => `${t.label} [w=${t.weight}]`).join(" | "));
console.log();

// 2. Customer opens a Lucky Bag with their own Client Seed + incrementing Nonce
const drawRecord = session.draw({
  clientSeed: v2.client_seed,
  nonce: 5,
  orderId: "LB-2026-0005",
});
console.log("2) Deterministic Local HMAC-SHA512 Draw (zero blockchain latency):");
console.log("   Order ID:", drawRecord.orderId);
console.log("   Client Seed:", drawRecord.clientSeed, "| Nonce:", drawRecord.nonce, "| Draw:", drawRecord.draw);
console.log("   Roll (uint32):", drawRecord.roll);
console.log("   Result:", `#${drawRecord.prizeIndex} -> ${drawRecord.prizeLabel}`);
console.log();

// 3. Seed Rotation -> Reveal Server Seed -> Independent Zero-Trust Audit
const revealed = session.revealServerSeed();
const audit = verifyLuckyBagDraw({
  serverSeed: revealed.serverSeed,
  serverSeedHash: commitment.serverSeedHash,
  clientSeed: drawRecord.clientSeed,
  nonce: drawRecord.nonce,
  draw: drawRecord.draw,
  weights: drawRecord.weights,
  labels: drawRecord.labels,
  recordedRoll: drawRecord.roll,
  recordedPrizeIndex: drawRecord.prizeIndex,
  pqSeal: commitment.pqSeal,
});

console.log("3) Independent Verification Result:");
console.log("   Overall Verified:", audit.verified);
console.log("   SHA-512 Commitment Match:", audit.hashMatches);
console.log("   ML-DSA-65 Lattice Seal Valid:", audit.pqSealCheck?.ok, `(pub SHA-256: ${audit.pqSealCheck?.pubSha256.slice(0, 16)}...)`);
console.log("   Roll Match:", audit.rollMatches);
console.log("   Prize Match:", audit.prizeMatches);
console.log("   One-Click Browser Verify URL:", audit.verifyUrl.slice(0, 110) + "...");
