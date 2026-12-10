import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  isSuccess,
  pick,
  pickByRanges,
  roll,
  seedHash,
  upgradeThreshold,
  verifySeedSeal,
} from "../packages/js/index.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vectors = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "vectors", "spec-v2-vectors.json"), "utf8")
);

test("Spec v2 SHA-512 commitment and HMAC-SHA512 roll vectors", () => {
  const v2 = vectors.spec_v2;
  assert.equal(seedHash(v2.server_seed, 2), v2.server_seed_hash);
  for (const row of v2.rolls) {
    assert.equal(
      roll(v2.server_seed, v2.client_seed, row.nonce, row.draw, 2),
      BigInt(row.roll),
      `nonce=${row.nonce} draw=${row.draw}`
    );
  }
});

test("Spec v2 NIST FIPS 204 (ML-DSA-65) commitment seal verification & tamper detection", () => {
  const v2 = vectors.spec_v2;
  const valid = verifySeedSeal({
    serverSeedHash: v2.server_seed_hash,
    pqTs: v2.pq_ts,
    pqPub: v2.pq_pub,
    pqSig: v2.pq_sig,
  });
  assert.equal(valid.ok, true);
  assert.equal(valid.pubSha256, v2.pq_pub_sha256);

  const tamperedTs = verifySeedSeal({
    serverSeedHash: v2.server_seed_hash,
    pqTs: v2.pq_ts + 1,
    pqPub: v2.pq_pub,
    pqSig: v2.pq_sig,
  });
  assert.equal(tamperedTs.ok, false);

  const tamperedHash = verifySeedSeal({
    serverSeedHash: "0".repeat(128),
    pqTs: v2.pq_ts,
    pqPub: v2.pq_pub,
    pqSig: v2.pq_sig,
  });
  assert.equal(tamperedHash.ok, false);
});

test("Spec v1 SHA-256 commitment and HMAC-SHA256 historical compatibility", () => {
  const v1 = vectors.spec_v1;
  assert.equal(seedHash(v1.server_seed, 1), v1.server_seed_hash);
  for (const row of v1.rolls) {
    assert.equal(
      roll(v1.server_seed, v1.client_seed, row.nonce, row.draw, 1),
      BigInt(row.roll)
    );
  }
});

test("Card Upgrade exact-fraction threshold vectors & refusal cases", () => {
  for (const row of vectors.threshold) {
    if (row.error) {
      assert.throws(() =>
        upgradeThreshold(row.input_value, row.target_market_price, row.edge_rate)
      );
    } else {
      const th = upgradeThreshold(row.input_value, row.target_market_price, row.edge_rate);
      assert.equal(th, BigInt(row.threshold));
      assert.equal(isSuccess(th - 1n, th), true);
      assert.equal(isSuccess(th, th), false);
    }
  }
});

test("Weighted Pick and Probability Ranges vectors", () => {
  for (const row of vectors.pick) {
    assert.equal(pick(row.roll, row.weights), row.result);
  }
  for (const row of vectors.pick_ranges) {
    const res = pickByRanges(row.roll, row.ranges);
    assert.equal(res.f, row.f);
    assert.equal(res.index, row.result);
  }
});
