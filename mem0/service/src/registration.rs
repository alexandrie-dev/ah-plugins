use crate::{Error, config::Settings};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{
    fs::{self, File, OpenOptions, TryLockError},
    io::{self, Read, Write},
    os::unix::fs::{OpenOptionsExt, PermissionsExt},
    path::Path,
};

const FILE: &str = "atelier-memory-provider.json";
const PLUGIN_ID: &str = "mem0";

pub fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

fn read(path: &Path) -> io::Result<Vec<u8>> {
    let metadata = fs::symlink_metadata(path)?;
    if !metadata.is_file() || metadata.len() > 64 * 1024 {
        return Err(io::Error::other("Invalid local plugin registration file"));
    }
    let mut buffer = Vec::new();
    fs::File::open(path)?
        .take(64 * 1024 + 1)
        .read_to_end(&mut buffer)?;
    if buffer.len() > 64 * 1024 {
        return Err(io::Error::other(
            "Local plugin registration file is too large",
        ));
    }
    Ok(buffer)
}

fn installed_digest(home: &Path) -> Result<String, Error> {
    let profile = home
        .parent()
        .ok_or("The engine directory has no application data directory")?;
    let bytes = read(&profile.join("external_plugins/mem0/hoh-package.json")).map_err(
        |_| "Install Mem0 in Atelier Plugins first. Use --standalone for a terminal profile.",
    )?;
    let manifest: Value =
        serde_json::from_slice(&bytes).map_err(|_| "The installed Mem0 manifest is invalid")?;
    if manifest["id"] != PLUGIN_ID || manifest["version"] != env!("CARGO_PKG_VERSION") {
        return Err("The installed Mem0 package has a different version".into());
    }
    Ok(hex(&Sha256::digest(bytes)))
}

pub fn lock_profile(home: &Path) -> Result<File, Error> {
    let directory = fs::symlink_metadata(home)?;
    if !directory.is_dir() || directory.permissions().mode() & 0o077 != 0 {
        return Err("The engine data directory must be private (mode 0700)".into());
    }
    let lock = OpenOptions::new()
        .read(true)
        .write(true)
        .create(true)
        .truncate(false)
        .mode(0o600)
        .open(home.join("atelier-memory-provider.lock"))?;
    match lock.try_lock() {
        Ok(()) => Ok(lock),
        Err(TryLockError::WouldBlock) => {
            Err("A memory provider is already running for this engine".into())
        }
        Err(TryLockError::Error(error)) => Err(error.into()),
    }
}

pub fn pair(home: &Path, settings: &Settings, standalone: bool) -> Result<String, Error> {
    let package_digest = if standalone {
        None
    } else {
        Some(installed_digest(home)?)
    };
    let target = home.join(FILE);
    let previous = match read(&target) {
        Ok(bytes) => Some(bytes),
        Err(error) if error.kind() == io::ErrorKind::NotFound => None,
        Err(error) => return Err(error.into()),
    };
    let token = if let Some(bytes) = &previous {
        let current: Value = serde_json::from_slice(bytes)
            .map_err(|_| "The existing memory registration is invalid")?;
        if current["id"] != PLUGIN_ID || current["protocolVersion"] != 1 {
            return Err("A different memory provider is already registered for this engine".into());
        }
        current["token"]
            .as_str()
            .filter(|token| {
                token.len() == 64
                    && token
                        .bytes()
                        .all(|byte| matches!(byte, b'0'..=b'9' | b'a'..=b'f'))
            })
            .ok_or("The existing Mem0 pairing token is invalid")?
            .to_owned()
    } else {
        let mut random = [0; 32];
        getrandom::fill(&mut random).map_err(|error| io::Error::other(error.to_string()))?;
        hex(&random)
    };
    let projects = settings
        .projects
        .iter()
        .filter(|(_, value)| value.auto_capture)
        .map(|(name, _)| name)
        .collect::<Vec<_>>();
    let record = json!({
        "protocolVersion": 1,
        "id": PLUGIN_ID,
        "name": "Mem0 Memory",
        "version": env!("CARGO_PKG_VERSION"),
        "repository": "https://github.com/alexandrie-dev/ah-plugins/tree/main/mem0",
        "token": token,
        "credentialRef": settings.credential_ref,
        "packageDigest": package_digest,
        "autoCapturePersonal": settings.auto_capture_personal,
        "autoCaptureProjects": projects,
    });
    let mut bytes = serde_json::to_vec_pretty(&record)?;
    bytes.push(b'\n');
    if previous.as_deref() != Some(&bytes) {
        let mut staged = tempfile::NamedTempFile::new_in(home)?;
        staged.write_all(&bytes)?;
        staged.as_file().sync_all()?;
        if previous.is_some() {
            staged.persist(&target).map_err(|e| e.error)?;
        } else {
            staged.persist_noclobber(&target).map_err(|e| e.error)?;
        }
    }
    Ok(token)
}

pub fn disconnect(home: &Path) -> Result<(), Error> {
    let home = home.canonicalize()?;
    let _lock = lock_profile(&home)?;
    let file = home.join(FILE);
    let data = match read(&file) {
        Ok(bytes) => bytes,
        Err(error) if error.kind() == io::ErrorKind::NotFound => return Ok(()),
        Err(error) => return Err(error.into()),
    };
    let registration: Value =
        serde_json::from_slice(&data).map_err(|_| "The memory registration is invalid")?;
    if registration["id"] != PLUGIN_ID {
        return Err("The registered memory provider is owned by a different plugin".into());
    }
    fs::remove_file(file)?;
    Ok(())
}
