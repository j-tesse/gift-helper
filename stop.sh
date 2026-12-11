#!/usr/bin/env bash
set -euo pipefail
docker rm -f gift-helper >/dev/null 2>&1 && echo "gift-helper stopped" || echo "gift-helper not running"
