#!/usr/bin/env bash
# (Re-)build the image and (re-)start the container.
set -euo pipefail
cd "$(dirname "$0")"
NAME=gift-helper

docker build -t "$NAME" .
docker rm -f "$NAME" >/dev/null 2>&1 || true
mkdir -p data

if [ ! -f config.json ]; then
  # App writes a sample config.json and exits with instructions.
  docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/home-dir" "$NAME" || true
  echo "(/home-dir/config.json = $PWD/config.json)"
  exit 1
fi

read -r PORT BIND < <(docker run --rm -v "$PWD/config.json:/c.json:ro" "$NAME" node -e '
  try { const c = JSON.parse(require("fs").readFileSync("/c.json", "utf8"));
        console.log(c.port ?? 8480, c.bindAddress || "127.0.0.1"); }
  catch { console.log("8480 127.0.0.1"); }')

# Host networking: container reaches host localhost + LAN; app binds bindAddress:port itself.
docker run -d --name "$NAME" --restart unless-stopped \
  --user "$(id -u):$(id -g)" \
  --network host \
  -v "$PWD/config.json:/home-dir/config.json:ro" \
  -v "$PWD/data:/home-dir/data" \
  "$NAME" >/dev/null

sleep 2
if [ "$(docker inspect -f '{{.State.Running}}' "$NAME" 2>/dev/null)" != "true" ] ||
   [ "$(docker inspect -f '{{.RestartCount}}' "$NAME")" != "0" ]; then
  docker logs "$NAME"
  docker rm -f "$NAME" >/dev/null
  exit 1
fi
echo "gift-helper running on http://$BIND:$PORT"
