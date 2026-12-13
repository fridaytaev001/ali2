"""
Contract stub for server/fastpan2_server.py: accepts the same multipart POST
/generate and returns a fixed MP4. For wiring tests only (no model, no GPU).
It saves the last request to .data/mock-last-request.bin so you can inspect
exactly what Afterplay would send to FastPAN2.

  python3 scripts/mock_fastpan2.py 8765
"""
import os
import sys
from http.server import BaseHTTPRequestHandler, HTTPServer

ROOT = os.path.join(os.path.dirname(__file__), "..")
CLIP = os.path.join(ROOT, "public", "demo", "alt-pass.mp4")


class H(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b'{"ok": true, "model": "mock"}')

    def do_POST(self):
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        os.makedirs(os.path.join(ROOT, ".data"), exist_ok=True)
        with open(os.path.join(ROOT, ".data", "mock-last-request.bin"), "wb") as f:
            f.write(body)
        for field in (b'name="prompt"', b'name="image"', b'name="num_frames"'):
            if field not in body:
                self.send_response(400)
                self.end_headers()
                self.wfile.write(b"missing " + field)
                return
        data = open(CLIP, "rb").read()
        self.send_response(200)
        self.send_header("Content-Type", "video/mp4")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


HTTPServer(("0.0.0.0", int(sys.argv[1] if len(sys.argv) > 1 else 8765)), H).serve_forever()
