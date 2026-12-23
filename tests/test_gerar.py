"""
Testes do gerar.py, rodando sobre o vault fictício em exemplo/.

Como rodar (na pasta do projeto):
    python -m unittest discover -s tests -v

Perguntas rápidas:
- Por que copiar o exemplo para uma pasta temporária? Para fixar a data de
  alteração dos arquivos sem mexer nos originais.
- Por que "hoje" é fixo? Para o histórico de 30 dias não depender do dia em
  que o teste roda.
"""
import json
import os
import shutil
import sys
import tempfile
import threading
import time
import unittest
from datetime import date, datetime
from pathlib import Path

RAIZ = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(RAIZ))

import gerar  # noqa: E402

EXEMPLO = RAIZ / "exemplo"
HOJE = date(2026, 12, 15)


def _carimbar(arquivo: Path, dia: date) -> None:
    """Define a data de alteração do arquivo para o meio-dia do dia dado."""
    ts = datetime(dia.year, dia.month, dia.day, 12, 0).timestamp()
    os.utime(arquivo, (ts, ts))


class TestGerar(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.tmp = tempfile.mkdtemp()
        cls.vault = Path(cls.tmp) / "exemplo"
        shutil.copytree(EXEMPLO, cls.vault)
        for arq in cls.vault.rglob("*"):
            if arq.is_file():
                _carimbar(arq, date(2026, 12, 14))
        _carimbar(cls.vault / "projetos" / "Projeto Alfa.md", date(2026, 12, 1))
        _carimbar(cls.vault / "projetos" / "Projeto Beta.md", date(2026, 10, 1))
        cls.dados = gerar.gerar(cls.vault, hoje=HOJE)
        cls.notas = {n["id"]: n for n in cls.dados["notas"]}

    @classmethod
    def tearDownClass(cls):
        shutil.rmtree(cls.tmp, ignore_errors=True)

    # --- quais arquivos entram ---------------------------------------------

    def test_lista_so_as_notas_permitidas(self):
        self.assertEqual(
            sorted(self.notas),
            sorted([
                "Início",
                "memory",
                "projetos/index",
                "projetos/Projeto Alfa",
                "projetos/Projeto Beta",
                "pesquisa/Hub Teste",
                "dados/Nota Dados",
                "dados/Nota Com Codigo",
                "pesquisa/Codificação Antiga",
                "diario/2026-12-14",
            ]),
        )

    def test_nenhum_texto_de_nota_ou_segredo_vaza(self):
        texto = json.dumps(self.dados, ensure_ascii=False)
        for proibido in [
            "TEXTO_SECRETO_DO_CORPO_ALFA",
            "SEGREDO_CHAVE",
            "SEGREDO_ENV",
            "IGNORADO_",
            "isto não é sessão",
        ]:
            self.assertNotIn(proibido, texto)

    def test_resumo_usa_description_ou_primeira_linha_do_corpo(self):
        self.assertEqual(gerar._resumo("x", {"description": "Descrição **curta**"}), "Descrição curta")
        corpo = "---\ntitle: A\n---\n# Título\n\n> citação\nPrimeira [[Nota|linha]] útil.\nOutra."
        self.assertEqual(gerar._resumo(corpo, {}), "Primeira linha útil.")
        longo = gerar._resumo("a" * 300, {})
        self.assertEqual(len(longo), 140)
        self.assertTrue(longo.endswith("…"))

    # --- metadados de cada nota --------------------------------------------

    def test_titulo_vem_do_frontmatter_ou_do_nome(self):
        self.assertEqual(self.notas["projetos/Projeto Alfa"]["titulo"], "Projeto Alfa")
        self.assertEqual(self.notas["dados/Nota Dados"]["titulo"], "Nota Dados")

    def test_area_e_a_primeira_pasta_e_raiz_vira_outros(self):
        self.assertEqual(self.notas["dados/Nota Dados"]["area"], "dados")
        self.assertEqual(self.notas["Início"]["area"], "outros")

    def test_tags_em_lista_e_em_colchetes(self):
        self.assertEqual(self.notas["projetos/Projeto Alfa"]["tags"], ["exemplo", "alfa"])
        self.assertEqual(self.notas["projetos/Projeto Beta"]["tags"], ["exemplo", "beta"])

    def test_hub_pela_tag(self):
        self.assertTrue(self.notas["pesquisa/Hub Teste"]["hub"])
        self.assertFalse(self.notas["projetos/Projeto Alfa"]["hub"])

    def test_status_e_data_de_alteracao(self):
        alfa = self.notas["projetos/Projeto Alfa"]
        self.assertEqual(alfa["status"], "começando")
        self.assertEqual(alfa["alterada"], "2026-12-01")
        self.assertEqual(datetime.fromtimestamp(alfa["mtime"]).date().isoformat(), "2026-12-01")
        self.assertIsNone(self.notas["dados/Nota Dados"]["status"])

    def test_link_do_obsidian(self):
        self.assertEqual(
            self.notas["projetos/Projeto Alfa"]["obsidian"],
            "obsidian://open?vault=exemplo&file=projetos%2FProjeto%20Alfa",
        )

    # --- ligações -----------------------------------------------------------

    def test_ligacoes_resolvidas_sem_repeticao_nem_autolink(self):
        pares = {tuple(sorted(p)) for p in self.dados["links"]}
        self.assertEqual(len(pares), len(self.dados["links"]))
        esperado = {
            tuple(sorted(p))
            for p in [
                ("projetos/index", "projetos/Projeto Alfa"),
                ("projetos/index", "projetos/Projeto Beta"),
                ("projetos/Projeto Alfa", "pesquisa/Hub Teste"),
                ("projetos/Projeto Alfa", "dados/Nota Dados"),
                ("projetos/Projeto Beta", "pesquisa/Hub Teste"),  # pelo alias HT
                ("dados/Nota Dados", "pesquisa/Hub Teste"),  # minúscula e #seção
                ("Início", "projetos/Projeto Alfa"),
                ("memory", "projetos/Projeto Alfa"),
                ("pesquisa/Codificação Antiga", "pesquisa/Hub Teste"),
                ("dados/Nota Com Codigo", "dados/Nota Dados"),
            ]
        }
        self.assertEqual(pares, esperado)

    def test_codigo_nao_vira_link(self):
        for falso in ['"col_a", "col_b"', '"cidade"', '"feature_suspeita", "alvo"']:
            self.assertNotIn(falso, self.dados["nao_resolvidos"])

    def test_arquivo_fora_do_utf8_mantem_acentos(self):
        self.assertEqual(self.notas["pesquisa/Codificação Antiga"]["titulo"], "Codificação Antiga")

    def test_grau_conta_ligacoes(self):
        self.assertEqual(self.notas["projetos/Projeto Alfa"]["grau"], 5)
        self.assertEqual(self.notas["pesquisa/Hub Teste"]["grau"], 4)
        self.assertEqual(self.notas["diario/2026-12-14"]["grau"], 0)

    def test_links_nao_resolvidos_sao_listados(self):
        self.assertIn("Inexistente", self.dados["nao_resolvidos"])
        self.assertIn("Tema Que Nao Existe", self.dados["nao_resolvidos"])

    # --- áreas, projetos, sessões, histórico -------------------------------

    def test_areas_com_cor_e_contagem(self):
        areas = {a["id"]: a for a in self.dados["areas"]}
        self.assertEqual(areas["projetos"]["cor"], "#FF7A59")
        self.assertEqual(areas["projetos"]["notas"], 3)
        self.assertEqual(areas["pesquisa"]["cor"], "#9D8DF1")
        self.assertIn("outros", areas)

    def test_projetos_ativos_vem_da_secao_ativos(self):
        self.assertEqual(self.dados["projetos_ativos"], ["Projeto Alfa"])

    def test_sessoes_do_memory_mais_recente_primeiro(self):
        self.assertEqual(
            self.dados["sessoes"],
            [
                {"data": "2026-12-14", "feito": "segunda sessão com Projeto Alfa",
                 "proximo": "terceira sessão"},
                {"data": "2026-12-10", "feito": "primeira sessão de exemplo",
                 "proximo": "segunda sessão"},
            ],
        )

    def test_alteradas_nos_ultimos_30_dias(self):
        serie = self.dados["alteradas_30d"]
        self.assertEqual(len(serie), 30)
        self.assertEqual(serie[0]["dia"], "2026-11-16")
        self.assertEqual(serie[-1]["dia"], "2026-12-15")
        por_dia = {d["dia"]: d["n"] for d in serie}
        self.assertEqual(por_dia["2026-12-14"], 8)
        self.assertEqual(por_dia["2026-12-01"], 1)
        self.assertEqual(self.dados["alteradas_7d"], 8)

    # --- arquivos de saída --------------------------------------------------

    def test_salvar_grava_json_e_js(self):
        with tempfile.TemporaryDirectory() as saida:
            gerar.salvar(self.dados, Path(saida))
            bruto = (Path(saida) / "data.json").read_text(encoding="utf-8")
            self.assertEqual(json.loads(bruto), self.dados)
            js = (Path(saida) / "data.js").read_text(encoding="utf-8")
            prefixo = "window.VAULT_DATA = "
            self.assertTrue(js.startswith(prefixo))
            self.assertEqual(json.loads(js[len(prefixo):].rstrip().rstrip(";")), self.dados)


class TestObservar(unittest.TestCase):
    """Modo --observar: assinatura do vault, escrita atômica e regeração ao vivo."""

    def setUp(self):
        self.tmp = Path(tempfile.mkdtemp())
        self.vault = self.tmp / "vault"
        shutil.copytree(EXEMPLO, self.vault)
        self.saida = self.tmp / "saida"

    def tearDown(self):
        shutil.rmtree(self.tmp, ignore_errors=True)

    def test_assinatura_muda_ao_criar_editar_remover(self):
        a0 = gerar.assinatura(self.vault)
        self.assertEqual(a0, gerar.assinatura(self.vault))
        nota = self.vault / "inbox-teste.md"
        nota.write_text("um", encoding="utf-8")
        a1 = gerar.assinatura(self.vault)
        self.assertNotEqual(a0, a1)
        nota.write_text("um dois", encoding="utf-8")
        a2 = gerar.assinatura(self.vault)
        self.assertNotEqual(a1, a2)
        nota.unlink()
        self.assertEqual(a0, gerar.assinatura(self.vault))

    def test_assinatura_ignora_pasta_ignorada(self):
        a0 = gerar.assinatura(self.vault)
        (self.vault / ".obsidian").mkdir(exist_ok=True)
        (self.vault / ".obsidian" / "x.md").write_text("x", encoding="utf-8")
        self.assertEqual(a0, gerar.assinatura(self.vault))

    def test_salvar_nao_deixa_temporario(self):
        gerar.salvar({"notas": [], "links": []}, self.saida)
        nomes = sorted(p.name for p in self.saida.iterdir())
        self.assertEqual(nomes, ["data.js", "data.json"])
        js = (self.saida / "data.js").read_text(encoding="utf-8")
        self.assertTrue(js.startswith("window.VAULT_DATA = "))

    def _observar_em_thread(self):
        parar = threading.Event()
        t = threading.Thread(
            target=gerar.observar, args=(self.vault, self.saida, 0.05, parar.is_set), daemon=True)
        t.start()
        return parar, t

    def _esperar(self, condicao, limite=3.0):
        fim = time.time() + limite
        while time.time() < fim:
            if condicao():
                return True
            time.sleep(0.03)
        return False

    def _js(self) -> str:
        try:
            return (self.saida / "data.js").read_text(encoding="utf-8")
        except OSError:
            return ""

    def test_observar_regrava_so_quando_muda(self):
        parar, t = self._observar_em_thread()
        try:
            self.assertTrue(self._esperar(lambda: self._js() != ""))
            antes = (self.saida / "data.js").stat().st_mtime_ns
            time.sleep(0.4)
            self.assertEqual(antes, (self.saida / "data.js").stat().st_mtime_ns)
            nota = self.vault / "Nota Observada Zeta.md"
            nota.write_text("# oi", encoding="utf-8")
            self.assertTrue(self._esperar(lambda: "Nota Observada Zeta" in self._js()))
            nota.unlink()
            self.assertTrue(self._esperar(lambda: "Nota Observada Zeta" not in self._js()))
        finally:
            parar.set()
            t.join(2)

    def test_observar_bate_o_coracao_mesmo_sem_mudanca(self):
        """vivo.js muda a cada ciclo: é o que a página usa para saber que o observador está ligado."""
        parar, t = self._observar_em_thread()
        try:
            vivo = self.saida / "vivo.js"
            self.assertTrue(self._esperar(lambda: vivo.exists()))
            primeiro = vivo.read_text(encoding="utf-8")
            self.assertRegex(primeiro, r"^window\.SB_VIVO = \d+;\n$")
            self.assertTrue(self._esperar(lambda: vivo.read_text(encoding="utf-8") != primeiro))
        finally:
            parar.set()
            t.join(2)

    def test_observar_sobrevive_vault_sumindo(self):
        parar, t = self._observar_em_thread()
        try:
            self.assertTrue(self._esperar(lambda: self._js() != ""))
            movido = self.tmp / "vault_movido"
            self.vault.rename(movido)
            time.sleep(0.25)
            self.assertTrue(t.is_alive())
            movido.rename(self.vault)
            (self.vault / "Volta Teste.md").write_text("x", encoding="utf-8")
            self.assertTrue(self._esperar(lambda: "Volta Teste" in self._js()))
        finally:
            parar.set()
            t.join(2)


if __name__ == "__main__":
    unittest.main()
