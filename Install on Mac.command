#!/bin/bash
"$(cd "$(dirname "$0")" && pwd)/installer/unix.sh" "$@"
echo; read -r -p "You can close this window. " _
