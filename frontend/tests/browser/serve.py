from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


class TestWebServer(ThreadingHTTPServer):
    # Hai trang có thể tải các tệp CSS và JS đồng thời khi chạy Playwright.
    request_queue_size = 64


root = Path(__file__).resolve().parents[2]
handler = partial(SimpleHTTPRequestHandler, directory=root)
with TestWebServer(("127.0.0.1", 5500), handler) as server:
    server.serve_forever()
