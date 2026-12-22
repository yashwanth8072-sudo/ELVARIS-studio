#!/bin/bash
# Installs ELVARIS studio on a Mac or on Linux. No administrator password is needed; everything goes into ~/ELVARIS.
set -euo pipefail
SRC="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"; BASE="${ELVARIS_HOME:-$HOME/ELVARIS}"; RT="$BASE/runtime"; NODE="$RT/bin/node"
good() { "$1" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(a>20||(a===20&&b>=9)?0:1)' >/dev/null 2>&1; }
get() {  # address, file; Ubuntu has wget but not always curl
  if command -v curl >/dev/null; then curl -fL --retry 4 --progress-bar "$1" -o "$2"
  elif command -v wget >/dev/null; then wget -q --tries=4 "$1" -O "$2"
  else echo "Please install curl first: sudo apt install curl"; return 1; fi
}
sum() { if command -v sha256sum >/dev/null; then sha256sum "$1"; else shasum -a 256 "$1"; fi | cut -d' ' -f1; }
fetch_node() {
  case "$(uname -s)" in Darwin) os=darwin;; Linux) os=linux;; *) echo "This installer is for Mac and Linux."; return 1;; esac
  case "$(uname -m)" in arm64|aarch64) arch=arm64;; x86_64|amd64) arch=x64;; *) echo "This processor is not supported."; return 1;; esac
  [ "$os" = darwin ] && [ "$(sysctl -in sysctl.proc_translated 2>/dev/null || true)" = 1 ] && arch=arm64
  local url=https://nodejs.org/dist/latest-v22.x tmp line want file; tmp="$(mktemp -d)"
  echo "• Fetching Node 22 from nodejs.org"; get "$url/SHASUMS256.txt" "$tmp/sums" || return 1
  line="$(grep -E "node-v[0-9.]+-$os-$arch\.tar\.gz$" "$tmp/sums" | head -1)"; want="${line%% *}"; file="${line##* }"; [ -n "$file" ] || return 1
  get "$url/$file" "$tmp/$file" || return 1
  [ "$(sum "$tmp/$file")" = "$want" ] || { echo "The download is damaged. Please run this again."; return 1; }
  rm -rf "$RT"; mkdir -p "$RT"; tar -xzf "$tmp/$file" -C "$RT" --strip-components=1; rm -rf "$tmp"
}
if ! good "$NODE"; then
  if ! fetch_node; then SYS="$(command -v node || true)"; if [ -n "$SYS" ] && good "$SYS"; then NODE="$SYS"; else echo "Node could not be fetched. Check the internet connection and run this again."; exit 1; fi; fi
fi
ELVARIS_HOME="$BASE" exec "$NODE" "$SRC/installer/setup.mjs" "$@"
