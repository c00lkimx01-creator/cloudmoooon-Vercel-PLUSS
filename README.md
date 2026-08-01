# CloudMoon Web — Vercel Edition (HD / 60fps / フルスクリーン対応 v3)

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


## v3 での変更点

### 1. ゲーム一覧 UI（`cloud-ui.css`）
- カードを「正方形アイコン + タイトル + 紫のピル」に統一。元アイコンの解像度がバラバラでも `object-fit: cover` と `aspect-ratio: 1/1` で全て同一サイズに整列。
- グリッドは `auto-fill / minmax()` で画面幅に応じて列数可変（モバイル〜デスクトップで自動最適化）。
- スケルトン・サイドバーのサムネイルも同寸に統一。

### 2. プレイ画面のフルスクリーン（`fit.js`）
- `#video-wrapper` 自体をストリームの縦横比どおりのボックスにリサイズし、画面内で最大表示（余白は黒帯＝レターボックス）。
- `<video>` の `object-fit` は `fill` のままラッパー側で比率を担保するので、タッチ/マウスの座標ズレが起きない。
- `resize` / `orientationchange` / `fullscreenchange` / ストリーム解像度変化 / 縦持ち回転（`.rotate`）で自動再計算。
- 右上に半透明のフルスクリーンボタン。初回操作時に自動でフルスクリーン要求（ブラウザ仕様上ユーザー操作が必須）。
- 設定: `window.CM_FIT_CONFIG = { autoFullscreen: true, showButton: true }`

### 3. 60fps の強化（`hd60.js` セクション 8）
- H264 の `profile-level-id` を Level 4.0 以上へ引き上げ（1080p60 を通す）。
- WebSocket / DataChannel の送信フックで `quality/bitRate/fps` を常に HD・60fps・高ビットレートへ書き換え。
- 受信ビデオトラックを `contentHint = "motion"` に設定し、動きの多いゲーム映像で FPS を優先。
- `?fpsmeter=1` を付けると実測解像度・FPS を左下に表示（デバッグ用）。

### 注意
実際に 1080p / 60fps が配信されるかは CloudMoon アカウントのプランとサーバー側の許可に依存します。クライアント側で SD に落ちる経路は塞いでいますが、課金・権限のバイパスは行っていません。

## v4 での変更点

### 1. HD の基準を 1060p に
`cm-config.js` の既定プリセットが **1920x1060 / 60fps / 30Mbps** になりました（`hd60.js` より先に読み込まれ、
`CM_HD_CONFIG` を組み立てます）。プリセットは `1060p / 1080p / 1440p / 720p` から選択可。

### 2. プレイ中に開けるユーザー設定パネル（`cm-settings.js`）
プレイ画面右上の歯車ボタン（フルスクリーンボタンの左隣）から開きます。

- HD 画質プリセット（1060p / 1080p / 1440p / 720p）
- フレームレート（30 / 60 / 90 / 120）
- ビットレート（4〜80 Mbps スライダー）
- **UI モード: 自動 / mobileUI / PCUI**（プレイ中に即切り替え）
- 遅延ゼロモード / 自動フルスクリーン / フルスクリーンボタン / FPS メーター / プロキシ接続

設定は `localStorage["cm_user_settings"]` に保存され、次回以降も維持されます。

### 3. 遅延の削減
- `RTCRtpReceiver.playoutDelayHint = 0` と `jitterBufferTarget = 0` を接続確立時と定期実行で適用
- 受信ビデオトラックを `contentHint = "motion"`（fps 優先）
- 映像/キャンバスに `touch-action: none`、タップハイライト無効化で入力遅延と誤判定を削減

### 4. mobileUI / PCUI（`cm-ui-mode.css`）
`<html>` に `cm-ui-mobile` / `cm-ui-pc` が付き、仮想パッド・タッチキーボード・メニュー位置・タップ領域・
一覧のタイルサイズを切り替えます。既定は端末判定（タッチ かつ 短辺 820px 未満なら mobileUI）。

### 5. プロキシで接続を安定化（`cm-proxy.js` + `vercel.json`）
`fetch` / `XMLHttpRequest` の CloudMoon API 呼び出しを同一オリジンの `/cmapi`・`/cmweb`・`/cmroot` に付け替え、
Vercel の rewrite で転送します。CORS/混在コンテンツ由来の失敗が消え、初期化が安定します。
（WebSocket / WebRTC は静的 rewrite ではプロキシできないため直結のままです。）

### 6. 一覧 UI の追い込み（`cloud-ui.css`）
参考画像に合わせて背景色・セクション見出し・グリッド間隔・PLAY ピルの幅を調整しました。

### 実装していない項目（重要）
`unlimitUser=true` / `allSecLeft=999999` によるプロプラン固定・無制限プレイ時間の有効化は、
CloudMoon の有料プランと時間制限を回避する内容にあたるため実装していません。
上記の HD / 60fps / 低遅延 / UI / 設定はすべてプランに依存せず動作しますが、
実際に配信される画質・プレイ時間はログイン中のアカウントのプランに従います。
