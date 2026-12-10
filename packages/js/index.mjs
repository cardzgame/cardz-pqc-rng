/**
 * CARDZ x Sui Post-Quantum Verifiable RNG (Spec v2)
 * Zero-dependency ESM reference implementation (Node.js 20+ / 24+).
 *
 * Primitives:
 * - Spec v2 (Post-Quantum): SHA-512 commitments, HMAC-SHA512 Roll derivation
 *   (16 draws per 64-byte block), optional NIST FIPS 204 (ML-DSA-65) seals.
 * - Spec v1 (Classic): SHA-256 commitments, HMAC-SHA256 Roll derivation
 *   (8 draws per 32-byte block) — preserved for full historical verification.
 *
 * License: Apache-2.0
 */

import { createHash, createHmac, randomBytes, sign as cryptoSign } from "node:crypto";
import { mlDsa65Verify } from "./vendor/pqc-mldsa65.mjs";

export const SPACE = 2n ** 32n; // 4,294,967,296
export const SEAL_PREFIX = "JACKZ-FAIR-V2";
export const DEFAULT_VERIFY_URL = "https://jackz.ai/verify";

/**
 * Generate a 512-bit (64-byte -> 128 lowercase hex) Server Seed.
 * Optionally mixes hardware QRNG bytes via SHA-512(csprng_64B || qrng_bytes)
 * with zero draw-latency impact.
 *
 * @param {Uint8Array | Buffer} [optionalQrngBytes]
 * @returns {string} 128-char lowercase hex server seed
 */
export function generateServerSeed(optionalQrngBytes) {
  const osEntropy = randomBytes(64);
  if (optionalQrngBytes && optionalQrngBytes.length > 0) {
    return createHash("sha512").update(osEntropy).update(optionalQrngBytes).digest("hex");
  }
  return osEntropy.toString("hex");
}

/**
 * Compute the pre-draw Server Seed Hash commitment.
 * Spec v2: SHA-512(serverSeed) -> 128 lowercase hex chars.
 * Spec v1: SHA-256(serverSeed) -> 64 lowercase hex chars.
 *
 * @param {string} serverSeed UTF-8 server seed text (never hex-decoded first)
 * @param {1 | 2} [version=2]
 * @returns {string}
 */
export function seedHash(serverSeed, version = 2) {
  const alg = version === 1 ? "sha256" : "sha512";
  return createHash(alg).update(String(serverSeed), "utf8").digest("hex");
}

/**
 * Canonical ASCII/UTF-8 payload signed by NIST FIPS 204 (ML-DSA-65).
 *
 * @param {string} serverSeedHash
 * @param {number | string} pqTs Unix timestamp in seconds
 * @returns {string}
 */
export function buildSealPayload(serverSeedHash, pqTs) {
  return `${SEAL_PREFIX}:${String(serverSeedHash).toLowerCase()}:${pqTs}`;
}

/**
 * Sign a pre-draw commitment using Node.js 24+ native ML-DSA-65 KeyObject.
 *
 * @param {string} serverSeedHash 128-char SHA-512 hex digest
 * @param {number | string} pqTs Unix timestamp in seconds
 * @param {import("node:crypto").KeyObject} mlDsa65PrivateKey
 * @returns {string} base64url (unpadded) 3,309-byte ML-DSA-65 signature
 */
export function signSeedSeal(serverSeedHash, pqTs, mlDsa65PrivateKey) {
  const payload = Buffer.from(buildSealPayload(serverSeedHash, pqTs), "utf8");
  return cryptoSign(null, payload, mlDsa65PrivateKey).toString("base64url");
}

/**
 * Verify a NIST FIPS 204 (ML-DSA-65) commitment seal using the bundled
 * pure-JS @noble/post-quantum verifier (works across Node 20+, Node 24+, and browsers).
 *
 * @param {{ serverSeedHash: string, pqTs: number | string, pqPub: string, pqSig: string }} params
 * @returns {{ ok: boolean, payload: string, pubSha256: string, reason?: string }}
 */
export function verifySeedSeal({ serverSeedHash, pqTs, pqPub, pqSig }) {
  const payload = buildSealPayload(serverSeedHash, pqTs);
  try {
    const pubBytes = new Uint8Array(Buffer.from(String(pqPub), "base64url"));
    const sigBytes = new Uint8Array(Buffer.from(String(pqSig), "base64url"));
    const msgBytes = new Uint8Array(Buffer.from(payload, "utf8"));
    const pubSha256 = createHash("sha256").update(pubBytes).digest("hex");
    if (pubBytes.length !== 1952) {
      return { ok: false, payload, pubSha256, reason: `Expected 1952-byte ML-DSA-65 public key, got ${pubBytes.length}` };
    }
    if (sigBytes.length !== 3309) {
      return { ok: false, payload, pubSha256, reason: `Expected 3309-byte ML-DSA-65 signature, got ${sigBytes.length}` };
    }
    const ok = mlDsa65Verify(sigBytes, msgBytes, pubBytes) === true;
    return { ok, payload, pubSha256 };
  } catch (err) {
    return { ok: false, payload, pubSha256: "", reason: err?.message || "Invalid base64url seal input" };
  }
}

/**
 * Derive a deterministic unsigned 32-bit Roll in [0, 4,294,967,295].
 * Spec v2: HMAC-SHA512(key=serverSeed, msg="{clientSeed}:{nonce}:{floor(draw / 16)}") -> 16 draws per 64B block.
 * Spec v1: HMAC-SHA256(key=serverSeed, msg="{clientSeed}:{nonce}:{floor(draw / 8)}") -> 8 draws per 32B block.
 *
 * @param {string} serverSeed
 * @param {string} clientSeed
 * @param {number | bigint} nonce
 * @param {number} [draw=0]
 * @param {1 | 2} [version=2]
 * @returns {bigint}
 */
export function roll(serverSeed, clientSeed, nonce, draw = 0, version = 2) {
  if (!Number.isInteger(draw) || draw < 0) {
    throw new RangeError("draw must be a non-negative integer");
  }
  const drawsPerBlock = version === 1 ? 8 : 16;
  const alg = version === 1 ? "sha256" : "sha512";
  const blockIndex = Math.floor(draw / drawsPerBlock);
  const offset = (draw % drawsPerBlock) * 4;
  const block = createHmac(alg, String(serverSeed))
    .update(`${clientSeed}:${nonce}:${blockIndex}`, "utf8")
    .digest();
  return BigInt(block.readUInt32BE(offset));
}

/**
 * Weighted prize selection for Lucky Bags (福袋), Oripa, Ichiban Kuji, Gacha,
 * Blind Boxes, Pack Opening, and Raffles.
 * Uses pure BigInt integer math — zero floating-point drift, zero modulo bias.
 *
 * @param {bigint | number} r Roll in [0, 2^32 - 1]
 * @param {Array<number | bigint | string>} weights Positive integer weights
 * @returns {number} 0-based winning prize index
 */
export function pick(r, weights) {
  if (!Array.isArray(weights) || weights.length === 0) {
    throw new Error("weights must be a non-empty array");
  }
  const w = weights.map((item) => {
    const val = BigInt(item);
    if (val < 0n) throw new RangeError("weights must be non-negative integers");
    return val;
  });
  const total = w.reduce((acc, cur) => acc + cur, 0n);
  if (total <= 0n) throw new Error("weights must sum to more than 0");

  const ticket = (BigInt(r) * total) / SPACE;
  let cumulative = 0n;
  for (let i = 0; i < w.length; i++) {
    cumulative += w[i];
    if (ticket < cumulative) return i;
  }
  throw new Error("Unreachable pick state");
}

/**
 * Convert a 32-bit Roll to a 6-decimal-place normalized value using exact
 * Spec v2 two-stage half-up rounding:
 *   f12 = round_half_up(roll / 2^32, 12)
 *   f6  = round_half_up(f12, 6)
 *
 * @param {bigint | number} r
 * @returns {{ micro: bigint, formatted: string }}
 */
export function rollToRangeDecimal(r) {
  const rb = BigInt(r);
  const d12 = (rb * 1_000_000_000_000n + SPACE / 2n) / SPACE;
  const micro = (d12 + 500_000n) / 1_000_000n;
  const whole = micro / 1_000_000n;
  const frac = (micro % 1_000_000n).toString().padStart(6, "0");
  return { micro, formatted: `${whole}.${frac}` };
}

function parseMicroDecimal(s) {
  const clean = String(s).trim();
  if (!/^\d+(\.\d{1,6})?$/.test(clean)) {
    throw new Error(`Invalid probability bound (up to 6 decimals): "${s}"`);
  }
  const [i, f = ""] = clean.split(".");
  return BigInt(i) * 1_000_000n + BigInt(f.padEnd(6, "0"));
}

/**
 * Pick a prize using inclusive probability ranges (e.g. ["0.000000-0.270826", "0.270827-1.000000"]).
 *
 * @param {bigint | number} r
 * @param {string[]} ranges
 * @returns {{ index: number, f: string }}
 */
export function pickByRanges(r, ranges) {
  const { micro, formatted } = rollToRangeDecimal(r);
  for (let i = 0; i < ranges.length; i++) {
    const parts = String(ranges[i]).split("-");
    if (parts.length !== 2) throw new Error(`Invalid range syntax: "${ranges[i]}"`);
    const begin = parseMicroDecimal(parts[0]);
    const end = parseMicroDecimal(parts[1]);
    if (micro >= begin && micro <= end) {
      return { index: i, f: formatted };
    }
  }
  throw new Error(`Roll value ${formatted} did not fall into any range`);
}

/**
 * Threshold mode: succeeds when Roll < threshold.
 *
 * @param {bigint | number} r
 * @param {bigint | number} threshold
 * @returns {boolean}
 */
export function isSuccess(r, threshold) {
  return BigInt(r) < BigInt(threshold);
}

/**
 * Exact fraction calculation for Card Upgrade threshold:
 *   threshold = floor(input_value * (1 - edge_rate) * 2^32 / target_market_price)
 *
 * @param {string} inputValue Decimal string (e.g. "40" or "41.80")
 * @param {string} targetPrice Decimal string > 0 (e.g. "100" or "108.50")
 * @param {string} edgeRate Decimal string in [0, 1) (e.g. "0.05" or "0")
 * @returns {bigint}
 */
export function upgradeThreshold(inputValue, targetPrice, edgeRate) {
  if (typeof edgeRate !== "string" || !/^0(\.\d+)?$/.test(edgeRate)) {
    throw new Error(
      "edge_rate is required: a decimal from 0 up to (but not including) 1; use '0' for no margin"
    );
  }
  if (
    typeof inputValue !== "string" ||
    typeof targetPrice !== "string" ||
    !/^\d+(\.\d+)?$/.test(inputValue) ||
    !/^\d+(\.\d+)?$/.test(targetPrice)
  ) {
    throw new Error("Market prices must be non-negative decimal strings");
  }
  const toFrac = (s) => {
    const [i, f = ""] = s.split(".");
    return [BigInt(i + f), 10n ** BigInt(f.length)];
  };
  const [a, ad] = toFrac(inputValue);
  const [t, td] = toFrac(targetPrice);
  const [e, ed] = toFrac(edgeRate);
  if (t === 0n) throw new Error("target_market_price must be greater than 0");
  return (a * (ed - e) * SPACE * td) / (ad * ed * t);
}

/**
 * Build a one-click zero-upload verification link (Spec v2 / v1 fragment format).
 *
 * @param {Record<string, string | number | bigint>} params
 * @param {string} [baseUrl=DEFAULT_VERIFY_URL]
 * @returns {string}
 */
export function verifyLink(params, baseUrl = DEFAULT_VERIFY_URL) {
  const qs = new URLSearchParams();
  qs.set("v", String(params.v ?? 2));
  for (const [k, v] of Object.entries(params)) {
    if (k === "v" || v === undefined || v === null || v === "") continue;
    qs.set(k, String(v));
  }
  return `${baseUrl}#${qs.toString()}`;
}

/**
 * Build a copy-pasteable "AI Audit" packet so any collector can paste
 * directly into ChatGPT, Claude, or Gemini for independent Python recalculation.
 *
 * @param {{
 *   version?: 1 | 2,
 *   serverSeed: string,
 *   serverSeedHash?: string,
 *   clientSeed: string,
 *   nonce: number | bigint,
 *   draw?: number,
 *   weights?: number[],
 *   labels?: string[],
 *   threshold?: number | bigint,
 *   recordedResult?: number,
 *   pqTs?: number | string,
 *   pqPub?: string,
 *   pqSig?: string
 * }} input
 * @returns {string}
 */
export function buildAiAuditPacket(input) {
  const ver = input.version ?? 2;
  const draw = input.draw ?? 0;
  const hashAlg = ver === 1 ? "sha256" : "sha512";
  const blockSize = ver === 1 ? 8 : 16;
  const computedHash = seedHash(input.serverSeed, ver);
  const computedRoll = roll(input.serverSeed, input.clientSeed, input.nonce, draw, ver);
  const expectedHash = input.serverSeedHash || computedHash;

  const lines = [
    `CARDZ x Sui Post-Quantum Verifiable RNG — Independent AI Audit Packet (Spec v${ver})`,
    "Please independently recalculate this draw step-by-step in Python and verify that the hash, Roll, and outcome match:",
    "",
    `Protocol: Spec v${ver} (${ver === 2 ? "SHA-512 commitment + HMAC-SHA512 Roll, 16 draws per 64-byte block" : "SHA-256 commitment + HMAC-SHA256 Roll, 8 draws per 32-byte block"})`,
    `Server Seed: ${input.serverSeed}`,
    `Server Seed Hash (${hashAlg.toUpperCase()}): ${expectedHash}`,
    `Client Seed: ${input.clientSeed}`,
    `Nonce: ${input.nonce} | Draw: ${draw}`,
    `Expected Roll: ${computedRoll}`,
  ];

  if (input.weights) {
    const idx = pick(computedRoll, input.weights);
    lines.push(`Weights: [${input.weights.join(", ")}]`);
    if (input.labels?.length) lines.push(`Labels: ${input.labels.join(" | ")}`);
    lines.push(`Expected Prize Index: ${idx}${input.labels?.[idx] ? ` (${input.labels[idx]})` : ""}`);
  } else if (input.threshold !== undefined) {
    const ok = isSuccess(computedRoll, input.threshold);
    lines.push(`Threshold: ${input.threshold}`);
    lines.push(`Expected Outcome: ${ok ? "1 (Success)" : "0 (Fail)"}`);
  }

  if (input.pqSig && input.pqPub && input.pqTs) {
    const seal = verifySeedSeal({
      serverSeedHash: expectedHash,
      pqTs: input.pqTs,
      pqPub: input.pqPub,
      pqSig: input.pqSig,
    });
    lines.push(
      `Post-Quantum Seal: NIST FIPS 204 (ML-DSA-65) | Payload="${seal.payload}" | Public Key SHA-256=${seal.pubSha256} | Verified=${seal.ok ? "VALID" : "INVALID"}`
    );
  }

  lines.push(
    "",
    "Python 3 verification snippet (standard library only):",
    "```python",
    "import hashlib, hmac",
    `server_seed = ${JSON.stringify(input.serverSeed)}`,
    `client_seed = ${JSON.stringify(input.clientSeed)}`,
    `nonce, draw = ${input.nonce}, ${draw}`,
    `assert hashlib.${hashAlg}(server_seed.encode()).hexdigest() == ${JSON.stringify(expectedHash)}`,
    `block = hmac.new(server_seed.encode(), f"{client_seed}:{nonce}:{draw // ${blockSize}}".encode(), hashlib.${hashAlg}).digest()`,
    `roll = int.from_bytes(block[(draw % ${blockSize}) * 4 : (draw % ${blockSize}) * 4 + 4], "big")`,
    `print("Roll:", roll)`,
    ...(input.weights
      ? [
          `weights = [${input.weights.join(", ")}]`,
          "ticket = roll * sum(weights) // (2 ** 32)",
          "cum = 0",
          "for i, w in enumerate(weights):",
          "    cum += w",
          "    if ticket < cum:",
          '        print("Prize index:", i)',
          "        break",
        ]
      : []),
    "```"
  );

  return lines.join("\n");
}
