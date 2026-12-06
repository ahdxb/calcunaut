"""Run the production browser regression page in isolated Chromium profiles."""
import os
import shutil
import subprocess
import sys
import tempfile
import time
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Event, Thread
from urllib.parse import urlparse

ROOT = Path(__file__).resolve().parents[1]
CHROME = (os.environ.get("CHROME_BIN") or shutil.which("google-chrome")
          or shutil.which("chromium") or "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
RESULT_PATH = "/tests/pixel-grid-result"


def check(dpr):
    finished = Event()
    results = []

    class Handler(SimpleHTTPRequestHandler):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, directory=ROOT, **kwargs)

        def log_message(self, *args):
            pass

        def do_POST(self):
            if urlparse(self.path).path != RESULT_PATH:
                self.send_error(404)
                return
            size = int(self.headers.get("Content-Length", 0))
            if not 0 < size <= 8192:
                self.send_error(400)
                return
            results.append(self.rfile.read(size).decode())
            self.send_response(204)
            self.end_headers()
            finished.set()

    with ThreadingHTTPServer(("127.0.0.1", 0), Handler) as server, tempfile.TemporaryDirectory() as profile:
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        url = f"http://127.0.0.1:{server.server_port}/tests/pixel-grid.html?report=1&dpr={dpr}"
        cmd = [CHROME, "--headless", "--no-first-run", "--mute-audio", "--disable-background-networking",
               "--disable-renderer-backgrounding", "--disable-background-timer-throttling",
               "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1",
               f"--user-data-dir={profile}", f"--force-device-scale-factor={dpr}", url]
        try:
            with subprocess.Popen(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL) as browser:
                try:
                    deadline = time.monotonic() + 75
                    while not finished.wait(0.25):
                        if browser.poll() is not None:
                            raise RuntimeError(f"Chrome exited with status {browser.returncode}")
                        if time.monotonic() >= deadline:
                            raise RuntimeError("Timed out waiting for the browser test")
                finally:
                    browser.terminate()
                    try:
                        browser.wait(timeout=5)
                    except subprocess.TimeoutExpired:
                        browser.kill()
        finally:
            server.shutdown()
            thread.join()
    if results != ["PASS"]:
        raise RuntimeError("; ".join(results))
    print(f"Browser pixel grid passed at {dpr}x", flush=True)


if __name__ == "__main__":
    try:
        for density in (1.25, 2):
            check(density)
    except (OSError, RuntimeError) as error:
        sys.exit(str(error))
