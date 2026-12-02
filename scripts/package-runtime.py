"""Package the host binary and relocatable InfoView files for the current platform."""

import os
import platform
import sys
import tarfile
import tempfile
import tomllib
from pathlib import Path

root = Path(__file__).resolve().parents[1]
output = Path(sys.argv[1] if len(sys.argv) > 1 else "dist").resolve()
version = tomllib.loads((root / "extension.toml").read_text())["version"]
if version != tomllib.loads((root / "Cargo.toml").read_text())["package"]["version"]:
    sys.exit("extension.toml and Cargo.toml must declare the same version")

os_name = {"Darwin": "macos", "Linux": "linux", "Windows": "windows"}[platform.system()]
arch = {"aarch64": "arm64", "arm64": "arm64", "amd64": "x64", "x86_64": "x64"}[
    platform.machine().lower()
]
name = f"lean-infoview-{version}-{os_name}-{arch}"
proxy = "lean-proxy.exe" if os_name == "windows" else "lean-proxy"
output.mkdir(parents=True, exist_ok=True)

with tempfile.TemporaryDirectory(dir=output) as temp:
    archive = Path(temp) / f"{name}.tar.gz"
    with tarfile.open(archive, "w:gz", dereference=True) as tar:
        tar.add(root / "target/release" / proxy, f"{name}/{proxy}")
        for item in ("interactive", "LICENSE", "LICENSES", "THIRD_PARTY_NOTICES.md"):
            tar.add(root / item, f"{name}/{item}")
        # The browser uses the prebuilt InfoView distribution. Resolve pnpm links now
        # so that neither symlinks nor the developer's package store are needed at runtime.
        for package in ("@leanprover/infoview", "vscode-jsonrpc", "ws"):
            member = f"node_modules/{package}"
            tar.add(root / member, f"{name}/{member}")
    os.replace(archive, output / archive.name)
print(output / f"{name}.tar.gz")
