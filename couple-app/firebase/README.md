# ふたり — Firebase版

claude.ai にログインしなくても使えるように、同じアプリ（`../index.html`）を Firebase で動かす版です。
アプリ本体は1つのままで、`shim.js` が claude.ai の仕組み（保存・ログイン・音声入力・AI）を Firebase に置き換えます。

| 役割 | claude.ai版 | Firebase版 |
|---|---|---|
| データ | アーティファクトのDB | Firestore（東京リージョン） |
| ログイン | claude.ai | Googleログイン |
| 二人で使う | 共有で招待 | 設定 →「招待リンクを作る」 |
| AI | claude.ai | Cloud Functions `/api/ai` → Claude API（任意） |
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

AI を使うとき：Blaze プランにして、Secret Manager に `ANTHROPIC_API_KEY` を作り、GitHub の Variables に `ENABLE_AI=true` を入れます。
モデルは `claude-opus-5-5`（effort low、拒否時は自動で別モデルに切り替え）。1人1日150回まで。
安くしたいときは Functions のパラメータ `AI_MODEL` を `claude-haiku-5-5` にします。

## 手元で試す
```
npm ci && node build.mjs   # public/ と firebase.json ができる
```
