# obsidian-ascii-space（仮称）

Obsidian用の自作テーマ＋プラグイン。本文の外側の背景で、宇宙（輪のある惑星）のASCIIアートが動く。

- 仕様: [docs/spec.md](docs/spec.md)
- 引き継ぎ: [.ai/handoff.md](.ai/handoff.md)

## 構成
- `plugin/` … 背景のcanvas描画とシーン差し替え（JS/TS）
- `theme/` … 配色・本文列の背景など（CSS）
- `docs/` … 仕様

開発はこのリポジトリで行い、ビルド成果物だけをUraniwa Vaultの `.obsidian/plugins/`・`.obsidian/themes/` にコピーする。
