"""
CARDZ x Sui Post-Quantum Verifiable RNG (Spec v2)
Python 3.8+ standard-library-only reference implementation.

- Spec v2 (Post-Quantum): SHA-512 commitments, HMAC-SHA512 Roll derivation
  (16 draws per 64-byte block), NIST FIPS 204 (ML-DSA-65) commitment seal format.
- Spec v1 (Classic): SHA-256 commitments, HMAC-SHA256 Roll derivation
  (8 draws per 32-byte block) for historical audit compatibility.

License: Apache-2.0
"""

from __future__ import annotations

import hashlib
import hmac
import re
import secrets
from fractions import Fraction
from math import floor
from typing import Iterable, Sequence
from urllib.parse import urlencode

SPACE = 2 ** 32  # 4,294,967,296
SEAL_PREFIX = "JACKZ-FAIR-V2"
DEFAULT_VERIFY_URL = "https://jackz.ai/verify"


def generate_server_seed(optional_qrng_bytes: bytes = b"") -> str:
    """Generate a 512-bit (128 lowercase hex) Server Seed.
    Optionally mixes hardware QRNG bytes via SHA-512(csprng_64B || qrng_bytes).
    """
    os_entropy = secrets.token_bytes(64)
    if optional_qrng_bytes:
        return hashlib.sha512(os_entropy + optional_qrng_bytes).hexdigest()
    return os_entropy.hex()


def seed_hash(server_seed: str, version: int = 2) -> str:
    """Pre-draw commitment: SHA-512(server_seed) in Spec v2, SHA-256 in Spec v1."""
    if version == 1:
        return hashlib.sha256(server_seed.encode("utf-8")).hexdigest()
    return hashlib.sha512(server_seed.encode("utf-8")).hexdigest()


def build_seal_payload(server_seed_hash: str, pq_ts: int | str) -> str:
    """Canonical ASCII payload signed under NIST FIPS 204 (ML-DSA-65)."""
    return f"{SEAL_PREFIX}:{server_seed_hash.lower()}:{pq_ts}"


def roll(
    server_seed: str,
    client_seed: str,
    nonce: int,
    draw: int = 0,
    version: int = 2,
) -> int:
    """Derive a deterministic unsigned 32-bit Roll in [0, 4,294,967,295]."""
    if draw < 0:
        raise ValueError("draw must be a non-negative integer")
    draws_per_block = 8 if version == 1 else 16
    digestmod = hashlib.sha256 if version == 1 else hashlib.sha512
    message = f"{client_seed}:{nonce}:{draw // draws_per_block}".encode("utf-8")
    block = hmac.new(server_seed.encode("utf-8"), message, digestmod).digest()
    offset = (draw % draws_per_block) * 4
    return int.from_bytes(block[offset : offset + 4], "big")


def pick(r: int, weights: Sequence[int]) -> int:
    """Weighted prize pick for Lucky Bags, Oripa, Ichiban Kuji, Gacha, and Blind Boxes."""
    if not weights:
        raise ValueError("weights must not be empty")
    total = sum(weights)
    if total <= 0:
        raise ValueError("weights must sum to more than 0")
    ticket = (r * total) // SPACE
    cumulative = 0
    for index, weight in enumerate(weights):
        if weight < 0:
            raise ValueError("weights must be non-negative integers")
        cumulative += weight
        if ticket < cumulative:
            return index
    raise RuntimeError("Unreachable pick state")


def roll_to_range_decimal(r: int) -> tuple[int, str]:
    """Two-stage exact half-up rounding to 12 places then 6 places."""
    d12 = (r * 1_000_000_000_000 + SPACE // 2) // SPACE
    micro = (d12 + 500_000) // 1_000_000
    whole, frac = divmod(micro, 1_000_000)
    return micro, f"{whole}.{frac:06d}"


def _parse_micro_decimal(s: str) -> int:
    clean = s.strip()
    if not re.fullmatch(r"\d+(\.\d{1,6})?", clean):
        raise ValueError(f"Invalid probability bound: {s!r}")
    if "." in clean:
        whole, frac = clean.split(".")
    else:
        whole, frac = clean, ""
    return int(whole) * 1_000_000 + int(frac.ljust(6, "0"))


def pick_by_ranges(r: int, ranges: Iterable[str]) -> tuple[int, str]:
    """Pick a prize index from inclusive 6-decimal probability ranges."""
    micro, formatted = roll_to_range_decimal(r)
    for index, entry in enumerate(ranges):
        parts = entry.split("-")
        if len(parts) != 2:
            raise ValueError(f"Invalid range syntax: {entry!r}")
        begin = _parse_micro_decimal(parts[0])
        end = _parse_micro_decimal(parts[1])
        if begin <= micro <= end:
            return index, formatted
    raise ValueError(f"Roll decimal {formatted} did not match any range")


def is_success(r: int, threshold: int) -> bool:
    """Threshold mode (Card Upgrade / Enhancement): succeeds when Roll < threshold."""
    return r < threshold


def upgrade_threshold(input_value: str, target_price: str, edge_rate: str | None) -> int:
    """Exact fraction calculation for Card Upgrade threshold."""
    if not edge_rate or not re.fullmatch(r"0(\.\d+)?", edge_rate):
        raise ValueError(
            "edge_rate is required: a decimal from 0 up to (but not including) 1; use '0' for no margin"
        )
    if not all(re.fullmatch(r"\d+(\.\d+)?", s or "") for s in (input_value, target_price)):
        raise ValueError("Market prices must be decimal numbers")
    target = Fraction(target_price)
    if target <= 0:
        raise ValueError("target_market_price must be greater than 0")
    return floor(Fraction(input_value) * (1 - Fraction(edge_rate)) * SPACE / target)


def verify_link(base_url: str = DEFAULT_VERIFY_URL, **params: object) -> str:
    """Build a one-click zero-upload verification URL (Link Format v2)."""
    clean = {"v": 2}
    for k, v in params.items():
        if v is not None and v != "":
            clean[k] = v
    return f"{base_url}#{urlencode(clean)}"
