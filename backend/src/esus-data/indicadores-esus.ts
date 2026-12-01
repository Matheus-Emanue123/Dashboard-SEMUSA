import { LinhaResultado } from '../materno-importacao/planilha.parser';

// e-SUS Data (https://indicadores.brcursos.com.br), plataforma da BR Cursos sobre o e-SUS APS do
// município. O site é um app React que consome uma API JSON própria (/api), que é o que usamos
// aqui: não há HTML para raspar. O acesso exige o CPF e a senha de um usuário da plataforma.
export const URL_ESUS_DATA = 'https://indicadores.brcursos.com.br/api';

// Os dois painéis do "Módulo Indicador - ESF" com indicadores materno-infantis.
export const PAINEIS_ESUS = {
  gestante: { rota: '/gestante', nome: 'e-SUS Data - Cuidado da Mulher: Gestação e Puerpério' },
  crianca: { rota: '/infantil-indicador', nome: 'e-SUS Data - Indicador Saúde Infantil' },
} as const;

export type NomePainelEsus = keyof typeof PAINEIS_ESUS;

// Cada prática vem como { count, percentage } sobre o `total` do painel. O `percentage` vem com
// ponto num painel e vírgula no outro, então o resultado é recalculado a partir de count/total.
export interface IndicadorEsus {
  codigo: string;
  painel: NomePainelEsus;
  chave: string; // campo da resposta de /indicador
  // Indicador do catálogo do dashboard a que corresponde (só documentação; null = sem ficha).
  ficha: string | null;
}

const gestante = (codigo: string, chave: string, ficha: string | null): IndicadorEsus => ({ codigo, painel: 'gestante', chave, ficha });
const crianca = (codigo: string, chave: string, ficha: string | null): IndicadorEsus => ({ codigo, painel: 'crianca', chave, ficha });

// Ficam de fora os que já coletamos de outra fonte (Power BI da VIEP, com série mensal):
//   captacao_precoce  ("1ª consulta até a 12ª semana")   → mi31, VIEP_PRENATAL_ATE_12_SEMANAS
//   consultas_prenatal ("7 ou mais consultas de pré-natal") → mi13, VIEP_7_CONSULTAS_PRENATAL
// E saude_bucal_gestacao (mi19): a plataforma devolve 0 em todos os quadrimestres (não calcula
// ainda); gravar 0% seria dado falso. Incluir aqui quando o painel passar a mostrar valores.
export const INDICADORES_ESUS: IndicadorEsus[] = [
  gestante('ESUS_GESTANTE_AFERICAO_PA', 'afericao_pressao', 'mi14'),
  gestante('ESUS_GESTANTE_PESO_ALTURA', 'peso_altura', 'mi15'),
  gestante('ESUS_GESTANTE_EXAMES_1TRI', 'exames_1trimestre', 'mi17'),
  gestante('ESUS_GESTANTE_EXAMES_3TRI', 'exames_3trimestre', 'mi18'),
  gestante('ESUS_GESTANTE_VISITAS_ACS', 'visitas_acs', 'mi20'),
  gestante('ESUS_PUERPERIO_CONSULTA', 'consulta_puerperio', 'mi21'),
  gestante('ESUS_GESTANTE_DTPA', 'vacina_dtpa', 'mi22'),
  gestante('ESUS_PUERPERIO_VISITA_ACS', 'visita_puerperio', 'mi23'),
  gestante('ESUS_GESTANTE_SAUDE_BUCAL', 'saude_bucal_gestacao', 'mi19'),
  crianca('ESUS_CRIANCA_1A_CONSULTA_30D', 'primeira_consulta_30dias', 'mi24'),
  crianca('ESUS_CRIANCA_9_CONSULTAS_2A', 'nove_consultas_ate_2anos', 'mi25'),
  // mi29 pede as duas visitas na mesma criança; aqui cada visita vira uma ficha própria.
  crianca('ESUS_CRIANCA_VISITA_ACS_30D', 'visita_acs_30dias', 'mi39'),
  crianca('ESUS_CRIANCA_VISITA_ACS_6M', 'visita_acs_6meses', 'mi40'),
  crianca('ESUS_CRIANCA_PESO_ALTURA', 'peso_altura', 'mi41'),
  // Vacina a vacina (o mi01 exige todas na mesma criança, o que os totais não dizem).
  crianca('ESUS_CRIANCA_VACINA_PENTA', 'vacina_penta', 'mi42'),
  crianca('ESUS_CRIANCA_VACINA_VIP', 'vacina_vip', 'mi43'),
  crianca('ESUS_CRIANCA_VACINA_SCR', 'vacina_scr', 'mi44'),
  crianca('ESUS_CRIANCA_VACINA_VPC', 'vacina_vpc', 'mi45'),
];

// ---- Quadrimestres -------------------------------------------------------------------------

export interface Quadrimestre {
  ano: number;
  numero: 1 | 2 | 3;
}

// Aceita os dois formatos da API: "Q1/2026" (filtro da gestante) e "3º Quadrimestre/2026" (criança).
export function lerQuadrimestre(texto: unknown): Quadrimestre | null {
  const m = String(texto ?? '').trim().match(/^(?:Q([123])|([123])\s*[ºo°]?\s*Quadrimestre)\s*\/\s*(\d{4})$/i);
  if (!m) return null;
  return { ano: Number(m[3]), numero: Number(m[1] ?? m[2]) as 1 | 2 | 3 };
}

export const quadrimestreDe = (data: Date): Quadrimestre =>
  ({ ano: data.getUTCFullYear(), numero: (Math.floor(data.getUTCMonth() / 4) + 1) as 1 | 2 | 3 });

const ordem = (q: Quadrimestre) => q.ano * 10 + q.numero;

// Gravado no 1º mês do quadrimestre (jan, mai, set), como os demais períodos da tabela.
export const periodoDoQuadrimestre = (q: Quadrimestre) => `${q.ano}-${String((q.numero - 1) * 4 + 1).padStart(2, '0')}-01`;

export const rotuloQuadrimestre = (q: Quadrimestre) => `Q${q.numero}/${q.ano}`;

// Gestante: quadrimestres da DPP de `anoInicial` até o corrente. Os seguintes têm gestações em
// andamento (os indicadores de puerpério ainda nem podem ter acontecido), então ficam de fora.
export function quadrimestresParaColetar(disponiveis: unknown[], anoInicial: number, hoje: Date): string[] {
  const limite = ordem(quadrimestreDe(hoje));
  return disponiveis
    .map(t => ({ texto: String(t), q: lerQuadrimestre(t) }))
    .filter((x): x is { texto: string; q: Quadrimestre } => x.q !== null && x.q.ano >= anoInicial && ordem(x.q) <= limite)
    .sort((a, b) => ordem(a.q) - ordem(b.q))
    .map(x => x.texto);
}

// ---- Resposta de /indicador → observações --------------------------------------------------

export interface ObservacaoEsus {
  codigo: string;
  periodo: string;
  numerador: number;
  denominador: number;
}

const inteiro = (v: unknown, campo: string): number => {
  const n = Number(v);
  if (!Number.isInteger(n) || n < 0) throw new Error(`e-SUS Data devolveu valor inválido em "${campo}": ${JSON.stringify(v)}`);
  return n;
};

export function extrairObservacoes(painel: NomePainelEsus, resposta: unknown, quadrimestre: Quadrimestre): ObservacaoEsus[] {
  const r = (resposta ?? {}) as Record<string, unknown>;
  if (r.total === undefined) throw new Error(`Resposta do painel ${painel} sem o campo "total".`);
  const total = inteiro(r.total, 'total');
  if (total === 0) return [];
  const periodo = periodoDoQuadrimestre(quadrimestre);
  return INDICADORES_ESUS.filter(i => i.painel === painel).map(i => {
    const pratica = r[i.chave] as { count?: unknown } | undefined;
    if (!pratica || pratica.count === undefined) throw new Error(`Resposta do painel ${painel} sem o indicador "${i.chave}".`);
    const numerador = inteiro(pratica.count, i.chave);
    if (numerador > total) throw new Error(`"${i.chave}" maior que o total (${numerador} > ${total}).`);
    return { codigo: i.codigo, periodo, numerador, denominador: total };
  });
}

export function paraLinhas(observacoes: ObservacaoEsus[], agora: string): LinhaResultado[] {
  const painelDe = new Map(INDICADORES_ESUS.map(i => [i.codigo, i.painel]));
  return observacoes.map(o => ({
    periodo_referencia: o.periodo,
    codigo_indicador: o.codigo,
    tipo_atendimento: 'Geral',
    detalhamento: 'Sem detalhamento',
    resultado: o.numerador / o.denominador,
    numerador: o.numerador,
    denominador: o.denominador,
    unidade_medida: 'percentual',
    justificativa: null,
    relatorio_fonte: PAINEIS_ESUS[painelDe.get(o.codigo)!].nome,
    data_registro: agora.slice(0, 10),
    area_responsavel: 'Atenção Primária à Saúde',
    // Período = quadrimestre (DPP para gestantes). É monitoramento local, não a apuração oficial do SIAPS.
    situacao_dado: 'Coletado automaticamente do e-SUS Data (quadrimestral)',
    atualizado_em: agora,
  }));
}
