use crate::{
    Error, load_provider,
    wire::{MAX_BODY_BYTES, Provider},
};
use hyper::{StatusCode, header::HeaderValue};
use serde::Deserialize;
use serde_json::{Value, json};
use std::{path::Path, sync::Arc};
use tokio::{
    io::{AsyncBufReadExt, AsyncReadExt, AsyncWrite, AsyncWriteExt, BufReader},
    sync::Mutex,
    task::JoinSet,
};

const PROTOCOL_VERSION: u32 = 1;
const MAX_REQUESTS: usize = 32;

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Request {
    id: u64,
    method: Method,
    body: Value,
    credential: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
enum Method {
    Context,
    Capture,
}

pub async fn serve(home: &Path) -> Result<(), Error> {
    let (settings, backend) = load_provider(home).await?;
    let ready = json!({
        "protocolVersion": PROTOCOL_VERSION,
        "credentialRef": settings.credential_ref,
        "autoCapturePersonal": settings.auto_capture_personal,
        "autoCaptureProjects": settings.projects.iter()
            .filter(|(_, project)| project.auto_capture)
            .map(|(id, _)| id)
            .collect::<Vec<_>>(),
    });
    let provider = Provider {
        settings,
        backend,
        #[cfg(unix)]
        authorization: String::new(),
    };
    let mut output = tokio::io::stdout();
    write_frame(&mut output, &ready).await?;
    let output = Arc::new(Mutex::new(output));
    let provider = Arc::new(provider);
    let mut input = BufReader::new(tokio::io::stdin());
    let mut pending = JoinSet::new();
    let mut line = Vec::new();

    loop {
        while let Some(done) = pending.try_join_next() {
            done??;
        }
        line.clear();
        let size = (&mut input)
            .take(MAX_BODY_BYTES as u64 + 1)
            .read_until(b'\n', &mut line)
            .await?;
        if size == 0 {
            pending.shutdown().await;
            return Ok(());
        }
        if size > MAX_BODY_BYTES || line.last() != Some(&b'\n') {
            return Err("Invalid managed Mem0 request frame".into());
        }
        let request: Request =
            serde_json::from_slice(&line).map_err(|_| "Invalid managed Mem0 request")?;
        if pending.len() >= MAX_REQUESTS {
            let frame = json!({"id": request.id, "status": StatusCode::TOO_MANY_REQUESTS.as_u16()});
            write_frame(&mut *output.lock().await, &frame).await?;
            continue;
        }
        let provider = provider.clone();
        let output = output.clone();
        pending.spawn(async move {
            let key = request.credential.as_deref().and_then(|value| {
                let mut header = HeaderValue::from_str(value).ok()?;
                header.set_sensitive(true);
                Some(header)
            });
            let body = serde_json::to_vec(&request.body)?;
            let (status, body) = provider
                .request(
                    matches!(request.method, Method::Context),
                    &body,
                    key.as_ref(),
                )
                .await;
            let frame = json!({"id": request.id, "status": status.as_u16(), "body": body});
            write_frame(&mut *output.lock().await, &frame).await
        });
    }
}

async fn write_frame(output: &mut (impl AsyncWrite + Unpin), frame: &Value) -> Result<(), Error> {
    let mut bytes = serde_json::to_vec(frame)?;
    bytes.push(b'\n');
    output.write_all(&bytes).await?;
    output.flush().await?;
    Ok(())
}
