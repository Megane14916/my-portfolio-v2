# #16 デザイン変更前の計測

対象は bf0e96c（Worker ece7b06f-43dd-47a0-8af0-8f6eef8695d2）。トップの連絡先は封筒アイコンのみ、About はアドレス付き。活動履歴は既存の取得状態を含む。計測中にキャッシュや外部サービスの応答は変動する。

- [初回・再訪の中央値](results.md) と [全測定の記録](baseline/)
- [スクリーンショット](screens/) と [画像サイズ・メール表示のチェック結果](screen-checks.txt)

|ページ|パス|390 × 844|1440 × 900|
|---|---|---|---|
|home|[/](https://yoanz.dev/)|[モバイル](screens/home-390.webp)|[PC](screens/home-1440.webp)|
|about|[/about/](https://yoanz.dev/about/)|[モバイル](screens/about-390.webp)|[PC](screens/about-1440.webp)|
|works|[/works/](https://yoanz.dev/works/)|[モバイル](screens/works-390.webp)|[PC](screens/works-1440.webp)|
|work|[/works/book-bear/](https://yoanz.dev/works/book-bear/)|[モバイル](screens/work-390.webp)|[PC](screens/work-1440.webp)|
|blog|[/blog/](https://yoanz.dev/blog/)|[モバイル](screens/blog-390.webp)|[PC](screens/blog-1440.webp)|
|article|[/blog/share-preview/](https://yoanz.dev/blog/share-preview/)|[モバイル](screens/article-390.webp)|[PC](screens/article-1440.webp)|

## 再現方法

Windows、Node.js 26.13.1、Chrome 159.0.8154.113。Chrome の安定版をインストールした環境でリポジトリ直下から PowerShell で実行する。アプリの依存関係とは分離する。比較時は出力先を新しくする。既存のペアは再開時にスキップされる。

```powershell
$src = "docs/performance/16"
$tool = ".wrangler/perf"
New-Item -ItemType Directory -Force $tool | Out-Null
Copy-Item "$src/*.mjs" $tool
npm install --prefix $tool lighthouse@13.9.1 puppeteer-core@26.3.0
node "$tool/audit.mjs" "$tool/recheck"
node "$tool/report.mjs" "$tool/recheck" | Set-Content "$tool/results.md" -Encoding utf8
node "$tool/screens.mjs" "$tool/screens"
```

計測対象は同一 Worker の workers.dev、次に yoanz.dev。各ページで3組を直列実行し、合計72回。各組の開始時に専用 Chrome の HTTP キャッシュと対象オリジンのストレージをクリアし、初回を測った直後に同じ URL を再訪する。DNS・接続・Cloudflare エッジ・KV は初期化しない。サイト内遷移や実機の測定とは条件が異なる。

Lighthouse の DevTools スロットリングを使用。画面 390 × 844、DPR 2、CPU 2倍低速、リクエスト遅延 80 ms、下り 10,000 / 上り 3,000 Kbps。LCP・CLS・TBT は Lighthouse の値、TTFB は Navigation Timing の responseStart。LCP 要素はブラウザーの PerformanceObserver で確認。転送量は Lighthouse のリクエスト別 transferSize の合計。API 完了時刻は最初のリクエスト開始から最後の同一オリジン /api/ 応答終了まで。画面外の遅延読み込みや測定終了後の通信は含まれない。

画面比較は本番のみ。DPR 1 で画像を読み込み、ページ全体を WebP 保存。動く背景・外部の活動情報は固定していない。画面比較で追加取得した画像は Lighthouse の転送量に合算しない。

## 実ユーザー指標

Cloudflare の RUM サイト一覧は0件だったが、yoanz.dev では自動挿入の計測タグが1個あり、Cloudflare GraphQL の rumPageloadEventsAdaptiveGroups でも計測途中に19件の読み込みを確認した。workers.dev ではタグなし。ソースへの追加は不要。JSON の beacons はスクリプト取得と計測送信を合わせたリクエスト数で、タグの個数ではない。公開直後で今回の自動アクセスを含み得るため、実ユーザーのモバイル p75 は未評価。サンプルが集まった時点で LCP 2.5秒以下、INP 200ms以下、CLS 0.1以下を確認する。TBT を INP の代わりに合否判定しない。

## 改善の優先順

1. **トップのゲーム画像**（#20）。初回の画像は 2,871 KiB。別途 [Chrome の通信記録](images.json) で Nintendo のカバー3枚だけで計 2,845,568 バイトだった。40px の枠に対して 80〜120px の縮小版を配信し、初回の画像転送量を再比較する。活動履歴の取得ロジックは変更しない。
2. **長文記事のメインスレッド**（#19）。初回 TBT 1,211ms、再訪 857ms。背景描画を停止した場合と比較し、長いタスクをトレースして要因を切り分ける。原因の特定前に背景の削除は決めない。
3. **共通フォント**（#18）。初回 20〜28 リクエスト、498〜660 KiB。使用グリフとウェイトを調べ、和文・欧文の配信範囲を調整する。記事本文や自己紹介が LCP 要素になるため、フォント変更時は折り返しと CLS も確認する。

トップの API 完了中央値は 2,058ms だが、初回3件のうち1件は音楽 API と再確認を含み 10,884ms だった。外部応答によるばらつきを含む。画像の詳細を再取得するときは images.mjs を他のスクリプトと同じ場所で実行する。screen-checks.txt の画像欄はブラウザーからサイズを参照できたものに限る。
