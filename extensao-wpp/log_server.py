# -*- coding: utf-8 -*-
"""Servidor de log da extensão Exportador de Listas.

A extensão (rodando no WhatsApp Web) faz POST /log aqui; este servidor anexa
tudo em log_extensao.txt. O agente lê esse arquivo em tempo real (tail) para
diagnosticar a exportação ao vivo enquanto o usuário tenta.

Uso:  python log_server.py     (porta 8765)
Log:  extensao-wpp/log_extensao.txt
"""
import json
import os
from datetime import datetime
from http.server import BaseHTTPRequestHandler, HTTPServer

ARQUIVO = os.path.join(os.path.dirname(os.path.abspath(__file__)), "log_extensao.txt")


class Handler(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "POST, GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")

    def do_OPTIONS(self):
        self.send_response(204)
        self._cors()
        self.end_headers()

    def do_POST(self):
        if self.path != "/log":
            self.send_response(404); self.end_headers(); return
        tam = int(self.headers.get("Content-Length", 0))
        try:
            dado = json.loads(self.rfile.read(tam) or b"{}")
        except Exception:
            dado = {"msg": "(não-json)"}
        linha = f"[{datetime.now().strftime('%H:%M:%S')}] {dado.get('msg','')}" \
                + (f" {json.dumps(dado.get('dados'), ensure_ascii=False)[:1200]}"
                   if dado.get("dados") is not None else "")
        with open(ARQUIVO, "a", encoding="utf-8") as f:
            f.write(linha + "\n")
        self.send_response(200)
        self._cors()
        self.end_headers()
        self.wfile.write(b"ok")

    def do_GET(self):
        self.send_response(200)
        self._cors()
        self.send_header("Content-Type", "text/plain; charset=utf-8")
        self.end_headers()
        if os.path.isfile(ARQUIVO):
            with open(ARQUIVO, "rb") as f:
                self.wfile.write(f.read()[-50000:])
        else:
            self.wfile.write(b"(sem logs ainda)")

    def log_message(self, *a):  # silencia o log padrão do http.server
        pass


if __name__ == "__main__":
    srv = HTTPServer(("127.0.0.1", 8765), Handler)
    print("Servidor de log em http://127.0.0.1:8765 — log em", ARQUIVO, flush=True)
    srv.serve_forever()
