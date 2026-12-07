#!/usr/bin/env bash
# Puts `hive` on PATH and the hive skill into ~/.claude/skills. The prompts stay in this repo; hive finds them next to bin/.
set -euo pipefail
here="$(cd "$(dirname "$0")" && pwd)"
mkdir -p "$HOME/.local/bin"
ln -sfn "$here/bin/hive" "$HOME/.local/bin/hive"
chmod +x "$here/bin/hive"
# The hive skill: every Claude Code session on this machine gets /hive.
mkdir -p "$HOME/.claude/skills"
ln -sfn "$here/skill" "$HOME/.claude/skills/hive"
python3 -c 'import tomllib' 2>/dev/null || python3 -c 'import tomli' 2>/dev/null \
  || echo "note: Python < 3.11 needs 'pip install tomli'"
for t in hc gh claude git; do command -v "$t" >/dev/null || echo "note: $t is not on PATH"; done
command -v quota-axi >/dev/null || echo "note: quota-axi missing; the usage guard is skipped"
echo "hive -> $HOME/.local/bin/hive"
echo "skill -> $HOME/.claude/skills/hive"
case ":$PATH:" in *":$HOME/.local/bin:"*) ;; *) echo "note: add $HOME/.local/bin to PATH";; esac
