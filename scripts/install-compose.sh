#!/usr/bin/env bash
# Puts the pinned Compose where the docker CLI looks for it, and prints the machine.
set -euo pipefail
# #region pin
COMPOSE_VERSION=v5.8.1
# #endregion
mkdir -p ~/.docker/cli-plugins
base="https://github.com/docker/compose/releases/download/$COMPOSE_VERSION/docker-compose-linux-x86_64"
curl -fsSL "$base" -o ~/.docker/cli-plugins/docker-compose
expected="$(curl -fsSL "$base.sha256" | cut -d' ' -f1)"
echo "$expected  $HOME/.docker/cli-plugins/docker-compose" | sha256sum -c -
chmod +x ~/.docker/cli-plugins/docker-compose
docker compose version
docker version --format 'engine {{.Server.Version}}, {{.Server.KernelVersion}}'
docker info --format 'storage {{.Driver}}'
echo "image ${ImageOS:-} ${ImageVersion:-}"; lscpu | grep 'Model name'; nproc
