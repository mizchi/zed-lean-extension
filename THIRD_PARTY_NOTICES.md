# Third-party notices

The [MIT license](LICENSE) covers the original lean4mz code outside the components below.

- The native proxy (`proxy/`), Lean language definitions (`languages/lean4/`), and Lean snippets (`snippets/`) are from zed-lean4 and retain the Apache-2.0 license. lean4mz modified the proxy for its editor and browser integration. [Upstream source at 2871cfd](https://github.com/reuixiy7/zed-lean4/tree/2871cfdae996f934bf1809213e35a788d4d436ee) · [Apache-2.0 license](LICENSES/Apache-2.0.txt)
- The bundled Lean grammar and the grammar linked by the proxy come from Julian Berman's tree-sitter-lean. [Upstream source at 916c44f](https://github.com/Julian/tree-sitter-lean/tree/916c44f4d89c970f66dd34a49e7ce848f4d29e72) · [Upstream MIT license](LICENSES/tree-sitter-lean.txt)
- The browser runtime bundles the Lean InfoView frontend from `@leanprover/infoview` under Apache-2.0. The archive also includes `vscode-jsonrpc` and `ws`, which ship their own licenses in their package directories. [Lean InfoView upstream](https://github.com/leanprover/vscode-lean4) · [Apache-2.0 license](LICENSES/Apache-2.0.txt)
