<?php
/**
 * CARDZ x Sui Post-Quantum Verifiable RNG (Spec v2)
 * PHP 8.1+ (64-bit) reference implementation; Card Upgrade threshold uses bcmath.
 *
 * License: Apache-2.0
 */

declare(strict_types=1);

const FV_SPACE = 4294967296; // 2^32
const FV_SEAL_PREFIX = 'JACKZ-FAIR-V2';

/**
 * Generate a 512-bit (128 lowercase hex) Server Seed; optionally mix hardware QRNG bytes.
 */
function fv_new_server_seed(string $optionalQrngBytes = ''): string
{
    return hash('sha512', random_bytes(64) . $optionalQrngBytes);
}

/**
 * Pre-draw commitment: SHA-512(server_seed) in Spec v2 (128 hex) or SHA-256 in Spec v1 (64 hex).
 */
function fv_seed_hash(string $serverSeed, int $version = 2): string
{
    return hash($version === 1 ? 'sha256' : 'sha512', $serverSeed);
}

/**
 * Derive unsigned 32-bit Roll in [0, 4,294,967,295].
 * Spec v2: HMAC-SHA512 (16 draws per 64-byte block).
 * Spec v1: HMAC-SHA256 (8 draws per 32-byte block).
 */
function fv_roll(string $serverSeed, string $clientSeed, int $nonce, int $draw = 0, int $version = 2): int
{
    $perBlock = $version === 1 ? 8 : 16;
    $alg = $version === 1 ? 'sha256' : 'sha512';
    $block = hash_hmac($alg, $clientSeed . ':' . $nonce . ':' . intdiv($draw, $perBlock), $serverSeed, true);
    return unpack('N', substr($block, ($draw % $perBlock) * 4, 4))[1];
}

/**
 * Threshold mode (Card Upgrade / Enhancement): succeeds when Roll < threshold.
 */
function fv_is_success(int $roll, int $threshold): bool
{
    return $roll < $threshold;
}

/**
 * Card Upgrade threshold using exact bcmath decimal arithmetic.
 * edge_rate is required in [0, 1); pass '0' for no margin.
 */
function fv_upgrade_threshold(string $inputValue, string $targetPrice, string $edgeRate): string
{
    if (!preg_match('/^0(\.\d+)?$/', $edgeRate)) {
        throw new InvalidArgumentException('edge_rate is required: a decimal from 0 up to (but not including) 1; use 0 for no margin');
    }
    foreach ([$inputValue, $targetPrice] as $s) {
        if (!preg_match('/^\d+(\.\d+)?$/', $s)) {
            throw new InvalidArgumentException('Market prices must be decimal numbers');
        }
    }
    $n = bcmul(bcmul($inputValue, bcsub('1', $edgeRate, 18), 18), '4294967296', 18);
    return bcdiv($n, $targetPrice, 0);
}

/**
 * Pick mode (Lucky Bag / Oripa / Ichiban Kuji / Gacha / Blind Box).
 * Note: keep sum($weights) < 2^31 for native 64-bit int; otherwise use GMP/bcmath.
 */
function fv_pick(int $roll, array $weights): int
{
    $total = array_sum($weights);
    if ($total <= 0) {
        throw new InvalidArgumentException('weights must sum to more than 0');
    }
    $ticket = intdiv($roll * $total, FV_SPACE);
    $cum = 0;
    foreach (array_values($weights) as $i => $w) {
        $cum += $w;
        if ($ticket < $cum) {
            return $i;
        }
    }
    throw new RuntimeException('Unreachable pick state');
}

/**
 * Build a one-click zero-upload verify link (Link Format v2).
 */
function fv_verify_link(string $base, array $params): string
{
    return $base . '#' . http_build_query($params + ['v' => 2]);
}
