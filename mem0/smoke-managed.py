"""Exercise the actual packaged service and its managed protocol on each release OS."""

import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from queue import Queue
import subprocess
import tarfile
import tempfile
from threading import Event, Thread


def verify(binary, directory):
    release_first = Event()
    waiting = Event()

    class Mem0(BaseHTTPRequestHandler):
        def do_POST(self):
            assert self.headers["X-API-Key"] == "fixture-only"
            request = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            if self.path == "/search":
                scope = request["filters"]["user_id"]
                query = request["query"]
                if query == "first":
                    waiting.set()
                    assert release_first.wait(4)
                data = {"results": [{"user_id": scope, "memory": f"for {query}"}]}
            elif self.path == "/memories":
                assert request["user_id"].startswith("atelier-project-")
                data = {}
            else:
                raise AssertionError(self.path)
            self.send_response(200)
            self.end_headers()
            self.wfile.write(json.dumps(data).encode())

        def log_message(self, *_):
            pass

    with ThreadingHTTPServer(("127.0.0.1", 0), Mem0) as server:
        Thread(target=server.serve_forever, daemon=True).start()
        (directory / "atelier-memory.json").write_text(json.dumps({
            "enabled": True,
            "endpoint": f"http://127.0.0.1:{server.server_port}",
            "credentialRef": "MEM0_TEST_KEY",
        }), encoding="utf-8")
        try:
            with subprocess.Popen(
                [str(binary), "serve", str(directory), "--managed-stdio"],
                stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True, encoding="utf-8",
            ) as child:
                replies = Queue()

                def read_replies():
                    for line in child.stdout:
                        replies.put(json.loads(line))

                Thread(target=read_replies, daemon=True).start()
                try:
                    ready = replies.get(timeout=10)
                    assert ready["protocolVersion"] == 1
                    assert ready["credentialRef"] == "MEM0_TEST_KEY"

                    def send(id_, method, body):
                        child.stdin.write(json.dumps({
                            "id": id_, "method": method, "body": body, "credential": "fixture-only",
                        }) + "\n")
                        child.stdin.flush()

                    send(10, "context", {"projectId": "project-first", "query": "first"})
                    assert waiting.wait(4)
                    send(11, "context", {"projectId": "project-second", "query": "second"})
                    second = replies.get(timeout=4)
                    assert second["id"] == 11 and second["body"]["projectFacts"] == ["for second"]
                    release_first.set()
                    first = replies.get(timeout=4)
                    assert first["id"] == 10 and first["body"]["projectFacts"] == ["for first"]
                    send(12, "capture", {
                        "kind": "fact", "projectId": "project-second", "text": "record",
                        "sessionId": "smoke", "turn": 1,
                    })
                    assert replies.get(timeout=4)["status"] == 204
                    child.stdin.close()
                    assert child.wait(timeout=4) == 0
                finally:
                    release_first.set()
                    if child.poll() is None:
                        child.kill()
        finally:
            server.shutdown()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        directory = Path(temp)
        with tarfile.open(args.archive) as archive:
            binary = next(entry for entry in archive.getmembers()
                          if entry.name in ("mem0/bin/atelier-mem0", "mem0/bin/atelier-mem0.exe"))
            archive.extract(binary, directory, filter="data")
        verify(directory / binary.name, directory)
    print("Managed Mem0 package is ready and correctly correlates concurrent replies.")


if __name__ == "__main__":
    main()
