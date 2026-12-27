#!/usr/bin/env bash
# Build the FlyMic CAD model (CadQuery) and export STL files to stl/.
set -euo pipefail
cd "$(dirname "$0")/.."
export PATH="/opt/hermes/tools/uv-0.13.5-linux-x64:$PATH"
# libGL is not installed in the container; use the local copies if present
if [ -d /opt/data/cache/scratch/gl/usr/lib/x86_64-linux-gnu ]; then
  export LD_LIBRARY_PATH="/opt/data/cache/scratch/gl/usr/lib/x86_64-linux-gnu:${LD_LIBRARY_PATH:-}"
fi
exec uv run --python 3.12 --with cadquery python cad/flymic.py "$@"
