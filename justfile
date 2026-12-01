default:
    @just --list

# Zed のホストで動くプロキシと、拡張の WASM コンポーネントをビルドする
build:
    pnpm install --frozen-lockfile
    cargo build --locked --release --target-dir target -p lean-proxy
    rustup target add wasm32-wasip2
    cargo build --locked --release --target-dir target --target wasm32-wasip2 -p zed-lean-extension

test: build
    cargo test --locked --target-dir target -p lean-proxy
    python3 -m unittest discover -s tests
    pnpm test

# Package the native helper and browser runtime for this host (Python 3.11+).
package-runtime python="python3":
    pnpm install --frozen-lockfile
    cargo build --locked --release --target-dir target -p lean-proxy
    {{python}} scripts/package-runtime.py
