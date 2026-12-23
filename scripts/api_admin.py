"""
API local segura para edição de nome e posição dos jogadores na tabela
dedicada `resenha_fc_jogadores` no MotherDuck.

Segurança:
- O token MOTHERDUCK_TOKEN permanece somente no servidor local (.env).
- Modifica EXCLUSIVAMENTE a tabela `resenha_fc_jogadores` (nunca altera tabelas
  originais do banco como `jogadores`, `jogos` ou `estatisticas_jogadores`).
- Sincroniza automaticamente `public/data/bootstrap.json` a cada edição.
"""
from __future__ import annotations

import json
import os
import threading
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import duckdb
import uvicorn
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

SCRIPT_DIR = Path(__file__).resolve().parent
APP_ROOT = SCRIPT_DIR.parent
BOOTSTRAP_PATH = APP_ROOT / "public" / "data" / "bootstrap.json"

POSICOES_VALIDAS = {"GOL", "DEF", "LAT", "ZAG", "MEI", "ATA"}


def carregar_env() -> None:
    candidatos = [APP_ROOT / ".env", APP_ROOT.parent / "futebol_dados" / ".env"]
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


def posicao_jogo_para_exibicao(pos_det: str) -> str:
    if pos_det in ("LAT", "ZAG"):
        return "DEF"
    if pos_det in ("GOL", "DEF", "MEI", "ATA"):
        return pos_det
    return "MEI"


carregar_env()
DB_NAME = os.environ.get("MOTHERDUCK_DB", "futebol")

_LOCK = threading.Lock()
_CON: duckdb.DuckDBPyConnection | None = None


def get_con() -> duckdb.DuckDBPyConnection:
    global _CON
    if _CON is None:
        if not os.environ.get("MOTHERDUCK_TOKEN"):
            raise RuntimeError("MOTHERDUCK_TOKEN não encontrado no .env.")
        con = duckdb.connect(f"md:{DB_NAME}")
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS resenha_fc_jogadores (
                id_jogador BIGINT PRIMARY KEY,
                nome_exibicao VARCHAR,
                posicao_exibicao VARCHAR,
                atualizado_em TIMESTAMP
            )
            """
        )
        con.execute(
            """
            CREATE TABLE IF NOT EXISTS resenha_fc_pontuacoes_rodada (
                id_registro VARCHAR PRIMARY KEY,
                rodada INTEGER,
                pontos DOUBLE,
                patrimonio DOUBLE,
                criado_em TIMESTAMP
            )
            """
        )
        _CON = con
    return _CON


def sincronizar_bootstrap_local(edicoes: dict[int, dict[str, Any]]) -> None:
    """Atualiza public/data/bootstrap.json com as edições salvas para persistir no build/Vercel."""
    if not BOOTSTRAP_PATH.is_file():
        return
    try:
        data = json.loads(BOOTSTRAP_PATH.read_text(encoding="utf-8"))
        for j in data.get("jogadores", []):
            jid = int(j["id"])
            nome_orig = j.get("nomeOriginal") or j["nome"]
            pos_orig = j.get("posicaoOriginal") or j["posicao"]
            j["nomeOriginal"] = nome_orig
            j["posicaoOriginal"] = pos_orig

            ed = edicoes.get(jid)
            if ed:
                j["nome"] = ed["nomeExibicao"] or nome_orig
                pos_det = ed["posicaoExibicao"] or pos_orig
                j["posicaoDetalhada"] = pos_det
                j["posicao"] = posicao_jogo_para_exibicao(pos_det)
            else:
                j["nome"] = nome_orig
                j["posicaoDetalhada"] = pos_orig
                j["posicao"] = posicao_jogo_para_exibicao(pos_orig)

        tmp = BOOTSTRAP_PATH.with_suffix(".tmp")
        tmp.write_text(
            json.dumps(data, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )
        tmp.replace(BOOTSTRAP_PATH)
    except Exception:
        pass


def listar_edicoes_db() -> dict[int, dict[str, Any]]:
    con = get_con()
    rows = con.execute(
        """
        SELECT id_jogador, nome_exibicao, posicao_exibicao, CAST(atualizado_em AS VARCHAR)
        FROM resenha_fc_jogadores
        ORDER BY id_jogador
        """
    ).fetchall()
    return {
        int(r[0]): {
            "idJogador": int(r[0]),
            "nomeExibicao": str(r[1]) if r[1] else None,
            "posicaoExibicao": str(r[2]) if r[2] else None,
            "atualizadoEm": str(r[3]) if r[3] else None,
        }
        for r in rows
    }


class EdicaoJogadorBody(BaseModel):
    nomeExibicao: str = Field(..., min_length=1, max_length=120)
    posicaoExibicao: str = Field(..., min_length=2, max_length=10)


app = FastAPI(title="API Local de Edição de Jogadores")


@app.get("/api/health")
def health() -> dict[str, Any]:
    try:
        with _LOCK:
            con = get_con()
            total = con.execute("SELECT COUNT(*) FROM resenha_fc_jogadores").fetchone()[0]
        return {"ok": True, "banco": DB_NAME, "tabela": "resenha_fc_jogadores", "totalEdicoes": int(total)}
    except Exception as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc


@app.get("/api/jogadores/edicoes")
def get_edicoes() -> dict[str, Any]:
    with _LOCK:
        edicoes = listar_edicoes_db()
    return {"edicoes": list(edicoes.values())}


@app.put("/api/jogadores/{id_jogador}")
def salvar_edicao(id_jogador: int, body: EdicaoJogadorBody) -> dict[str, Any]:
    nome = body.nomeExibicao.strip()
    pos = body.posicaoExibicao.strip().upper()
    if not nome:
        raise HTTPException(status_code=400, detail="Informe um nome válido.")
    if pos not in POSICOES_VALIDAS:
        raise HTTPException(
            status_code=400,
            detail=f"Posição inválida. Use uma de: {', '.join(sorted(POSICOES_VALIDAS))}.",
        )

    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    with _LOCK:
        con = get_con()
        con.execute("DELETE FROM resenha_fc_jogadores WHERE id_jogador = ?", [id_jogador])
        con.execute(
            """
            INSERT INTO resenha_fc_jogadores (id_jogador, nome_exibicao, posicao_exibicao, atualizado_em)
            VALUES (?, ?, ?, ?)
            """,
            [id_jogador, nome, pos, agora],
        )
        edicoes = listar_edicoes_db()
        sincronizar_bootstrap_local(edicoes)

    return {
        "ok": True,
        "edicao": edicoes[id_jogador],
    }


@app.delete("/api/jogadores/{id_jogador}")
def remover_edicao(id_jogador: int) -> dict[str, Any]:
    with _LOCK:
        con = get_con()
        con.execute("DELETE FROM resenha_fc_jogadores WHERE id_jogador = ?", [id_jogador])
        edicoes = listar_edicoes_db()
        sincronizar_bootstrap_local(edicoes)
    return {"ok": True, "idJogador": id_jogador}


class PontuacaoComunidadeBody(BaseModel):
    idRegistro: str = Field(..., min_length=4, max_length=120)
    pontos: float
    patrimonio: float


@app.post("/api/rodadas/{rodada}/pontuacao")
def registrar_pontuacao_comunidade(rodada: int, body: PontuacaoComunidadeBody) -> dict[str, Any]:
    if rodada < 1 or rodada > 38:
        raise HTTPException(status_code=400, detail="Rodada inválida.")
    agora = datetime.now(timezone.utc).replace(tzinfo=None)
    with _LOCK:
        con = get_con()
        con.execute("DELETE FROM resenha_fc_pontuacoes_rodada WHERE id_registro = ?", [body.idRegistro])
        con.execute(
            """
            INSERT INTO resenha_fc_pontuacoes_rodada (id_registro, rodada, pontos, patrimonio, criado_em)
            VALUES (?, ?, ?, ?, ?)
            """,
            [body.idRegistro, rodada, float(body.pontos), float(body.patrimonio), agora],
        )
        rows = con.execute(
            "SELECT pontos FROM resenha_fc_pontuacoes_rodada WHERE rodada = ?", [rodada]
        ).fetchall()
    return {"ok": True, "rodada": rodada, "pontuacoes": [float(r[0]) for r in rows]}


@app.get("/api/rodadas/{rodada}/comunidade")
def listar_comunidade_rodada(rodada: int) -> dict[str, Any]:
    if rodada < 1 or rodada > 38:
        raise HTTPException(status_code=400, detail="Rodada inválida.")
    with _LOCK:
        con = get_con()
        rows = con.execute(
            "SELECT pontos FROM resenha_fc_pontuacoes_rodada WHERE rodada = ?", [rodada]
        ).fetchall()
    return {"rodada": rodada, "pontuacoes": [float(r[0]) for r in rows]}


if __name__ == "__main__":
    uvicorn.run(app, host="127.0.0.1", port=8001, log_level="info")
