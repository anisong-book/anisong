# 動畫歌本

可勾選篩選的日本動畫歌曲查詢網站，每天凌晨 3:17（台灣時間）自動更新。

## 第一次上線（約 10 分鐘）

1. 到 github.com 註冊並登入，按右上角 **+ → New repository**。名稱填 `anisong`，選 **Public**，按 **Create repository**。
2. 在新頁面按 **uploading an existing file**，把這個資料夾「裡面」的所有檔案拖進去，按 **Commit changes**。
3. 確認檔案清單裡有 `.github` 資料夾。如果沒有（Mac 會隱藏它），按 **Add file → Create new file**，檔名輸入 `.github/workflows/daily.yml`，把壓縮檔內同名檔案的內容貼上再儲存。
4. 到 **Settings → Pages**，把 **Source** 改成 **GitHub Actions**。
5. 到 **Actions → 每日更新並發布 → Run workflow**。完成後網址是 `https://你的帳號.github.io/anisong/`。

之後不用再做任何事。更新失敗時 GitHub 會寄信通知，網站則繼續顯示前一天的資料。

## 檔案

| 檔案 | 用途 |
|---|---|
| `index.html` | 網站本體，篩選條件在 `GROUPS` |
| `data.json` | 歌曲資料，由程式產生 |
| `video-meta.json` | YouTube 影片標題，用來判斷完整版或短版 |
| `update.mjs`、`extract.mjs`、`build.mjs` | 抓取與整理資料 |
| `bili-videos.json` | 可直接播放的 Bilibili 影片。`id` 歌曲代號、`bv` 影片編號、`sec` 片長秒數（自動換歌用）、`ver` 版本（f 完整版、m MV、t 短版、l 現場）。只放官方帳號上傳、台灣能播的影片 |
| `readings.mjs` | 日文歌名的讀音比對（羅馬字改回日文歌名） |
| `title-fixes.json` | 人工指定歌名，格式「羅馬字歌名｜日文作品名」，留空白代表不要改 |
| `youtube.mjs` | 用 YouTube Data API 從官方頻道補影片。金鑰放在 GitHub Secrets 的 `YT_API_KEY`，不要寫進任何檔案 |
| `yt-priority.json` | 優先補影片的作品（日文作品名） |
| `tables.mjs` | 讀取維基百科表格裡的主題歌 |
| `video-fixes.json` | 人工指定的官方影片，格式「歌曲代號: YouTube 影片編號」，多支時用陣列；完整版或 TV 版由程式依標題和長度判斷 |
| `people-ja.json` | 自動產生：羅馬字人名在 Wikidata 查到的日文名和中文名，30 天重查一次（只在網站上，不在專案裡） |
| `yt-channels.json` | 另外要讀的授權平台頻道，只採用片頭曲、片尾曲影片 |
| `fan-videos.json` | 預先放好的非官方影片，格式「歌曲代號: YouTube 影片編號」，只有按「沿用網友連結」才會播。代號後面加 `#t` 代表 TV 版，不加是完整版。網友分享的連結存在 Firestore 的 `links`，每首歌預設沿用的那一支存在 `linkIndex/main`；站長封鎖的影片編號在 `site/picks` 的 `block` |
| `extra-songs.json` | 人工補充的作品與歌曲，資料來源沒收錄的寫在這裡 |
| `firebase-config.js` | Google 登入的設定，填好後登入按鈕才會出現 |
| `firestore.rules` | 雲端資料的安全規則，貼到 Firebase 使用 |
| `zh-names.json` | 中文作品名與副標題對照表，可以自己增改 |
| `blocklist.json` | 排除的成人作品與非日本作品（AniList 編號） |

## 資料來源與授權

- OP、ED：AnimeThemes。公開或營利使用前，請先確認它的使用規範。
- 劇中歌、日文歌名、作品類型、中文作品名：日文與中文維基百科，CC BY-SA 4.0。網站頁尾的標示與每首歌的條目連結請保留。
- 改編來源、中文譯名：Wikidata，CC0。
- 原聲帶：MusicBrainz，核心資料 CC0；標籤資料為 CC BY-NC-SA。
- 可直接播放的影片：YouTube 官方嵌入播放器，影片編號來自 AnimeThemes 與日文維基百科；Bilibili 官方嵌入播放器，影片編號在 `bili-videos.json`。
- 作品封面：訪客瀏覽時由瀏覽器向 AniList 查詢畫面上的作品，網站不儲存圖片。
- 每日更新程式只用 AniList 檢查新作品是否為成人或非日本作品，不儲存其他資料，因為它的條款禁止大量收集。

## 訪客回報

訪客按「回報／建議」送出的內容存在 Firestore 的 `feedback`，只有站長登入後在「回報」頁看得到。按「複製這一頁給 Claude」貼到對話即可彙整。

## 留言板

留言存在 Firestore 的 `board`，登入後才能留言，每分鐘 1 則、每天 20 則。3 人檢舉會自動隱藏，站長可以刪除或取消檢舉。
