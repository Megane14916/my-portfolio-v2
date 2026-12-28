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

## プロフィール

About 上部の長い自己紹介は [src/content/about.md](src/content/about.md) で編集します。空行で段落を分け、Markdown のリンクや箇条書きも使えます。トップの短い紹介文は [src/data/profile.ts](src/data/profile.ts) の `description` で変更できます。

同じファイルの `email` を変更するとトップと About の両方に反映されます。空文字にするとリンクを非表示にできます。SNS のリンクは [src/data/links.ts](src/data/links.ts) にあります。

スキルは [src/data/skills.ts](src/data/skills.ts) で管理します。`categories` に複数の分類を指定できます。作品の Markdown では `categories` に一覧・トップ用の主要技術（例 `[react, flask]`）、`skills` に詳細ページ用の使用技術を指定します。`github` はリポジトリ URL 1件または複数 URL の配列、`website` は公開サイトの URL です。

## Projects のアイコン

`src/content/works/*.md` の先頭にある設定で `emoji: "trophy"` のように指定します。省略時は `file-folder` が表示されます。

新しい絵柄を使う場合は [Microsoft Fluent Emoji](https://github.com/microsoft/fluentui-emoji/tree/1ffb34c752ecf5d402f04cfb4b392c77f57c54bc/assets) の各絵柄の `3D` フォルダーから PNG を取得し、`public/fluent-emoji/` に英小文字・数字・ハイフンの名前で保存します。例えば `cityscape.png` は `emoji: "cityscape"` と指定します。素材の配布時には同じフォルダーの [MIT ライセンス](public/fluent-emoji/LICENSE.txt) を含めてください。

## ダッシュボードのアクティビティ

トップページは静的生成されます。ブラウザーが表示後に `/api/dashboard` を呼び、既存のWorkerがGitHub・ListenBrainz・Nintendo Switchを並行して処理します。

### ローカル設定

`.dev.vars` がなければ `.dev.vars.example` をコピーし、必要な値を設定します。ローカルのWorkers KVは本番と分離されています。

| 設定 | 場所 | 用途 |
| --- | --- | --- |
| `ACTIVITY_KV` | `wrangler.jsonc` のKVバインディング | ダッシュボードの取得結果 |
| `GITHUB_USERNAME` | `wrangler.jsonc` の `vars` | 対象ユーザー。既定は `Megane14916` |
| `GITHUB_TOKEN` | 任意のWorker Secret / `.dev.vars` | 公開イベントの取得 |
| `LISTENBRAINZ_USERNAME` | `wrangler.jsonc` の `vars` またはローカルの `.dev.vars` | 公開ListenBrainzプロフィールのユーザー名 |

### GitHub

認証なしで利用できます。公開イベントのレート枠を増やす場合は、[Fine-grained personal access token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) を作成し、公開リポジトリの読み取りのみとし、追加権限を選択せず `GITHUB_TOKEN` に設定します。トークンは `/users/{username}/events/public` のみに送信し、リポジトリの公開状態の確認とコミット履歴の取得には匿名リクエストを使います。

最大100件の公開イベントから `PushEvent` を拾い、直近の最大6リポジトリをIDで重複排除します。各リポジトリの公開状態を確認したうえで、最近pushした最大2ブランチの履歴を取得します。必要に応じてイベントのheadやデフォルトブランチを確認し、GitHubが作者と照合した本人のコミットを日時順に比較します。リポジトリごとに1件、最大3件を表示します。コミットメッセージは先頭行を使います。

[Events API](https://docs.github.com/en/rest/activity/events#list-public-events-for-a-user) の対象は過去30日で、反映に30秒〜6時間程度かかる場合があります。候補の上限と照合条件があるため、すべての公開リポジトリを対象にした厳密な最新3件とは限りません。匿名のリポジトリ確認・履歴取得にもGitHubのレート制限が適用されます。`Retry-After`、レート枠のリセット日時、`X-Poll-Interval` を考慮します。

リポジトリは `visibility === "public"` かつ `private === false` を確認できた場合に表示します。更新時には現在のイベント候補に加えて前回表示したリポジトリも再確認し、非公開化されたものや確認できなくなったものを取り除きます。非公開化の反映には、次回アクセスまでの時間とKVの結果整合性による遅延があります。公開確認済みのGitHubデータを表示できる上限は最後の正常取得から30分です。

### ListenBrainz

1. MusicBrainzアカウントを作成してメールを確認し、そのアカウントでListenBrainzにログインします。[MusicBrainzの登録手順](https://musicbrainz.org/doc/How_to_Create_an_Account) · [ListenBrainz](https://listenbrainz.org/)
2. Spotifyを使う場合は、ListenBrainzの設定で「Connect services」を開き、Spotifyの再生履歴の取り込みを許可します。ブラウザーの再生を記録する場合は、Web Scrobblerをインストールし、拡張機能の `Accounts` でListenBrainzを接続します。[Connect services](https://listenbrainz.org/settings/music-services/details/) · [Web Scrobbler](https://webscrobbler.com/)
3. 曲を再生し、ListenBrainzのプロフィールに曲が表示されることを確認します。Spotifyからの取り込みには数分かかることがあります。[ListenBrainzの更新間隔](https://listenbrainz.readthedocs.io/en/latest/general/data-update-intervals.html#listens-and-listen-counts)
4. プロフィールのユーザー名を `.dev.vars` の `LISTENBRAINZ_USERNAME` に設定します。開発サーバーを起動済みの場合は `npm run astro -- dev stop` で停止し、`npm run dev -- --background` で起動します。CLIに表示されたローカルURLの `/api/dashboard?service=music` を開き、`music.items` とトップページの音楽カードを確認します。

Workerは公開履歴から直近3件を読み取ります。サイトの設定はユーザー名だけで、APIキーやトークンは不要です。照合済みのジャケット情報があるときはCover Art Archiveの画像を表示します。ListenBrainzへ記録した再生履歴はプロフィールで公開されます。[ListenBrainz API](https://listenbrainz.readthedocs.io/en/latest/users/api-usage.html#getting-listen-history) · [MetaBrainzのデータ取り扱い](https://metabrainz.org/gdpr)

### Nintendo Switch

本番では Service Binding（NINTENDO）経由で nintendo-github-presence を呼び、開発時は同じ Worker の公開 URL から最近遊んだゲームを最大3件取得し、累計プレイ時間とカバー画像を表示します。カバー画像は取得元Workerから読み込みます。取得元で画像が未登録の場合は、画像枠にプレースホルダーを表示します。ポートフォリオ側の追加の認証情報は不要です。[最近遊んだゲームAPIの仕様](https://github.com/Megane14916/nintendo-github-profile/blob/main/docs/recent-games-api.md)

### キャッシュ

| KVキー | 新鮮とみなす時間 | 古い結果の表示上限 |
| --- | --- | --- |
| `github:recent-commits` | 10分 | 30分 |
| `listenbrainz:recent-tracks` | 5分 | 60分 |
| `nintendo:recent-games` | 2分 | 60分 |

新しい結果はKVから返します。古い結果は先に返し、Workerの `waitUntil()` で更新します。結果がない場合、通常の `/api/dashboard` は各サービスの取得を並行で待ちます。トップページは `?view=cache` を先に呼び、キャッシュがないサービスだけ `?service=github`、`?service=music`、`?service=nintendo` で取得します。このため、取得済みのカードを先に表示できます。通信エラー時は最後の結果を鮮度の上限内で利用します。GitHubの公開確認に失敗したリポジトリや、現在のListenBrainzユーザー名と一致しない履歴は表示から除外します。

ブラウザーのメモリは60秒再利用します。古い結果は表示したまま取得し直し、必要に応じて8秒後に1回だけ確認します。一時的な取得失敗では表示上限内のメモリを使い、公開確認や認可の変更によってWorkerが破棄を通知した結果は取り除きます。サーバーはHTTPレスポンスに `Cache-Control: no-store` を指定し、鮮度をKVとメモリで管理します。

### 本番用KVとデプロイ

`my-portfolio-v2` は本番の `my-portfolio-v2-activity`（ACTIVITY_KV）と `portfolio-blog`（BLOG_DB）を使います。開発時はローカルの KV・D1 を使い、別環境へのデプロイでは必ず両 ID を差し替えてください。公開する活動は GitHub の公開コミット、ListenBrainz の yoanz、Nintendo の公開プレイ履歴です。GitHub は匿名取得できるため Secret は必須ではありません。必要な場合だけ `npm exec -- wrangler secret put GITHUB_TOKEN` で公開読み取り専用トークンを登録します。.dev.vars はアップロードしません。

1. `npm exec -- wrangler whoami` でアカウントを確認。更新時は `npm exec -- wrangler deployments list --name my-portfolio-v2` で正常版の Version ID を控えます。
2. `npm exec -- wrangler d1 migrations list BLOG_DB --remote` で未適用分を確認。既存データがあれば `npm exec -- wrangler d1 export BLOG_DB --remote --output ../portfolio-before.sql` でリポジトリ外の新規ファイルに退避し、内容を確認します。旧版との互換性を確認してから `npm exec -- wrangler d1 migrations apply BLOG_DB --remote` を実行します。
3. PowerShell で次を実行します。初回や依存変更時は先に `npm ci` を実行してください。

```powershell
$env:SITE_URL = 'https://yoanz.dev'
npm test && npm run check && npm run build && npm exec -- wrangler deploy
```

4. https://yoanz.dev でトップ・記事・作品を開き、canonical と OGP のホストが yoanz.dev であることを確認します。記事と作品の `/api/blog/<slug>/likes` と `/api/works/<slug>/likes` の GET、`/api/dashboard` の各サービスと `?view=cache` の再取得を確認します。外部障害の再現は npm test のモックで行います。

**復旧**　正常版があれば `npm exec -- wrangler rollback <Version-ID> --name my-portfolio-v2` で戻し、同じ URL を再確認します。KV と D1 のデータは戻らないため、破壊的な変更は別途復旧計画が必要です。初回公開で戻せる版がない場合は Workers の設定で workers.dev を無効化し、修正後に再公開します。


### 独自ドメインと転送

本番は https://yoanz.dev です。ビルド時は SITE_URL=https://yoanz.dev を指定します。Wrangler の routes で Worker の Custom Domain を管理します。旧 URL https://my-portfolio-v2.yoanz.workers.dev は動作確認と障害時の退避用に維持し、canonical は本番に統一します。

Cloudflare のゾーン側では www を yoanz.dev に向けるプロキシ済み CNAME と、Single Redirect「Redirect www and HTTP to HTTPS apex」を管理します。www または apex の HTTP を対象に HTTPS の apex へ 308 で転送し、パスとクエリを保持します。再デプロイ後は http://www.yoanz.dev/works/book-bear/?ref=test から同じパス・クエリの本番ページへ到達できることを確認します。

転送障害時は該当ルールを無効化して修正します。ドメイン接続を撤回するときは workers.dev の応答を確認し、www の専用 CNAME と転送ルールを解除してから、Wrangler の routes 設定と Worker の Custom Domain を解除します。メール用の MX・TXT は維持します。

## ブログ

`src/content/blog/` に `<記事ID>.md` や `<記事ID>.mdx` を置きます。記事専用のコンポーネントや画像がある場合は、`<記事ID>/index.mdx` と同じフォルダにまとめられます。公開後にフォルダへ移すときは、元のファイル名と同じ記事 ID をフォルダ名に使ってください。フロントマターと URL の仕様は [ブログ機能の設計書](docs/blog-design.md) を参照してください。

公開手順は上記の「本番用KVとデプロイ」を参照してください。SITE_URL は記事の canonical と OGP 画像の URL に使います。

OGP のフォントには [Noto Sans JP 2.004](https://github.com/notofonts/noto-cjk/tree/Sans2.004/Sans/SubsetOTF/JP) を使用しています。[SIL Open Font License](src/assets/blog/OFL.txt) のもとで配布されています。

## 記事の画像とリンク

ブログ・作品のフロントマターで、記事ファイルからの相対パスを指定できます。

```yaml
cover: "./cover.jpg"
ogImage: "./share.png"
```

どちらも省略できます。ブログ記事の共有画像は ogImage、cover、自動生成の順に選びます。その他のページには共通のヒーロー画像を使い、作品で ogImage を明示した場合だけ上書きします。公開時には SITE_URL に公開オリジンを指定してください。目次は本文の h2 と h3 から作ります。空行で囲んだ [toc] を単独の行に書くと、その位置に目次が入ります。省略すると本文の先頭に表示します。

本文に HTTPS の URL だけの段落を置くと、開発時とビルド時にリンクカードへ変換します。プレビュー取得はビルドごとに URL 単位で共有し、リダイレクトや取得失敗時には元の表示を維持します。カードの画像はリンク先から遅延読み込みします。
