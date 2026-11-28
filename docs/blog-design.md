# ブログ機能 設計書

関連 Issue [#5 ブログ機能の設計・実装](https://github.com/Megane14916/my-portfolio-v2/issues/5)

## 1. 構成

既存の Astro 7、TypeScript、Tailwind CSS、共通レイアウトを使う。`main` にある `works`、`experiences` と同じ方式で、`src/content.config.ts` に `blog` コレクションを追加する。`Layout.astro` が読み込む共通の `Header.astro` に `/blog` へのリンクを追加する。

記事一覧・記事詳細・OGP 画像はビルド時に生成する。絞り込みと並べ替えはブラウザー内で処理し、いいね API は Cloudflare Workers 上で実行する。D1 にはいいねを保存し、記事本文と公開設定は Git で管理する。この構成は Astro の静的出力とオンデマンドエンドポイントで組み合わせられる。 [Astro のエンドポイント](https://docs.astro.build/en/guides/endpoints/)・[Cloudflare の Astro ガイド](https://developers.cloudflare.com/workers/framework-guides/web-apps/astro/)

## 2. 記事の管理と執筆

`src/content/blog/` 直下の `<記事ID>.md`・`<記事ID>.mdx` と、記事フォルダ内の `<記事ID>/index.md`・`<記事ID>/index.mdx` を `glob()` で読み込む。`getCollection('blog')` で記事を取得し、詳細ページでは `render(entry)` で本文を描画する。記事 ID は小文字の英数字とハイフンで付け、形式や拡張子の違いによる重複は読み込み時に検出する。公開後にファイルを移すときも記事 ID を維持し、D1 の `post_id` に同じ ID を使う。 [Astro Content Collections](https://docs.astro.build/en/guides/content-collections/)

| フィールド | 形式 | 用途 |
| --- | --- | --- |
| `title` | 必須の文字列 | 一覧・詳細・OGP 画像のタイトル |
| `description` | 必須の文字列 | 一覧の要約、検索・共有時の説明文 |
| `createdAt` | タイムゾーン付き ISO 8601 日時 | 執筆日時。時刻に変換してソートし、画面では日本時間で表示する |
| `tags` | 文字列の配列。省略時は空 | 一覧の絞り込みと記事内の表示。前後の空白を除き、Unicode 正規化後の重複を除く |
| `urlSlug` | 任意の文字列 | 同名記事の区別や公開済み URL の維持に使う |
| `draft` | 真偽値。省略時は `false` | `true` の記事を一覧・詳細・OGP・いいね API の公開対象から除く |

標準的な記事は Markdown で書く。独自のレイアウトや動作が必要な記事はフォルダを作り、`index.mdx` から同じフォルダ内の `.astro` コンポーネントを読み込む。コンポーネント内に HTML、スコープ付きの `<style>`、ブラウザーで動く `<script>` をまとめられる。次の例では `astro-interactive-article/` 内の `CounterDemo.astro` にボタンの見た目と動作を実装する。 [Astro MDX](https://docs.astro.build/en/guides/integrations-guide/mdx/)・[Astro の CSS](https://docs.astro.build/en/guides/styling/)・[Astro のクライアントスクリプト](https://docs.astro.build/en/guides/client-side-scripts/)

```mdx
---
title: "Astro で作るインタラクティブな記事"
description: "記事の中で動くカウンターを作ります。"
createdAt: "2026-11-28T18:30:00+09:00"
tags: [Astro, JavaScript]
---

import CounterDemo from './CounterDemo.astro';

ボタンを押すとカウントが増えます。

<CounterDemo />
```

## 3. ルーティングと画面

| URL | 内容 |
| --- | --- |
| `/blog` | 記事一覧。タイトル、要約、執筆日時、タグを表示する |
| `/blog/[slug]` | 記事詳細。執筆日時、タグ、本文、記事下部のいいねを表示する |
| `/blog/og/[slug]/[version].png` | 記事タイトルから生成した OGP 画像 |
| `/api/blog/[slug]/likes` | いいねの件数と状態を取得・更新する API |

### タイトル由来の URL

`urlSlug` が省略された場合は、タイトルを Unicode NFKC で正規化し、英字を小文字にする。文字と数字の間の空白・記号をハイフンにまとめ、先頭と末尾のハイフンを除く。日本語は保持する。トップレベルの予約語 `og`、空文字、数字だけの値、公開記事間の重複はビルドエラーにし、該当するファイル名を表示する。該当記事には `urlSlug` で短い語句や補足語を指定する。

例として「Astro で作るインタラクティブな記事」は `/blog/astro-で作るインタラクティブな記事` になる。静的ルートの `getStaticPaths()` には正規化済みのスラッグを渡す。リンク・canonical・API の URL を組み立てる共通関数では、パスの各セグメントを一度だけエンコードする。詳細・OGP・API は同じ公開記事の対応表を参照する。 [Astro のルーティング](https://docs.astro.build/en/guides/routing/)

公開後にタイトルを変えるときは、元のスラッグを `urlSlug` に記録して URL を維持する。新しい URL へ移行するときは旧 URL から 301 リダイレクトを設定する。いいねは固定の記事 ID に紐づくため、新しい URL でも引き継がれる。

### 絞り込みと並べ替え

- 初期表示は全記事を執筆日時の新しい順に並べる。同時刻の記事は記事 ID の昇順で並べる。読者は「新しい順」「古い順」を切り替えられる。
- タグは一度に一つ選ぶ。詳細ページのタグから `/blog?tag=Astro` のように選択済みの一覧へ移動できる。古い順は `sort=oldest` で表す。
- 初期表示・フィルター操作・ブラウザーの戻る／進むで URL と表示を同期する。不明なタグや並べ替え値は既定値を使う。該当記事がなければ空の状態と絞り込み解除を表示する。
- 一覧は HTML として配信する。JavaScript の初期化後に絞り込みと並べ替えの操作を有効にし、結果件数を `aria-live="polite"` で伝える。

## 4. いいね

記事の末尾にボタンと現在の件数を表示する。押した状態は `aria-pressed` で表す。初回取得と更新の間はボタンを無効にする。更新後は API が返した件数と状態を表示する。通信エラー時は直前に確認できた値を保ち、再試行を案内する。

### API と Cookie

| メソッド | 処理 |
| --- | --- |
| `GET` | 件数と押下状態を返す。有効な Cookie がなければ匿名 ID を生成して Cookie を設定する |
| `HEAD` | 本文なしでステータスとヘッダーを返す。D1 の読み取りだけを行い、Cookie の発行は `GET` が行う |
| `PUT` | 現在の匿名 ID のいいねを登録する。登録済みならその状態を返す |
| `DELETE` | 現在の匿名 ID のいいねを取り消す。未登録ならその状態を返す |

成功時は `200` と `{ "count": 12, "liked": true }` を返す。全応答を `Cache-Control: private, no-store` とする。未知・下書きのスラッグは `404`、別オリジンからの更新は `403`、更新に Cookie がない場合は `409`、D1 の一時障害は `503` とする。上記以外のメソッドには許可メソッドを示す `Allow` ヘッダー付きで `405` を返す。更新時は `Origin` とリクエスト先のオリジンを照合し、検証済みの Cookie がある場合に D1 を更新する。Cookie が届かない場合は、Cookie を有効にしてから再試行できるように案内する。

Cookie は `blog_visitor` とし、`crypto.randomUUID()` で作った匿名 ID を 1 年間保持する。`HttpOnly`、`SameSite=Lax`、`Path=/api/blog/` を指定し、HTTPS では `Secure` を指定する。D1 には匿名 ID の SHA-256 ハッシュを保存する。重複防止の単位は Cookie で、別のブラウザー、Cookie の削除・期限切れ後は別の匿名 ID になる。過去のいいねは集計に残る。

### D1 のデータモデル

```sql
CREATE TABLE blog_likes (
  post_id TEXT NOT NULL,
  visitor_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (post_id, visitor_hash)
);
```

`BLOG_DB` の D1 バインディングを Worker の API 内で参照する。公開記事のスラッグを固定の記事 ID に解決する。本番では Worker のインスタンス内でスラッグと記事 ID の対応表を再利用し、開発時は編集中の記事を参照する。SQL はプレースホルダーで値を渡し、登録は `INSERT ... ON CONFLICT(post_id, visitor_hash) DO NOTHING`、取り消しは同じキーを指定した `DELETE` を使う。更新と、記事の `COUNT(*)`・対象匿名 ID の `EXISTS` の読み取りを D1 の `batch()` にまとめる。同じリクエストが再送された場合もいいねの状態は同じになり、同時に登録しても複合主キーで重複を防げる。 [D1 のプリペアドステートメント](https://developers.cloudflare.com/d1/worker-api/prepared-statements/)・[D1 のバッチ処理](https://developers.cloudflare.com/d1/worker-api/d1-database/#batch)

## 5. OGP 画像

公開記事ごとに 1200 × 630 px の PNG を生成する。Satori で記事タイトルとサイト名を SVG に描画し、`@resvg/resvg-js` で PNG に変換する。OGP エンドポイントは静的生成とし、Cloudflare アダプターの `prerenderEnvironment: 'node'` を使ってフォントファイルの読み込みと PNG 変換を行う。日本語対応のライセンスを確認した静的フォントをビルドに同梱し、フォント取得のための外部通信を省く。長いタイトルは折り返し、画像の範囲を超える場合は末尾を省略する。 [Satori](https://github.com/vercel/satori)・[resvg-js](https://github.com/thx/resvg-js)・[Cloudflare アダプターの事前レンダリング](https://docs.astro.build/en/guides/integrations-guide/cloudflare/#prerenderenvironment)

`[version]` にはタイトルと画像テンプレートの版から計算した短いハッシュを使う。フォントやレイアウトを変更したときもテンプレートの版を更新する。既存の `Layout.astro` に記事用のメタデータを渡し、canonical、`og:type=article`、`og:title`、`og:description`、`og:url`、画像の URL・寸法・代替テキスト、`twitter:card=summary_large_image` を出力する。URL は Astro の `site` に設定した本番オリジンから組み立てる。実装時に本番ドメインを確認する。 [Open Graph Protocol](https://ogp.me/)

## 6. 実装順と検証

1. `src/content.config.ts` と `src/content/blog/` にコレクションと記事を追加する。スキーマ、下書きの除外、日本語スラッグ、衝突時のエラーを確認する。
2. `src/pages/blog/index.astro` と `src/pages/blog/[slug].astro` に一覧・詳細を追加する。記事内のデモ、タグ付き URL、日時順、戻る／進む、JavaScript 無効時の本文表示を確認する。
3. Astro 7 と互換性のある Cloudflare アダプターを追加する。`src/pages/blog/og/[slug]/[version].png.ts` とレイアウトのメタデータを実装する。本番ビルドで日本語・長いタイトルの画像を開き、HTML の絶対 URL と配信された PNG が対応することを確認する。
4. 静的出力を維持したまま `src/pages/api/blog/[slug]/likes.ts` で `prerender = false` を指定する。`migrations/` に初期 SQL を置き、ローカル D1 で別ブラウザー、再読み込み、二重送信、取り消し、Cookie 拒否、未知・下書きの記事、D1 障害を確認する。
5. `npm run check` と `npm run build` を実行する。開発サーバーが必要な検証では `npm run astro -- dev --background` を使う。公開前に既存の配信先と本番ドメインを確認し、検証用と本番用の D1 を分けて対象ごとにマイグレーションを適用する。 [D1 マイグレーション](https://developers.cloudflare.com/d1/reference/migrations/)
