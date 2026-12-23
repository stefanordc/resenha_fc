"""
Script SOMENTE LEITURA para extrair os dados do Brasileirão (MotherDuck)
e gerar os arquivos estáticos sem spoiler em public/data/.

Regras de segurança:
- Executa EXCLUSIVAMENTE comandos SELECT (nunca INSERT/UPDATE/DELETE/CREATE/ALTER/DROP).
- O token MOTHERDUCK_TOKEN permanece somente no ambiente local (.env) e nunca vai para o navegador.
- public/data/bootstrap.json NÃO contém placares, gols nem estatísticas de 2026.
- public/data/rodadas/rodada-01.json ... rodada-38.json só são carregados pelo app após a confirmação da escalação.
"""
from __future__ import annotations

import json
import os
import re
from collections import Counter, defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import duckdb

SCRIPT_DIR = Path(__file__).resolve().parent
APP_ROOT = SCRIPT_DIR.parent
REPO_ROOT = APP_ROOT.parent
OUT_DIR = APP_ROOT / "public" / "data"
RODADAS_DIR = OUT_DIR / "rodadas"

# Paleta autoral de várzea moderna para os 20 clubes da Série A 2026 (sem escudos oficiais)
PALETA_CLUBES: dict[str, tuple[str, str, str]] = {
    "Athletico-PR": ("CAP", "#B91C1C", "#111827"),
    "Atlético": ("CAM", "#111827", "#F8FAFC"),
    "Bahia": ("BAH", "#1D4ED8", "#DC2626"),
    "Botafogo": ("BOT", "#0F172A", "#E2E8F0"),
    "Bragantino": ("RBB", "#E11D48", "#F8FAFC"),
    "Chapecoense": ("CHA", "#15803D", "#DCFCE7"),
    "Corinthians": ("COR", "#18181B", "#F4F4F5"),
    "Coritiba": ("CFC", "#166534", "#F8FAFC"),
    "Cruzeiro": ("CRU", "#1E40AF", "#DBEAFE"),
    "Flamengo": ("FLA", "#DC2626", "#111827"),
    "Fluminense": ("FLU", "#7F1D1D", "#15803D"),
    "Grêmio": ("GRE", "#0284C7", "#0F172A"),
    "Internacional": ("INT", "#DC2626", "#FEE2E2"),
    "Mirassol": ("MIR", "#CA8A04", "#15803D"),
    "Palmeiras": ("PAL", "#15803D", "#F8FAFC"),
    "Remo": ("REM", "#1E3A8A", "#E2E8F0"),
    "Santos": ("SAN", "#334155", "#F8FAFC"),
    "São Paulo": ("SAO", "#DC2626", "#111827"),
    "Vasco": ("VAS", "#1E293B", "#F8FAFC"),
    "Vitória": ("VIT", "#B91C1C", "#0F172A"),
}

MAPA_POSICAO = {
    "Goleiro": "GOL",
    "Defensor": "DEF",
    "Meio-campista": "MEI",
    "Atacante": "ATA",
}

PRIORIDADE_POSICAO = {"GOL": 0, "DEF": 1, "MEI": 2, "ATA": 3}

SCORING = {
    "gol": 10,
    "assistencia": 5,
    "trave": 3,
    "no_gol": 2,
    "fora": 1,
    "desarme": 2,
    "sg_11": 5,
    "sg_1_10": 2,
    "def_simples": 1,
    "def_dificil": 3,
    "pen_def": 10,
    "gol_sofrido_gol": -1,
    "pen_perdido": -5,
    "gol_contra": -4,
    "amarelo": -2,
    "vermelho": -5,
}


def round2(v: float) -> float:
    return round(float(v) + 1e-12, 2)


def round4(v: float) -> float:
    return round(float(v) + 1e-12, 4)


def carregar_env() -> None:
    candidatos = [APP_ROOT / ".env", REPO_ROOT / "futebol_dados" / ".env"]
    for env_path in candidatos:
        if not env_path.is_file():
            continue
        for linha in env_path.read_text(encoding="utf-8-sig").splitlines():
            linha = linha.strip()
            if not linha or linha.startswith("#") or "=" not in linha:
                continue
            k, v = linha.split("=", 1)
            os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))
        break


def extrair_rodada(fase_rodada: str | None) -> int:
    if not fase_rodada:
        return 0
    m = re.search(r"(\d+)", str(fase_rodada))
    return int(m.group(1)) if m else 0


def calcular_pontos_jogador(stats: dict[str, Any]) -> dict[str, Any]:
    minutos = int(stats["minutosJogados"])
    if minutos <= 0:
        return {"total": 0.0, "itens": [], "jogou": False}

    pos = stats["posicao"]
    itens: list[dict[str, Any]] = []

    def add(chave: str, rotulo: str, qtd: int, unit: int) -> None:
        if qtd <= 0:
            return
        itens.append(
            {
                "chave": chave,
                "rotulo": rotulo,
                "quantidade": qtd,
                "pontosUnitarios": unit,
                "pontosTotal": round2(qtd * unit),
            }
        )

    add("gol", "Gol", int(stats["gols"]), SCORING["gol"])
    add("assistencia", "Assistência", int(stats["assistencias"]), SCORING["assistencia"])
    add("trave", "Finalização na trave", int(stats["finalizacoesTrave"]), SCORING["trave"])
    add(
        "finalizacao_gol",
        "Finalização no gol (defendida)",
        int(stats["finalizacoesNoGolNaoEntrou"]),
        SCORING["no_gol"],
    )
    add("finalizacao_fora", "Finalização para fora", int(stats["finalizacoesFora"]), SCORING["fora"])
    add("desarme", "Desarme", int(stats["desarmes"]), SCORING["desarme"])

    if pos in ("GOL", "DEF") and int(stats["golsSofridos"]) == 0:
        if minutos >= 11:
            add("sem_sofrer_gol", "Sem sofrer gol (11+ min)", 1, SCORING["sg_11"])
        elif minutos >= 1:
            add("sem_sofrer_gol_curto", "Sem sofrer gol (1 a 10 min)", 1, SCORING["sg_1_10"])

    if pos == "GOL":
        pen_def = max(0, int(stats["penaltisDefendidos"]))
        def_nao_pen = max(0, int(stats["defesasTotais"]) - pen_def)
        def_dif = min(def_nao_pen, max(0, int(stats["defesasDificeis"])))
        def_sim = max(0, def_nao_pen - def_dif)

        add("penalti_defendido", "Pênalti defendido", pen_def, SCORING["pen_def"])
        add("defesa_dificil", "Defesa difícil", def_dif, SCORING["def_dificil"])
        add("defesa_simples", "Defesa simples", def_sim, SCORING["def_simples"])
        add("gol_sofrido", "Gol sofrido", int(stats["golsSofridos"]), SCORING["gol_sofrido_gol"])

    add("penalti_perdido", "Pênalti perdido", int(stats["penaltisPerdidos"]), SCORING["pen_perdido"])
    add("gol_contra", "Gol contra", int(stats["golsContra"]), SCORING["gol_contra"])

    if int(stats["cartoesVermelhos"]) > 0:
        add("cartao_vermelho", "Cartão vermelho", 1, SCORING["vermelho"])
    elif int(stats["cartoesAmarelos"]) > 0:
        add("cartao_amarelo", "Cartão amarelo", int(stats["cartoesAmarelos"]), SCORING["amarelo"])

    total = round2(sum(i["pontosTotal"] for i in itens))
    return {"total": total, "itens": itens, "jogou": True}


def calcular_bonus_tecnico(parte_clube: str, parte_adv: str, resultado: str) -> int:
    if parte_clube == "cima" and parte_adv == "baixo":
        return 2 if resultado == "V" else (0 if resultado == "E" else -2)
    if parte_clube == "baixo" and parte_adv == "cima":
        return 3 if resultado == "V" else (1 if resultado == "E" else -1)
    return 1 if resultado == "V" else (0 if resultado == "E" else -1)


def calcular_classificacao(
    clubes_dict: dict[int, str],
    partidas: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    tab: dict[int, dict[str, Any]] = {}
    for cid, nome in clubes_dict.items():
        tab[cid] = {
            "posicao": 0,
            "idClube": cid,
            "nomeClube": nome,
            "pontos": 0,
            "jogos": 0,
            "vitorias": 0,
            "empates": 0,
            "derrotas": 0,
            "golsPro": 0,
            "golsContra": 0,
            "saldoGols": 0,
            "metade": "baixo",
        }
    for p in partidas:
        m = tab.get(p["idMandante"])
        v = tab.get(p["idVisitante"])
        if not m or not v:
            continue
        gm, gv = p["golsMandante"], p["golsVisitante"]
        m["jogos"] += 1
        v["jogos"] += 1
        m["golsPro"] += gm
        m["golsContra"] += gv
        v["golsPro"] += gv
        v["golsContra"] += gm
        if gm > gv:
            m["pontos"] += 3
            m["vitorias"] += 1
            v["derrotas"] += 1
        elif gv > gm:
            v["pontos"] += 3
            v["vitorias"] += 1
            m["derrotas"] += 1
        else:
            m["pontos"] += 1
            v["pontos"] += 1
            m["empates"] += 1
            v["empates"] += 1

    lista = list(tab.values())
    for item in lista:
        item["saldoGols"] = item["golsPro"] - item["golsContra"]
    lista.sort(
        key=lambda x: (-x["pontos"], -x["vitorias"], -x["saldoGols"], -x["golsPro"], x["nomeClube"])
    )
    for idx, item in enumerate(lista):
        item["posicao"] = idx + 1
        item["metade"] = "cima" if idx < 10 else "baixo"
    return lista


def calcular_precos_grupo(
    candidatos: list[dict[str, Any]],
    media_referencia: float,
    fator_serie_b: float,
) -> dict[int, tuple[float, dict[str, Any]]]:
    resultados: dict[int, tuple[float, dict[str, Any]]] = {}
    com_hist: list[tuple[dict[str, Any], float, float]] = []

    for c in candidatos:
        if c["origem"] == "sem_historico" or c["jogos"] <= 0:
            p = 0.35
            preco = round2(3.0 + 17.0 * p * p)
            resultados[c["id"]] = (
                preco,
                {
                    "origem": "sem_historico",
                    "temporadaUsada": None,
                    "jogos": 0,
                    "somaPontosBruta": 0.0,
                    "mediaBruta": None,
                    "notaAjustada": None,
                    "percentil": p,
                },
            )
            continue

        media_bruta = c["somaPontosBruta"] / c["jogos"]
        usa_fator = c["origem"] in ("serie_b_2025", "anterior_b")
        media_conv = media_bruta * fator_serie_b if usa_fator else media_bruta
        soma_conv = media_conv * c["jogos"]
        nota_ajustada = (soma_conv + 5.0 * media_referencia) / (c["jogos"] + 5.0)
        com_hist.append((c, round2(media_bruta), round4(nota_ajustada)))

    n = len(com_hist)
    denom = max(1, n - 1)
    for c, media_bruta, nota in com_hist:
        superados = sum(1 for _, _, outra in com_hist if outra < nota)
        p = 0.5 if n <= 1 else round4(superados / denom)
        preco = round2(3.0 + 17.0 * p * p)
        resultados[c["id"]] = (
            preco,
            {
                "origem": c["origem"],
                "temporadaUsada": c["temporadaUsada"],
                "jogos": c["jogos"],
                "somaPontosBruta": round2(c["somaPontosBruta"]),
                "mediaBruta": media_bruta,
                "notaAjustada": round2(nota),
                "percentil": p,
            },
        )
    return resultados


def normalizar_url_imagem(url: str | None) -> str | None:
    if not url:
        return None
    u = str(url).strip()
    if not u:
        return None
    # www.sofascore.com/api/v1/.../image bloqueia navegador (HTTP 403);
    # img.sofascore.com/api/v1/.../image serve a mesma imagem com HTTP 200.
    u = u.replace("https://www.sofascore.com/", "https://img.sofascore.com/")
    u = u.replace("http://www.sofascore.com/", "https://img.sofascore.com/")
    return u


def main() -> None:
    carregar_env()
    db_name = os.environ.get("MOTHERDUCK_DB", "futebol")
    if not os.environ.get("MOTHERDUCK_TOKEN"):
        raise RuntimeError("MOTHERDUCK_TOKEN não encontrado no .env.")

    print(f"[1/6] Conectando em modo somente leitura ao MotherDuck (md:{db_name})...")
    con = duckdb.connect(f"md:{db_name}")

    # Catálogo oficial da tabela clubes (nome e url_escudo) e jogadores (url_foto)
    clubes_tb_rows = con.execute(
        "SELECT id_clube, clube, url_escudo FROM clubes"
    ).fetchall()
    clubes_tabela: dict[int, tuple[str, str | None]] = {
        int(r[0]): (str(r[1]), normalizar_url_imagem(r[2])) for r in clubes_tb_rows
    }

    jogadores_tb_rows = con.execute(
        """
        SELECT j.id_jogador, j.nome_jogador, j.url_foto
        FROM jogadores j
        WHERE j.id_jogador IN (
            SELECT DISTINCT id_jogador
            FROM estatisticas_jogadores
            WHERE campeonato = 'Brasileiro' AND temporada = '2026'
        )
        """
    ).fetchall()
    foto_jogador_map: dict[int, str | None] = {
        int(r[0]): normalizar_url_imagem(r[2]) for r in jogadores_tb_rows
    }

    # Edições customizadas da tabela própria do projeto (resenha_fc_jogadores), se existir
    edicoes_custom: dict[int, tuple[str | None, str | None]] = {}
    try:
        ed_rows = con.execute(
            "SELECT id_jogador, nome_exibicao, posicao_exibicao FROM resenha_fc_jogadores"
        ).fetchall()
        for er in ed_rows:
            edicoes_custom[int(er[0])] = (
                str(er[1]).strip() if er[1] else None,
                str(er[2]).strip().upper() if er[2] else None,
            )
    except Exception:
        pass

    # 1. Jogos Série A e B (2015..2026) — inclui 2015..2025 para tabelas de referência e histórico
    print("[2/6] Consultando jogos do Brasileirão (Série A e Série B, 2015–2026)...")
    jogos_rows = con.execute(
        """
        SELECT id_jogo, id_campeonato, campeonato, CAST(temporada AS INT) AS temporada,
               fase_rodada, CAST(data_partida AS VARCHAR) AS data_partida, hora_brasilia,
               estadio, id_mandante, mandante, gols_mandante,
               id_visitante, visitante, gols_visitante
        FROM jogos
        WHERE id_campeonato IN (325, 390)
          AND TRY_CAST(temporada AS INT) BETWEEN 2015 AND 2026
          AND gols_mandante IS NOT NULL
        ORDER BY temporada, id_campeonato, id_jogo
        """
    ).fetchall()

    jogos_por_id: dict[int, dict[str, Any]] = {}
    jogos_por_camp_temp: dict[tuple[str, int], list[dict[str, Any]]] = defaultdict(list)
    clubes_por_camp_temp: dict[tuple[str, int], dict[int, str]] = defaultdict(dict)

    for r in jogos_rows:
        div = "A" if r[1] == 325 else "B"
        nome_mand = clubes_tabela.get(int(r[8]), (str(r[9]), None))[0]
        nome_vis = clubes_tabela.get(int(r[11]), (str(r[12]), None))[0]
        item = {
            "idJogo": int(r[0]),
            "divisao": div,
            "temporada": int(r[3]),
            "rodada": extrair_rodada(r[4]),
            "data": str(r[5]),
            "hora": str(r[6]) if r[6] else None,
            "estadio": str(r[7]) if r[7] else None,
            "idMandante": int(r[8]),
            "mandante": nome_mand,
            "golsMandante": int(r[10]),
            "idVisitante": int(r[11]),
            "visitante": nome_vis,
            "golsVisitante": int(r[13]),
        }
        jogos_por_id[item["idJogo"]] = item
        jogos_por_camp_temp[(div, item["temporada"])].append(item)
        clubes_por_camp_temp[(div, item["temporada"])][item["idMandante"]] = item["mandante"]
        clubes_por_camp_temp[(div, item["temporada"])][item["idVisitante"]] = item["visitante"]

    # Classificações finais por (divisao, temporada) para referência de rodadas 1-5
    tabelas_finais: dict[tuple[str, int], list[dict[str, Any]]] = {}
    for key, partidas in jogos_por_camp_temp.items():
        tabelas_finais[key] = calcular_classificacao(clubes_por_camp_temp[key], partidas)

    # 2. Finalizações agregadas por (id_jogo, id_jogador) + eventos de gol para 2026
    print("[3/6] Consultando finalizações e minutos de gols...")
    fin_agg_rows = con.execute(
        """
        SELECT id_jogo, id_jogador,
               SUM(CASE WHEN desfecho = 'Na trave' AND COALESCE(situacao, '') != 'Pênalti' THEN 1 ELSE 0 END) AS trave,
               SUM(CASE WHEN desfecho IN ('Defendido pelo goleiro', 'blocked-off-line') AND COALESCE(situacao, '') != 'Pênalti' THEN 1 ELSE 0 END) AS no_gol,
               SUM(CASE WHEN desfecho = 'Para fora' AND COALESCE(situacao, '') != 'Pênalti' THEN 1 ELSE 0 END) AS fora
        FROM finalizacoes
        WHERE campeonato IN ('Brasileiro', 'Brasileiro B')
          AND TRY_CAST(temporada AS INT) BETWEEN 2016 AND 2026
        GROUP BY 1, 2
        """
    ).fetchall()
    fin_por_jogo_jog: dict[tuple[int, int], tuple[int, int, int]] = {}
    jogos_com_fin: set[int] = set()
    for r in fin_agg_rows:
        id_j, id_jog = int(r[0]), int(r[1])
        jogos_com_fin.add(id_j)
        fin_por_jogo_jog[(id_j, id_jog)] = (int(r[2]), int(r[3]), int(r[4]))

    gols_2026_rows = con.execute(
        """
        SELECT id_jogo, minuto, acrescimo, id_clube, id_jogador, nome_jogador, tipo_gol
        FROM finalizacoes
        WHERE campeonato = 'Brasileiro' AND temporada = '2026' AND desfecho = 'Gol'
        ORDER BY id_jogo, minuto, COALESCE(acrescimo, 0), id_finalizacao
        """
    ).fetchall()
    gols_por_jogo_2026: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for r in gols_2026_rows:
        gols_por_jogo_2026[int(r[0])].append(
            {
                "minuto": int(r[1]) if r[1] is not None else 0,
                "acrescimo": int(r[2]) if r[2] is not None else None,
                "idClube": int(r[3]),
                "idJogador": int(r[4]),
                "nomeJogador": str(r[5]),
                "tipoGol": str(r[6]) if r[6] else None,
            }
        )

    # 3. Grandes defesas coletivas (periodo = 'Completo')
    print("[4/6] Consultando grandes defesas coletivas e técnicos...")
    gd_rows = con.execute(
        """
        SELECT id_jogo, id_clube, COALESCE(grandes_defesas, 0) AS gd
        FROM estatisticas_coletivas
        WHERE campeonato IN ('Brasileiro', 'Brasileiro B')
          AND TRY_CAST(temporada AS INT) BETWEEN 2016 AND 2026
          AND periodo = 'Completo'
        """
    ).fetchall()
    grandes_defesas_map: dict[tuple[int, int], int] = {
        (int(r[0]), int(r[1])): int(r[2]) for r in gd_rows
    }

    tec_rows = con.execute(
        """
        SELECT id_jogo, campeonato, CAST(temporada AS INT) AS temporada,
               id_clube, id_tecnico, nome_tecnico
        FROM tecnicos
        WHERE campeonato IN ('Brasileiro', 'Brasileiro B')
          AND TRY_CAST(temporada AS INT) BETWEEN 2016 AND 2026
        """
    ).fetchall()
    tecnicos_por_jogo_clube: dict[tuple[int, int], tuple[int, str]] = {}
    nome_tecnico_map: dict[int, str] = {}
    for r in tec_rows:
        tecnicos_por_jogo_clube[(int(r[0]), int(r[3]))] = (int(r[4]), str(r[5]))
        nome_tecnico_map[int(r[4])] = str(r[5])

    # 4. Estatísticas individuais dos jogadores (2016..2026 Série A e B)
    print("[5/6] Consultando estatísticas individuais (2016–2026) e calculando pontuações...")
    ej_rows = con.execute(
        """
        SELECT id_jogo, campeonato, CAST(temporada AS INT) AS temporada,
               id_clube, id_jogador, nome_jogador, posicao, titular,
               COALESCE(minutos_jogados, 0),
               COALESCE(gols, 0),
               COALESCE(assistencias, 0),
               COALESCE(bolas_na_trave, 0),
               COALESCE(finalizacoes_no_gol, 0),
               COALESCE(finalizacoes_fora, 0),
               COALESCE(total_desarmes, 0),
               COALESCE(gols_sofridos, 0),
               COALESCE(defesas_goleiro, 0),
               COALESCE(penaltis_defendidos, 0),
               COALESCE(penaltis_perdidos, 0),
               COALESCE(gols_contra, 0)
        FROM estatisticas_jogadores
        WHERE campeonato IN ('Brasileiro', 'Brasileiro B')
          AND TRY_CAST(temporada AS INT) BETWEEN 2016 AND 2026
        """
    ).fetchall()

    # Identifica o goleiro principal de cada (id_jogo, id_clube) para atribuir grandes_defesas
    goleiro_principal: dict[tuple[int, int], tuple[int, int, int]] = {}
    # Chave: (id_jogo, id_clube) -> (minutos, is_titular, -id_jogador, id_jogador)
    melhor_gk_key: dict[tuple[int, int], tuple[int, int, int]] = {}
    gk_escolhido: dict[tuple[int, int], int] = {}

    nome_jogador_map: dict[int, str] = {}
    posicoes_pre_2026: dict[int, Counter[str]] = defaultdict(Counter)
    posicoes_2026: dict[int, Counter[str]] = defaultdict(Counter)
    jogadores_2026_ids: set[int] = set()

    for r in ej_rows:
        id_jogo = int(r[0])
        div = "A" if r[1] == "Brasileiro" else "B"
        temp = int(r[2])
        id_clube = int(r[3])
        id_jog = int(r[4])
        nome_jogador_map[id_jog] = str(r[5])
        pos = MAPA_POSICAO.get(str(r[6]), "MEI")
        titular = str(r[7]) == "Sim"
        minutos = int(r[8])

        if temp < 2026:
            posicoes_pre_2026[id_jog][pos] += 1
        elif div == "A" and temp == 2026:
            jogadores_2026_ids.add(id_jog)
            posicoes_2026[id_jog][pos] += 1

        if pos == "GOL":
            chave_jc = (id_jogo, id_clube)
            rank = (minutos, 1 if titular else 0, -id_jog)
            if chave_jc not in melhor_gk_key or rank > melhor_gk_key[chave_jc]:
                melhor_gk_key[chave_jc] = rank
                gk_escolhido[chave_jc] = id_jog

    # Define posição fixa de cada jogador (sem spoiler: prioriza histórico pré-2026)
    posicao_fixa: dict[int, str] = {}
    todos_jog_ids = set(posicoes_pre_2026.keys()) | set(posicoes_2026.keys())
    for id_jog in todos_jog_ids:
        cnt = posicoes_pre_2026.get(id_jog) or posicoes_2026.get(id_jog)
        if not cnt:
            posicao_fixa[id_jog] = "MEI"
        else:
            posicao_fixa[id_jog] = min(
                cnt.keys(), key=lambda p: (-cnt[p], PRIORIDADE_POSICAO[p])
            )

    # Calcula pontuação de cada atuação (usando posição fixa do jogador para 2026 e posição da partida para histórico)
    # Acumula histórico pré-2026 por (id_jogador, temporada, divisao)
    hist_jog: dict[tuple[int, int, str], dict[str, Any]] = {}
    pontos_por_jogo_clube_titulares: dict[tuple[int, int], list[float]] = defaultdict(list)

    # Para 2026 Série A, guarda detalhes por rodada
    stats_2026_por_rodada: dict[int, dict[int, dict[str, Any]]] = defaultdict(dict)
    pontos_2026_por_rodada: dict[int, dict[int, dict[str, Any]]] = defaultdict(dict)
    clubes_jog_2026_por_rodada: dict[int, list[tuple[int, int]]] = defaultdict(list)

    # Para média de referência 2025 Série A por posição
    soma_pts_pos_2025: dict[str, float] = defaultdict(float)
    jogos_pos_2025: dict[str, int] = defaultdict(int)

    for r in ej_rows:
        id_jogo = int(r[0])
        div = "A" if r[1] == "Brasileiro" else "B"
        temp = int(r[2])
        id_clube = int(r[3])
        id_jog = int(r[4])
        pos_partida = MAPA_POSICAO.get(str(r[6]), "MEI")
        pos_usada = posicao_fixa[id_jog] if (div == "A" and temp == 2026) else pos_partida
        titular = str(r[7]) == "Sim"
        minutos = int(r[8])
        gols = int(r[9])
        assists = int(r[10])
        bolas_trave_ej = int(r[11])
        fin_no_gol_ej = int(r[12])
        fin_fora_ej = int(r[13])
        desarmes = int(r[14])
        gols_sofridos = int(r[15])
        defesas_totais = int(r[16])
        pen_def = int(r[17])
        pen_perd = int(r[18])
        gols_contra = int(r[19])

        if id_jogo in jogos_com_fin:
            trave, no_gol, fora = fin_por_jogo_jog.get((id_jogo, id_jog), (0, 0, 0))
        else:
            no_gol = max(0, fin_no_gol_ej - gols)
            trave = bolas_trave_ej
            fora = max(0, fin_fora_ej - trave)

        def_dif = 0
        if pos_usada == "GOL" and gk_escolhido.get((id_jogo, id_clube)) == id_jog:
            def_dif = min(
                max(0, defesas_totais - pen_def),
                grandes_defesas_map.get((id_jogo, id_clube), 0),
            )

        stats = {
            "idJogo": id_jogo,
            "idJogador": id_jog,
            "idClube": id_clube,
            "posicao": pos_usada,
            "titular": titular,
            "minutosJogados": minutos,
            "gols": gols,
            "assistencias": assists,
            "finalizacoesTrave": trave,
            "finalizacoesNoGolNaoEntrou": no_gol,
            "finalizacoesFora": fora,
            "desarmes": desarmes,
            "golsSofridos": gols_sofridos,
            "defesasTotais": defesas_totais,
            "defesasDificeis": def_dif,
            "penaltisDefendidos": pen_def,
            "penaltisPerdidos": pen_perd,
            "golsContra": gols_contra,
            "cartoesAmarelos": 0,
            "cartoesVermelhos": 0,
        }
        res_pts = calcular_pontos_jogador(stats)

        if titular:
            pontos_por_jogo_clube_titulares[(id_jogo, id_clube)].append(res_pts["total"])

        if temp < 2026:
            key = (id_jog, temp, div)
            if key not in hist_jog:
                hist_jog[key] = {
                    "temporada": temp,
                    "divisao": div,
                    "jogos": 0,
                    "minutos": 0,
                    "gols": 0,
                    "assistencias": 0,
                    "desarmes": 0,
                    "somaPontos": 0.0,
                }
            h = hist_jog[key]
            h["jogos"] += 1
            h["minutos"] += minutos
            h["gols"] += gols
            h["assistencias"] += assists
            h["desarmes"] += desarmes
            h["somaPontos"] = round2(h["somaPontos"] + res_pts["total"])

            if div == "A" and temp == 2025:
                # Agrupa pela posição fixa do jogador para média de referência coerente
                pos_ref = posicao_fixa[id_jog]
                soma_pts_pos_2025[pos_ref] += res_pts["total"]
                jogos_pos_2025[pos_ref] += 1
        elif div == "A" and temp == 2026:
            jogo_meta = jogos_por_id.get(id_jogo)
            if jogo_meta:
                rod = jogo_meta["rodada"]
                stats_2026_por_rodada[rod][id_jog] = stats
                pontos_2026_por_rodada[rod][id_jog] = res_pts
                clubes_jog_2026_por_rodada[id_jog].append((rod, id_clube))

    # 5. Pontuação de técnicos rodada a rodada para TODAS as temporadas (2016..2026)
    print("[6/6] Calculando pontuação de técnicos, fator Série B, preços iniciais e exportando JSONs...")
    hist_tec: dict[tuple[int, int, str], dict[str, Any]] = {}
    pontos_tec_2026_por_rodada: dict[int, dict[int, dict[str, Any]]] = defaultdict(dict)
    clubes_tec_2026_por_rodada: dict[int, list[tuple[int, int]]] = defaultdict(list)
    soma_pts_tec_2025 = 0.0
    jogos_tec_2025 = 0

    for (div, temp), partidas in sorted(jogos_por_camp_temp.items()):
        if temp < 2016 or (div == "B" and temp < 2017):
            continue
        if div == "B" and temp == 2026:
            continue

        partidas_por_rodada: dict[int, list[dict[str, Any]]] = defaultdict(list)
        for p in partidas:
            partidas_por_rodada[p["rodada"]].append(p)

        tabela_prev = tabelas_finais.get((div, temp - 1), [])
        metade_prev = {l["idClube"]: ("cima" if l["posicao"] <= 10 else "baixo") for l in tabela_prev}
        clubes_temp = clubes_por_camp_temp[(div, temp)]
        acumuladas: list[dict[str, Any]] = []

        for rod in sorted(partidas_por_rodada.keys()):
            if rod <= 5 and metade_prev:
                metade_atual = {cid: metade_prev.get(cid, "baixo") for cid in clubes_temp}
            else:
                classif_antes = calcular_classificacao(clubes_temp, acumuladas)
                metade_atual = {l["idClube"]: l["metade"] for l in classif_antes}

            for p in partidas_por_rodada[rod]:
                id_j = p["idJogo"]
                gm, gv = p["golsMandante"], p["golsVisitante"]
                lados = [
                    (p["idMandante"], p["idVisitante"], "V" if gm > gv else ("E" if gm == gv else "D")),
                    (p["idVisitante"], p["idMandante"], "V" if gv > gm else ("E" if gv == gm else "D")),
                ]
                for id_c, id_adv, res_jogo in lados:
                    tec_info = tecnicos_por_jogo_clube.get((id_j, id_c))
                    if not tec_info:
                        continue
                    id_tec, _ = tec_info
                    pts_tits = pontos_por_jogo_clube_titulares.get((id_j, id_c), [])
                    media_tits = round2(sum(pts_tits) / len(pts_tits)) if pts_tits else 0.0
                    p_clube = metade_atual.get(id_c, "baixo")
                    p_adv = metade_atual.get(id_adv, "baixo")
                    bonus = calcular_bonus_tecnico(p_clube, p_adv, res_jogo)
                    total_tec = round2(media_tits + bonus)

                    if temp < 2026:
                        k_tec = (id_tec, temp, div)
                        if k_tec not in hist_tec:
                            hist_tec[k_tec] = {
                                "temporada": temp,
                                "divisao": div,
                                "jogos": 0,
                                "vitorias": 0,
                                "empates": 0,
                                "derrotas": 0,
                                "somaPontos": 0.0,
                            }
                        ht = hist_tec[k_tec]
                        ht["jogos"] += 1
                        if res_jogo == "V":
                            ht["vitorias"] += 1
                        elif res_jogo == "E":
                            ht["empates"] += 1
                        else:
                            ht["derrotas"] += 1
                        ht["somaPontos"] = round2(ht["somaPontos"] + total_tec)
                        if div == "A" and temp == 2025:
                            soma_pts_tec_2025 += total_tec
                            jogos_tec_2025 += 1
                    elif div == "A" and temp == 2026:
                        pontos_tec_2026_por_rodada[rod][id_tec] = {
                            "idClube": id_c,
                            "idJogo": id_j,
                            "mediaTitulares": media_tits,
                            "bonus": bonus,
                            "total": total_tec,
                            "parteClube": p_clube,
                            "parteAdversario": p_adv,
                            "resultado": res_jogo,
                        }
                        clubes_tec_2026_por_rodada[id_tec].append((rod, id_c))

            acumuladas.extend(partidas_por_rodada[rod])

    # Fator Série B -> Série A (jogadores que jogaram B em Y e A em Y+1, 2017..2024 -> 2018..2025)
    pares_b_a: list[tuple[float, float]] = []
    for (id_jog, temp, div), hb in hist_jog.items():
        if div != "B" or temp >= 2025 or hb["jogos"] <= 0:
            continue
        ha = hist_jog.get((id_jog, temp + 1, "A"))
        if ha and ha["jogos"] > 0:
            mb = hb["somaPontos"] / hb["jogos"]
            ma = ha["somaPontos"] / ha["jogos"]
            if mb > 0:
                pares_b_a.append((mb, ma))

    fator_serie_b = (
        round4((sum(a for _, a in pares_b_a) / len(pares_b_a)) / (sum(b for b, _ in pares_b_a) / len(pares_b_a)))
        if pares_b_a
        else 1.0
    )

    # Médias por posição em 2025 Série A
    media_pos_2025 = {
        pos: round4(soma_pts_pos_2025[pos] / jogos_pos_2025[pos]) if jogos_pos_2025[pos] > 0 else 0.0
        for pos in ("GOL", "DEF", "MEI", "ATA")
    }
    media_tec_2025 = round4(soma_pts_tec_2025 / jogos_tec_2025) if jogos_tec_2025 > 0 else 0.0

    # Seleção do histórico base (pré-2026) para cada jogador da Série A 2026
    def selecionar_base_historico(
        id_entidade: int,
        mapa_hist: dict[tuple[int, int, str], dict[str, Any]],
    ) -> dict[str, Any]:
        h25a = mapa_hist.get((id_entidade, 2025, "A"))
        if h25a and h25a["jogos"] > 0:
            return {
                "origem": "serie_a_2025",
                "temporadaUsada": 2025,
                "jogos": h25a["jogos"],
                "somaPontosBruta": h25a["somaPontos"],
            }
        h25b = mapa_hist.get((id_entidade, 2025, "B"))
        if h25b and h25b["jogos"] > 0:
            return {
                "origem": "serie_b_2025",
                "temporadaUsada": 2025,
                "jogos": h25b["jogos"],
                "somaPontosBruta": h25b["somaPontos"],
            }
        # Temporada mais recente anterior a 2025 (prioriza A em caso de empate no mesmo ano)
        anteriores = [
            (temp, 0 if div == "A" else 1, h)
            for (eid, temp, div), h in mapa_hist.items()
            if eid == id_entidade and temp < 2025 and h["jogos"] > 0
        ]
        if anteriores:
            anteriores.sort(key=lambda x: (-x[0], x[1]))
            temp_u, div_ord, h_u = anteriores[0]
            return {
                "origem": "anterior_a" if div_ord == 0 else "anterior_b",
                "temporadaUsada": temp_u,
                "jogos": h_u["jogos"],
                "somaPontosBruta": h_u["somaPontos"],
            }
        return {
            "origem": "sem_historico",
            "temporadaUsada": None,
            "jogos": 0,
            "somaPontosBruta": 0.0,
        }

    # Preços iniciais dos jogadores de 2026 por posição
    precos_jog_2026: dict[int, tuple[float, dict[str, Any]]] = {}
    for pos in ("GOL", "DEF", "MEI", "ATA"):
        cands = []
        for id_jog in sorted(jogadores_2026_ids):
            if posicao_fixa[id_jog] != pos:
                continue
            base = selecionar_base_historico(id_jog, hist_jog)
            cands.append({"id": id_jog, **base})
        precos_jog_2026.update(calcular_precos_grupo(cands, media_pos_2025[pos], fator_serie_b))

    # Preços iniciais dos técnicos de 2026
    tecs_2026_ids = sorted(clubes_tec_2026_por_rodada.keys())
    cands_tec = [{"id": tid, **selecionar_base_historico(tid, hist_tec)} for tid in tecs_2026_ids]
    precos_tec_2026 = calcular_precos_grupo(cands_tec, media_tec_2025, fator_serie_b)

    # Calibração de k = média de pontos por jogo em 2025 ÷ preço médio em 2025
    # Calcula preços hipotéticos de 2025 para os jogadores da Série A 2025 (usando dados de 2025)
    jogs_2025_ids = sorted({eid for (eid, t, d) in hist_jog.keys() if t == 2025 and d == "A"})
    precos_2025_ref: dict[int, float] = {}
    for pos in ("GOL", "DEF", "MEI", "ATA"):
        cands25 = []
        for eid in jogs_2025_ids:
            if posicao_fixa.get(eid) != pos:
                continue
            h = hist_jog[(eid, 2025, "A")]
            cands25.append(
                {
                    "id": eid,
                    "origem": "serie_a_2025",
                    "temporadaUsada": 2025,
                    "jogos": h["jogos"],
                    "somaPontosBruta": h["somaPontos"],
                }
            )
        res25 = calcular_precos_grupo(cands25, media_pos_2025[pos], fator_serie_b)
        for eid, (pr, _) in res25.items():
            precos_2025_ref[eid] = pr

    total_pts_2025 = sum(hist_jog[(eid, 2025, "A")]["somaPontos"] for eid in jogs_2025_ids)
    total_jogos_2025 = sum(hist_jog[(eid, 2025, "A")]["jogos"] for eid in jogs_2025_ids)
    media_pts_2025 = round4(total_pts_2025 / total_jogos_2025) if total_jogos_2025 else 0.0
    # Preço médio ponderado por participações em jogo em 2025 (ou simples — vamos checar ambos!)
    preco_medio_2025_simples = (
        round4(sum(precos_2025_ref.values()) / len(precos_2025_ref)) if precos_2025_ref else 8.0
    )
    preco_medio_2025_ponderado = (
        round4(
            sum(precos_2025_ref[eid] * hist_jog[(eid, 2025, "A")]["jogos"] for eid in jogs_2025_ids)
            / total_jogos_2025
        )
        if total_jogos_2025
        else 8.0
    )
    # Usamos o preço médio ponderado por jogos para que a meta reflita quem realmente entra em campo
    # (evitando inflação de preços ao longo das 38 rodadas, validado no simulador).
    k_calibrado = round4(media_pts_2025 / preco_medio_2025_ponderado)

    # Identifica clube inicial de cada jogador/técnico em 2026 e transferências reveladas por rodada
    clube_inicial_jog: dict[int, int] = {}
    transf_por_rodada: dict[int, list[dict[str, int]]] = defaultdict(list)
    for id_jog, lista_rc in clubes_jog_2026_por_rodada.items():
        lista_rc.sort(key=lambda x: x[0])
        clube_atual = lista_rc[0][1]
        clube_inicial_jog[id_jog] = clube_atual
        for rod, cid in lista_rc[1:]:
            if cid != clube_atual:
                transf_por_rodada[rod].append({"idJogador": id_jog, "novoIdClube": cid})
                clube_atual = cid

    clube_inicial_tec: dict[int, int] = {}
    transf_tec_por_rodada: dict[int, list[dict[str, int]]] = defaultdict(list)
    for id_tec, lista_rc in clubes_tec_2026_por_rodada.items():
        lista_rc.sort(key=lambda x: x[0])
        clube_atual = lista_rc[0][1]
        clube_inicial_tec[id_tec] = clube_atual
        for rod, cid in lista_rc[1:]:
            if cid != clube_atual:
                transf_tec_por_rodada[rod].append({"idTecnico": id_tec, "novoIdClube": cid})
                clube_atual = cid

    # Monta lista de clubes 2026 usando nome e escudo da tabela clubes
    clubes_2025_ids = set(clubes_por_camp_temp[("A", 2025)].keys())
    clubes_2026_lista = []
    for cid, nome_fallback in sorted(clubes_por_camp_temp[("A", 2026)].items(), key=lambda x: x[1]):
        nome_oficial, url_escudo = clubes_tabela.get(
            cid, (nome_fallback, f"https://img.sofascore.com/api/v1/team/{cid}/image")
        )
        sigla, cor1, cor2 = PALETA_CLUBES.get(nome_oficial, (nome_oficial[:3].upper(), "#16A34A", "#0F172A"))
        clubes_2026_lista.append(
            {
                "id": cid,
                "nome": nome_oficial,
                "sigla": sigla,
                "urlEscudo": url_escudo,
                "corPrimaria": cor1,
                "corSecundaria": cor2,
                "promovido2026": cid not in clubes_2025_ids,
            }
        )

    # Monta catálogo de jogadores (SOMENTE histórico pré-2026!)
    jogadores_catalogo = []
    for id_jog in sorted(jogadores_2026_ids):
        preco_ini, origem_preco = precos_jog_2026[id_jog]
        hist_lista = [
            {
                **h,
                "mediaPontos": round2(h["somaPontos"] / h["jogos"]),
            }
            for (eid, _t, _d), h in hist_jog.items()
            if eid == id_jog
        ]
        hist_lista.sort(key=lambda x: (-x["temporada"], x["divisao"]))
        nome_original = nome_jogador_map[id_jog]
        pos_original = posicao_fixa[id_jog]
        ed_nome, ed_pos = edicoes_custom.get(id_jog, (None, None))
        pos_detalhada = ed_pos or pos_original
        pos_efetiva = "DEF" if pos_detalhada in ("LAT", "ZAG") else pos_detalhada
        jogadores_catalogo.append(
            {
                "id": id_jog,
                "nome": ed_nome or nome_original,
                "nomeOriginal": nome_original,
                "posicao": pos_efetiva,
                "posicaoOriginal": pos_original,
                "posicaoDetalhada": pos_detalhada,
                "idClubeInicial": clube_inicial_jog[id_jog],
                "urlFoto": foto_jogador_map.get(
                    id_jog, f"https://img.sofascore.com/api/v1/player/{id_jog}/image"
                ),
                "precoInicial": preco_ini,
                "origemPreco": origem_preco,
                "historico": hist_lista,
            }
        )

    # Monta catálogo de técnicos (SOMENTE histórico pré-2026!)
    tecnicos_catalogo = []
    for id_tec in tecs_2026_ids:
        preco_ini, origem_preco = precos_tec_2026[id_tec]
        hist_lista = [
            {
                **h,
                "mediaPontos": round2(h["somaPontos"] / h["jogos"]),
            }
            for (eid, _t, _d), h in hist_tec.items()
            if eid == id_tec
        ]
        hist_lista.sort(key=lambda x: (-x["temporada"], x["divisao"]))
        tecnicos_catalogo.append(
            {
                "id": id_tec,
                "nome": nome_tecnico_map[id_tec],
                "idClubeInicial": clube_inicial_tec[id_tec],
                "urlFoto": f"https://img.sofascore.com/api/v1/manager/{id_tec}/image",
                "precoInicial": preco_ini,
                "origemPreco": origem_preco,
                "historico": hist_lista,
            }
        )

    # Agenda sem spoiler de 2026 (ZERO placares, gols ou estatísticas!)
    partidas_2026 = sorted(
        jogos_por_camp_temp[("A", 2026)],
        key=lambda x: (x["rodada"], x["data"], x["hora"] or "", x["idJogo"]),
    )
    agenda_2026 = [
        {
            "idJogo": p["idJogo"],
            "rodada": p["rodada"],
            "data": p["data"],
            "hora": p["hora"],
            "estadio": p["estadio"],
            "idMandante": p["idMandante"],
            "idVisitante": p["idVisitante"],
        }
        for p in partidas_2026
    ]

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    RODADAS_DIR.mkdir(parents=True, exist_ok=True)

    bootstrap = {
        "geradoEm": datetime.now(timezone.utc).isoformat(),
        "temporada": 2026,
        "calibracao": {
            "fatorSerieB": fator_serie_b,
            "kValorizacao": k_calibrado,
            "mediaPontos2025": round2(media_pts_2025),
            "precoMedioInicial2025": round2(preco_medio_2025_ponderado),
            "precoMedioSimples2025": round2(preco_medio_2025_simples),
            "mediaPorPosicao2025": {k: round2(v) for k, v in media_pos_2025.items()},
            "mediaTecnicos2025": round2(media_tec_2025),
        },
        "clubes": clubes_2026_lista,
        "tabelaFinal2025": tabelas_finais[("A", 2025)],
        "agenda": agenda_2026,
        "jogadores": jogadores_catalogo,
        "tecnicos": tecnicos_catalogo,
    }
    (OUT_DIR / "bootstrap.json").write_text(
        json.dumps(bootstrap, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )

    # Gera um JSON por rodada (rodada-01.json .. rodada-38.json)
    partidas_2026_por_rodada: dict[int, list[dict[str, Any]]] = defaultdict(list)
    for p in partidas_2026:
        partidas_2026_por_rodada[p["rodada"]].append(p)

    for rod in range(1, 39):
        partidas_res = []
        for p in partidas_2026_por_rodada[rod]:
            id_j = p["idJogo"]
            tm = tecnicos_por_jogo_clube.get((id_j, p["idMandante"]))
            tv = tecnicos_por_jogo_clube.get((id_j, p["idVisitante"]))
            partidas_res.append(
                {
                    "idJogo": id_j,
                    "rodada": p["rodada"],
                    "data": p["data"],
                    "hora": p["hora"],
                    "estadio": p["estadio"],
                    "idMandante": p["idMandante"],
                    "idVisitante": p["idVisitante"],
                    "golsMandante": p["golsMandante"],
                    "golsVisitante": p["golsVisitante"],
                    "gols": gols_por_jogo_2026.get(id_j, []),
                    "idTecnicoMandante": tm[0] if tm else None,
                    "idTecnicoVisitante": tv[0] if tv else None,
                }
            )

        payload_rodada = {
            "rodada": rod,
            "partidas": partidas_res,
            "estatisticasJogadores": stats_2026_por_rodada[rod],
            "pontuacoesJogadores": pontos_2026_por_rodada[rod],
            "pontuacoesTecnicos": pontos_tec_2026_por_rodada[rod],
            "transferenciasReveladas": transf_por_rodada[rod],
            "tecnicosClubeRevelados": transf_tec_por_rodada[rod],
        }
        (RODADAS_DIR / f"rodada-{rod:02d}.json").write_text(
            json.dumps(payload_rodada, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

    con.close()
    print("\n=== EXPORTAÇÃO CONCLUÍDA COM SUCESSO ===")
    print(f"Fator Série B -> Série A (n={len(pares_b_a)} pares): {fator_serie_b}")
    print(f"Médias por posição (Série A 2025): {media_pos_2025}")
    print(f"Média técnicos (Série A 2025): {media_tec_2025}")
    print(f"Média pontos/jogo 2025: {media_pts_2025:.4f}")
    print(f"Preço médio 2025 (simples): {preco_medio_2025_simples:.4f} | (ponderado por jogos): {preco_medio_2025_ponderado:.4f}")
    print(f"k calibrado (ponderado): {k_calibrado}")
    print(f"k alternativo (simples): {round4(media_pts_2025 / preco_medio_2025_simples)}")
    print(f"Jogadores 2026: {len(jogadores_catalogo)} | Técnicos 2026: {len(tecnicos_catalogo)}")


if __name__ == "__main__":
    main()
