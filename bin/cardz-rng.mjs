#!/usr/bin/env node
/**
 * CARDZ x Sui Post-Quantum Verifiable RNG CLI (`cardz-rng`)
 *
 * Subcommands:
 *   lucky-bag    Simulate or run a provably fair Lucky Bag / Oripa session
 *   verify       Verify a single Spec v2 / v1 draw (+ optional ML-DSA-65 seal)
 *   batch-verify Recalculate a range of nonces for audit checking
 *   audit-packet Print a copy-pasteable AI Audit packet for ChatGPT/Claude/Gemini
 *   vectors      Verify all official Spec v2 + Spec v1 + ML-DSA-65 test vectors
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildAiAuditPacket,
  isSuccess,
  pick,
  pickByRanges,
  roll,
  seedHash,
  upgradeThreshold,
  verifySeedSeal,
} from "../packages/js/index.mjs";
import { LuckyBagSession, verifyLuckyBagDraw } from "../packages/js/lucky-bag.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

function parseFlags(argv) {
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token.startsWith("--")) {
      const key = token.slice(2);
      const next = argv[i + 1];
      if (!next || next.startsWith("--")) {
        flags[key] = true;
      } else {
        flags[key] = next;
        i++;
      }
    }
  }
  return flags;
}

function cmdVectors() {
  const vectorsPath = path.join(ROOT, "vectors", "spec-v2-vectors.json");
  const data = JSON.parse(fs.readFileSync(vectorsPath, "utf8"));

  const v2 = data.spec_v2;
  if (seedHash(v2.server_seed, 2) !== v2.server_seed_hash) throw new Error("Spec v2 hash mismatch");
  const seal = verifySeedSeal({
    serverSeedHash: v2.server_seed_hash,
    pqTs: v2.pq_ts,
    pqPub: v2.pq_pub,
    pqSig: v2.pq_sig,
  });
  if (!seal.ok) throw new Error(`ML-DSA-65 seal verification failed: ${seal.reason || "invalid"}`);
  if (seal.pubSha256 !== v2.pq_pub_sha256) throw new Error("ML-DSA-65 pubkey SHA-256 mismatch");

  for (const row of v2.rolls) {
    const r = roll(v2.server_seed, v2.client_seed, row.nonce, row.draw, 2);
    if (r !== BigInt(row.roll)) throw new Error(`Spec v2 roll mismatch at nonce=${row.nonce} draw=${row.draw}`);
  }

  const v1 = data.spec_v1;
  if (seedHash(v1.server_seed, 1) !== v1.server_seed_hash) throw new Error("Spec v1 hash mismatch");
  for (const row of v1.rolls) {
    const r = roll(v1.server_seed, v1.client_seed, row.nonce, row.draw, 1);
    if (r !== BigInt(row.roll)) throw new Error(`Spec v1 roll mismatch at nonce=${row.nonce} draw=${row.draw}`);
  }

  for (const row of data.threshold) {
    if (row.error) {
      let threw = false;
      try {
        upgradeThreshold(row.input_value, row.target_market_price, row.edge_rate);
      } catch {
        threw = true;
      }
      if (!threw) throw new Error(`Expected threshold refusal for ${JSON.stringify(row)}`);
    } else {
      const th = upgradeThreshold(row.input_value, row.target_market_price, row.edge_rate);
      if (th !== BigInt(row.threshold)) throw new Error(`Threshold mismatch for ${JSON.stringify(row)}`);
    }
  }

  for (const row of data.pick) {
    const idx = pick(row.roll, row.weights);
    if (idx !== row.result) throw new Error(`Pick mismatch for roll=${row.roll}`);
  }

  for (const row of data.pick_ranges) {
    const out = pickByRanges(row.roll, row.ranges);
    if (out.f !== row.f || out.index !== row.result) {
      throw new Error(`Range pick mismatch for roll=${row.roll}`);
    }
  }

  console.log("PASS: Verified all Spec v2 (SHA-512/HMAC-SHA512 + NIST FIPS 204 ML-DSA-65), Spec v1, Pick, Ranges, and Threshold vectors.");
}

function cmdLuckyBag(flags) {
  const weights = (flags.weights || "1,4,20,75").split(",").map((x) => Number(x.trim()));
  const labels = (flags.labels || "S-Tier PSA 10 Grail|A-Tier Vintage Slab|B-Tier Modern Slab|C-Tier Collector Pack").split("|");
  const clientSeed = flags["client-seed"] || "CollectorSeed2026";
  const count = Number(flags.count || 3);
  const deplete = Boolean(flags.deplete);

  const session = new LuckyBagSession({
    title: flags.title || "CARDZ x Sui Post-Quantum Lucky Bag",
    tiers: weights.map((w, i) => ({ label: labels[i] || `Tier ${i}`, weight: w })),
    serverSeed: flags["server-seed"],
    depleteInventory: deplete,
  });

  const commit = session.getCommitment();
  const draws = [];
  for (let nonce = 1; nonce <= count; nonce++) {
    draws.push(session.draw({ clientSeed, nonce, orderId: `LB-2026-${String(nonce).padStart(4, "0")}` }));
  }
  const revealed = session.revealServerSeed();
  const audit = verifyLuckyBagDraw({
    serverSeed: revealed.serverSeed,
    serverSeedHash: commit.serverSeedHash,
    clientSeed,
    nonce: 1,
    weights: draws[0].weights,
    labels: draws[0].labels,
    recordedRoll: draws[0].roll,
    recordedPrizeIndex: draws[0].prizeIndex,
  });

  console.log(
    JSON.stringify(
      {
        commitment_before_draw: commit,
        draws,
        reveal_after_rotation: revealed,
        first_draw_independent_audit: {
          verified: audit.verified,
          hashMatches: audit.hashMatches,
          rollMatches: audit.rollMatches,
          prizeMatches: audit.prizeMatches,
          verifyUrl: audit.verifyUrl,
        },
      },
      null,
      2
    )
  );
}

function cmdVerify(flags) {
  const version = Number(flags.v || 2);
  const serverSeed = flags["server-seed"];
  const clientSeed = flags["client-seed"];
  const nonce = Number(flags.nonce ?? 0);
  const draw = Number(flags.draw ?? 0);
  if (!serverSeed || !clientSeed) {
    console.error("Required: --server-seed <seed> --client-seed <seed> [--nonce 0] [--draw 0] [--weights 1,4,20,75]");
    process.exit(1);
  }

  const computedHash = seedHash(serverSeed, version);
  const computedRoll = roll(serverSeed, clientSeed, nonce, draw, version);
  const hashMatches = flags["server-seed-hash"]
    ? computedHash === String(flags["server-seed-hash"]).toLowerCase()
    : null;

  const out = {
    specVersion: version,
    computedHash,
    hashMatches,
    nonce,
    draw,
    roll: computedRoll.toString(),
  };

  if (flags.weights) {
    const weights = flags.weights.split(",").map((x) => Number(x.trim()));
    const labels = flags.labels ? flags.labels.split("|") : [];
    const idx = pick(computedRoll, weights);
    out.prizeIndex = idx;
    if (labels[idx]) out.prizeLabel = labels[idx];
  } else if (flags.threshold) {
    out.threshold = flags.threshold;
    out.success = isSuccess(computedRoll, BigInt(flags.threshold));
  }

  if (flags["pq-sig"] && flags["pq-pub"] && flags["pq-ts"]) {
    out.pqSeal = verifySeedSeal({
      serverSeedHash: flags["server-seed-hash"] || computedHash,
      pqTs: flags["pq-ts"],
      pqPub: flags["pq-pub"],
      pqSig: flags["pq-sig"],
    });
  }

  console.log(JSON.stringify(out, null, 2));
}

function cmdBatchVerify(flags) {
  const version = Number(flags.v || 2);
  const serverSeed = flags["server-seed"];
  const clientSeed = flags["client-seed"];
  const from = Number(flags.from ?? 1);
  const to = Number(flags.to ?? 10);
  if (!serverSeed || !clientSeed) {
    console.error("Required: --server-seed <seed> --client-seed <seed> [--from 1 --to 10] [--weights 1,4,20,75]");
    process.exit(1);
  }
  if (to - from + 1 > 1000) {
    console.error("Batch verify supports up to 1,000 nonces per run.");
    process.exit(1);
  }
  const weights = flags.weights ? flags.weights.split(",").map((x) => Number(x.trim())) : null;
  const rows = [];
  for (let n = from; n <= to; n++) {
    const r = roll(serverSeed, clientSeed, n, 0, version);
    rows.push({
      nonce: n,
      roll: r.toString(),
      ...(weights ? { prizeIndex: pick(r, weights) } : {}),
    });
  }
  console.log(JSON.stringify({ specVersion: version, serverSeedHash: seedHash(serverSeed, version), count: rows.length, rows }, null, 2));
}

function cmdAuditPacket(flags) {
  const serverSeed = flags["server-seed"];
  const clientSeed = flags["client-seed"];
  if (!serverSeed || !clientSeed) {
    console.error("Required: --server-seed <seed> --client-seed <seed> --nonce <n> [--weights 1,4,20,75]");
    process.exit(1);
  }
  console.log(
    buildAiAuditPacket({
      version: Number(flags.v || 2),
      serverSeed,
      serverSeedHash: flags["server-seed-hash"],
      clientSeed,
      nonce: Number(flags.nonce ?? 0),
      draw: Number(flags.draw ?? 0),
      weights: flags.weights ? flags.weights.split(",").map((x) => Number(x.trim())) : undefined,
      labels: flags.labels ? flags.labels.split("|") : undefined,
      threshold: flags.threshold ? BigInt(flags.threshold) : undefined,
    })
  );
}

const [cmd, ...rest] = process.argv.slice(2);
const flags = parseFlags(rest);

switch (cmd) {
  case "vectors":
    cmdVectors();
    break;
  case "lucky-bag":
    cmdLuckyBag(flags);
    break;
  case "verify":
    cmdVerify(flags);
    break;
  case "batch-verify":
    cmdBatchVerify(flags);
    break;
  case "audit-packet":
    cmdAuditPacket(flags);
    break;
  default:
    console.log(`CARDZ x Sui Post-Quantum Verifiable RNG (Spec v2) CLI

Usage:
  cardz-rng vectors
  cardz-rng lucky-bag [--weights 1,4,20,75] [--labels "S|A|B|C"] [--client-seed MySeed] [--count 3] [--deplete]
  cardz-rng verify --server-seed <seed> --client-seed <seed> --nonce <n> [--draw 0] [--weights 1,4,20,75] [--v 2]
  cardz-rng batch-verify --server-seed <seed> --client-seed <seed> --from 1 --to 10 [--weights 1,4,20,75]
  cardz-rng audit-packet --server-seed <seed> --client-seed <seed> --nonce <n> [--weights 1,4,20,75]`);
    break;
}
