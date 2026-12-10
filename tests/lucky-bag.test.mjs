import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { LuckyBagSession, verifyLuckyBagDraw } from "../packages/js/lucky-bag.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const vectors = JSON.parse(
  fs.readFileSync(path.join(__dirname, "..", "vectors", "spec-v2-vectors.json"), "utf8")
);

test("LuckyBagSession commit -> draw -> reveal -> independent audit", () => {
  const v2 = vectors.spec_v2;
  const session = new LuckyBagSession({
    title: "Test Lucky Bag",
    serverSeed: v2.server_seed,
    pqSeal: { pqTs: v2.pq_ts, pqPub: v2.pq_pub, pqSig: v2.pq_sig },
    tiers: [
      { label: "Prize A", weight: 1 },
      { label: "Prize B", weight: 4 },
      { label: "Prize C", weight: 20 },
      { label: "Prize D", weight: 75 },
    ],
  });

  const commit = session.getCommitment();
  assert.equal(commit.serverSeedHash, v2.server_seed_hash);

  const rec = session.draw({ clientSeed: v2.client_seed, nonce: 5, orderId: "LB-5" });
  assert.equal(rec.roll, "543579454");
  assert.equal(rec.prizeIndex, 2);
  assert.equal(rec.prizeLabel, "Prize C");

  const revealed = session.revealServerSeed();
  assert.throws(() => session.draw({ clientSeed: v2.client_seed, nonce: 6 }));

  const audit = verifyLuckyBagDraw({
    serverSeed: revealed.serverSeed,
    serverSeedHash: commit.serverSeedHash,
    clientSeed: rec.clientSeed,
    nonce: rec.nonce,
    draw: rec.draw,
    weights: rec.weights,
    labels: rec.labels,
    recordedRoll: rec.roll,
    recordedPrizeIndex: rec.prizeIndex,
    pqSeal: commit.pqSeal,
  });

  assert.equal(audit.verified, true);
  assert.equal(audit.hashMatches, true);
  assert.equal(audit.rollMatches, true);
  assert.equal(audit.prizeMatches, true);
  assert.equal(audit.pqSealCheck?.ok, true);
  assert.match(audit.verifyUrl, /^https:\/\/jackz\.ai\/verify#v=2/);
  assert.match(audit.aiAuditPacket, /hashlib\.sha512/);
});

test("LuckyBagSession depleting Ichiban Kuji mode updates remaining counts cleanly", () => {
  const session = new LuckyBagSession({
    title: "Mini Kuji",
    depleteInventory: true,
    tiers: [
      { label: "A", weight: 1, inventory: 1 },
      { label: "B", weight: 2, inventory: 2 },
    ],
  });

  const r1 = session.draw({ clientSeed: "Alice", nonce: 1 });
  const r2 = session.draw({ clientSeed: "Alice", nonce: 2 });
  const r3 = session.draw({ clientSeed: "Alice", nonce: 3 });

  assert.equal(r1.weights.reduce((a, b) => a + b, 0), 3);
  assert.equal(r2.weights.reduce((a, b) => a + b, 0), 2);
  assert.equal(r3.weights.reduce((a, b) => a + b, 0), 1);
  assert.throws(() => session.draw({ clientSeed: "Alice", nonce: 4 }), /sold out/i);
});
