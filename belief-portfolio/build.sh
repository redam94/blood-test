#!/bin/sh
# Build the site into dist/. Needs Blood, plus a clang and linker that can target wasm32.
set -eu
cd "$(dirname "$0")"

blood=$(command -v blood || echo "$HOME/.blood/bin/blood")
sdk=${WASI_SDK:-$HOME/.local/wasi-sdk}
export BLOOD_CC="${BLOOD_CC:-$sdk/bin/clang}"
export BLOOD_WASM_LD="${BLOOD_WASM_LD:-$sdk/bin/wasm-ld}"

mkdir -p dist/lab
# Clang 23.1.6 can miscompile vectorized loops at -O2 and above, so stay at -O1.
cp -R site/. dist/
"$blood" build labweb.root --opt 1 --target wasm32-unknown-unknown --emit cdylib -o dist/lab/lab.wasm
