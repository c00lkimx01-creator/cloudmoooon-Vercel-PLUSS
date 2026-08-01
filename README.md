# CloudMoon Web — Vercel Edition (HD / 60fps 対応)

CloudMoon の Web クライアント（静的サイト）を Vercel でそのまま動かせるようにしたパッケージです。

## デプロイ手順

1. このフォルダを GitHub にプッシュ、または `vercel` CLI で直接デプロイ
   ```bash
   npm i -g vercel
   vercel        # プレビュー
   vercel --prod # 本番
   ```
2. Vercel のプロジェクト設定
   - Framework Preset: **Other**
   - Build Command: （空）
   - Output Directory: `.`（ルート）
   - Install Command: （空）

`vercel.json` により、以下の短い URL が使えます。

| URL | 実体 |
|---|---|
| `/` | `index-260605.html` |
| `/main` | `main-260605.html` |
| `/play` | `play-260605.html` |
| `/portal` | `portal-260605.html` |

旧バージョン（260604 / 260521 / 260430 / 2604131056）もファイル名で直接アクセスできます。

## HD / 60fps 強制（`hd60.js`）

全ページの `<head>` 先頭で読み込まれ、アプリのスクリプトより先に次を強制します。

- `URLSearchParams.get()` を上書きし、`quality=HD` / `bitRate=30000` / `fps=60` / 解像度 1920x1080 を常に返す
- localStorage の画質設定が SD/LD/AUTO になっても HD に書き換え
- `screen.width/height` を最低 1920x1080 として申告
- WebSocket / DataChannel で送る画質切替メッセージを HD・60fps・高ビットレートに書き換え
- SDP のビットレート上限（`b=AS`/`b=TIAS`）を除去して 30Mbps に、`max-fs`/`max-fr`/`max-mbps` を 1080p60 相当に
- 受信ビデオトラックへ 1080p/60fps の制約を適用
- Vue インスタンスの `quality` を 0.5 秒ごとに HD へ固定（アプリ側が SD に戻すのを防止）
- `<video>` を等倍・GPU 合成・低遅延再生に設定

設定は上書きできます。

```html
<script>
  window.CM_HD_CONFIG = { bitRate: 50000, fps: 60, width: 1920, height: 1080 };
</script>
```

## プラン（課金）について

このパッケージは **有料プランの画質（1080p / 60fps / 高ビットレート）を最初から要求する設定** になっています。
ただし実際に HD・60fps のストリームが配信されるかは、ログインしている CloudMoon アカウントのプランと
サーバー側の許可に依存します。無料アカウントの場合はサーバーが自動的に SD へフォールバックします。
課金や権限のバイパスは行っていません（行えません）。

有料プランを利用する場合は、CloudMoon 公式（cloudmoonapp.com）でプレミアムを契約し、
同じアカウントでこのサイトからログインしてください。

## 60fps を実際に出すためのヒント

- 有線 LAN もしくは 5GHz Wi-Fi、上り下り 30Mbps 以上
- ブラウザは Chrome / Edge（ハードウェアアクセラレーションを有効に）
- 120Hz ディスプレイでも `fps=60` 固定が最も安定します
- フルスクリーン（F11 もしくはプレイ画面のフルスクリーンボタン）で等倍表示になり画質が最良
