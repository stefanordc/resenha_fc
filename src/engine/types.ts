export type Posicao = 'GOL' | 'DEF' | 'MEI' | 'ATA';
export type PosicaoDetalhada = 'GOL' | 'DEF' | 'LAT' | 'ZAG' | 'MEI' | 'ATA';

export type FormacaoId =
  | '3-4-3'
  | '3-5-2'
  | '4-3-3'
  | '4-4-2'
  | '4-5-1'
  | '5-3-2'
  | '5-4-1';

export interface FormacaoConfig {
  id: FormacaoId;
  rotulo: string;
  vagas: Record<Posicao, number>;
  reservasPermitidas: Posicao[];
}

export interface Clube {
  id: number;
  nome: string;
  sigla: string;
  urlEscudo: string | null;
  corPrimaria: string;
  corSecundaria: string;
  promovido2026: boolean;
}

export interface EstatisticaPartidaJogador {
  idJogo: number;
  idJogador: number;
  idClube: number;
  posicao: Posicao;
  titular: boolean;
  minutosJogados: number;
  gols: number;
  assistencias: number;
  finalizacoesTrave: number;
  finalizacoesNoGolNaoEntrou: number;
  finalizacoesFora: number;
  desarmes: number;
  golsSofridos: number;
  defesasTotais: number;
  defesasDificeis: number;
  penaltisDefendidos: number;
  penaltisPerdidos: number;
  golsContra: number;
  cartoesAmarelos: number;
  cartoesVermelhos: number;
}

export interface ItemPontuacao {
  chave: string;
  rotulo: string;
  quantidade: number;
  pontosUnitarios: number;
  pontosTotal: number;
}

export interface ResultadoPontosJogador {
  total: number;
  itens: ItemPontuacao[];
  jogou: boolean;
}

export type MetadeTabela = 'cima' | 'baixo';
export type ResultadoPartida = 'V' | 'E' | 'D';

export interface ResultadoPontosTecnico {
  mediaTitulares: number;
  bonus: number;
  total: number;
  parteClube: MetadeTabela;
  parteAdversario: MetadeTabela;
  resultado: ResultadoPartida;
}

export interface PartidaAgenda {
  idJogo: number;
  rodada: number;
  data: string;
  hora: string | null;
  estadio: string | null;
  idMandante: number;
  idVisitante: number;
}

export interface GolEvento {
  minuto: number;
  acrescimo: number | null;
  idClube: number;
  idJogador: number;
  nomeJogador: string;
  tipoGol: string | null;
}

export interface PartidaResultado extends PartidaAgenda {
  golsMandante: number;
  golsVisitante: number;
  gols: GolEvento[];
  idTecnicoMandante: number | null;
  idTecnicoVisitante: number | null;
}

export interface ClassificacaoLinha {
  posicao: number;
  idClube: number;
  nomeClube: string;
  pontos: number;
  jogos: number;
  vitorias: number;
  empates: number;
  derrotas: number;
  golsPro: number;
  golsContra: number;
  saldoGols: number;
  metade: MetadeTabela;
}

export interface ResumoTemporadaHistorica {
  temporada: number;
  divisao: 'A' | 'B';
  jogos: number;
  minutos: number;
  gols: number;
  assistencias: number;
  desarmes: number;
  somaPontos: number;
  mediaPontos: number;
}

export interface HistoricoBasePreco {
  origem: 'serie_a_2025' | 'serie_b_2025' | 'anterior_a' | 'anterior_b' | 'sem_historico';
  temporadaUsada: number | null;
  jogos: number;
  somaPontosBruta: number;
  mediaBruta: number | null;
  notaAjustada: number | null;
  percentil: number;
}

export interface JogadorCatalogo {
  id: number;
  nome: string;
  nomeOriginal?: string;
  posicao: Posicao;
  posicaoOriginal?: Posicao;
  posicaoDetalhada?: PosicaoDetalhada;
  idClubeInicial: number;
  urlFoto: string | null;
  precoInicial: number;
  origemPreco: HistoricoBasePreco;
  historico: ResumoTemporadaHistorica[];
}

export interface TecnicoCatalogo {
  id: number;
  nome: string;
  idClubeInicial: number;
  urlFoto: string | null;
  precoInicial: number;
  origemPreco: HistoricoBasePreco;
  historico: Array<{
    temporada: number;
    divisao: 'A' | 'B';
    jogos: number;
    vitorias: number;
    empates: number;
    derrotas: number;
    somaPontos: number;
    mediaPontos: number;
  }>;
}

export interface ResultadoValorizacao {
  precoAnterior: number;
  meta: number;
  variacao: number;
  novoPreco: number;
}

export interface Escalacao {
  formacao: FormacaoId;
  titulares: number[]; // 11 IDs de jogadores
  reservas: Partial<Record<Posicao, number>>; // no máximo 1 por posição
  idTecnico: number | null;
}

export interface SubstituicaoReserva {
  posicao: Posicao;
  idTitularAusente: number;
  idReservaEntrou: number;
  pontosReserva: number;
}

export interface DadosRodadaRevelada {
  rodada: number;
  partidas: PartidaResultado[];
  estatisticasJogadores: Record<number, EstatisticaPartidaJogador>;
  pontuacoesJogadores: Record<number, ResultadoPontosJogador>;
  pontuacoesTecnicos: Record<number, ResultadoPontosTecnico & { idClube: number; idJogo: number }>;
  transferenciasReveladas: Array<{ idJogador: number; novoIdClube: number }>;
  tecnicosClubeRevelados: Array<{ idTecnico: number; novoIdClube: number }>;
}

export interface BootstrapDados {
  geradoEm: string;
  temporada: number;
  calibracao: {
    fatorSerieB: number;
    kValorizacao: number;
    mediaPontos2025: number;
    precoMedioInicial2025: number;
    mediaPorPosicao2025: Record<Posicao, number>;
    mediaTecnicos2025: number;
  };
  clubes: Clube[];
  tabelaFinal2025: ClassificacaoLinha[];
  agenda: PartidaAgenda[];
  jogadores: JogadorCatalogo[];
  tecnicos: TecnicoCatalogo[];
}

/**
 * Interfaces preparadas para expansão futura de ligas (fora desta versão).
 */
export interface LigaParticipante {
  idUsuario: string;
  nomeTime: string;
  pontosTotais: number;
  patrimonioAtual: number;
  pontosPorRodada: Record<number, number>;
}

export interface LigaFutura {
  id: string;
  nome: string;
  temporada: number;
  codigoConvite: string;
  participantes: LigaParticipante[];
}
