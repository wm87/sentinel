"""Liefert den fertigen Build aus dist/ aus. Wird über launch.json gestartet und braucht nur Python."""

import os
import sys
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

DIST = Path(__file__).resolve().parent.parent / "dist"
PORT = int(os.environ.get("PORT") or 4173)


class Handler(SimpleHTTPRequestHandler):
    # Windows holt Dateitypen aus der Registry. Steht dort für .js etwas Falsches, bleibt die Seite leer.
    extensions_map = {
        **SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript",
        ".mjs": "text/javascript",
        ".css": "text/css",
        ".woff2": "font/woff2",
    }

    def end_headers(self):
        # Nach einem neuen Build genügt Neuladen, der Browser zeigt nie einen alten Stand.
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


class Server(ThreadingHTTPServer):
    # Unter Windows könnten sich sonst zwei Server unbemerkt denselben Port teilen.
    allow_reuse_address = os.name != "nt"


if __name__ == "__main__":
    if not (DIST / "index.html").is_file():
        sys.exit(f"{DIST} enthält keinen Build. Zuerst bauen, siehe README.")
    try:
        server = Server(("127.0.0.1", PORT), partial(Handler, directory=DIST))
    except OSError as error:
        sys.exit(f"Port {PORT} ist nicht frei: {error}")
    print(f"SENTINEL läuft auf http://127.0.0.1:{PORT}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
