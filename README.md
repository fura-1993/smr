# smr

請求書・見積書・領収書をA4 PDF/印刷向けに作成できる軽量な静的Webアプリです。

## ローカル起動

```bash
npm start
```

ブラウザで `http://localhost:3000` を開きます。

## Railway

Railwayでは `npm start` により `server.js` が起動します。サーバーはRailwayが提供する `PORT` 環境変数を読み、`0.0.0.0` で待ち受けます。
