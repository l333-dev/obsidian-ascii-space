# obsidian-ascii-space（仮称）

Obsidian用の自作テーマ（CSS だけ）。本文の外側の背景に、宇宙（輪のある惑星と星）の静止した ASCII アートを置く。

- 仕様: [docs/spec.md](docs/spec.md)
- 引き継ぎ: [.ai/handoff.md](.ai/handoff.md)

## 構成
- `theme/` … 配色・本文列の背景・背景の ASCII アート（CSS）
- `plugin/` … 2026-11-19 までの動く版（canvas 描画のプラグイン）。今は使わない
- `docs/` … 仕様

開発はこのリポジトリで行い、テーマのファイルだけを Uraniwa Vault の `.obsidian/themes/` にコピーする。

## Vault へのコピー
```sh
scripts/deploy.sh
```
`theme/theme.css` と `theme/manifest.json` が `.obsidian/themes/Glyph Orbit/` に入る。どちらかが無ければエラーで止まる。コピー先は環境変数 `VAULT` で変えられる。
