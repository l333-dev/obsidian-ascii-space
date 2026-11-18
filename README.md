# obsidian-ascii-space（仮称）

Obsidian用の自作テーマ＋プラグイン。本文の外側の背景で、宇宙（輪のある惑星）のASCIIアートが動く。

- 仕様: [docs/spec.md](docs/spec.md)
- 引き継ぎ: [.ai/handoff.md](.ai/handoff.md)

## 構成
- `plugin/` … 背景のcanvas描画とシーン差し替え（JS/TS）
- `theme/` … 配色・本文列の背景など（CSS）
- `docs/` … 仕様

開発はこのリポジトリで行い、ビルド成果物だけをUraniwa Vaultの `.obsidian/plugins/`・`.obsidian/themes/` にコピーする。

## Vault へのコピー
```sh
scripts/deploy.sh            # プラグインをビルドして Uraniwa Vault にコピー
scripts/deploy.sh --no-build # ビルドせずにコピー
```
プラグインは `.obsidian/plugins/glyph-orbit/`、テーマは `.obsidian/themes/Glyph Orbit/` に入る。テーマ（`theme/theme.css` と `theme/manifest.json`）が無い間はテーマを飛ばす。コピー先は環境変数 `VAULT` で変えられる。
