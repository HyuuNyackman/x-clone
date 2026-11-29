#!/usr/bin/env bash
# ローカルの Supabase (Docker) にデモ用のデータを入れる。ローカルのコンテナ以外には入れない。
# 先に `supabase db reset` で空にしておくと、何度でも同じ状態から始められる。
set -euo pipefail

cd "$(dirname "$0")/../.."

# supabase/config.toml の project_id から、ローカルの DB のコンテナ名を決める。
project_id="$(sed -n 's/^project_id = "\(.*\)"$/\1/p' supabase/config.toml | head -n 1)"
container="supabase_db_${project_id}"

if ! docker ps --format '{{.Names}}' | grep -qx "$container"; then
  echo "ローカルの Supabase が動いていません (${container})。先に supabase start してください。" >&2
  exit 1
fi

docker exec -i "$container" psql -U postgres -v ON_ERROR_STOP=1 -q < supabase/demo/seed.sql
echo "デモ用のデータを入れました (demo@example.com / demo-password-123)"
