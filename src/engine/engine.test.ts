import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { APP_CONFIG } from '../config/appConfig';
import {
  calcularBonusTecnico,
  calcularClassificacao,
  calcularFatorSerieB,
  calcularKCalibrado,
  calcularMetaValorizacao,
  calcularNovoPreco,
  calcularPatrimonio,
  calcularPontosJogador,
  calcularPontosTecnico,
  calcularPrecosIniciais,
  gerarAnalisePosRodada,
  mapearProximosConfrontos,
  obterMetadeClubesParaRodada,
  resolverSubstituicoesEResultadoTime,
  validarEscalacao,
  type ClassificacaoLinha,
  type EntidadeMercadoResumo,
  type Escalacao,
  type EstatisticaPartidaJogador,
  type Posicao,
} from './index';

function baseStats(
  override: Partial<EstatisticaPartidaJogador> = {}
): EstatisticaPartidaJogador {
  return {
    idJogo: 1,
    idJogador: 10,
    idClube: 100,
    posicao: 'MEI',
    titular: true,
    minutosJogados: 90,
    gols: 0,
    assistencias: 0,
    finalizacoesTrave: 0,
    finalizacoesNoGolNaoEntrou: 0,
    finalizacoesFora: 0,
    desarmes: 0,
    golsSofridos: 1,
    defesasTotais: 0,
    defesasDificeis: 0,
    penaltisDefendidos: 0,
    penaltisPerdidos: 0,
    golsContra: 0,
    cartoesAmarelos: 0,
    cartoesVermelhos: 0,
    ...override,
  };
}

describe('Pontuação de jogadores', () => {
  it('soma gols, assistências, finalizações sem sobreposição e desarmes', () => {
    const res = calcularPontosJogador(
      baseStats({
        posicao: 'ATA',
        gols: 2, // +20
        assistencias: 1, // +5
        finalizacoesTrave: 1, // +3
        finalizacoesNoGolNaoEntrou: 2, // +4
        finalizacoesFora: 3, // +3
        desarmes: 2, // +4
      })
    );
    expect(res.total).toBe(39);
    expect(res.itens.map((i) => i.chave)).toEqual([
      'gol',
      'assistencia',
      'trave',
      'finalizacao_gol',
      'finalizacao_fora',
      'desarme',
    ]);
  });

  it('aplica sem sofrer gol apenas para GOL e DEF conforme minutos em campo', () => {
    // DEF com 11+ min sem sofrer gol: +5
    expect(
      calcularPontosJogador(baseStats({ posicao: 'DEF', minutosJogados: 11, golsSofridos: 0 }))
        .total
    ).toBe(5);
    // DEF com 1 a 10 min sem sofrer gol: +2
    expect(
      calcularPontosJogador(baseStats({ posicao: 'DEF', minutosJogados: 10, golsSofridos: 0 }))
        .total
    ).toBe(2);
    // DEF com 1 min sem sofrer gol: +2
    expect(
      calcularPontosJogador(baseStats({ posicao: 'DEF', minutosJogados: 1, golsSofridos: 0 }))
        .total
    ).toBe(2);
    // DEF que sofreu gol em campo: 0 (não ganha SG e não perde -1 por gol sofrido)
    expect(
      calcularPontosJogador(baseStats({ posicao: 'DEF', minutosJogados: 90, golsSofridos: 2 }))
        .total
    ).toBe(0);
    // MEI e ATA não ganham bônus de sem sofrer gol
    expect(
      calcularPontosJogador(baseStats({ posicao: 'MEI', minutosJogados: 90, golsSofridos: 0 }))
        .total
    ).toBe(0);
    expect(
      calcularPontosJogador(baseStats({ posicao: 'ATA', minutosJogados: 90, golsSofridos: 0 }))
        .total
    ).toBe(0);
  });

  it('evita dupla contagem nas defesas do goleiro (pênalti defendido, defesa difícil e simples)', () => {
    // 5 defesas totais, sendo 1 pênalti defendido (+10), 2 difíceis (+6), logo 2 simples (+2)
    // 1 gol sofrido (-1) -> total = 17
    const res = calcularPontosJogador(
      baseStats({
        posicao: 'GOL',
        minutosJogados: 90,
        defesasTotais: 5,
        penaltisDefendidos: 1,
        defesasDificeis: 2,
        golsSofridos: 1,
      })
    );
    expect(res.total).toBe(17);
    const porChave = Object.fromEntries(res.itens.map((i) => [i.chave, i.quantidade]));
    expect(porChave.penalti_defendido).toBe(1);
    expect(porChave.defesa_dificil).toBe(2);
    expect(porChave.defesa_simples).toBe(2);
    expect(porChave.gol_sofrido).toBe(1);
  });

  it('limita defesa difícil ao máximo de defesas não-pênalti quando há ruído nos dados', () => {
    const res = calcularPontosJogador(
      baseStats({
        posicao: 'GOL',
        defesasTotais: 1,
        penaltisDefendidos: 0,
        defesasDificeis: 2, // anomalia maior que defesasTotais
        golsSofridos: 0, // +5 SG
      })
    );
    // 1 defesa difícil (+3) + SG (+5) = 8
    expect(res.total).toBe(8);
  });

  it('substitui cartão amarelo pelo vermelho (inclusive segundo amarelo)', () => {
    const apenasAmarelo = calcularPontosJogador(
      baseStats({ cartoesAmarelos: 1, cartoesVermelhos: 0 })
    );
    expect(apenasAmarelo.total).toBe(-2);

    const segundoAmareloEVermelho = calcularPontosJogador(
      baseStats({ cartoesAmarelos: 2, cartoesVermelhos: 1 })
    );
    expect(segundoAmareloEVermelho.total).toBe(-5);
    expect(segundoAmareloEVermelho.itens).toHaveLength(1);
    expect(segundoAmareloEVermelho.itens[0]?.chave).toBe('cartao_vermelho');
  });

  it('aplica pênalti perdido (-5) e gol contra (-4)', () => {
    const res = calcularPontosJogador(baseStats({ penaltisPerdidos: 1, golsContra: 1 }));
    expect(res.total).toBe(-9);
  });
});

describe('Técnico e classificação', () => {
  it('aplica corretamente toda a tabela de bônus de técnico', () => {
    expect(calcularBonusTecnico('cima', 'baixo', 'V')).toBe(2);
    expect(calcularBonusTecnico('cima', 'baixo', 'E')).toBe(0);
    expect(calcularBonusTecnico('cima', 'baixo', 'D')).toBe(-2);

    expect(calcularBonusTecnico('baixo', 'cima', 'V')).toBe(3);
    expect(calcularBonusTecnico('baixo', 'cima', 'E')).toBe(1);
    expect(calcularBonusTecnico('baixo', 'cima', 'D')).toBe(-1);

    expect(calcularBonusTecnico('cima', 'cima', 'V')).toBe(1);
    expect(calcularBonusTecnico('cima', 'cima', 'E')).toBe(0);
    expect(calcularBonusTecnico('cima', 'cima', 'D')).toBe(-1);

    expect(calcularBonusTecnico('baixo', 'baixo', 'V')).toBe(1);
    expect(calcularBonusTecnico('baixo', 'baixo', 'E')).toBe(0);
    expect(calcularBonusTecnico('baixo', 'baixo', 'D')).toBe(-1);
  });

  it('calcula pontos do técnico como média dos titulares + bônus', () => {
    const res = calcularPontosTecnico([10, 5, 2, 0, 8, 4, 6, 3, 7, 5, 5], 'baixo', 'cima', 'V');
    expect(res.mediaTitulares).toBe(5);
    expect(res.bonus).toBe(3);
    expect(res.total).toBe(8);
  });

  it('usa tabela de 2025 nas rodadas 1 a 5 (com promovidos na parte de baixo) e tabela atual a partir da 6', () => {
    const clubes = Array.from({ length: 20 }, (_, i) => ({
      id: i + 1,
      nome: `Clube ${String(i + 1).padStart(2, '0')}`,
    }));
    const tabela2025: ClassificacaoLinha[] = clubes.slice(0, 16).map((c, idx) => ({
      posicao: idx + 1,
      idClube: c.id,
      nomeClube: c.nome,
      pontos: 80 - idx * 2,
      jogos: 38,
      vitorias: 20 - idx,
      empates: 10,
      derrotas: 8 + idx,
      golsPro: 50,
      golsContra: 30,
      saldoGols: 20,
      metade: idx < 10 ? 'cima' : 'baixo',
    }));
    // Clube 20 (promovido) lidera em 2026 após 5 rodadas
    const classifAtual = calcularClassificacao(clubes, [
      { idMandante: 20, idVisitante: 1, golsMandante: 3, golsVisitante: 0 },
    ]);

    const r5 = obterMetadeClubesParaRodada(5, tabela2025, classifAtual);
    expect(r5.get(20)).toBe('baixo'); // promovido continua em baixo até rodada 5
    expect(r5.get(1)).toBe('cima'); // 1º em 2025 continua em cima até rodada 5

    const r6 = obterMetadeClubesParaRodada(6, tabela2025, classifAtual);
    expect(r6.get(20)).toBe('cima'); // a partir da rodada 6 vale a classificação atual
  });
});

describe('Preço inicial e valorização', () => {
  it('calcula fator Série B -> Série A corretamente', () => {
    const fator = calcularFatorSerieB([
      { mediaB: 5, mediaA: 4 },
      { mediaB: 10, mediaA: 8 },
    ]);
    expect(fator).toBe(0.8);
  });

  it('calcula preço inicial com shrinkage, percentil na posição e 5,08 para sem histórico', () => {
    const precos = calcularPrecosIniciais(
      [
        {
          id: 1,
          grupo: 'ATA',
          origem: 'serie_a_2025',
          temporadaUsada: 2025,
          jogos: 30,
          somaPontosBruta: 300, // média 10
        },
        {
          id: 2,
          grupo: 'ATA',
          origem: 'serie_b_2025',
          temporadaUsada: 2025,
          jogos: 30,
          somaPontosBruta: 200, // média 6.67 * 0.75 = 5.0
        },
        {
          id: 3,
          grupo: 'ATA',
          origem: 'serie_a_2025',
          temporadaUsada: 2025,
          jogos: 30,
          somaPontosBruta: 90, // média 3
        },
        {
          id: 4,
          grupo: 'ATA',
          origem: 'sem_historico',
          temporadaUsada: null,
          jogos: 0,
          somaPontosBruta: 0,
        },
      ],
      { ATA: 5 },
      0.75
    );

    expect(precos.get(1)?.precoInicial).toBe(20); // p = 1.0 -> 3 + 17*1 = 20
    expect(precos.get(2)?.precoInicial).toBe(7.25); // p = 0.5 -> 3 + 17*0.25 = 7.25
    expect(precos.get(3)?.precoInicial).toBe(3); // p = 0.0 -> 3
    expect(precos.get(4)?.precoInicial).toBe(5.08); // p = 0.35 -> 3 + 17*0.1225 = 5.0825 -> 5.08
  });

  it('calcula meta, variação limitada a +-2,5, piso em 1 e mantém preço se não jogar', () => {
    const k = calcularKCalibrado(4.8, 8.0);
    expect(k).toBe(0.6);
    expect(calcularMetaValorizacao(10, k)).toBe(6);

    // Jogou e fez 16 pontos (meta 6): 0.15 * 10 = +1.50
    const subiu = calcularNovoPreco(10, 16, true, { k });
    expect(subiu.variacao).toBe(1.5);
    expect(subiu.novoPreco).toBe(11.5);

    // Jogou e fez 40 pontos -> variação travada em +2.5
    const teto = calcularNovoPreco(10, 40, true, { k });
    expect(teto.variacao).toBe(2.5);
    expect(teto.novoPreco).toBe(12.5);

    // Jogou e desabou com preço baixo -> piso em 1.00
    const piso = calcularNovoPreco(2, -20, true, { k });
    expect(piso.novoPreco).toBe(1);
    expect(piso.variacao).toBe(-1);

    // Não jogou -> preço inalterado
    const ausente = calcularNovoPreco(10, 0, false, { k });
    expect(ausente.variacao).toBe(0);
    expect(ausente.novoPreco).toBe(10);
  });
});

describe('Escalação, reservas e patrimônio', () => {
  const jogadores = new Map<number, EntidadeMercadoResumo>([
    [1, { id: 1, posicao: 'GOL', idClube: 1, precoAtual: 8 }],
    [2, { id: 2, posicao: 'DEF', idClube: 1, precoAtual: 7 }],
    [3, { id: 3, posicao: 'DEF', idClube: 1, precoAtual: 9 }],
    [4, { id: 4, posicao: 'DEF', idClube: 2, precoAtual: 6 }],
    [5, { id: 5, posicao: 'DEF', idClube: 2, precoAtual: 8 }],
    [6, { id: 6, posicao: 'MEI', idClube: 2, precoAtual: 10 }],
    [7, { id: 7, posicao: 'MEI', idClube: 3, precoAtual: 8 }],
    [8, { id: 8, posicao: 'MEI', idClube: 3, precoAtual: 7 }],
    [9, { id: 9, posicao: 'ATA', idClube: 3, precoAtual: 12 }],
    [10, { id: 10, posicao: 'ATA', idClube: 4, precoAtual: 10 }],
    [11, { id: 11, posicao: 'ATA', idClube: 4, precoAtual: 9 }],
    // Reservas
    [12, { id: 12, posicao: 'DEF', idClube: 5, precoAtual: 6 }], // válido (<= 6)
    [13, { id: 13, posicao: 'DEF', idClube: 5, precoAtual: 6.5 }], // caro demais (> 6)
  ]);
  const tecnicos = new Map<number, EntidadeMercadoResumo>([
    [101, { id: 101, idClube: 1, precoAtual: 5 }],
    [102, { id: 102, idClube: 2, precoAtual: 5 }],
  ]);

  const escalacaoValida: Escalacao = {
    formacao: '4-3-3',
    titulares: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    reservas: { DEF: 12 },
    idTecnico: 101,
  };

  it('valida orçamento, formação, limite de 5 por clube e preço do reserva', () => {
    const ok = validarEscalacao(escalacaoValida, 100, jogadores, tecnicos);
    expect(ok.valida).toBe(true);
    expect(ok.custoTotal).toBe(99);

    // Reserva mais caro que o titular mais barato da posição -> inválido
    const reservaCaro = validarEscalacao(
      { ...escalacaoValida, reservas: { DEF: 13 } },
      100,
      jogadores,
      tecnicos
    );
    expect(reservaCaro.valida).toBe(false);

    // Estoura orçamento -> inválido
    const semGrana = validarEscalacao(escalacaoValida, 98, jogadores, tecnicos);
    expect(semGrana.valida).toBe(false);
  });

  it('bloqueia quando titulares + técnico passam de 5 do mesmo clube', () => {
    const mapClube1 = new Map(jogadores);
    mapClube1.set(4, { id: 4, posicao: 'DEF', idClube: 1, precoAtual: 6 });
    mapClube1.set(5, { id: 5, posicao: 'DEF', idClube: 1, precoAtual: 8 });
    // Agora clube 1 tem 5 titulares (1,2,3,4,5) + técnico 101 = 6
    const res = validarEscalacao(escalacaoValida, 100, mapClube1, tecnicos);
    expect(res.valida).toBe(false);
    expect(res.erros.some((e) => e.includes('Limite de 5'))).toBe(true);
  });

  it('cobre apenas 1 titular ausente da mesma posição com o reserva', () => {
    const posicoes = new Map<number, Posicao>();
    for (const [id, j] of jogadores.entries()) {
      if (j.posicao) posicoes.set(id, j.posicao);
    }
    const pontuacoes: Record<number, { total: number; itens: []; jogou: boolean }> = {
      1: { total: 6, itens: [], jogou: true },
      // 2 e 3 (ambos DEF) NÃO jogaram!
      4: { total: 5, itens: [], jogou: true },
      5: { total: 5, itens: [], jogou: true },
      6: { total: 4, itens: [], jogou: true },
      7: { total: 4, itens: [], jogou: true },
      8: { total: 4, itens: [], jogou: true },
      9: { total: 10, itens: [], jogou: true },
      10: { total: 2, itens: [], jogou: true },
      11: { total: 2, itens: [], jogou: true },
      12: { total: 7, itens: [], jogou: true }, // reserva DEF entra só no lugar de 1 ausente
    };

    const res = resolverSubstituicoesEResultadoTime(escalacaoValida, posicoes, pontuacoes, 5);
    expect(res.substituicoes).toHaveLength(1);
    expect(res.substituicoes[0]?.idReservaEntrou).toBe(12);
    expect(res.substituicoes[0]?.idTitularAusente).toBe(2);
    // Titulares que jogaram (6+5+5+4+4+4+10+2+2 = 42) + reserva (7) + técnico (5) = 54
    expect(res.totalPontos).toBe(54);
  });

  it('calcula patrimônio como caixa + preços atuais dos titulares e técnico (sem reservas)', () => {
    const precosJ = Object.fromEntries(Array.from(jogadores.values()).map((j) => [j.id, j.precoAtual]));
    const precosT = { 101: 5 };
    expect(calcularPatrimonio(1, escalacaoValida, precosJ, precosT)).toBe(100);
  });
});

describe('Garantias de configuração e anti-spoiler', () => {
  it('mantém o nome do app exclusivamente em appConfig.ts', () => {
    const raiz = path.resolve(__dirname, '../..');
    const html = fs.readFileSync(path.join(raiz, 'index.html'), 'utf-8');
    expect(html).not.toContain(APP_CONFIG.name);
  });

  it('garante que bootstrap.json não contém placares nem estatísticas de 2026', () => {
    const caminho = path.resolve(__dirname, '../../public/data/bootstrap.json');
    if (!fs.existsSync(caminho)) return;
    const raw = fs.readFileSync(caminho, 'utf-8');
    const data = JSON.parse(raw) as { agenda: Record<string, unknown>[] };
    expect(data.agenda).toHaveLength(380);
    for (const jogo of data.agenda) {
      expect(jogo).not.toHaveProperty('golsMandante');
      expect(jogo).not.toHaveProperty('golsVisitante');
      expect(jogo).not.toHaveProperty('gols');
    }
  });
});

describe('Análise pós-rodada e próximo adversário', () => {
  it('mapeia corretamente o próximo adversário e mando (Casa/Fora) de cada clube', () => {
    const clubes = new Map([
      [1, { id: 1, nome: 'Flamengo', sigla: 'FLA', urlEscudo: null, corPrimaria: '#000', corSecundaria: '#fff', promovido2026: false }],
      [2, { id: 2, nome: 'Palmeiras', sigla: 'PAL', urlEscudo: null, corPrimaria: '#000', corSecundaria: '#fff', promovido2026: false }],
    ]);
    const mapa = mapearProximosConfrontos(
      [{ idJogo: 99, rodada: 2, data: '2026-02-04', hora: '21:30', estadio: 'Maracanã', idMandante: 1, idVisitante: 2 }],
      2,
      clubes
    );
    expect(mapa.get(1)?.adversario.nome).toBe('Palmeiras');
    expect(mapa.get(1)?.mando).toBe('C');
    expect(mapa.get(2)?.adversario.nome).toBe('Flamengo');
    expect(mapa.get(2)?.mando).toBe('F');
  });

  it('gera destaques positivos, negativos, análise de histórico e benchmark da rodada', () => {
    const jogs = new Map([
      [1, { id: 1, nome: 'Craque', posicao: 'ATA' as Posicao, idClubeInicial: 1, urlFoto: null, precoInicial: 10, origemPreco: { origem: 'sem_historico' as const, temporadaUsada: null, jogos: 0, somaPontosBruta: 0, mediaBruta: null, notaAjustada: null, percentil: 0.35 }, historico: [] }],
      [2, { id: 2, nome: 'Decepção', posicao: 'MEI' as Posicao, idClubeInicial: 1, urlFoto: null, precoInicial: 10, origemPreco: { origem: 'sem_historico' as const, temporadaUsada: null, jogos: 0, somaPontosBruta: 0, mediaBruta: null, notaAjustada: null, percentil: 0.35 }, historico: [] }],
    ]);
    const analise = gerarAnalisePosRodada({
      rodada: 2,
      escalacao: { formacao: '4-3-3', titulares: [1, 2], reservas: {}, idTecnico: null },
      pontosTotal: 60,
      pontosTecnico: 0,
      custoEscalacao: 90,
      substituicoes: [],
      valorizacoesJogadores: { 1: { variacao: 1.8 }, 2: { variacao: -1.1 } },
      valorizacaoTecnico: null,
      dadosRodada: {
        rodada: 2,
        partidas: [],
        estatisticasJogadores: {},
        pontuacoesJogadores: {
          1: { total: 18, itens: [{ chave: 'gol', rotulo: 'Gol', quantidade: 1, pontosUnitarios: 10, pontosTotal: 10 }], jogou: true },
          2: { total: -3, itens: [{ chave: 'penalti_perdido', rotulo: 'Pênalti perdido', quantidade: 1, pontosUnitarios: -5, pontosTotal: -5 }], jogou: true },
        },
        pontuacoesTecnicos: {},
        transferenciasReveladas: [],
        tecnicosClubeRevelados: [],
      },
      jogadoresPorId: jogs,
      tecnicosPorId: new Map(),
      historicoCompleto: [
        { rodada: 1, pontosTotal: 45 },
        { rodada: 2, pontosTotal: 60 },
      ],
    });
    expect(analise.positivos[0]?.nome).toBe('Craque');
    expect(analise.negativos[0]?.nome).toBe('Decepção');
    expect(analise.historico.bateuRecordePessoal).toBe(true);
    expect(analise.historico.mediaHistorica).toBe(52.5);
    expect(analise.comunidade.mediaMercadoRodada).toBeGreaterThan(0);
  });
});
