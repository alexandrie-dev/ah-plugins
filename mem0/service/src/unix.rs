use crate::{Error, registration, wire::Provider};
use hyper::{server::conn::http1, service::service_fn};
use hyper_util::rt::TokioIo;
use std::{
    ffi::OsStr,
    fs::{self, File},
    io::ErrorKind,
    os::unix::fs::{FileTypeExt, PermissionsExt},
    path::{Path, PathBuf},
    sync::Arc,
    time::Duration,
};
use tokio::{net::UnixListener, task::JoinSet};

pub const SOCKET: &str = "atelier-memory.sock";
const MAX_CONNECTIONS: usize = 32;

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

pub async fn serve(home: &OsStr, standalone: bool) -> Result<(), Error> {
    let home = PathBuf::from(home).canonicalize()?;
    let lock = registration::lock_profile(&home)?;
    let (settings, backend) = crate::load_provider(&home).await?;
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
