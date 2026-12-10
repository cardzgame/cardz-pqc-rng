<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/header-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/header-light.svg" />
    <img src="assets/brand/header-dark.svg" alt="CARDZ × Sui — Post-Quantum Verifiable RNG (Spec v2)" width="100%" />
  </picture>
</p>

<p align="center">
  <strong>English</strong> · <a href="./README.ja.md">日本語</a> · <a href="./README.zh-Hant.md">繁體中文</a> · <a href="./SPEC.md">Full Spec (v2)</a> · <a href="https://jackz.ai/verify">Live Zero-Upload Verifier</a>
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-Apache--2.0-blue.svg" alt="Apache-2.0 License" /></a>
  <img src="https://img.shields.io/badge/Spec-v2%20Post--Quantum-0078FF.svg" alt="Spec v2 Post-Quantum" />
  <img src="https://img.shields.io/badge/Signature-NIST%20FIPS%20204%20(ML--DSA--65)-4DA2FF.svg" alt="NIST FIPS 204 ML-DSA-65" />
  <img src="https://img.shields.io/badge/Onchain-Sui%20PTB-4DA2FF.svg" alt="Sui PTB Onchain" />
  <img src="https://img.shields.io/badge/Dependencies-Zero%20Runtime%20Deps-22C55E.svg" alt="Zero Runtime Dependencies" />
</p>

# CARDZ × Sui — Post-Quantum Verifiable RNG (`Spec v2`)

**Co-developed by CARDZ (`cardzgame`) and Sui** as step one of our technical collaboration, this repository open-sources the **Post-Quantum Verifiable RNG (`Spec v2`)** protocol, reference SDKs (JavaScript, Python, PHP), official test vectors, and an offline browser verifier built for **Lucky Bags (福袋), Oripa, Ichiban Kuji, Blind Boxes, Gacha, Pack Opening, and Card Upgrader**.

Most online Lucky Bag and digital pack platforms run black-box RNGs—or legacy `SHA-256` schemes designed before NIST standardized post-quantum cryptography. **Spec v2** delivers instant, zero-latency local randomness for consumer experiences while upgrading cryptographic fairness commitments to post-quantum security and anchoring Card Upgrader outcomes onto **Sui mainnet** every hour via **Sui Programmable Transaction Blocks (PTBs)**.

---

## Technical Co-Development Partners

<table align="center">
  <tr>
    <td align="center" width="320">
      <a href="https://www.cardz.game/">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="assets/brand/cardz-logo-dark.svg" />
          <source media="(prefers-color-scheme: light)" srcset="assets/brand/cardz-logo-light.svg" />
          <img src="assets/brand/cardz-logo-dark.svg" alt="CARDZ" height="62" />
        </picture>
      </a>
      <br />
      <strong>CARDZ (<code>cardzgame</code>)</strong><br />
      <sub>Graded Collectibles, Lucky Bag &amp; Verifiable Fairness Engine</sub>
    </td>
    <td align="center" width="60"><strong>×</strong></td>
    <td align="center" width="320">
      <a href="https://sui.io/">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="assets/brand/sui-logo-dark.svg" />
          <source media="(prefers-color-scheme: light)" srcset="assets/brand/sui-logo-light.svg" />
          <img src="assets/brand/sui-logo-dark.svg" alt="Sui" height="58" />
        </picture>
      </a>
      <br />
      <strong>Sui</strong><br />
      <sub>High-Throughput Sui PTB Onchain Transparency Infrastructure</sub>
    </td>
  </tr>
</table>

---

## Why Spec v2? Four Post-Quantum Upgrades

| Pillar | Legacy Provably Fair (`Spec v1`) | CARDZ × Sui Post-Quantum (`Spec v2`) |
|---|---|---|
| **Hash Commitments & Roll** | `SHA-256` / `HMAC-SHA256` (128-bit margin vs. Grover) | **`SHA-512` / `HMAC-SHA512`** (preserves **256-bit** security margin vs. Grover's $O(\sqrt{N})$ search; **16 draws per 64-byte block**) |
| **Pre-Draw Commitment Seal** | Hash only | Optional **NIST FIPS 204 (`ML-DSA-65`)** module-lattice digital signature over `JACKZ-FAIR-V2:{server_seed_hash}:{pq_ts}` (resists Shor's algorithm forgery) |
| **Odds Integrity & AI Audit** | Manual developer check | **Zero AI odds manipulation** — deterministic integer math + one-click **"Copy AI Audit"** Python packet for ChatGPT, Claude, or Gemini |
| **Onchain & Offline Verification** | Offchain only | **Hourly Sui PTB** mainnet records for Card Upgrader + **100% browser-local** verification (`0 bytes` uploaded) at [jackz.ai/verify](https://jackz.ai/verify) |

> **Full backward compatibility:** Every historical `Spec v1` (`SHA-256` / `HMAC-SHA256`) round remains independently verifiable in both the SDKs and [jackz.ai/verify](https://jackz.ai/verify).

---

## How It Works for Lucky Bags (福袋) & Blind Boxes

Any shop, marketplace, or online card platform can integrate **Spec v2** to run provably fair **Lucky Bags, Oripa, Ichiban Kuji, Gacha, or Mystery Boxes** with zero per-draw blockchain latency:

```text
1. COMMIT (Before Draw)
   server_seed      = 64-byte CSPRNG (optionally mixed with hardware QRNG via SHA-512)
   server_seed_hash = SHA-512(server_seed)                   # 128 lowercase hex chars published upfront
   pq_sig (opt.)    = ML-DSA-65.Sign("JACKZ-FAIR-V2:{server_seed_hash}:{pq_ts}")

2. PUBLISH PRIZE POOL
   Publish exact tier weights (e.g., S=1, A=4, B=20, C=75) before customers open bags.
   For depleting Ichiban Kuji / finite Lucky Bags, publish remaining counts per draw.

3. DETERMINISTIC LOCAL DRAW (Zero Modulo Bias, Pure Integer Math)
   block  = HMAC-SHA512(key = server_seed, msg = "{client_seed}:{nonce}:{floor(draw / 16)}")
   roll   = uint32_be(block[4 * (draw mod 16) .. +4])        # 0 .. 4,294,967,295
   ticket = floor(roll * sum(weights) / 2^32)                # exact BigInt / integer math
   prize  = first tier whose cumulative weight exceeds ticket

4. REVEAL & INDEPENDENT AUDIT
   After seed rotation, reveal server_seed.
   Anyone verifies SHA-512(server_seed) == server_seed_hash, checks ML-DSA-65 seal,
   and recalculates every roll locally—or pastes the AI Audit packet into any AI model.
```

---

## Quick Start (30 Seconds)

No `npm install` is required—the core runtime uses only Node.js built-in `node:crypto` and Python's standard library.

### 1. Run the End-to-End Lucky Bag (福袋) Demo

```bash
git clone https://github.com/cardzgame/cardz-pqc-rng.git
cd cardz-pqc-rng

# Run an end-to-end Lucky Bag commit -> ML-DSA-65 seal -> draw -> reveal -> audit
npm run demo:lucky-bag
```

### 2. Verify All Official Spec v2 + NIST FIPS 204 (`ML-DSA-65`) Test Vectors

```bash
# JavaScript (Node.js 20+ / 24+) — includes full ML-DSA-65 lattice signature verification
npm test
npm run check:vectors

# Python 3.8+ (standard library only)
python3 packages/python/test_vectors.py
```

### 3. Use the CLI for Your Own Lucky Bag / Oripa Pool

```bash
# Simulate a 3-customer Lucky Bag session with custom tiers & weights
node bin/cardz-rng.mjs lucky-bag \
  --weights 1,4,20,75 \
  --labels "S-Tier PSA 10 Grail|A-Tier Vintage Slab|B-Tier Modern Slab|C-Tier Collector Pack" \
  --client-seed CollectorSeed2026 \
  --count 3

# Independently verify a completed round
node bin/cardz-rng.mjs verify \
  --server-seed a0bc60a3001390263c0cc3db77cf5fba1cd65afb8397f1883c8263023671e6b457dda45dff1d61ef7ec8bb09a3316d5283f49ed6a40cb049d3b33955d492e6c2 \
  --client-seed MySeed2026 \
  --nonce 5 \
  --weights 1,4,20,75

# Generate a copy-pasteable AI Audit packet for ChatGPT / Claude / Gemini
node bin/cardz-rng.mjs audit-packet \
  --server-seed a0bc60a3001390263c0cc3db77cf5fba1cd65afb8397f1883c8263023671e6b457dda45dff1d61ef7ec8bb09a3316d5283f49ed6a40cb049d3b33955d492e6c2 \
  --client-seed MySeed2026 \
  --nonce 5 \
  --weights 1,4,20,75
```

### 4. JavaScript / ESM SDK Usage

```js
import { LuckyBagSession, verifyLuckyBagDraw } from "./packages/js/lucky-bag.mjs";

const session = new LuckyBagSession({
  title: "PSA 10 Graded Lucky Bag",
  tiers: [
    { label: "S-Tier Grail (1%)", weight: 1 },
    { label: "A-Tier Slab (4%)", weight: 4 },
    { label: "B-Tier Slab (20%)", weight: 20 },
    { label: "C-Tier Pack (75%)", weight: 75 },
  ],
});

// 1) Publish SHA-512 commitment BEFORE any customer buys
const commitment = session.getCommitment();

// 2) Draw deterministically using customer's Client Seed + Nonce
const draw = session.draw({ clientSeed: "MySeed2026", nonce: 1, orderId: "LB-001" });

// 3) Rotate & reveal Server Seed -> anyone can audit offline
const { serverSeed } = session.revealServerSeed();
const audit = verifyLuckyBagDraw({
  serverSeed,
  serverSeedHash: commitment.serverSeedHash,
  clientSeed: draw.clientSeed,
  nonce: draw.nonce,
  weights: draw.weights,
  labels: draw.labels,
  recordedRoll: draw.roll,
  recordedPrizeIndex: draw.prizeIndex,
});

console.log(audit.verified, audit.computedPrizeLabel);
```

### 5. Zero-Upload Offline Browser Verifier

Open [`verifier/index.html`](./verifier/index.html) directly in any modern browser to recalculate `Spec v2` (`SHA-512` / `HMAC-SHA512`) and `Spec v1` (`SHA-256` / `HMAC-SHA256`) draws locally with zero network requests—or use the hosted independent verifier at **[jackz.ai/verify](https://jackz.ai/verify)** (which also verifies full `ML-DSA-65` lattice seals in-browser).

---

## Supported Draw Types (13 Modes)

| Category | Draw Types | Method |
|---|---|---|
| **Weighted / Finite Pools** | **Lucky Bag (福袋)**, **Oripa**, **Ichiban Kuji**, **Gacha**, **Blind Box**, **Gashapon**, **Mystery Box**, **Pack Opening**, **Box Break**, **Raffle**, **Lucky Draw** | `Pick` (integer weights or 6-decimal probability ranges) |
| **Pass / Fail** | **Card Upgrade**, **Enhancement** | `Threshold` (`roll < threshold`, exact fraction math; hourly **Sui PTB** mainnet records on CARDZ) |

---

## Repository Structure

```text
cardz-pqc-rng/
├── SPEC.md                        # Formal Spec v2 cryptographic & Sui PTB architecture specification
├── README.ja.md                   # Japanese documentation (日本語)
├── README.zh-Hant.md              # Traditional Chinese documentation (繁體中文)
├── assets/brand/                  # Official CARDZ × Sui vector logos (dark & light mode)
├── vectors/spec-v2-vectors.json   # Official Spec v2 (incl. ML-DSA-65), Spec v1, Pick, Ranges, Threshold vectors
├── packages/
│   ├── js/                        # Zero-dep ESM SDK, LuckyBagSession engine & MIT ML-DSA-65 verifier
│   ├── python/                    # Python 3.8+ stdlib-only implementation & vector test runner
│   └── php/                       # PHP 8.1+ (bcmath) reference implementation
├── bin/cardz-rng.mjs              # CLI for Lucky Bag simulation, verify, batch-verify & AI Audit export
├── examples/lucky-bag-demo.mjs    # Runnable end-to-end Lucky Bag (福袋) walkthrough
├── verifier/index.html            # Standalone offline browser verifier (0 bytes uploaded)
├── scripts/check-sanitization.mjs # Public-repo security & compliance sanitization gate
└── tests/                         # Automated Node.js test suite
```

---

## Verification Scope & Honest Trust Boundaries

Cryptographic fairness should always state exactly what it proves and what requires separate checks:

- **What Spec v2 proves:** Given the inputs, the Roll and prize outcome came deterministically from `Server Seed`, `Client Seed`, and `Nonce` via `HMAC-SHA512` (`Spec v2`) or `HMAC-SHA256` (`Spec v1`); `Server Seed` matches the pre-draw `Server Seed Hash`; and when a **NIST FIPS 204 (`ML-DSA-65`)** seal is present, the commitment was signed by the published lattice key.
- **What still requires public commitment & operational transparency:** Recording or anchoring `server_seed_hash` before the draw (e.g., user pre-draw copy, timestamped public log, or **Sui PTB** onchain anchoring), publishing truthful prize-pool weights/counts before the draw, checking nonce continuity via `batch-verify`, and physical vault custody/delivery verification.

---

## Security & License

- **License:** [Apache-2.0](./LICENSE) — free for any collectible platform, game studio, or Lucky Bag operator to adopt and audit.
- **Third-Party Attribution:** See [NOTICE](./NOTICE) (`@noble/post-quantum` ML-DSA-65 browser/Node verifier, MIT License).
- **Links:** [CARDZ](https://www.cardz.game/) · [Independent Verifier (JACKZ.AI)](https://jackz.ai/verify) · [CARDZ Market Cap](https://cardzmarketcap.com/) · [Sui](https://sui.io/)
