# 体重レコーダー (Weight Recorder)

カメラで体重計の表示を読み取り、日時とともに記録してグラフ表示する Web アプリ。

## 機能

- 📷 **カメラ読み取り**: スマホのカメラで体重計の数字を撮影し、OCR（Tesseract.js）で自動読み取り。読み取り結果は保存前に手動で修正可能
- ✍️ **手入力**: カメラを使わず直接入力も可能
- 📈 **グラフ表示**: 体重の推移を折れ線グラフで表示（Chart.js）
- 🗒️ **履歴**: 記録の一覧表示・削除
- 💾 **保存先**: 端末のブラウザ（localStorage）のみ。サーバには送信されない

## 技術スタック

- Vite + React + TypeScript
- Tesseract.js（OCR） / Chart.js（グラフ）
- Vitest（テスト）
- GitHub Pages（GitHub Actions で自動デプロイ）

## 開発

```bash
npm install
npm run dev      # 開発サーバ
npm test         # テスト
npm run build    # 本番ビルド
```

## デプロイ

`main` ブランチへの push で GitHub Actions が自動的に GitHub Pages へデプロイする。

## 今後の構想

- Supabase 等によるSaaS化（アカウント、家族設定、情報共有）
