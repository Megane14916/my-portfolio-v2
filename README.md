# Portfolio site

Astro と TypeScript、Tailwind CSS を使用したポートフォリオサイトです。

## Commands

Node.js 22.23.4 以上を使用してください。

```sh
npm install       # 依存関係をインストール
npm exec -- wrangler d1 migrations apply BLOG_DB --local
npm run dev -- --background
npm test          # ダッシュボードの単体・統合テスト
npm run check     # Astro / TypeScript のチェック
npm run build     # 本番ビルド
npm run preview   # 本番ビルドをプレビュー
```

開発サーバーの状態確認と停止には `npm run astro -- dev status` と `npm run astro -- dev stop` を使います。

## ダッシュボードのアクティビティ

トップページは静的生成されます。ブラウザーが表示後に `/api/dashboard` を呼び、既存のWorkerがGitHub・Spotify・Nintendo Switchを並行して処理します。

### ローカル設定

`.dev.vars.example` を `.dev.vars` にコピーすると認証情報を設定できます。ローカルのWorkers KVは既定のプレースホルダーで動作します。Spotifyを設定する場合は認可後に開発サーバーを再起動してください。

| 設定 | 場所 | 用途 |
| --- | --- | --- |
| `ACTIVITY_KV` | `wrangler.jsonc` のKVバインディング | ダッシュボードの結果と暗号化したSpotify認証状態 |
| `GITHUB_USERNAME` | `wrangler.jsonc` の `vars` | 対象ユーザー。既定は `Megane14916` |
| `GITHUB_TOKEN` | 任意のWorker Secret / `.dev.vars` | 公開イベントの取得 |
| `SPOTIFY_CLIENT_ID` | Worker Secret / `.dev.vars` | SpotifyアプリのClient ID |
| `SPOTIFY_CLIENT_SECRET` | Worker Secret / `.dev.vars` | SpotifyアプリのClient Secret |
| `SPOTIFY_REFRESH_TOKEN` | Worker Secret / `.dev.vars` | 所有者のSpotifyアカウントの認可 |

### GitHub

認証なしで利用できます。公開イベントのレート枠を増やす場合は、[Fine-grained personal access token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) を作成し、公開リポジトリの読み取りのみとし、追加権限を選択せず `GITHUB_TOKEN` に設定します。トークンは `/users/{username}/events/public` のみに送信し、リポジトリの公開状態の確認とコミット履歴の取得には匿名リクエストを使います。

最大100件の公開イベントから `PushEvent` を拾い、直近の最大6リポジトリをIDで重複排除します。各リポジトリの公開状態を確認したうえで、最近pushした最大2ブランチの履歴を取得します。必要に応じてイベントのheadやデフォルトブランチを確認し、GitHubが作者と照合した本人のコミットを日時順に比較します。リポジトリごとに1件、最大3件を表示します。コミットメッセージは先頭行を使います。

[Events API](https://docs.github.com/en/rest/activity/events#list-public-events-for-a-user) の対象は過去30日で、反映に30秒〜6時間程度かかる場合があります。候補の上限と照合条件があるため、すべての公開リポジトリを対象にした厳密な最新3件とは限りません。匿名のリポジトリ確認・履歴取得にもGitHubのレート制限が適用されます。`Retry-After`、レート枠のリセット日時、`X-Poll-Interval` を考慮します。

リポジトリは `visibility === "public"` かつ `private === false` を確認できた場合に表示します。更新時には現在のイベント候補に加えて前回表示したリポジトリも再確認し、非公開化されたものや確認できなくなったものを取り除きます。非公開化の反映には、次回アクセスまでの時間とKVの結果整合性による遅延があります。公開確認済みのGitHubデータを表示できる上限は最後の正常取得から30分です。

### Spotify Developer Dashboardと初回認可

1. [Spotify Developer Dashboard](https://developer.spotify.com/dashboard) でWeb APIを利用するアプリを作成します。Development Modeではアプリ所有者にSpotify Premiumが必要です。アプリのUsers Managementで必要に応じて、認可に使うSpotifyアカウントを許可します。[Quota modes](https://developer.spotify.com/documentation/web-api/concepts/quota-modes)
2. Redirect URIに `http://127.0.0.1:4387/callback` を完全一致で登録します。`.dev.vars` に `SPOTIFY_CLIENT_ID` と `SPOTIFY_CLIENT_SECRET` を設定します。[Redirect URI](https://developer.spotify.com/documentation/web-api/concepts/redirect_uri)
3. `npm run spotify:auth` を実行し、表示されたURLをブラウザーで開きます。公開する再生履歴のSpotifyアカウントで、`user-read-recently-played` スコープを認可します。ローカルのコールバックが状態値を検証し、Refresh Tokenを `.dev.vars` に保存します。[Authorization Code Flow](https://developer.spotify.com/documentation/web-api/tutorials/code-flow)
4. ローカルではAstroを再起動します。本番へ反映する場合は下の手順でRefresh TokenをWorker Secretへ登録します。

閲覧者のログインは不要です。Workerは期限内のAccess Tokenを再利用し、新しいRefresh Tokenが返された場合はAccess Tokenと合わせてAES-GCMで暗号化してKVに保存します。暗号鍵はWorker Secretsから導出します。同一isolate内の更新をまとめますが、異なる拠点での更新はKVの結果整合性に従います。Refresh TokenはSpotifyの仕様上、認可から6か月で期限切れになります。`invalid_grant` を検出した場合は同じRefresh Tokenによる更新を止めます。再認可は `npm run spotify:auth` を再実行し、`SPOTIFY_REFRESH_TOKEN` を置き換えてください。[Refreshing tokens](https://developer.spotify.com/documentation/web-api/tutorials/refreshing-tokens)

公開されるのは認可したアカウントの直近3件の再生履歴です。アカウントとの連携を終了する場合は、Spotifyでアプリの許可を取り消し、WorkerからSpotifyのSecretsを外してください。KVから `spotify:recent-tracks`、関連するretryキー、`spotify:credentials:` と `spotify:revoked:` で始まるキーを削除します。表示にはSpotify配布のロゴとジャケット画像を使い、曲をSpotifyへリンクしています。[Spotify Design & Branding Guidelines](https://developer.spotify.com/documentation/design)

### Nintendo Switch

公開の `nintendo-github-profile` Workerから最近遊んだゲームを最大3件取得し、累計プレイ時間とカバー画像を表示します。カバー画像は取得元Workerから読み込みます。取得元で画像が未登録の場合は、画像枠にプレースホルダーを表示します。ポートフォリオ側の追加の認証情報は不要です。[最近遊んだゲームAPIの仕様](https://github.com/Megane14916/nintendo-github-profile/blob/main/docs/recent-games-api.md)

### キャッシュ

| KVキー | 新鮮とみなす時間 | 古い結果の表示上限 |
| --- | --- | --- |
| `github:recent-commits` | 10分 | 30分 |
| `spotify:recent-tracks` | 5分 | 60分 |
| `nintendo:recent-games` | 2分 | 60分 |

新しい結果はKVから返します。古い結果は先に返し、Workerの `waitUntil()` で更新します。結果がない場合、通常の `/api/dashboard` は各サービスの取得を並行で待ちます。トップページは `?view=cache` を先に呼び、キャッシュがないサービスだけ `?service=github`、`?service=spotify`、`?service=nintendo` で取得します。このため、取得済みのカードを先に表示できます。通信エラー時は最後の結果を鮮度の上限内で利用し、プライバシーの再確認に失敗したGitHubリポジトリや失効したSpotify認可のデータを除外します。

ブラウザーのメモリは60秒再利用します。古い結果は表示したまま取得し直し、必要に応じて8秒後に1回だけ確認します。一時的な取得失敗では表示上限内のメモリを使い、公開確認や認可の変更によってWorkerが破棄を通知した結果は取り除きます。サーバーはHTTPレスポンスに `Cache-Control: no-store` を指定し、鮮度をKVとメモリで管理します。

### 本番用KVとデプロイ

1. `npm exec -- wrangler kv namespace create ACTIVITY_KV` を実行し、返されたIDを `wrangler.jsonc` の `kv_namespaces` にある `ACTIVITY_KV` の `id` に設定します。既存の `BLOG_DB` はそのまま使います。新規環境では下記のブログのマイグレーション手順も必要です。[Workers KV](https://developers.cloudflare.com/kv/get-started/)
2. 本番で使う各値を `npm exec -- wrangler secret put <名前>` で登録します。Spotifyは上表の3つが必要です。GitHubのトークンは任意です。[Worker Secrets](https://developers.cloudflare.com/workers/configuration/secrets/)
3. `SITE_URL` に公開オリジンを設定して `npm run build` を実行し、`npm exec -- wrangler deploy` で既存のWorkerを公開します。
4. `/api/dashboard` とトップページを確認します。Spotifyを設定しない場合もGitHubは利用できます。

## ブログ

`src/content/blog/` に `<記事ID>.md` や `<記事ID>.mdx` を置きます。記事専用のコンポーネントや画像がある場合は、`<記事ID>/index.mdx` と同じフォルダにまとめられます。公開後にフォルダへ移すときは、元のファイル名と同じ記事 ID をフォルダ名に使ってください。フロントマターと URL の仕様は [ブログ機能の設計書](docs/blog-design.md) を参照してください。

Cloudflare Workers に公開するときは、`wrangler.jsonc` の `BLOG_DB` に対象の D1 データベース名と ID を設定し、`npm exec -- wrangler d1 migrations apply BLOG_DB --remote` で対象 DB にマイグレーションを適用します。本番ビルド時は環境変数 `SITE_URL` に公開オリジンを設定してください。記事の canonical と OGP 画像の URL に使います。ビルド後に `npm exec -- wrangler deploy` で公開します。

OGP のフォントには [Noto Sans JP 2.004](https://github.com/notofonts/noto-cjk/tree/Sans2.004/Sans/SubsetOTF/JP) を使用しています。[SIL Open Font License](src/assets/blog/OFL.txt) のもとで配布されています。
