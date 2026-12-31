#!/usr/bin/env python3
"""Local dev server: serves web/ as the document root at localhost:8000,
while mounting the top-level data/ directory at /realdata/.
"""
import http.server
import json
import profile_store
import os
import posixpath
import sys
import urllib.parse

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
WEB_DIR = os.path.join(ROOT, 'web')
DATA_DIR = os.path.join(ROOT, 'data')


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=WEB_DIR, **kwargs)

    def allowed(self):
        port = self.server.server_port
        return self.headers.get('Host') in (f'localhost:{port}', f'127.0.0.1:{port}')

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Frame-Options', 'DENY')
        super().end_headers()

    def do_GET(self):
        if not self.allowed():
            return self.send_error(403)
        if self.path == '/' and (profile_store.profile.exists() or not os.path.exists(DATA_DIR)):
            self.send_response(302)
            self.send_header('Location', '/?personal=1' if profile_store.profile.exists() else '/setup.html')
            self.end_headers()
            return
        if self.path != '/api/plan':
            return super().do_GET()
        try:
            payload = json.dumps(profile_store.read()).encode()
        except (OSError, ValueError):
            return self.send_error(500)
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_POST(self):
        if (not self.allowed() or self.path != '/api/plan'
                or self.headers.get('Origin') != 'http://' + self.headers['Host']
                or self.headers.get_content_type() != 'application/json'):
            return self.send_error(403)
        try:
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 2000000:
                return self.send_error(413)
            plan = json.loads(self.rfile.read(length))
            if not profile_store.save(plan):
                return self.send_error(409)
        except (ValueError, KeyError, TypeError, AttributeError, OverflowError, RecursionError):
            return self.send_error(400)
        except OSError:
            return self.send_error(500)
        self.send_response(204)
        self.end_headers()

    def translate_path(self, path):
        parsed = path.split('?', 1)[0].split('#', 1)[0]
        parsed = urllib.parse.unquote(parsed)
        normalized = posixpath.normpath(parsed)
        parts = [p for p in normalized.split('/') if p and p not in (os.curdir, os.pardir)]

        if parts[:1] == ['realdata']:
            base = DATA_DIR
            parts = parts[1:]
        else:
            base = WEB_DIR

        result = base
        for part in parts:
            result = os.path.join(result, part)
        if parsed.endswith('/'):
            result += '/'
        return result


def main():
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    server = http.server.ThreadingHTTPServer(('127.0.0.1', port), Handler)
    print(f"Serving web/ at http://localhost:{port}/  (data/ mounted at /realdata/)")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass


if __name__ == '__main__':
    main()
