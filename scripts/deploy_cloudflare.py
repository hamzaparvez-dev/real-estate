#!/usr/bin/env python3
"""Build a Cloudflare Pages asset directory and deploy it with Wrangler.

Excludes source trees and the static /go/whatsapp folder (served by a Function
so the Ads URL stays 200 without a trailing-slash redirect).
"""
import os
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXCLUDE_DIRS = {'.git', '.github', '.cursor', 'scripts', 'lib', 'api', 'functions', 'node_modules', '__pycache__'}
EXCLUDE_FILES = {
    '.gitignore', '.assetsignore', '.cfignore', '.vercelignore', 'vercel.json',
    'wrangler.toml', 'package.json', 'package-lock.json',
}
EXCLUDE_SUFFIXES = {'.md'}


def build_dist(dst: Path) -> None:
    if dst.exists():
        shutil.rmtree(dst)
    dst.mkdir(parents=True)
    for root, dirs, files in os.walk(ROOT):
        rel = Path(root).relative_to(ROOT)
        dirs[:] = [
            d for d in dirs
            if d not in EXCLUDE_DIRS and not str(rel / d).startswith('go/whatsapp')
        ]
        if str(rel).startswith('go/whatsapp'):
            continue
        for name in files:
            if name in EXCLUDE_FILES or Path(name).suffix in EXCLUDE_SUFFIXES:
                continue
            if name.endswith('.original.mp4'):
                continue
            src = Path(root) / name
            out = dst / rel / name
            out.parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src, out)
    shutil.copytree(ROOT / 'functions', dst / 'functions')


def main() -> int:
    subprocess.check_call([sys.executable, str(ROOT / 'scripts' / 'build.py')], cwd=ROOT)
    with tempfile.TemporaryDirectory(prefix='prestige-pages-') as tmp:
        dist = Path(tmp) / 'dist'
        build_dist(dist)
        cmd = [
            'npx', '--yes', 'wrangler@4', 'pages', 'deploy', str(dist),
            '--project-name=prestige-enterprises',
            '--branch=main',
            '--commit-dirty=true',
        ]
        if len(sys.argv) > 1:
            cmd.append(f'--commit-message={" ".join(sys.argv[1:])}')
        env = os.environ.copy()
        return subprocess.call(cmd, cwd=ROOT, env=env)


if __name__ == '__main__':
    raise SystemExit(main())
