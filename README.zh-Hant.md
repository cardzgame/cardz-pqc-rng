<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/brand/header-dark.svg" />
    <source media="(prefers-color-scheme: light)" srcset="assets/brand/header-light.svg" />
    <img src="assets/brand/header-dark.svg" alt="CARDZ × Sui 後量子可驗證公平隨機數標準（Spec v2）" width="100%" />
  </picture>
</p>

<p align="center">
  <a href="./README.md">English</a> · <a href="./README.ja.md">日本語</a> · <strong>繁體中文</strong> · <a href="./SPEC.md">完整技術規格（Spec v2）</a> · <a href="https://jackz.ai/verify">獨立離線驗證器（JACKZ.AI）</a>
</p>

# CARDZ × Sui：後量子可驗證公平隨機數標準（Spec v2）

**CARDZ** 與 **Sui** 展開深度技術合作，雙方合力研發全球首款卡牌領域的 **後量子可驗證公平隨機數標準（Spec v2）**。本開源倉完整公開演算法規格、跨語言參考實作（JavaScript／Python／PHP）、官方測試向量及免上傳本機驗證工具，全面支援抽福袋、Oripa 線上抽卡包與卡牌升級（進化器）。

傳統線上福袋與抽卡平台多數採用黑箱隨機數，或停留在 `SHA-256` 舊規格。**Spec v2** 保留零鏈上延遲的即時開箱體驗，同時將開局承諾升級至後量子安全強度。配合 **Sui PTB（Programmable Transaction Blocks）** 每小時批次寫入 Sui 主網紀錄，每一抽都經得起玩家與第三方審計親手重算。

---

## 技術合作研發夥伴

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
      <strong>CARDZ（<code>cardzgame</code>）</strong><br />
      <sub>評級收藏卡、線上福袋及公平驗證引擎</sub>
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
      <sub>高效能 Sui PTB 鏈上透明紀錄基礎設施</sub>
    </td>
  </tr>
</table>

---

## 四大後量子技術重點

1. **512-bit 抗量子雜湊承諾（`SHA-512` ／ `HMAC-SHA512`）**
   將伺服器種子指紋與本地隨機數演算法由 256-bit 升級至 512-bit。面對 Grover 量子搜尋演算法，仍可維持完整的 256-bit 安全強度，單一 64 位元組區塊容量亦倍增至 **16 抽**（`floor(draw / 16)`）。
2. **支援 NIST FIPS 204（`ML-DSA-65`）後量子晶格簽章**
   開局承諾支援 NIST 正式發布的 `FIPS 204` 模組晶格簽章，對 `JACKZ-FAIR-V2:{server_seed_hash}:{pq_ts}` 產生 3,309 位元組簽章。即使未來出現可執行 Shor 演算法的量子電腦，亦無法事後偽造開局承諾。
3. **機率零 AI 干預 ＋「Copy AI Audit」一鍵複核**
   每一抽福袋與每一次升級均由純整數確定性公式算出，絕無人工或 AI 動態調整機率，亦完全排除浮點誤差與取餘偏差。驗證器與 CLI 支援一鍵匯出標準庫 Python 驗算指令，可直接貼入 ChatGPT、Claude 或 Gemini 做獨立交叉複核。
4. **Sui PTB 每小時主網上鏈 ＋ 瀏覽器本機重算**
   CARDZ 的卡牌進化器升級結果每小時透過 **Sui PTB** 批次寫入 Sui 主網。玩家亦可隨時開啟 [`verifier/index.html`](./verifier/index.html) 或獨立驗證站 **[jackz.ai/verify](https://jackz.ai/verify)** 本機重算（零位元組上傳），過往 `Spec v1`（`SHA-256`）紀錄同樣完整相容。

---

## 抽福袋與盲盒如何套用這套工具？

任何卡牌商戶或線上抽卡平台，只需四步即可導入可驗證的公平福袋流程：

```text
步驟 1｜開抽前鎖定承諾（Commit）
  伺服器產生 64 位元組高熵 Server Seed（可選混合硬體 QRNG 熵源）
  公開 server_seed_hash = SHA-512(server_seed)（128 位小寫十六進位）
  可選加簽 NIST FIPS 204（ML-DSA-65）後量子簽章

步驟 2｜公開福袋獎池與權重（Publish Pool）
  顧客下單前公開各等級獎品與整數權重（例如：S 賞 1 / A 賞 4 / B 賞 20 / C 賞 75）
  若是有限庫存的一番賞或限量福袋，每抽記錄當下剩餘張數權重

步驟 3｜本地確定性開獎（Zero-Latency Roll & Pick）
  block  = HMAC-SHA512(key = server_seed, message = "{client_seed}:{nonce}:{floor(draw / 16)}")
  roll   = block[4 × (draw mod 16) .. +4] 轉為大端無號 32 位元整數（0 至 4,294,967,295）
  ticket = floor(roll × 總權重 ÷ 2^32)
  prize  = 由第 0 項起累加權重，第一個超過 ticket 的獎項

步驟 4｜輪換公開種子與獨立驗算（Reveal & Audit）
  輪換或結算後公開原始 server_seed，玩家可親手確認：
  • SHA-512(server_seed) == 開抽前公開的 server_seed_hash
  • ML-DSA-65 簽章驗證通過（如有）
  • HMAC-SHA512 重算出的 Roll 與中獎等級完全一致
```

---

## 30 秒快速試跑

本套件核心零第三方相依（僅用 Node.js 內建 `node:crypto` 與 Python 標準庫），毋須安裝外部套件即可直接執行。

### 執行完整「抽福袋」開獎與驗證示範

```bash
git clone https://github.com/cardzgame/cardz-pqc-rng.git
cd cardz-pqc-rng

# 一鍵跑完：SHA-512 開局承諾 -> ML-DSA-65 簽章 -> 福袋開獎 -> 揭露種子 -> 獨立驗算
npm run demo:lucky-bag
```

### 跨語言驗證官方測試向量（含 NIST FIPS 204 ML-DSA-65）

```bash
# Node.js 20+ / 24+ 測試（驗證 Spec v2 與 ML-DSA-65 簽章及福袋演算法）
npm test
npm run check:vectors

# Python 3.8+ 標準庫交叉驗證
python3 packages/python/test_vectors.py
```

### 使用 CLI 模擬自訂福袋獎池並匯出 AI Audit

```bash
# 模擬 3 位顧客抽福袋（自訂權重與獎項名稱）
node bin/cardz-rng.mjs lucky-bag \
  --weights 1,4,20,75 \
  --labels "S 賞 PSA 10 頂級卡|A 賞 經典鑑定卡|B 賞 現代鑑定卡|C 賞 收藏卡包" \
  --client-seed CollectorSeed2026 \
  --count 3

# 產生可直接貼入 ChatGPT／Claude／Gemini 驗算的 AI Audit 文字包
node bin/cardz-rng.mjs audit-packet \
  --server-seed a0bc60a3001390263c0cc3db77cf5fba1cd65afb8397f1883c8263023671e6b457dda45dff1d61ef7ec8bb09a3316d5283f49ed6a40cb049d3b33955d492e6c2 \
  --client-seed MySeed2026 \
  --nonce 5 \
  --weights 1,4,20,75
```

---

## 支援的抽獎與升級模式（共 13 種）

- **加權與區間抽獎（`Pick` 模式）**：支援福袋（Lucky Bag）、Oripa 線上抽卡包與一番賞（Ichiban Kuji）。同樣適用於盲盒、扭蛋、轉蛋、多卡包開卡、拆盒分隊與活動抽選。
- **門檻判定（`Threshold` 模式）**：支援卡牌升級（Card Upgrade）與強化（Enhancement）。系統以精確分數計算門檻 `floor(投入市值 × (1 − 平台邊際) × 2^32 ÷ 目標市值)`，並在 CARDZ 上透過 Sui PTB 每小時寫入 Sui 主網。

---

## 驗證範圍與透明邊界

公平機制必須如實說明「能證明什麼」，以及「仍需獨立核對什麼」：

- **可由密碼學直接證明**：中獎 Roll 與結果確由該組 `Server Seed`、`Client Seed` 及 `Nonce` 算出。揭露的 `Server Seed` 與開局雜湊完全相符；若有 `ML-DSA-65` 簽章，則該承諾確由對應公鑰簽發。
- **需配合公開紀錄核對**：開抽前須已公開並留存 `server_seed_hash`（例如玩家截圖或 Sui 鏈上紀錄）。同時應核對開抽前公示的獎池權重，並用 `batch-verify` 檢查 Nonce 連續性及實體卡交收紀錄。

---

## 授權與相關連結

- **開源授權**：[Apache-2.0](./LICENSE)（歡迎各收藏品平台、遊戲團隊及審計機構採用與檢視）
- **第三方致謝**：見 [NOTICE](./NOTICE)（內嵌 `@noble/post-quantum` MIT 授權之 `ML-DSA-65` 驗證模組）
- **官方連結**：[CARDZ 官網](https://www.cardz.game/) · [獨立驗證器（JACKZ.AI）](https://jackz.ai/verify) · [CARDZ Market Cap](https://cardzmarketcap.com/) · [Sui 官網](https://sui.io/)
