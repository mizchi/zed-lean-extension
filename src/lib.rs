use std::path::{Path, PathBuf};
use zed_extension_api::{self as zed, settings::LspSettings};

struct LeanInfoView;

struct Runtime {
    proxy: PathBuf,
    host: PathBuf,
}

impl Runtime {
    fn installed(dir: &Path, work: &Path, proxy_name: &str) -> Option<Self> {
        let proxy = dir.join(proxy_name);
        let host = dir.join("interactive/host.mjs");
        (proxy.is_file() && host.is_file()).then(|| Self {
            proxy: work.join(proxy),
            host: work.join(host),
        })
    }
}

fn runtime(_worktree: &zed::Worktree) -> zed::Result<Runtime> {
    let (os, arch) = zed::current_platform();
    let proxy_name = if os == zed::Os::Windows {
        "lean-proxy.exe"
    } else {
        "lean-proxy"
    };

    // Zed builds dev extensions in debug mode and registry packages in release mode.
    #[cfg(debug_assertions)]
    {
        let checkout = Path::new(env!("CARGO_MANIFEST_DIR"));
        let proxy = checkout.join("target/release").join(proxy_name);
        if let Some(proxy) = _worktree.which(&proxy.to_string_lossy()) {
            return Ok(Runtime {
                proxy: proxy.into(),
                host: checkout.join("interactive/host.mjs"),
            });
        }
    }

    let os = match os {
        zed::Os::Mac => "macos",
        zed::Os::Linux => "linux",
        zed::Os::Windows => "windows",
    };
    let arch = match arch {
        zed::Architecture::Aarch64 => "arm64",
        zed::Architecture::X8664 => "x64",
        zed::Architecture::X86 => return Err("Lean InfoView requires a 64-bit host.".into()),
    };
    let version = env!("CARGO_PKG_VERSION");
    let name = format!("lean-infoview-{version}-{os}-{arch}");
    let work = PathBuf::from(std::env::var("PWD").map_err(|e| e.to_string())?);
    // Guest filesystem paths are relative to the work directory. Native commands need host paths.
    let destination = Path::new(&name);
    if let Some(runtime) = Runtime::installed(destination, &work, proxy_name) {
        return Ok(runtime);
    }

    let url = format!(
        "https://github.com/mizchi/zed-lean-extension/releases/download/v{version}/{name}.tar.gz"
    );
    let temp = tempfile::Builder::new()
        .prefix(".download-")
        .tempdir_in(".")
        .map_err(|e| format!("Cannot stage the InfoView runtime: {e}"))?;
    let stage = Path::new(
        temp.path()
            .file_name()
            .ok_or("Missing staging directory name")?,
    );
    zed::download_file(
        &url,
        &stage.to_string_lossy(),
        zed::DownloadedFileType::GzipTar,
    )
    .map_err(|e| {
        format!(
            "Could not download {url}: {e}. For a CI build, unpack {name}.tar.gz in {}.",
            work.display()
        )
    })?;
    let unpacked = stage.join(&name);
    Runtime::installed(&unpacked, &work, proxy_name)
        .ok_or("Incomplete InfoView runtime archive")?;
    if os != "windows" {
        zed::make_file_executable(&unpacked.join(proxy_name).to_string_lossy())?;
    }
    if let Err(error) = std::fs::rename(&unpacked, destination) {
        // Another Zed window may have finished installing this version first.
        if let Some(runtime) = Runtime::installed(destination, &work, proxy_name) {
            return Ok(runtime);
        }
        return Err(format!("Cannot install {name}: {error}"));
    }
    Runtime::installed(destination, &work, proxy_name)
        .ok_or_else(|| format!("Incomplete runtime at {}", work.join(destination).display()))
}

impl zed::Extension for LeanInfoView {
    fn new() -> Self {
        Self
    }

    fn language_server_command(
        &mut self,
        id: &zed::LanguageServerId,
        worktree: &zed::Worktree,
    ) -> zed::Result<zed::Command> {
        let settings = LspSettings::for_worktree(id.as_ref(), worktree)?;
        let root = worktree.root_path();
        let root = Path::new(&root);
        let runtime = runtime(worktree)?;
        let proxy = runtime.proxy.to_string_lossy().into_owned();

        let mut args = vec![
            "--goals-file".into(),
            root.join(".lake/InfoView.md")
                .to_string_lossy()
                .into_owned(),
            "--no-auto-open".into(),
            "--".into(),
        ];
        if let Some((path, arguments)) = settings.binary.and_then(|b| Some((b.path?, b.arguments)))
        {
            args.push(path);
            args.extend(arguments.unwrap_or_default());
        } else if ["lakefile.toml", "lakefile.lean"]
            .iter()
            .any(|p| worktree.read_text_file(p).is_ok())
        {
            args.push(
                worktree
                    .which("lake")
                    .ok_or("lake is missing from PATH; install elan.")?,
            );
            args.extend(["serve".into(), "--".into()]);
        } else {
            args.push(
                worktree
                    .which("lean")
                    .ok_or("lean is missing from PATH; install elan.")?,
            );
            args.push("--server".into());
        }
        // Zed opens the official web InfoView through this host. The native proxy
        // remains usable on machines with only Lean installed.
        let command = if let Some(node) = worktree.which("node") {
            args.splice(0..0, [runtime.host.to_string_lossy().into_owned(), proxy]);
            node
        } else {
            proxy
        };
        Ok(zed::Command {
            command,
            args,
            env: vec![],
        })
    }
}

zed::register_extension!(LeanInfoView);
