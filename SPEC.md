# Post-Quantum Verifiable RNG Specification (`Spec v2`)

**Authors:** CARDZ (`cardzgame`) × Sui Technical Collaboration  
**Status:** Production Reference Standard (`v2.0.0`)  
**Backward Compatibility:** Full `Spec v1` (`SHA-256` / `HMAC-SHA256`) verification support  
**Independent Hosted Verifier:** https://jackz.ai/verify

---

## 1. Design Goals

1. **Post-Quantum Security Margin:** Protect pre-draw hash commitments against Grover's quantum search algorithm ($O(\sqrt{N})$) by upgrading to 512-bit `SHA-512` / `HMAC-SHA512` (maintaining 256-bit effective post-quantum security), and protect commitment authenticity against Shor's algorithm forgery via **NIST FIPS 204 (`ML-DSA-65`)** module-lattice digital signatures.
2. **Zero Per-Draw Latency:** Derive every draw locally in microseconds using standard cryptographic primitives so consumer experiences (Lucky Bags, Oripa, Ichiban Kuji, Blind Boxes, Gacha, Pack Opening, Card Upgrader) feel instantaneous.
3. **Zero Floating-Point Drift & Zero Modulo Bias:** Use exact arbitrary-precision integers / exact fractions (`BigInt` / `Fraction` / `bcmath`) across every mapping function so JavaScript, Python, PHP, and browser implementations agree bit-for-bit.
4. **Sui PTB Onchain Transparency:** Batch high-value Card Upgrader RNG results onto **Sui mainnet** every hour using Sui Programmable Transaction Blocks (PTBs) for immutable public auditability.
5. **Zero-Trust Offline Auditability:** Any user can recalculate any round inside their browser (`0 bytes` uploaded) or paste a generated **AI Audit** packet into ChatGPT, Claude, or Gemini for independent Python recalculation.

---

## 2. Cryptographic Primitives

### 2.1 Server Seed Generation (Optional Hybrid QRNG)

- **Recommended length (`Spec v2`):** 64 bytes of OS CSPRNG entropy, encoded as 128 lowercase hexadecimal characters.
- **Optional Hybrid QRNG Seeding:** Platforms may mix hardware Quantum RNG bytes locally at seed-generation time with a short timeout fallback to OS CSPRNG:
  ```text
  server_seed = hex_lower(SHA-512(csprng_64B || qrng_bytes))
  ```
  Because mixing happens only at seed rotation (never per draw), it adds zero latency to customer draws.

### 2.2 Pre-Draw Commitment

```text
Spec v2: server_seed_hash = hex_lower(SHA-512(UTF8(server_seed)))   // 128 lowercase hex chars
Spec v1: server_seed_hash = hex_lower(SHA-256(UTF8(server_seed)))   // 64 lowercase hex chars
```

> **Important:** `server_seed` MUST be hashed and keyed as its exact UTF-8 text string. Do **not** hex-decode it into raw bytes before hashing or HMAC computation.

### 2.3 Optional Post-Quantum Commitment Seal (`NIST FIPS 204 · ML-DSA-65`)

To cryptographically bind a pre-draw commitment to the platform's published lattice key and timestamp before any draw occurs:

```text
payload = UTF8("JACKZ-FAIR-V2:" + lowercase(server_seed_hash) + ":" + decimal(pq_ts))
pq_sig  = base64url_nopad(ML-DSA-65.Sign(secret_key, payload))      // 3,309 raw signature bytes
pq_pub  = base64url_nopad(public_key)                               // 1,952 raw public key bytes
```

- `pq_ts`: Unix timestamp in seconds (decimal string, no padding).
- Verifiers check `ML-DSA-65.Verify(sig, payload, pub) == true` and display `SHA-256(pub)` so auditors can compare against the platform's permanently published key fingerprint.
- Because the seal signs `server_seed_hash` (not the secret seed), it can be verified **before** seed rotation.

### 2.4 Roll Derivation

Let `client_seed` be the player's UTF-8 string, `nonce` be a non-negative monotonic decimal integer, and `draw` be a non-negative 0-based draw index within that `nonce`.

```text
Spec v2 (16 draws per 64-byte block):
  message = UTF8(client_seed + ":" + decimal(nonce) + ":" + decimal(floor(draw / 16)))
  block   = HMAC-SHA512(key = UTF8(server_seed), message = message)
  offset  = (draw mod 16) * 4
  roll    = uint32_big_endian(block[offset .. offset + 4])          // integer in [0, 2^32 - 1]

Spec v1 (8 draws per 32-byte block, legacy):
  message = UTF8(client_seed + ":" + decimal(nonce) + ":" + decimal(floor(draw / 8)))
  block   = HMAC-SHA256(key = UTF8(server_seed), message = message)
  offset  = (draw mod 8) * 4
  roll    = uint32_big_endian(block[offset .. offset + 4])          // integer in [0, 2^32 - 1]
```

---

## 3. Outcome Mapping Algorithms

Let $S = 2^{32} = 4,294,967,296$.

### 3.1 Weighted `Pick` (Lucky Bag / Oripa / Ichiban Kuji / Gacha / Blind Box / Pack Opening)

Given positive integer weights $w_0, w_1, \dots, w_{k-1}$ with total $W = \sum_{i=0}^{k-1} w_i > 0$:

```text
ticket = floor((roll * W) / 2^32)
result = smallest index i such that sum(w_0 .. w_i) > ticket
```

- Uses exact arbitrary-precision integers (`roll * W` can exceed $2^{53}$).
- Avoids modulo bias: the number of 32-bit rolls mapped to each ticket differs by at most 1 out of $2^{32}$.
- For depleting pools (**Ichiban Kuji** / finite **Lucky Bags**), platforms publish the remaining tier counts at the exact moment each ticket is drawn.
- For multi-card **Pack Opening** (e.g., 5 slots × 2 tiers = 10 draws), all draws share one `nonce` with consecutive `draw` indices `0..9`, fitting inside a single `Spec v2` HMAC-SHA512 block (`0..15`).

### 3.2 `Pick` by Probability Ranges

For prize tables specified as inclusive 6-decimal probability intervals (e.g., `0.000000-0.270826`, `0.270827-1.000000`):

```text
d12 = floor((roll * 10^12 + 2^31) / 2^32)         // exact half-up rounding to 12 decimal places
d6  = floor((d12 + 500,000) / 1,000,000)          // exact half-up rounding to 6 decimal places
f   = d6 / 1,000,000                              // formatted with 6 decimal places
result = first range index i where begin_i <= f <= end_i
```

### 3.3 `Threshold` (Card Upgrade / Enhancement)

```text
success = (roll < threshold)
```

For market-price-derived **Card Upgrade** thresholds, all three parameters (`input_value`, `target_market_price`, `edge_rate`) are decimal strings evaluated with exact rational arithmetic and floored once at the end:

```text
threshold = floor(input_value * (1 - edge_rate) * 2^32 / target_market_price)
```

Validation rules:
- `edge_rate` is mandatory and must satisfy `0 <= edge_rate < 1` (pass `"0"` for zero margin; missing or `>= 1` must be refused).
- `target_market_price` must be strictly greater than `0`.

---

## 4. Sui PTB Onchain Transparency Architecture

For CARDZ **Card Upgrader** rounds:
1. Pre-draw commitment and winning range are displayed before the user confirms.
2. Each round executes deterministically via Spec v2 local randomness for instant UX.
3. Every hour, completed Card Upgrader RNG records (input cards, target card, outcome, and reference data) are batched onto **Sui mainnet** inside a **Sui Programmable Transaction Block (PTB)**, providing permanent public onchain auditability alongside browser-local recalculation at `https://jackz.ai/verify`.

---

## 5. One-Click Verification Link Format (`Link Format v2`)

All parameters are placed in the URL **fragment** (`#...`) rather than query string (`?...`) so browsers never transmit seeds over HTTP to the verifier server:

```text
https://jackz.ai/verify#v=2&game=pick&game_type=Lucky+Bag&server_seed=...&server_seed_hash=...&client_seed=...&nonce=5&weights=1,4,20,75&labels=Prize+A|Prize+B|Prize+C|Prize+D&result=2&pq_ts=...&pq_pub=...&pq_sig=...
```

---

## 6. Official Test Vectors

Machine-readable vectors live in [`vectors/spec-v2-vectors.json`](./vectors/spec-v2-vectors.json) and are verified continuously by CI across JavaScript (`Node 24`, including full `ML-DSA-65` signature verification) and Python (`3.12`).

| Vector Suite | Key Values | Expected Output |
|---|---|---|
| Spec v2 `SHA-512` | `server_seed = a0bc60a3...492e6c2` | `1dae0b32...ae01ba873` |
| Spec v2 `ML-DSA-65` | `pq_ts = 1796515200`, `pub SHA-256 = 7eb10614...c89f8a8ff` | `VALID` (tampered ts/hash -> `INVALID`) |
| Spec v2 `HMAC-SHA512` | `client_seed = MySeed2026`, `nonce = 1, draw = 0` | `2745810011` |
| Spec v2 Block Boundary | `nonce = 1, draw = 15 / 16 / 17` | `2620906663` / `4032863016` / `857071677` |
| Spec v1 Legacy `HMAC-SHA256` | `nonce = 5, draw = 0` | `441912824` |
| Threshold | `40 / 100 / edge 0.05` | `1632087572` |
| Pick | `roll = 441912824, weights = [1,4,20,75]` | `2` |
| Pick Ranges | `roll = 1163190975` (`f = 0.270827`) | `1` for `0.000000-0.270826, 0.270827-1.000000` |
