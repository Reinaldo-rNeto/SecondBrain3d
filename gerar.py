"""
gerar.py — lê um vault do Obsidian e gera os dados do Second Brain 3D.

O que faz:
    Percorre as notas .md do vault e grava data.json e data.js com SÓ metadados:
    título, área (primeira pasta), tags, status, data de alteração, se é hub,
    ligações entre notas, projetos ativos, sessões do memory.md e o histórico
    de notas alteradas nos últimos 30 dias. Do texto, só grava um "resumo" curto
    (até 140 caracteres: o campo description ou a primeira linha do corpo), usado
    na lista da categoria; o resto do texto nunca é gravado.

Como usar (na pasta do projeto):
    python gerar.py
    python gerar.py --vault "C:\\Users\\kingo\\Documents\\Reynas" --saida .
    python gerar.py --observar                   (fica rodando; data.js acompanha o vault)
    python -m unittest discover -s tests -v      (testes, sobre exemplo/)

Depois abra o index.html no navegador.

Perguntas rápidas:
- Precisa instalar algo? Não. Só biblioteca padrão do Python 3.9+.
- Por que gera data.js além do data.json? A página abre por file://, onde o
  navegador bloqueia fetch(). Um <script src="data.js"> funciona.
- O script altera o vault? Não. Só lê.
- O que é ignorado? As pastas em PASTAS_IGNORADAS, qualquer pasta que comece
  com ponto e arquivos com nome de segredo (ARQUIVOS_IGNORADOS).
- Como vira hub? Nota com a tag "hub" no frontmatter.
- O que é um link não resolvido? Um [[alvo]] que não bate com nenhuma nota
  (nem por nome, caminho, título ou alias). Ele é só contado e listado.
"""
from __future__ import annotations

import argparse
import fnmatch
import json
import os
import re
import sys
import time
from collections import Counter
from datetime import date, datetime, timedelta
from pathlib import Path
from urllib.parse import quote

# --- Configuração --------------------------------------------------------------

VAULT_PADRAO = Path(r"C:\Users\kingo\Documents\Reynas")

# Pastas que nunca entram (além de qualquer pasta que comece com ponto).
PASTAS_IGNORADAS = {".claude", ".claude-estado", ".obsidian", ".stfolder", ".git",
                    ".trash", "setup-claude-code"}

# Nomes de arquivo que parecem guardar segredo: nunca entram.
ARQUIVOS_IGNORADOS = ["chave*", "senha*", "*credenc*", "*token*", "*secret*",
                      ".env*", "*.key", "*.pem"]

# Áreas conhecidas: id da pasta -> (nome exibido, cor). Fora daqui fica cinza.
AREAS = {
    "projetos": ("Projetos", "#FF7A59"),
    "dados": ("Dados", "#4895EF"),
    "sistemas": ("Sistemas", "#4CC9F0"),
    "pesquisa": ("Pesquisa", "#9D8DF1"),
    "seguranca": ("Segurança", "#EF476F"),
    "pessoal": ("Pessoal", "#80ED99"),
    "diario": ("Diário", "#8A94A6"),
    "inbox": ("Inbox", "#7C8799"),
    "arquivo": ("Arquivo", "#5F6878"),
    "Clippings": ("Clippings", "#6E788A"),
    "outros": ("Outros", "#6B7385"),
}
COR_PADRAO = "#6B7385"

LIMITE_SESSOES = 10
LIMITE_TEXTO_SESSAO = 160

# [[alvo]], [[alvo|apelido]], [[alvo#seção]], [[alvo#seção|apelido]]
RE_LINK = re.compile(r"\[\[([^\]\|#\n]+)(?:#[^\]\|\n]*)?(?:\|[^\]\n]*)?\]\]")
# Versão para limpar texto de sessão: fica o apelido, ou o alvo.
RE_LINK_TEXTO = re.compile(r"\[\[([^\]\|#\n]+)(?:#[^\]\|\n]*)?(?:\|([^\]\n]*))?\]\]")
RE_DATA = re.compile(r"^\d{4}-\d{2}-\d{2}$")
# Código em bloco (``` ou ~~~, também indentado dentro de lista) e inline
# (`...`): o que tem dentro não é link.
RE_BLOCO_CODIGO = re.compile(r"^[ \t]*(```|~~~).*?^[ \t]*\1[^\n]*$", re.DOTALL | re.MULTILINE)
RE_CODIGO_INLINE = re.compile(r"`[^`\n]*`")
# Anexos (![[imagem.png]]) não são notas.
EXTENSOES_ANEXO = {".png", ".jpg", ".jpeg", ".gif", ".svg", ".webp", ".pdf",
                   ".mp4", ".mp3", ".canvas", ".excalidraw"}


# --- Leitura do vault ----------------------------------------------------------

def _ignorar_arquivo(nome: str) -> bool:
    """True se o nome do arquivo bate com algum padrão de segredo."""
    baixo = nome.lower()
    return any(fnmatch.fnmatch(baixo, p) for p in ARQUIVOS_IGNORADOS)


def _listar_md(vault: Path) -> list[Path]:
    """Lista os .md do vault, já sem as pastas e arquivos ignorados."""
    achados = []
    for raiz, pastas, arquivos in os.walk(vault):
        # Poda in-place: os.walk não entra nas pastas removidas daqui.
        pastas[:] = [p for p in pastas if p not in PASTAS_IGNORADAS and not p.startswith(".")]
        for nome in arquivos:
            if nome.lower().endswith(".md") and not _ignorar_arquivo(nome):
                achados.append(Path(raiz) / nome)
    return achados


def _ler(arquivo: Path) -> str:
    """
    Lê o arquivo como UTF-8. Se não for UTF-8 válido (notas antigas salvas
    no padrão do Windows), lê como cp1252 para não perder os acentos.
    """
    bruto = arquivo.read_bytes()
    try:
        return bruto.decode("utf-8-sig")
    except UnicodeDecodeError:
        return bruto.decode("cp1252", errors="replace")


def _sem_codigo(texto: str) -> str:
    """Remove blocos ``` / ~~~ e `código inline`, onde [[...]] não é link."""
    texto = RE_BLOCO_CODIGO.sub("", texto)
    return RE_CODIGO_INLINE.sub("", texto)


def _sem_aspas(valor: str) -> str:
    valor = valor.strip()
    if len(valor) >= 2 and valor[0] == valor[-1] and valor[0] in "\"'":
        return valor[1:-1]
    return valor


def _lista_inline(valor: str) -> list[str]:
    """Converte '[a, "b"]' em ['a', 'b']."""
    miolo = valor.strip()[1:-1]
    return [_sem_aspas(v) for v in miolo.split(",") if v.strip()]


def _frontmatter(texto: str) -> dict:
    """
    Parser mínimo do frontmatter YAML (só o que o vault usa):
    chave: valor, chave: [lista], e listas com '  - item'.
    """
    linhas = texto.splitlines()
    if not linhas or linhas[0].strip() != "---":
        return {}
    campos: dict = {}
    chave_atual = None
    for linha in linhas[1:]:
        if linha.strip() == "---":
            break
        item = re.match(r"^\s+-\s+(.*)$", linha)
        if item and chave_atual:
            if not isinstance(campos.get(chave_atual), list):
                campos[chave_atual] = []
            campos[chave_atual].append(_sem_aspas(item.group(1)))
            continue
        par = re.match(r"^([A-Za-z_][\w-]*):\s*(.*)$", linha)
        if par:
            chave_atual, valor = par.group(1), par.group(2).strip()
            if valor.startswith("[") and valor.endswith("]") and not valor.startswith("[["):
                campos[chave_atual] = _lista_inline(valor)
            else:
                campos[chave_atual] = _sem_aspas(valor) if valor else None
    return campos


def _como_lista(valor) -> list[str]:
    if valor is None:
        return []
    if isinstance(valor, list):
        return [v for v in valor if v]
    return [valor] if valor else []


def _normalizar(alvo: str) -> str:
    """Forma de comparação de nomes: minúsculo, barra normal, sem .md."""
    alvo = alvo.strip().replace("\\", "/").lower()
    return alvo[:-3] if alvo.endswith(".md") else alvo


def _alvos(texto: str) -> list[str]:
    """Alvos dos [[links]] do texto, sem anexos."""
    alvos = []
    for m in RE_LINK.finditer(texto):
        alvo = m.group(1).strip()
        if alvo and Path(alvo).suffix.lower() not in EXTENSOES_ANEXO:
            alvos.append(alvo)
    return alvos


def _limpar_links(texto: str) -> str:
    """Troca [[alvo|apelido]] por apelido e [[alvo]] por alvo."""
    return RE_LINK_TEXTO.sub(lambda m: (m.group(2) or m.group(1)).strip(), texto)


def _resumo(texto: str, fm: dict, limite: int = 140) -> str:
    """
    Breve descrição da nota para a lista da categoria: o campo "description" do
    frontmatter, ou a primeira linha de texto do corpo (sem título, lista, citação,
    tabela, imagem ou código). Links [[x|y]] viram texto; corta em `limite` caracteres.
    """
    desc = fm.get("description")
    if isinstance(desc, str) and desc.strip():
        bruto = desc
    else:
        linhas = texto.splitlines()
        inicio = 0
        if linhas and linhas[0].strip() == "---":  # pula o frontmatter
            for i, linha in enumerate(linhas[1:], start=1):
                if linha.strip() == "---":
                    inicio = i + 1
                    break
        bruto = ""
        corpo = _sem_codigo("\n".join(linhas[inicio:]))
        for linha in corpo.splitlines():
            s = linha.strip()
            if not s or s[0] in "#>|!-*+=<" or s.startswith(("---", "```", "[!", "![[")):
                continue
            bruto = s
            break
    limpo = re.sub(r"\s+", " ", re.sub(r"[*_~]+", "", _limpar_links(bruto))).strip()
    return limpo if len(limpo) <= limite else limpo[: limite - 1].rstrip() + "…"


def _secao(texto: str, titulo_prefixo: str) -> list[str]:
    """Linhas de uma seção '## <titulo_prefixo>...' até o próximo '## '."""
    dentro, linhas = False, []
    for linha in texto.splitlines():
        if linha.startswith("## "):
            if dentro:
                break
            dentro = linha[3:].strip().lower().startswith(titulo_prefixo.lower())
            continue
        if dentro:
            linhas.append(linha)
    return linhas


def _sessoes(vault: Path) -> list[dict]:
    """Sessões do memory.md: '- data · feito · próximo: ...', mais recentes primeiro."""
    arquivo = vault / "memory.md"
    if not arquivo.exists():
        return []
    sessoes = []
    for linha in _secao(_ler(arquivo), "Registro de Sessões"):
        if not linha.startswith("- "):
            continue
        partes = [p.strip() for p in linha[2:].split(" · ")]
        if len(partes) < 2 or not RE_DATA.match(partes[0]):
            continue
        proximo = ""
        if len(partes) > 2 and partes[-1].lower().startswith("próximo:"):
            proximo = partes.pop().split(":", 1)[1].strip()
        feito = " · ".join(partes[1:])
        sessoes.append({
            "data": partes[0],
            "feito": _limpar_links(feito)[:LIMITE_TEXTO_SESSAO],
            "proximo": _limpar_links(proximo)[:LIMITE_TEXTO_SESSAO],
        })
    # Ordenação estável: na mesma data, a linha que veio depois no arquivo vem antes.
    sessoes.reverse()
    sessoes.sort(key=lambda s: s["data"], reverse=True)
    return sessoes[:LIMITE_SESSOES]


def _projetos_ativos(vault: Path) -> list[str]:
    """Primeiro [[link]] de cada item da seção '## Ativos' de projetos/index.md."""
    arquivo = vault / "projetos" / "index.md"
    if not arquivo.exists():
        return []
    ativos = []
    for linha in _secao(_ler(arquivo), "Ativos"):
        if linha.startswith("- "):
            alvos = _alvos(linha)
            if alvos:
                ativos.append(alvos[0])
    return ativos


# --- Montagem dos dados --------------------------------------------------------

def gerar(vault: Path, hoje: date | None = None) -> dict:
    """Lê o vault e devolve o dicionário de dados (só metadados)."""
    vault = Path(vault)
    hoje = hoje or date.today()
    nome_vault = vault.name

    # 1. Notas e seus metadados (o texto fica só em memória, para achar links).
    notas, textos, aliases = [], {}, {}
    for arquivo in _listar_md(vault):
        rel = arquivo.relative_to(vault).with_suffix("").as_posix()
        texto = _ler(arquivo)
        fm = _frontmatter(texto)
        tags = [t.lstrip("#") for t in _como_lista(fm.get("tags"))]
        partes = rel.split("/")
        area = partes[0] if len(partes) > 1 else "outros"
        mtime = int(arquivo.stat().st_mtime)  # segundos: a página mostra "há 39 min"
        alterada = datetime.fromtimestamp(mtime).date()
        notas.append({
            "id": rel,
            "titulo": fm.get("title") or arquivo.stem,
            "area": area,
            "tags": tags,
            "hub": "hub" in (t.lower() for t in tags),
            "status": fm.get("status") or None,
            "resumo": _resumo(texto, fm),
            "alterada": alterada.isoformat(),
            "mtime": mtime,
            "grau": 0,
            "obsidian": f"obsidian://open?vault={quote(nome_vault, safe='')}"
                        f"&file={quote(rel, safe='')}",
        })
        textos[rel] = texto
        aliases[rel] = _como_lista(fm.get("aliases"))

    # 2. Índice de nomes para resolver links. Como o Obsidian, caminho mais
    #    curto ganha em caso de nome repetido; nome do arquivo antes de alias.
    notas.sort(key=lambda n: (n["id"].count("/"), n["id"].lower()))
    indice: dict[str, str] = {}
    for n in notas:
        indice.setdefault(_normalizar(n["id"]), n["id"])
    for n in notas:
        indice.setdefault(_normalizar(n["id"].split("/")[-1]), n["id"])
    for n in notas:
        for nome in [n["titulo"], *aliases[n["id"]]]:
            indice.setdefault(_normalizar(nome), n["id"])

    # 3. Ligações: pares únicos sem direção, sem autolink.
    pares, nao_resolvidos = set(), set()
    for n in notas:
        for alvo in _alvos(_sem_codigo(textos[n["id"]])):
            destino = indice.get(_normalizar(alvo))
            if destino is None:
                nao_resolvidos.add(alvo)
            elif destino != n["id"]:
                pares.add(tuple(sorted((n["id"], destino))))
    textos.clear()  # o texto não é mais necessário

    grau = Counter()
    for a, b in pares:
        grau[a] += 1
        grau[b] += 1
    for n in notas:
        n["grau"] = grau[n["id"]]

    # 4. Áreas: conhecidas primeiro, na ordem de AREAS; depois as demais.
    contagem = Counter(n["area"] for n in notas)
    ordem = [a for a in AREAS if a in contagem] + sorted(a for a in contagem if a not in AREAS)
    areas = [{
        "id": a,
        "nome": AREAS.get(a, (a.capitalize(), COR_PADRAO))[0],
        "cor": AREAS.get(a, (a.capitalize(), COR_PADRAO))[1],
        "notas": contagem[a],
    } for a in ordem]

    # 5. Histórico de alterações.
    por_dia = Counter(n["alterada"] for n in notas)
    dias = [hoje - timedelta(days=i) for i in range(29, -1, -1)]
    alteradas_30d = [{"dia": d.isoformat(), "n": por_dia[d.isoformat()]} for d in dias]
    alteradas_7d = sum(x["n"] for x in alteradas_30d[-7:])

    return {
        "gerado_em": datetime.now().isoformat(timespec="seconds"),
        "vault": nome_vault,
        "areas": areas,
        "notas": notas,
        "links": [list(p) for p in sorted(pares)],
        "nao_resolvidos": sorted(nao_resolvidos, key=str.lower),
        "projetos_ativos": _projetos_ativos(vault),
        "sessoes": _sessoes(vault),
        "alteradas_30d": alteradas_30d,
        "alteradas_7d": alteradas_7d,
    }


def salvar(dados: dict, saida: Path) -> None:
    """Grava data.json (para inspeção) e data.js (o que a página carrega)."""
    saida = Path(saida)
    saida.mkdir(parents=True, exist_ok=True)
    texto = json.dumps(dados, ensure_ascii=False, indent=1)
    _gravar_atomico(saida / "data.json", texto)
    _gravar_atomico(saida / "data.js", f"window.VAULT_DATA = {texto};\n")


def _gravar_atomico(destino: Path, texto: str) -> None:
    """Grava num .tmp ao lado e troca com os.replace: quem lê (a página) nunca
    pega o arquivo pela metade. No Windows o replace falha se o navegador estiver
    lendo naquele instante, então tenta de novo algumas vezes."""
    tmp = destino.with_name(destino.name + ".tmp")
    tmp.write_text(texto, encoding="utf-8")
    for tentativa in range(5):
        try:
            os.replace(tmp, destino)
            return
        except PermissionError:
            if tentativa == 4:
                raise
            time.sleep(0.05)


def assinatura(vault: Path) -> tuple:
    """Retrato barato do vault: (caminho, mtime_ns, tamanho) de cada .md listado.
    Se criar, editar, renomear ou remover nota, o retrato muda."""
    itens = []
    for arq in _listar_md(Path(vault)):
        try:
            st = arq.stat()
        except OSError:
            continue  # sumiu entre a listagem e o stat
        itens.append((arq.relative_to(vault).as_posix(), st.st_mtime_ns, st.st_size))
    return tuple(sorted(itens))


def observar(vault: Path, saida: Path, intervalo: float = 2.0, parar=None) -> None:
    """Gera uma vez e depois regrava data.js só quando a assinatura do vault muda.
    Nunca derruba o processo por erro de um ciclo (vault sumindo, arquivo travado).
    parar: função sem argumentos; quando devolve True o laço termina."""
    ultima = None
    while not (parar and parar()):
        try:
            atual = assinatura(vault)
            if atual != ultima and Path(vault).is_dir():
                dados = gerar(Path(vault))
                salvar(dados, saida)
                ultima = atual
                print(f"{datetime.now():%H:%M:%S} regerado: {len(dados['notas'])} notas, "
                      f"{len(dados['links'])} ligações", flush=True)
            # Batimento: a página lê vivo.js para saber que o observador está ligado,
            # já que data.js só muda quando o vault muda.
            if Path(saida).is_dir():
                _gravar_atomico(Path(saida) / "vivo.js",
                                f"window.SB_VIVO = {time.time_ns() // 1_000_000};\n")
        except Exception as erro:  # noqa: BLE001 - o observador não pode morrer
            print(f"observador: {erro}", file=sys.stderr, flush=True)
        time.sleep(intervalo)


# --- Linha de comando ----------------------------------------------------------

def main(argv: list[str] | None = None) -> int:
    if hasattr(sys.stdout, "reconfigure"):
        sys.stdout.reconfigure(encoding="utf-8")
    parser = argparse.ArgumentParser(description="Gera os dados do Second Brain 3D.")
    parser.add_argument("--vault", type=Path, default=VAULT_PADRAO, help="pasta do vault")
    parser.add_argument("--saida", type=Path, default=Path(__file__).resolve().parent,
                        help="onde gravar data.json e data.js")
    parser.add_argument("--observar", action="store_true",
                        help="fica rodando e regrava data.js quando o vault muda (Ctrl+C sai)")
    parser.add_argument("--intervalo", type=float, default=2.0,
                        help="segundos entre conferências no modo --observar (padrão 2)")
    args = parser.parse_args(argv)

    if not args.vault.is_dir():
        print(f"Vault não encontrado: {args.vault}", file=sys.stderr)
        return 1

    if args.observar:
        print(f"Observando {args.vault} a cada {args.intervalo}s. Ctrl+C para sair.")
        try:
            observar(args.vault, args.saida, args.intervalo)
        except KeyboardInterrupt:
            print("Observador encerrado.")
        return 0

    dados = gerar(args.vault)
    salvar(dados, args.saida)
    hubs = sum(n["hub"] for n in dados["notas"])
    print(f"Vault: {args.vault}")
    print(f"Notas: {len(dados['notas'])} · hubs: {hubs} · ligações: {len(dados['links'])}")
    print(f"Links não resolvidos: {len(dados['nao_resolvidos'])}")
    print(f"Áreas: " + ", ".join(f"{a['nome']} {a['notas']}" for a in dados["areas"]))
    print(f"Gravado em: {args.saida / 'data.js'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
