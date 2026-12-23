/**
 * ÚNICO arquivo de configuração de marca, moeda, logo e parâmetros do jogo.
 * Nenhum outro arquivo deve escrever diretamente o nome do aplicativo ou da moeda.
 */
export const APP_CONFIG = {
  name: 'Resenha FC',
  tagline: 'Fantasy do Brasileirão 2026 com alma de várzea',
  currency: {
    singular: 'Conto',
    plural: 'Contos',
    symbol: 'C$',
  },
  logo: {
    initials: 'RF',
    ariaLabel: 'Escudo do aplicativo',
    primaryColor: '#16A34A',
    accentColor: '#FACC15',
    darkColor: '#0F172A',
  },
  season: {
    year: 2026,
    championshipId: 325,
    totalRounds: 38,
    initialBudget: 100,
    maxPerClub: 5,
    referenceTableLastRound: 5,
  },
  pricing: {
    minInitialPrice: 3,
    initialPriceSpread: 17,
    shrinkageGames: 5,
    noHistoryPercentile: 0.35,
    minPrice: 1,
    /**
     * Constante k (meta = k * preço), calibrada com os dados de 2025
     * (média de pontos por jogo 4,6633 ÷ preço médio ponderado 9,8445 = 0,4737).
     */
    valuationK: 0.4737,
    valuationRate: 0.15,
    valuationCap: 2.5,
  },
  scoring: {
    gol: 10,
    assistencia: 5,
    finalizacaoTrave: 3,
    finalizacaoNoGol: 2,
    finalizacaoFora: 1,
    desarme: 2,
    semSofrerGol11Mais: 5,
    semSofrerGol1a10: 2,
    defesaSimples: 1,
    defesaDificil: 3,
    penaltiDefendidoTotal: 10,
    golSofridoGoleiro: -1,
    penaltiPerdido: -5,
    golContra: -4,
    cartaoAmarelo: -2,
    cartaoVermelho: -5,
  },
  storageKey: 'fantasy_br2026_state_v1',
} as const;

export function formatCurrency(value: number, showSymbol = false): string {
  const formatted = value.toFixed(2).replace('.', ',');
  if (showSymbol) {
    return `${APP_CONFIG.currency.symbol} ${formatted}`;
  }
  const abs = Math.abs(value);
  const unit =
    abs === 1 ? APP_CONFIG.currency.singular : APP_CONFIG.currency.plural;
  return `${formatted} ${unit}`;
}
