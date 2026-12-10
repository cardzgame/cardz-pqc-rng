/**
 * High-level Lucky Bag (福袋) / Oripa / Blind Box / Ichiban Kuji session engine
 * powered by CARDZ x Sui Post-Quantum Verifiable RNG (Spec v2).
 *
 * Demonstrates the full 4-phase provably fair lifecycle:
 *   1. Commit (pre-draw): lock Server Seed with SHA-512 (+ optional ML-DSA-65 seal)
 *   2. Publish Pool: lock tier weights & labels before any customer draws
 *   3. Draw: deterministic zero-latency local HMAC-SHA512 roll per customer nonce
 *   4. Reveal & Audit: reveal Server Seed after rotation + verify every draw offline
 */

import {
  buildAiAuditPacket,
  generateServerSeed,
  pick,
  roll,
  seedHash,
  verifyLink,
  verifySeedSeal,
} from "./index.mjs";

export class LuckyBagSession {
  /**
   * @param {{
   *   title: string,
   *   tiers: Array<{ label: string, weight: number, inventory?: number }>,
   *   serverSeed?: string,
   *   depleteInventory?: boolean,
   *   pqSeal?: { pqTs: number, pqPub: string, pqSig: string } | null
   * }} config
   */
  constructor({ title, tiers, serverSeed, depleteInventory = false, pqSeal = null }) {
    if (!Array.isArray(tiers) || tiers.length === 0) {
      throw new Error("LuckyBagSession requires at least one prize tier");
    }
    this.title = title;
    this.depleteInventory = Boolean(depleteInventory);
    this._serverSeed = serverSeed || generateServerSeed();
    this.serverSeedHash = seedHash(this._serverSeed, 2);
    this.pqSeal = pqSeal;
    this.revealed = false;
    this.tiers = tiers.map((t) => ({
      label: String(t.label),
      weight: Number(t.weight),
      remaining: Number(t.inventory ?? t.weight),
    }));
    this.records = [];
  }

  /**
   * Public pre-draw commitment published BEFORE any customer opens a Lucky Bag.
   */
  getCommitment() {
    return {
      spec: "v2",
      title: this.title,
      mode: this.depleteInventory ? "ichiban-kuji-depleting" : "fixed-weight-lucky-bag",
      serverSeedHash: this.serverSeedHash,
      pqSeal: this.pqSeal,
      tiers: this.tiers.map((t) => ({
        label: t.label,
        weight: this.depleteInventory ? t.remaining : t.weight,
      })),
    };
  }

  /**
   * Draw one Lucky Bag (or multi-slot pack with drawCount > 1) for a customer.
   *
   * @param {{ clientSeed: string, nonce: number, drawCount?: number, orderId?: string }} params
   */
  draw({ clientSeed, nonce, drawCount = 1, orderId = `LB-${nonce}` }) {
    if (this.revealed) {
      throw new Error("Cannot draw after Server Seed has been revealed; rotate to a new session");
    }
    if (!Number.isInteger(nonce) || nonce < 0) {
      throw new RangeError("nonce must be a non-negative integer");
    }

    const pulls = [];
    for (let drawIndex = 0; drawIndex < drawCount; drawIndex++) {
      const weights = this.tiers.map((t) => (this.depleteInventory ? t.remaining : t.weight));
      const labels = this.tiers.map((t) => t.label);
      const total = weights.reduce((a, b) => a + b, 0);
      if (total <= 0) throw new Error("Prize pool is sold out");

      const r = roll(this._serverSeed, clientSeed, nonce, drawIndex, 2);
      const prizeIndex = pick(r, weights);
      if (this.depleteInventory) {
        this.tiers[prizeIndex].remaining -= 1;
      }

      const record = {
        orderId,
        specVersion: 2,
        gameType: this.depleteInventory ? "Ichiban Kuji" : "Lucky Bag",
        serverSeedHash: this.serverSeedHash,
        clientSeed,
        nonce,
        draw: drawIndex,
        weights,
        labels,
        roll: r.toString(),
        prizeIndex,
        prizeLabel: labels[prizeIndex],
      };
      this.records.push(record);
      pulls.push(record);
    }

    return drawCount === 1 ? pulls[0] : pulls;
  }

  /**
   * Rotate/close the session and reveal the plaintext Server Seed for public audit.
   */
  revealServerSeed() {
    this.revealed = true;
    return {
      serverSeed: this._serverSeed,
      serverSeedHash: this.serverSeedHash,
      totalDraws: this.records.length,
    };
  }
}

/**
 * Independently verify a completed Lucky Bag draw record after Server Seed reveal.
 *
 * @param {{
 *   serverSeed: string,
 *   serverSeedHash?: string,
 *   clientSeed: string,
 *   nonce: number,
 *   draw?: number,
 *   weights: number[],
 *   labels?: string[],
 *   recordedRoll?: string | number | bigint,
 *   recordedPrizeIndex?: number,
 *   pqSeal?: { pqTs: number, pqPub: string, pqSig: string } | null
 * }} input
 */
export function verifyLuckyBagDraw(input) {
  const drawIndex = input.draw ?? 0;
  const computedHash = seedHash(input.serverSeed, 2);
  const hashMatches = input.serverSeedHash
    ? computedHash === String(input.serverSeedHash).toLowerCase()
    : null;

  const computedRoll = roll(input.serverSeed, input.clientSeed, input.nonce, drawIndex, 2);
  const computedPrizeIndex = pick(computedRoll, input.weights);

  const rollMatches =
    input.recordedRoll !== undefined ? computedRoll === BigInt(input.recordedRoll) : null;
  const prizeMatches =
    input.recordedPrizeIndex !== undefined ? computedPrizeIndex === Number(input.recordedPrizeIndex) : null;

  let pqSealCheck = null;
  if (input.pqSeal) {
    pqSealCheck = verifySeedSeal({
      serverSeedHash: input.serverSeedHash || computedHash,
      ...input.pqSeal,
    });
  }

  const verified =
    (hashMatches !== false) &&
    (rollMatches !== false) &&
    (prizeMatches !== false) &&
    (pqSealCheck === null || pqSealCheck.ok === true);

  return {
    verified,
    specVersion: 2,
    computedHash,
    hashMatches,
    computedRoll: computedRoll.toString(),
    rollMatches,
    computedPrizeIndex,
    computedPrizeLabel: input.labels?.[computedPrizeIndex] ?? null,
    prizeMatches,
    pqSealCheck,
    verifyUrl: verifyLink({
      v: 2,
      game: "pick",
      game_type: "Lucky Bag",
      server_seed: input.serverSeed,
      server_seed_hash: input.serverSeedHash || computedHash,
      client_seed: input.clientSeed,
      nonce: input.nonce,
      draw: drawIndex,
      weights: input.weights.join(","),
      labels: input.labels ? input.labels.join("|") : undefined,
      roll: computedRoll.toString(),
      result: computedPrizeIndex,
      ...(input.pqSeal
        ? {
            pq_ts: input.pqSeal.pqTs,
            pq_pub: input.pqSeal.pqPub,
            pq_sig: input.pqSeal.pqSig,
          }
        : {}),
    }),
    aiAuditPacket: buildAiAuditPacket({
      version: 2,
      serverSeed: input.serverSeed,
      serverSeedHash: input.serverSeedHash || computedHash,
      clientSeed: input.clientSeed,
      nonce: input.nonce,
      draw: drawIndex,
      weights: input.weights,
      labels: input.labels,
      ...(input.pqSeal || {}),
    }),
  };
}
