#!/usr/bin/env bash
# Glyph Orbit をビルドして Uraniwa Vault にコピーする。
#   使い方: scripts/deploy.sh            （ビルドしてコピー）
#           scripts/deploy.sh --no-build （ビルドせずコピー）
#   コピー先の Vault は環境変数 VAULT で変えられる（テスト用）。
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
VAULT="${VAULT:-$HOME/Library/Mobile Documents/iCloud~md~obsidian/Documents/Uraniwa}"
PLUGIN_ID="glyph-orbit"
THEME_NAME="Glyph Orbit"

if [[ ! -d "$VAULT/.obsidian" ]]; then
	echo "エラー: Vault が見つかりません: $VAULT/.obsidian" >&2
	exit 1
fi

if [[ "${1:-}" != "--no-build" ]]; then
	echo "== プラグインをビルド"
	(cd "$REPO/plugin" && { [[ -d node_modules ]] || npm ci; } && npm run build)
fi

# プラグイン: main.js / manifest.json / styles.css（すべて必須）
plugin_dest="$VAULT/.obsidian/plugins/$PLUGIN_ID"
for f in main.js manifest.json styles.css; do
	if [[ ! -f "$REPO/plugin/$f" ]]; then
		echo "エラー: plugin/$f がありません" >&2
		exit 1
	fi
done
mkdir -p "$plugin_dest"
for f in main.js manifest.json styles.css; do
	cp "$REPO/plugin/$f" "$plugin_dest/$f"
	echo "コピー: plugin/$f -> .obsidian/plugins/$PLUGIN_ID/$f"
done

# テーマ: theme.css / manifest.json（T5 で作るまでは無いので、無ければ飛ばす）
theme_dest="$VAULT/.obsidian/themes/$THEME_NAME"
if [[ -f "$REPO/theme/theme.css" && -f "$REPO/theme/manifest.json" ]]; then
	mkdir -p "$theme_dest"
	for f in theme.css manifest.json; do
		cp "$REPO/theme/$f" "$theme_dest/$f"
		echo "コピー: theme/$f -> .obsidian/themes/$THEME_NAME/$f"
	done
else
	echo "注意: theme/theme.css または theme/manifest.json が無いため、テーマはコピーしていません"
fi

echo "完了。Obsidian でプラグインを再読み込み（無効→有効）してください。"
