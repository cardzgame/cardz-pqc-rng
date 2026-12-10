"""Cross-language verification against vectors/spec-v2-vectors.json."""

from __future__ import annotations

import base64
import hashlib
import json
import pathlib
import sys

ROOT = pathlib.Path(__file__).resolve().parents[2]
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

import cardz_pqc_rng as rng


def _b64url_decode(data: str) -> bytes:
    pad = "=" * ((4 - len(data) % 4) % 4)
    return base64.urlsafe_b64decode(data + pad)


def main() -> None:
    vectors = json.loads((ROOT / "vectors" / "spec-v2-vectors.json").read_text(encoding="utf-8"))

    v2 = vectors["spec_v2"]
    assert rng.seed_hash(v2["server_seed"], version=2) == v2["server_seed_hash"], "Spec v2 seed hash mismatch"
    pub_bytes = _b64url_decode(v2["pq_pub"])
    sig_bytes = _b64url_decode(v2["pq_sig"])
    assert len(pub_bytes) == 1952, f"Expected 1952B ML-DSA-65 pubkey, got {len(pub_bytes)}"
    assert len(sig_bytes) == 3309, f"Expected 3309B ML-DSA-65 signature, got {len(sig_bytes)}"
    assert hashlib.sha256(pub_bytes).hexdigest() == v2["pq_pub_sha256"], "ML-DSA-65 pubkey fingerprint mismatch"

    for row in v2["rolls"]:
        got = rng.roll(v2["server_seed"], v2["client_seed"], row["nonce"], row["draw"], version=2)
        assert got == row["roll"], f"Spec v2 roll mismatch at {row}: got {got}"

    v1 = vectors["spec_v1"]
    assert rng.seed_hash(v1["server_seed"], version=1) == v1["server_seed_hash"], "Spec v1 seed hash mismatch"
    for row in v1["rolls"]:
        got = rng.roll(v1["server_seed"], v1["client_seed"], row["nonce"], row["draw"], version=1)
        assert got == row["roll"], f"Spec v1 roll mismatch at {row}: got {got}"

    for row in vectors["threshold"]:
        if row.get("error"):
            try:
                rng.upgrade_threshold(row["input_value"], row["target_market_price"], row["edge_rate"])
            except ValueError:
                pass
            else:
                raise AssertionError(f"Expected ValueError for {row}")
        else:
            got = rng.upgrade_threshold(row["input_value"], row["target_market_price"], row["edge_rate"])
            assert got == row["threshold"], f"Threshold mismatch for {row}: got {got}"

    for row in vectors["pick"]:
        got = rng.pick(row["roll"], row["weights"])
        assert got == row["result"], f"Pick mismatch for {row}: got {got}"

    for row in vectors["pick_ranges"]:
        idx, f_str = rng.pick_by_ranges(row["roll"], row["ranges"])
        assert f_str == row["f"], f"Range decimal mismatch for {row}: got {f_str}"
        assert idx == row["result"], f"Range pick mismatch for {row}: got {idx}"

    print("PASS: All Spec v2, Spec v1, Pick, Probability Ranges, Threshold, and ML-DSA-65 metadata vectors verified in Python.")


if __name__ == "__main__":
    main()
