mod backend;
mod config;
mod managed;
#[cfg(unix)]
mod registration;
#[cfg(all(test, unix))]
mod tests;
#[cfg(unix)]
mod unix;
mod wire;

use backend::{Mem0, profile_namespace};
use config::{Settings, endpoint};
use std::{path::Path, process::ExitCode};

type Error = Box<dyn std::error::Error + Send + Sync>;

#[cfg(unix)]
const HELP: &str = "Usage:\n  atelier-mem0 serve <engine-data-dir> [--standalone]\n  atelier-mem0 disconnect <engine-data-dir>";
#[cfg(windows)]
const HELP: &str = "Atelier starts this provider from its Mem0 setup screen.";

fn valid_project_id(id: &str) -> bool {
    !id.is_empty() && id.len() <= 128 && id.trim() == id && !id.chars().any(char::is_control)
}

async fn load_provider(home: &Path) -> Result<(Settings, Option<Mem0>), Error> {
    let settings = Settings::load(home)
        .await
        .map_err(|_| "Invalid atelier-memory.json settings")?;
    if !settings.enabled {
        return Err("Enable Mem0 in atelier-memory.json before starting the service".into());
    }
    let backend = settings
        .endpoint
        .as_deref()
        .map(|address| {
            let url = endpoint(address).map_err(|_| "Invalid Mem0 server URL")?;
            Mem0::new(
                url,
                settings.credential_ref.is_some(),
                profile_namespace(home)?,
            )
        })
        .transpose()?;
    Ok((settings, backend))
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
        [command, home, flag] if command == "serve" && flag == "--managed-stdio" => {
            managed::serve(Path::new(home)).await
        }
        #[cfg(unix)]
        [command, home] if command == "disconnect" => registration::disconnect(Path::new(home)),
        #[cfg(unix)]
        [command, home] if command == "serve" => unix::serve(home, false).await,
        #[cfg(unix)]
        [command, home, flag] if command == "serve" && flag == "--standalone" => {
            unix::serve(home, true).await
        }
        _ => Err(HELP.into()),
    }
}
