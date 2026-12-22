"""Builds the file to hand over: python3 tools/pack.py <out.zip>. Keeps the "may be started" marks that Mac and Linux need."""
import os, sys, zipfile
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); TOP = 'ELVARIS studio'
PARTS = ['Install on Windows.bat', 'Install on Mac.command', 'install.sh', 'README.md', 'THIRD-PARTY.md', 'LICENSES', 'package.json', 'package-lock.json', 'assets', 'bin', 'claude', 'engine', 'installer', 'server', 'skills', 'ui', 'test', 'tools']
with zipfile.ZipFile(sys.argv[1], 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
    for part in PARTS:
        full = os.path.join(ROOT, part); assert os.path.exists(full), part
        for d, _, names in ([(ROOT, 0, [part])] if os.path.isfile(full) else os.walk(full)):
            for n in sorted(names):
                f = os.path.join(d, n)
                if '__pycache__' not in f: z.write(f, os.path.join(TOP, os.path.relpath(f, ROOT)))
print(sys.argv[1], os.path.getsize(sys.argv[1]) // 1024, 'KB')
