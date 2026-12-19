"""Second Brain 3D - app do PC (ponto de entrada do .exe).

O que faz:
  - Sobe o observador + servidor (servidor.py) na rede local, para o PC e o celular.
  - Abre o app numa janela do Edge/Chrome (sem barra de endereço).
  - Fechou a janela, o app encerra junto (sem processo escondido).

Como usar (comandos prontos):
  python app_pc.py                       # roda direto, sem gerar o .exe
  python app_pc.py --vault "D:\\vault"   # outro vault
  construir_exe.bat                      # gera dist\\SecondBrain3D\\SecondBrain3D.exe

Perguntas rápidas:
  - O celular acessa quando? Só enquanto o app do PC estiver aberto (o servidor é ele).
  - Onde ficam os dados? Em data.js ao lado do app (pasta _internal no .exe).
  - Precisa de Python instalado? No .exe não.
"""
import os
import subprocess
import sys
import tempfile
import threading
import time
import urllib.request
from pathlib import Path

import servidor

PORTA = int(os.environ.get("SB3D_PORTA", "8765"))  # SB3D_PORTA troca a porta (ex.: testes)
URL = f"http://127.0.0.1:{PORTA}/index.html"


def _navegador() -> str | None:
    """Acha o Edge ou o Chrome nos caminhos padrão do Windows."""
    pastas = [os.environ.get(v) for v in ("ProgramFiles(x86)", "ProgramFiles", "LocalAppData")]
    relativos = [r"Microsoft\Edge\Application\msedge.exe", r"Google\Chrome\Application\chrome.exe"]
    for rel in relativos:
        for pasta in pastas:
            if pasta and (Path(pasta) / rel).is_file():
                return str(Path(pasta) / rel)
    return None


def _esperar_servidor(tentativas: int = 50) -> bool:
    """Espera o servidor responder (até ~10 s) antes de abrir a janela."""
    for _ in range(tentativas):
        try:
            urllib.request.urlopen(URL, timeout=1).close()
            return True
        except OSError:
            time.sleep(0.2)
    return False


def main() -> int:
    # Servidor em thread; --lan sempre ligado para o celular (rede de casa).
    sys.argv = [sys.argv[0], "--lan", "--porta", str(PORTA)] + sys.argv[1:]
    threading.Thread(target=servidor.main, daemon=True).start()
    if not _esperar_servidor():
        return 1

    nav = _navegador()
    if nav is None:  # sem Edge/Chrome: abre no navegador padrão e fica rodando
        os.startfile(URL)
        threading.Event().wait()
        return 0

    # Perfil próprio: assim o navegador abre uma instância nova e este processo só
    # continua até a janela fechar (sem isso ele entrega a janela a outra e sai na hora).
    perfil = Path(tempfile.gettempdir()) / "SecondBrain3D-perfil"
    subprocess.run([nav, f"--app={URL}", f"--user-data-dir={perfil}", "--no-first-run"])
    return 0


if __name__ == "__main__":
    code = main()
    os._exit(code)  # encerra mesmo com as threads do servidor ainda de pé
