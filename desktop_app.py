"""TradeVan — desktop entry point.

PyInstaller bundles this into a single Windows .exe. It runs the Flask
backend on a background thread and shows the app in a native window
(pywebview, using the Edge WebView2 runtime built into Windows).
Closing the window quits the app. There is no console window.

PAPER ONLY — it never places a real order and never needs a private key.
"""
import threading
import time
import urllib.request

import webview

from webui.app import app, start_background

HOST = "127.0.0.1"
PORT = 5000
URL = f"http://{HOST}:{PORT}"


def _serve():
    app.run(host=HOST, port=PORT, debug=False, use_reloader=False, threaded=True)


def _wait_for_server(timeout=30):
    deadline = time.time() + timeout
    while time.time() < deadline:
        try:
            urllib.request.urlopen(f"{URL}/api/state", timeout=1)
            return True
        except Exception:
            time.sleep(0.25)
    return False


def main():
    threading.Thread(target=_serve, daemon=True).start()
    start_background()
    _wait_for_server()
    webview.create_window("TradeVan", URL, width=1340, height=900,
                          min_size=(960, 640))
    webview.start()


if __name__ == "__main__":
    main()
