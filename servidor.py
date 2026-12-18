"""Second Brain 3D - modo segundo plano (observador + servidor local).

O que faz:
  - Observa o vault e regrava data.js quando uma nota muda (reaproveita gerar.observar).
  - Serve esta pasta por HTTP, para o PC (e o celular, se --lan) abrirem o app.

Como usar (comandos prontos):
  python servidor.py                  # so neste PC: http://127.0.0.1:8765/
  python servidor.py --lan            # tambem na rede local (celular no mesmo Wi-Fi)
  python servidor.py --vault "D:\\vault" --porta 9000
  Sem janela: de dois cliques em segundo-plano.vbs (veja o arquivo).
  Parar: segundo-plano-parar.bat

Perguntas rapidas:
  - Por que 127.0.0.1 por padrao? Com --lan qualquer aparelho da sua rede le as
    notas resumidas em data.js. Ligue so em rede de casa/confiavel.
  - Syncthing entra onde? Sincroniza a pasta do vault entre os aparelhos; este
    script roda no PC que tem o vault e o celular acessa pelo endereco mostrado.
  - Porta ocupada? O script avisa e sai; troque com --porta.
"""
import argparse
import functools
import http.server
import socket
import sys
import threading
from pathlib import Path

import gerar

PASTA = Path(__file__).resolve().parent


class _Handler(http.server.SimpleHTTPRequestHandler):
    """Servidor estatico sem cache (a pagina precisa ver o data.js novo) e sem log."""

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, *args):  # silencia o log (nao ha janela no segundo plano)
        pass


def _ip_local() -> str:
    """IP do PC na rede local, so para mostrar o endereco que o celular deve usar."""
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("10.255.255.255", 1))  # nao envia nada; so descobre a interface
            return s.getsockname()[0]
    except OSError:
        return "127.0.0.1"


def main() -> int:
    p = argparse.ArgumentParser(description="Observador + servidor do Second Brain 3D.")
    p.add_argument("--vault", type=Path, default=gerar.VAULT_PADRAO)
    p.add_argument("--porta", type=int, default=8765)
    p.add_argument("--lan", action="store_true", help="aceita conexoes da rede local")
    p.add_argument("--intervalo", type=float, default=2.0)
    a = p.parse_args()

    if not a.vault.is_dir():
        print(f"Vault nao encontrado: {a.vault}", file=sys.stderr)
        return 1

    host = "0.0.0.0" if a.lan else "127.0.0.1"
    handler = functools.partial(_Handler, directory=str(PASTA))
    try:
        servidor = http.server.ThreadingHTTPServer((host, a.porta), handler)
    except OSError as erro:
        print(f"Porta {a.porta} indisponivel: {erro}", file=sys.stderr)
        return 1

    # Observador em thread paralela; daemon = morre junto com o processo.
    threading.Thread(target=gerar.observar, args=(a.vault, PASTA, a.intervalo),
                     daemon=True).start()

    print(f"PC:      http://127.0.0.1:{a.porta}/index.html", flush=True)
    if a.lan:
        print(f"Celular: http://{_ip_local()}:{a.porta}/index.html", flush=True)
    try:
        servidor.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
