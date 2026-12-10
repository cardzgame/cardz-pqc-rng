<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/header-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/header-light.svg" />
    <img src="assets/brand/header-dark.svg" alt="CARDZ × Sui 耐量子・検証可能な抽選システム（Spec v2）" width="100%" />
  </picture>
</p>

<p align="center">
  <a href="./README.md">English</a> · <strong>日本語</strong> · <a href="./README.zh-Hant.md">繁體中文</a> · <a href="./SPEC.md">技術仕様書（Spec v2）</a> · <a href="https://jackz.ai/ja/verify">独立検証サイト（JACKZ.AI）</a>
</p>

<p align="center">
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-Apache--2.0-blue.svg" alt="Apache-2.0 License" /></a>
  <img src="https://img.shields.io/badge/Spec-v2%20Post--Quantum-0078FF.svg" alt="Spec v2 Post-Quantum" />
  <img src="https://img.shields.io/badge/Signature-NIST%20FIPS%20204%20(ML--DSA--65)-4DA2FF.svg" alt="NIST FIPS 204 ML-DSA-65" />
  <img src="https://img.shields.io/badge/Onchain-Sui%20PTB-4DA2FF.svg" alt="Sui PTB Onchain" />
  <img src="https://img.shields.io/badge/Dependencies-Zero%20Runtime%20Deps-22C55E.svg" alt="Zero Runtime Dependencies" />
</p>

# CARDZ × Sui — 耐量子・検証可能な公平乱数標準（Spec v2）

**CARDZ（`cardzgame`）と Sui の技術連携第一弾として共同開発された**、オンラインオリパ・福袋・一番くじ・ブラインドボックス・ガチャ・進化ドライブ（カードアップグレード）向けの世界初となる **耐量子（ポスト量子）・検証可能な抽選システム（Spec v2）** のオープンソース実装リポジトリです。

暗号仕様、JavaScript／Python／PHP の参照実装（ランタイム依存ゼロ）、公式テストベクトル、福袋抽選デモ CLI、およびサーバー送信ゼロのブラウザ検証ツールをすべて公開しています。

従来のオンラインオリパや福袋サービスの多くはブラックボックス型の乱数、あるいは NIST 耐量子暗号標準化以前の `SHA-256` 方式にとどまっていました。**Spec v2** は、ブロックチェーン待ち時間ゼロの快適な開封体験を維持しながら、事前コミットメントと乱数導出を耐量子基準へ引き上げ、さらに CARDZ の進化ドライブ（カードアップグレード）結果を **Sui PTB（Programmable Transaction Blocks）** によって毎時 **Sui メインネット** へ記録します。

---

## 共同研究開発パートナー

<table align="center">
  <tr>
    <td align="center" width="320">
      <a href="https://www.cardz.game/jp">
        <picture>
          <source media="(prefers-color-scheme: dark)" srcset="assets/brand/cardz-logo-dark.svg" />
          <source media="(prefers-color-scheme: light)" srcset="assets/brand/cardz-logo-light.svg" />
          <img src="assets/brand/cardz-logo-dark.svg" alt="CARDZ" height="62" />
        </picture>
      </a>
      <br />
      <strong>CARDZ（<code>cardzgame</code>）</strong><br />
      <sub>鑑定トレカ・オンラインオリパ・福袋および検証可能RNG基盤</sub>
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
      <sub>高スループット Sui PTB オンチェーン透明性インフラ</sub>
    </td>
  </tr>
</table>

---

## CARDZ × Sui 共同開発による 4 つの耐量子アップグレード

| 項目 | 従来方式（`Spec v1`） | CARDZ × Sui 耐量子標準（`Spec v2`） |
|---|---|---|
| **ハッシュコミットメント ＆ 乱数導出** | `SHA-256`／`HMAC-SHA256`（Grover探索下で128bit強度） | **`SHA-512`／`HMAC-SHA512`**（Grover の $O(\sqrt{N})$ 量子探索下でも **256bit 相当** の安全マージンを維持、1ブロック64バイトで **16抽選** に対応） |
| **事前コミットメント署名** | ハッシュ公開のみ | 米国 **NIST FIPS 204（`ML-DSA-65`）** 格子ベース耐量子デジタル署名に任意対応（`JACKZ-FAIR-V2:{server_seed_hash}:{pq_ts}` へ署名し、Shor アルゴリズムによる偽造を防御） |
| **確率への AI 介入ゼロ ＆ AI 監査** | 開発者向け手動検算のみ | **AI や人為的な確率操作ゼロ** — 純粋整数演算＋ワンクリック **「Copy AI Audit」** で ChatGPT・Claude・Gemini による独立 Python 検算に対応 |
| **オンチェーン記録 ＆ ローカル検証** | オフチェーンのみ | 進化ドライブ結果を **Sui PTB で毎時メインネット記録** ＋ [jackz.ai/ja/verify](https://jackz.ai/ja/verify) による **サーバー送信ゼロのブラウザ完結検証** |

> **後方互換性：** 従来の `Spec v1`（`SHA-256`／`HMAC-SHA256`）で行われた過去の抽選履歴も、本 SDK および [jackz.ai/ja/verify](https://jackz.ai/ja/verify) で引き続き完全検証できます。

---

## 福袋・オンラインオリパ・一番くじでの動作フロー

トレカショップ、オリパ事業者、コレクティブルプラットフォームは、以下の 4 ステップでブロックチェーン遅延ゼロの検証可能な福袋・オリパ抽選を導入できます。

```text
1. 事前コミット（Commit・抽選前）
   server_seed      = 64バイト暗号論的乱数（任意でハードウェア QRNG エントロピーを SHA-512 混合）
   server_seed_hash = SHA-512(server_seed)                   # 128文字の小文字16進ハッシュを抽選前に公開
   pq_sig（任意）    = ML-DSA-65.Sign("JACKZ-FAIR-V2:{server_seed_hash}:{pq_ts}")

2. 賞品プール・排出重みの公開（Publish Pool）
   開封前に各賞のラインナップと整数重みを公開（例：S賞=1, A賞=4, B賞=20, C賞=75）
   在庫が減る一番くじ・数量限定福袋では、1枚引く時点の残り枚数を重みとして記録

3. 決定論的ローカル抽選（Zero-Latency Roll & Pick・モジュロバイアスゼロ）
   block  = HMAC-SHA512(key = server_seed, message = "{client_seed}:{nonce}:{floor(draw / 16)}")
   roll   = block[4 × (draw mod 16) .. +4] をビッグエンディアン符号なし32bit整数化（0〜4,294,967,295）
   ticket = floor(roll × 重み合計 ÷ 2^32)                    # 浮動小数を使わない厳密整数演算
   prize  = 累積重みが ticket を超えた最初の賞

4. シード公開 ＆ 独立検証（Reveal & Audit）
   シード交換後に server_seed 原文を公開。誰でも以下をオフライン検証可能：
   • SHA-512(server_seed) == 事前公開の server_seed_hash
   • NIST FIPS 204（ML-DSA-65）耐量子署名の真正性（付与時）
   • HMAC-SHA512 から再計算した Roll と当選賞の一致
```

---

## 30 秒クイックスタート

コア実装は Node.js 標準 `node:crypto` および Python 標準ライブラリのみで動作するため、追加パッケージのインストール不要ですぐに検証できます。

### 1. 福袋（Lucky Bag）／オリパ抽選のエンドツーエンド実行

```bash
git clone https://github.com/cardzgame/cardz-pqc-rng.git
cd cardz-pqc-rng

# 事前 SHA-512 コミット -> ML-DSA-65 署名検証 -> 福袋抽選 -> シード公開 -> 独立監査を一括実行
npm run demo:lucky-bag
```

### 2. 公式テストベクトルのクロス言語検証（ML-DSA-65 含む）

```bash
# Node.js 20+ / 24+（Spec v2・ML-DSA-65 署名検証・Spec v1・Pick・確率区間・Threshold）
npm test
npm run check:vectors

# Python 3.8+ 標準ライブラリのみによるクロス検証
python3 packages/python/test_vectors.py
```

### 3. 独自の福袋・オリパ構成を CLI で試す

```bash
# カスタム賞品プールで 3 回分の福袋抽選をシミュレーション
node bin/cardz-rng.mjs lucky-bag \
  --weights 1,4,20,75 \
  --labels "S賞 PSA10 トップレア|A賞 鑑定スラブ|B賞 モダンSAR|C賞 コレクターパック" \
  --client-seed CollectorSeed2026 \
  --count 3

# ChatGPT・Claude・Gemini へ貼り付けて独立検算できる AI Audit パケットを出力
node bin/cardz-rng.mjs audit-packet \
  --server-seed a0bc60a3001390263c0cc3db77cf5fba1cd65afb8397f1883c8263023671e6b457dda45dff1d61ef7ec8bb09a3316d5283f49ed6a40cb049d3b33955d492e6c2 \
  --client-seed MySeed2026 \
  --nonce 5 \
  --weights 1,4,20,75
```

### 4. ブラウザ完結のオフライン検証ツール

[`verifier/index.html`](./verifier/index.html) をそのままブラウザで開くと、外部通信ゼロで `Spec v2`（`SHA-512`／`HMAC-SHA512`）および `Spec v1`（`SHA-256`）を再計算できます。オンライン独立検証サイト **[jackz.ai/ja/verify](https://jackz.ai/ja/verify)** では `ML-DSA-65` 格子署名のフル検証にも対応しています。

---

## 対応する 13 種類の抽選・アップグレード形式

| 方式 | 対応ジャンル | 計算ロジック |
|---|---|---|
| **重み／確率区間抽選（`Pick`）** | **福袋（Lucky Bag）**、**オンラインオリパ（Oripa）**、**一番くじ（Ichiban Kuji）**、**ガチャ（Gacha）**、**ブラインドボックス**、**ガシャポン**、**ミステリーボックス**、**パック開封**、**ボックスブレイク**、**抽選販売（Raffle）**、**イベント抽選** | 整数重みによる厳密マッピング、または小数第6位までの確率区間マッピング |
| **成功／失敗判定（`Threshold`）** | **進化ドライブ（Card Upgrade）**、**強化（Enhancement）** | `roll < threshold`（厳密分数演算）。CARDZ では毎時 **Sui PTB** により Sui メインネットへ記録 |

---

## 検証の範囲（証明できること・別途確認が必要なこと）

暗号的な公平性には「数理的に証明できる範囲」と「運用面で併せて確認すべき事項」を明確に区別することが不可欠です。

- **検証で証明できること：** 入力された `Server Seed`、`Client Seed`、`Nonce` から `HMAC-SHA512`（`Spec v2`）または `HMAC-SHA256`（`Spec v1`）で同一の Roll・当選結果が算出されること、`Server Seed` が事前ハッシュと一致すること、および `ML-DSA-65` 署名がある場合は公開鍵による正当な署名であること。
- **別途確認が必要なこと：** `server_seed_hash` が抽選前に公開・記録されていたこと（ユーザー自身の保存や Sui オンチェーン記録など）、事前公開の賞品重み・一番くじ残り枚数の正確性、`batch-verify` による Nonce の連続性、および実物カードの保管・発送実績。

---

## ライセンス・関連リンク

- **ライセンス：** [Apache-2.0](./LICENSE)（オリパ事業者・ゲーム開発チーム・監査機関による自由な導入・検証が可能）
- **サードパーティ表記：** [NOTICE](./NOTICE)（`@noble/post-quantum` MIT ライセンス ML-DSA-65 検証モジュール同梱）
- **公式リンク：** [CARDZ 日本語サイト](https://www.cardz.game/jp) · [独立検証サイト（JACKZ.AI 日本語版）](https://jackz.ai/ja/verify) · [CARDZ Market Cap](https://cardzmarketcap.com/?lang=ja) · [Sui 公式サイト](https://sui.io/)
