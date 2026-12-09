#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

if [[ ! -d .venv ]]; then
  python3 -m venv .venv
fi
# shellcheck disable=SC1091
source .venv/bin/activate
pip install -q -r requirements.txt

if [[ ! -f .env ]]; then
  cp .env.example .env
fi

echo "Jev Showcase → http://127.0.0.1:${PORT:-7872}"
echo "Offline tabs work with no key. Set OPENROUTER_API_KEY in .env to enable live mode."
exec python app.py
