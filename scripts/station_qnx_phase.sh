#!/usr/bin/env bash
# Run on the WarpStation. Pulls the checkpoint, then starts the QNX
# cross-compile and guest image build in two independent tmux sessions.
set -euo pipefail

cd "$HOME/work/fieldgate"
git pull --rebase --autostash
mkdir -p build/logs
chmod +x scripts/qnx_build.sh

tmux kill-session -t qnxbuild 2>/dev/null || true
tmux new -d -s qnxbuild "cd $HOME/work/fieldgate && ./scripts/qnx_build.sh 2>&1 | tee build/logs/qnxbuild.log"

mkdir -p "$HOME/qnx-target"
rm -f "$HOME/qnx-target/mkqnximage.log"
tmux kill-session -t qnxguest 2>/dev/null || true
tmux new -d -s qnxguest "cd $HOME/qnx-target && source $HOME/qnx800/qnxsdp-env.sh >/dev/null && mkqnximage --type=qemu --arch=x86_64 --ssh-ident=$HOME/.ssh/id_ed25519.pub --clean 2>&1 | tee $HOME/work/fieldgate/build/logs/mkqnximage.log"

echo "started qnxbuild and qnxguest"
tmux ls
