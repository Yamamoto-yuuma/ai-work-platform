# ふたり — Firebase版

claude.ai にログインしなくても使えるように、同じアプリ（`../index.html`）を Firebase で動かす版です。
アプリ本体は1つのままで、`shim.js` が claude.ai の仕組み（保存・ログイン・音声入力・AI）を Firebase に置き換えます。

| 役割 | claude.ai版 | Firebase版 |
|---|---|---|
| データ | アーティファクトのDB | Firestore（東京リージョン） |
| ログイン | claude.ai | Googleログイン |
| 二人で使う | 共有で招待 | 設定 →「招待リンクを作る」 |
| AI | claude.ai | Gemini（Firebase AI Logic、サーバー不要）。Claude（Cloud Functions経由）にも切り替え可 |
| 音声入力 | claude.ai | ブラウザの音声認識 |
| Googleカレンダー | コネクタ | まだ（あとで対応） |

## 入れる人
- 最初にログインした人が持ち主になります。
- ほかの人は、メンバーが作った招待リンクからだけ入れます。リンクは「無効にする」で止められます。
- 自分だけのメモ・支出・貯金（`data/users/<自分>`）は、パートナーも読めません（`firestore.rules`）。

## 公開のしかた
1. `config.example.json` を `config.json` にコピーし、Firebase の `firebaseConfig` を入れる（公開してよい値です）。
2. GitHub の Secrets に `FIREBASE_SERVICE_ACCOUNT`（デプロイ用サービスアカウントのJSON）を入れる。
3. このブランチに push すると `.github/workflows/futari-deploy.yml` が `https://<projectId>.web.app` に公開します。

## AI
`config.json` の `"ai"` で選びます。

- `"gemini"`（標準）：GitHub シークレット `GEMINI_API_KEY`（Google AI Studio で作った鍵）があれば、アプリから Gemini API を直接呼びます。
  鍵がなければ Firebase AI Logic 経由になりますが、このプロジェクトでは App Check 必須のため動きません。モデルは `geminiModel`（見つからなければ自動で次の候補）。
  鍵はアプリに埋め込まれるので、Sparkプラン（支払いなし）のまま使うこと。
  無料枠では、送った内容がGoogleのサービス改善に使われることがあります。気になるときは有料枠にします。
- `"claude"`：Cloud Functions の `/api/ai` から Claude を呼びます。Blazeプランと Secret Manager の `ANTHROPIC_API_KEY` が必要。1人1日150回まで。
- `false`：AIなし。チャット登録・レシート読み取り・月の振り返りが使えなくなるだけで、ほかは全部使えます。

## 手元で試す
```
npm ci && node build.mjs   # public/ と firebase.json ができる
```
