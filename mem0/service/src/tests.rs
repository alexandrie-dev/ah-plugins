use super::*;
use crate::unix::{SOCKET, serve};
use bytes::Bytes;
use http_body_util::{BodyExt, Full};
use hyper::{Response, StatusCode};
use hyper::{server::conn::http1, service::service_fn};
use hyper_util::rt::TokioIo;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::os::unix::fs::PermissionsExt;
use std::{collections::HashMap, convert::Infallible};
use std::{fs, sync::Arc, time::Duration};
use tokio::net::UnixListener;
use tokio::{net::TcpListener, sync::Mutex};

async fn mock_backend(listener: TcpListener, memories: Arc<Mutex<HashMap<String, String>>>) {
    loop {
        let (socket, _) = listener.accept().await.unwrap();
        let memories = memories.clone();
        tokio::spawn(async move {
            let handler = service_fn(move |request: hyper::Request<hyper::body::Incoming>| {
                let memories = memories.clone();
                async move {
                    assert_eq!(request.headers()["x-api-key"], "fixture-key");
                    let route = request.uri().path().to_owned();
                    let data = request.into_body().collect().await.unwrap().to_bytes();
                    let json: Value = serde_json::from_slice(&data).unwrap();
                    let value = match route.as_str() {
                        "/memories" => {
                            assert_eq!(json["infer"], false);
                            let id = json["user_id"].as_str().unwrap().to_owned();
                            let fact = json["messages"][0]["content"].as_str().unwrap().to_owned();
                            memories.lock().await.insert(id, fact);
                            json!({"results": []})
                        }
                        "/search" => {
                            let id = json["filters"]["user_id"].as_str().unwrap();
                            let mut results = memories
                                .lock()
                                .await
                                .get(id)
                                .map(|memory| vec![json!({"user_id": id, "memory": memory})])
                                .unwrap_or_default();
                            results
                                .push(json!({"user_id": "elsewhere", "memory": "Foreign memory"}));
                            json!({"results":results})
                        }
                        _ => panic!("Invalid upstream route"),
                    };
                    Ok::<_, Infallible>(Response::new(Full::new(Bytes::from(value.to_string()))))
                }
            });
            let _ = http1::Builder::new()
                .serve_connection(TokioIo::new(socket), handler)
                .await;
        });
    }
}

#[tokio::test]
async fn an_installed_provider_reuses_the_existing_mem0_namespace() {
    let profile = tempfile::tempdir().unwrap();
    let home = profile.path().join("engine");
    let package = profile.path().join("external_plugins/mem0");
    std::fs::create_dir_all(&home).unwrap();
    std::fs::set_permissions(&home, std::fs::Permissions::from_mode(0o700)).unwrap();
    std::fs::create_dir_all(&package).unwrap();
    std::fs::write(
        package.join("hoh-package.json"),
        include_bytes!("../../hoh-package.json"),
    )
    .unwrap();
    let namespace = [17; 32];
    std::fs::write(home.join("atelier-memory-id"), namespace).unwrap();

    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let settings = json!({"enabled":true, "endpoint": format!("http://{}", listener.local_addr().unwrap()),
        "credentialRef":"MEMORY_KEY", "responsePreferences":["Conclusion first"],
        "projects":{"atelier":{"rules":["Run checks locally"]}}
    });
    std::fs::write(home.join("atelier-memory.json"), settings.to_string()).unwrap();
    let memories = Arc::new(Mutex::new(HashMap::new()));
    let server = tokio::spawn(mock_backend(listener, memories.clone()));
    let engine_home = home.clone();
    let provider =
        tokio::spawn(async move { serve(engine_home.as_os_str(), false).await.unwrap() });
    let registration = home.join("atelier-memory-provider.json");
    let record = tokio::time::timeout(Duration::from_secs(5), async {
        loop {
            if let Ok(bytes) = tokio::fs::read(&registration).await {
                break bytes;
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await
    .unwrap();
    let binding: Value = serde_json::from_slice(&record).unwrap();
    let digest = registration::hex(&Sha256::digest(include_bytes!("../../hoh-package.json")));
    assert_eq!(binding["packageDigest"], digest);
    assert_eq!(binding["credentialRef"], "MEMORY_KEY");
    assert!(registration::disconnect(&home).is_err());

    let path = home.join(SOCKET);
    assert_eq!(
        fs::metadata(&path).unwrap().permissions().mode() & 0o777,
        0o600
    );
    let client = reqwest::Client::builder()
        .unix_socket(path.as_path())
        .no_proxy()
        .timeout(Duration::from_secs(5))
        .build()
        .unwrap();
    let endpoint = "http://localhost";
    let send = |route: &str, data: Value| {
        client
            .post(format!("{endpoint}/v1/{route}"))
            .bearer_auth(binding["token"].as_str().unwrap())
            .header("X-Atelier-Memory-Key", "fixture-key")
            .json(&data)
            .send()
    };
    let missing_auth = client
        .post(format!("{endpoint}/v1/context"))
        .json(&json!({"query":"Test"}))
        .send()
        .await
        .unwrap();
    assert_eq!(missing_auth.status(), StatusCode::UNAUTHORIZED);
    for (project, text) in [(None, "Personal note"), (Some("atelier"), "Atelier note")] {
        let result = send(
            "capture",
            json!({"kind":"fact", "projectId":project, "text":text, "sessionId":"test", "turn":1}),
        )
        .await
        .unwrap();
        assert_eq!(result.status(), StatusCode::NO_CONTENT);
    }
    let denied = send("capture", json!({"kind":"exchange", "projectId":"atelier", "user":"Question", "assistant":"Answer", "sessionId":"test", "turn":2})).await.unwrap();
    assert_eq!(denied.status(), StatusCode::FORBIDDEN);

    let same_project = send("context", json!({"projectId":"atelier", "query":"Notes"}))
        .await
        .unwrap()
        .json::<Value>()
        .await
        .unwrap();
    assert_eq!(
        same_project["responsePreferences"],
        json!(["Conclusion first"])
    );
    assert_eq!(same_project["projectRules"], json!(["Run checks locally"]));
    assert_eq!(same_project["personalFacts"], json!(["Personal note"]));
    assert_eq!(same_project["projectFacts"], json!(["Atelier note"]));
    let another = send("context", json!({"projectId":"different", "query":"Notes"}))
        .await
        .unwrap()
        .json::<Value>()
        .await
        .unwrap();
    assert_eq!(another["personalFacts"], json!(["Personal note"]));
    assert_eq!(another["projectFacts"], json!([]));

    let mut previous_hash = Sha256::new();
    previous_hash.update(namespace);
    previous_hash.update(b"\0project\0atelier");
    let previous_id = format!(
        "atelier-project-{}",
        registration::hex(&previous_hash.finalize())
    );
    assert_eq!(
        memories.lock().await.get(&previous_id).unwrap(),
        "Atelier note"
    );
    assert_eq!(
        std::fs::read(home.join("atelier-memory-id")).unwrap(),
        namespace
    );
    provider.abort();
    assert!(provider.await.unwrap_err().is_cancelled());
    assert!(!path.exists());
    drop(UnixListener::bind(&path).unwrap()); // An abruptly stopped service might leave its socket.
    let engine_home = home.clone();
    let restarted =
        tokio::spawn(async move { serve(engine_home.as_os_str(), false).await.unwrap() });
    let recalled = tokio::time::timeout(Duration::from_secs(5), async {
        loop {
            if let Ok(response) =
                send("context", json!({"projectId":"atelier","query":"Notes"})).await
                && response.status() == StatusCode::OK
            {
                break response.json::<Value>().await.unwrap();
            }
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await
    .unwrap();
    assert_eq!(recalled["projectFacts"], json!(["Atelier note"]));
    assert_eq!(fs::read(&registration).unwrap(), record);
    restarted.abort();
    assert!(restarted.await.unwrap_err().is_cancelled());
    registration::disconnect(&home).unwrap();
    assert!(!registration.exists());
    server.abort();
}
