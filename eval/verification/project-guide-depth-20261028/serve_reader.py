"""仅在本机提供讲义预览；显式固定Windows下的SVG媒体类型。"""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from functools import partial
from pathlib import Path

root = Path(__file__).resolve().parents[3] / 'assets/guides/globex'
class ReaderHandler(SimpleHTTPRequestHandler):
    extensions_map = {**SimpleHTTPRequestHandler.extensions_map, '.svg': 'image/svg+xml'}

ThreadingHTTPServer(('127.0.0.1', 18773), partial(ReaderHandler, directory=str(root))).serve_forever()
