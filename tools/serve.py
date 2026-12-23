"""Local preview and Playwright server. Production uses GitHub Pages."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from functools import partial
import sys


class PreviewServer(ThreadingHTTPServer):
    # Several browser contexts may load all the script modules at once.
    request_queue_size = 128


if __name__ == "__main__":
    root = Path(__file__).resolve().parents[1]
    port = int(sys.argv[1]) if len(sys.argv) == 2 else 8000
    handler = partial(SimpleHTTPRequestHandler, directory=str(root))
    with PreviewServer(("127.0.0.1", port), handler) as server:
        print(f"http://127.0.0.1:{port}/", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass
