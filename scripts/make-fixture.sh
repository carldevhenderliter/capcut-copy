#!/bin/zsh
set -e
cd "${0:A:h}/.."
mkdir -p evidence
/opt/homebrew/bin/ffmpeg -hide_banner -loglevel error -y -f lavfi -i 'testsrc2=size=1280x720:rate=30:duration=8' -f lavfi -i 'sine=frequency=440:duration=8' -c:v libx264 -crf 23 -pix_fmt yuv420p -c:a aac -shortest evidence/editor-test.mp4
