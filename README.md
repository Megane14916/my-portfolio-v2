# Portfolio site

Astro と TypeScript、Tailwind CSS を使用したポートフォリオサイトです。

## Commands

Node.js 22.23.4 以上を使用してください。

```sh
npm install       # 依存関係をインストール
npm exec -- wrangler d1 migrations apply BLOG_DB --local
npm run dev -- --background
npm run check     # Astro / TypeScript のチェック
npm run build     # 本番ビルド
npm run preview   # 本番ビルドをプレビュー
```

開発サーバーの状態確認と停止には `npm run astro -- dev status` と `npm run astro -- dev stop` を使います。

## ブログ

`src/content/blog/` に `<記事ID>.md` や `<記事ID>.mdx` を置きます。記事専用のコンポーネントや画像がある場合は、`<記事ID>/index.mdx` と同じフォルダにまとめられます。公開後にフォルダへ移すときは、元のファイル名と同じ記事 ID をフォルダ名に使ってください。フロントマターと URL の仕様は [ブログ機能の設計書](docs/blog-design.md) を参照してください。

Cloudflare Workers に公開するときは、`wrangler.jsonc` の `BLOG_DB` に対象の D1 データベース名と ID を設定し、`npm exec -- wrangler d1 migrations apply BLOG_DB --remote` で対象 DB にマイグレーションを適用します。本番ビルド時は環境変数 `SITE_URL` に公開オリジンを設定してください。記事の canonical と OGP 画像の URL に使います。ビルド後に `npm exec -- wrangler deploy` で公開します。

OGP のフォントには [Noto Sans JP 2.004](https://github.com/notofonts/noto-cjk/tree/Sans2.004/Sans/SubsetOTF/JP) を使用しています。[SIL Open Font License](src/assets/blog/OFL.txt) のもとで配布されています。
