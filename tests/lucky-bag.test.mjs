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

test("LuckyBagSession multi-card pack draw derives consecutive indices in one Spec v2 block", () => {
  const v2 = vectors.spec_v2;
  const session = new LuckyBagSession({
    title: "5-Card Graded Pack",
    serverSeed: v2.server_seed,
    tiers: [
      { label: "S-Tier", weight: 1 },
      { label: "A-Tier", weight: 4 },
      { label: "B-Tier", weight: 20 },
      { label: "C-Tier", weight: 75 },
    ],
  });

  const pulls = session.draw({ clientSeed: v2.client_seed, nonce: 1, drawCount: 5, orderId: "PK-1" });
  assert.equal(pulls.length, 5);
  assert.equal(pulls[0].draw, 0);
  assert.equal(pulls[0].roll, "2745810011");
  assert.equal(pulls[4].draw, 4);
  assert.deepEqual(pulls[4].weights, [1, 4, 20, 75]);
});
