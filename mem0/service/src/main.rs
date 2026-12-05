mod backend;
mod config;
mod registration;
#[cfg(test)]
mod tests;
mod wire;

use backend::{Mem0, profile_namespace};
use config::{Settings, endpoint};
use hyper::{server::conn::http1, service::service_fn};
use hyper_util::rt::TokioIo;
use std::{
    ffi::OsStr,
    fs::{self, File},
    io::ErrorKind,
    os::unix::fs::{FileTypeExt, PermissionsExt},
    path::{Path, PathBuf},
    process::ExitCode,
    sync::Arc,
    time::Duration,
};
use tokio::{net::UnixListener, task::JoinSet};
use wire::Provider;

type Error = Box<dyn std::error::Error + Send + Sync>;
const HELP: &str = "Usage:\n  atelier-mem0 serve <engine-data-dir> [--standalone]\n  atelier-mem0 disconnect <engine-data-dir>";
const SOCKET: &str = "atelier-memory.sock";
const MAX_CONNECTIONS: usize = 32;

fn valid_project_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 128 && id.trim() == id && !id.chars().any(char::is_control)
}

#[tokio::main]
async fn main() -> ExitCode {
    match run().await {
        Ok(()) => ExitCode::SUCCESS,
        Err(error) => {
            eprintln!("atelier-mem0: {error}");
            ExitCode::FAILURE
        }
    }
}

async fn run() -> Result<(), Error> {
    let args = std::env::args_os().skip(1).collect::<Vec<_>>();
    match args.as_slice() {
        [] => {
            println!("{HELP}");
            Ok(())
        }
        [help] if help == "--help" => {
            println!("{HELP}");
            Ok(())
        }
        [command, home] if command == "disconnect" => registration::disconnect(Path::new(home)),
        [command, home] if command == "serve" => serve(home, false).await,
        [command, home, flag] if command == "serve" && flag == "--standalone" => {
            serve(home, true).await
        }
        _ => Err(HELP.into()),
    }
}

struct ProviderSocket {
    listener: UnixListener,
    path: PathBuf,
    _lock: File,
}

impl ProviderSocket {
    fn bind(home: &Path, lock: File) -> Result<Self, Error> {
        let path = home.join(SOCKET);
        match fs::symlink_metadata(&path) {
            Ok(metadata) if metadata.file_type().is_socket() => fs::remove_file(&path)?,
            Ok(_) => return Err("The memory socket path is already occupied".into()),
            Err(error) if error.kind() == ErrorKind::NotFound => {}
            Err(error) => return Err(error.into()),
        }
        let socket = Self {
            listener: UnixListener::bind(&path)?,
            path,
            _lock: lock,
        };
        fs::set_permissions(&socket.path, fs::Permissions::from_mode(0o600))?;
        Ok(socket)
    }
}

impl Drop for ProviderSocket {
    fn drop(&mut self) {
        let _ = fs::remove_file(&self.path);
    }
}

async fn serve(home: &OsStr, standalone: bool) -> Result<(), Error> {
    let home = PathBuf::from(home).canonicalize()?;
    let settings = Settings::load(&home)
        .await
        .map_err(|_| "Invalid atelier-memory.json settings")?;
    if !settings.enabled {
        return Err("Enable Mem0 in atelier-memory.json before starting the service".into());
    }
    let lock = registration::lock_profile(&home)?;
    let backend = settings
        .endpoint
        .as_deref()
        .map(|address| {
            let url = endpoint(address).map_err(|_| "Invalid Mem0 server URL")?;
            let namespace = profile_namespace(&home)?;
            Mem0::new(url, settings.credential_ref.is_some(), namespace)
        })
        .transpose()?;
    let socket = ProviderSocket::bind(&home, lock)?;
    let token = registration::pair(&home, &settings, standalone)?;
    let state = Arc::new(Provider {
        settings,
        backend,
        authorization: format!("Bearer {token}"),
    });
    eprintln!(
        "Mem0 provider is listening at {}. Restart Atelier to load the registration.",
        socket.path.display()
    );

    let mut clients = JoinSet::new();
    let stop = tokio::signal::ctrl_c();
    tokio::pin!(stop);
    loop {
        tokio::select! {
            result = &mut stop => { result?; break; }
            _ = clients.join_next(), if !clients.is_empty() => {}
            incoming = socket.listener.accept(), if clients.len() < MAX_CONNECTIONS => {
                let (stream, _) = incoming?;
                let state = state.clone();
                clients.spawn(async move {
                    let request = service_fn(move |request| {
                        let state = state.clone();
                        async move { state.handle(request).await }
                    });
                    let connection = http1::Builder::new().keep_alive(false)
                        .serve_connection(TokioIo::new(stream), request);
                    let _ = tokio::time::timeout(Duration::from_secs(33), connection).await;
                });
            }
        }
    }
    clients.shutdown().await;
    Ok(())
}
