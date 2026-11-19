#!/usr/bin/env bash
# Glyph Orbit テーマを Uraniwa Vault にコピーする。
#   使い方: scripts/deploy.sh
#   コピー先の Vault は環境変数 VAULT で変えられる（テスト用）。
# 2026-11-19 にプラグインをやめて CSS だけのテーマにしたため、プラグインはコピーしない。
set -euo pipefail

REPO="$(cd "$(dirname "$0")/.." && pwd)"
VAULT="${VAULT:-$HOME/Library/Mobile Documents/iCloud~md~obsidian/Documents/Uraniwa}"
THEME_NAME="Glyph Orbit"

if [[ ! -d "$VAULT/.obsidian" ]]; then
	echo "エラー: Vault が見つかりません: $VAULT/.obsidian" >&2
	exit 1
fi

for f in theme.css manifest.json; do
	if [[ ! -f "$REPO/theme/$f" ]]; then
		echo "エラー: theme/$f がありません" >&2
		exit 1
	fi
done

theme_dest="$VAULT/.obsidian/themes/$THEME_NAME"
mkdir -p "$theme_dest"
for f in theme.css manifest.json; do
	cp "$REPO/theme/$f" "$theme_dest/$f"
	echo "コピー: theme/$f -> .obsidian/themes/$THEME_NAME/$f"
done

echo "完了。Obsidian の設定 → 外観 でテーマ「${THEME_NAME}」を選んでください（選択済みなら自動で反映されます）。"
