#!/bin/bash
exec bash "$(cd "$(dirname "$0")" && pwd)/installer/unix.sh" "$@"
