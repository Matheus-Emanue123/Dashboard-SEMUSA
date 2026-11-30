import { Injectable, Logger } from '@nestjs/common';
import { createClient, SupabaseClient } from '@supabase/supabase-js';
import { EsusDataClient, EsusDataSessao } from './esus-data.client';
import {
  extrairObservacoes, lerQuadrimestre, ObservacaoEsus, PAINEIS_ESUS, paraLinhas,
  quadrimestresParaColetar, rotuloQuadrimestre,
} from './indicadores-esus';

const CHAVE_UNICA = 'periodo_referencia,codigo_indicador,tipo_atendimento,detalhamento';
// Antes de 2026 a base da plataforma é quase vazia (Q1/2025 tem 56 gestantes no município).
const ANO_INICIAL_PADRAO = 2026;

export interface ResultadoSincronizacaoEsus {
  gravadas: number;
  paineis: { painel: string; quadrimestres: string[]; linhas: number; erro?: string }[];
}

@Injectable()
export class EsusDataService {
  private readonly logger = new Logger(EsusDataService.name);
  private readonly supabase: SupabaseClient;
  private emAndamento = false;

  constructor(private readonly client: EsusDataClient) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) {
      throw new Error('Defina SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY no .env');
    }
    this.supabase = createClient(url, key, { auth: { persistSession: false } });
  }

  private anoInicial() {
    const ano = Number(process.env.ESUS_DATA_ANO_INICIAL ?? ANO_INICIAL_PADRAO);
    return Number.isInteger(ano) && ano > 2000 ? ano : ANO_INICIAL_PADRAO;
  }

  // Não há job agendado: a coleta depende do login de um usuário do e-SUS Data, informado na hora.
  async sincronizar(cpf: string, senha: string): Promise<ResultadoSincronizacaoEsus> {
    if (this.emAndamento) throw new Error('Já existe uma sincronização do e-SUS Data em andamento.');
    this.emAndamento = true;
    try {
      // Login fora do try interno: credencial errada deve virar erro da requisição, não de painel.
      const sessao = await this.client.entrar(cpf, senha);
      try {
        return await this.executar(sessao);
      } finally {
        await sessao.sair();
      }
    } finally {
      this.emAndamento = false;
    }
  }

  private async executar(sessao: EsusDataSessao): Promise<ResultadoSincronizacaoEsus> {
    const agora = new Date().toISOString();
    const resultado: ResultadoSincronizacaoEsus = { gravadas: 0, paineis: [] };

    // Um painel com erro não impede o outro; nada parcial é gravado para o painel que falhou.
    const coletas: [string, () => Promise<{ quadrimestres: string[]; observacoes: ObservacaoEsus[] }>][] = [
      [PAINEIS_ESUS.gestante.nome, () => this.coletarGestante(sessao)],
      [PAINEIS_ESUS.crianca.nome, () => this.coletarCrianca(sessao)],
    ];
    for (const [painel, coletar] of coletas) {
      try {
        const { quadrimestres, observacoes } = await coletar();
        const linhas = paraLinhas(observacoes, agora);
        if (linhas.length) {
          const { error } = await this.supabase.from('materno_resultados').upsert(linhas, { onConflict: CHAVE_UNICA });
          if (error) throw new Error(`Erro ao gravar no Supabase: ${error.message}`);
        }
        resultado.gravadas += linhas.length;
        resultado.paineis.push({ painel, quadrimestres, linhas: linhas.length });
      } catch (e) {
        const erro = (e as Error).message;
        this.logger.error(`${painel}: ${erro}`);
        resultado.paineis.push({ painel, quadrimestres: [], linhas: 0, erro });
      }
    }
    return resultado;
  }

  // Gestante: o filtro lista os quadrimestres da DPP; percorremos o histórico até o corrente.
  private async coletarGestante(sessao: EsusDataSessao) {
    const { rota } = PAINEIS_ESUS.gestante;
    const filtro = await sessao.get<{ quadrimestres?: unknown[] }>(`${rota}/filtro`);
    const quadrimestres = quadrimestresParaColetar(filtro.quadrimestres ?? [], this.anoInicial(), new Date());
    const observacoes: ObservacaoEsus[] = [];
    for (const texto of quadrimestres) {
      const resposta = await sessao.get(`${rota}/indicador`, { quadrimestre: texto });
      observacoes.push(...extrairObservacoes('gestante', resposta, lerQuadrimestre(texto)!));
    }
    return { quadrimestres, observacoes };
  }

  // Criança: o painel só calcula o quadrimestre corrente (não tem filtro de período). O histórico
  // se forma com as coletas ao longo do tempo; recoletar no mesmo quadrimestre sobrescreve.
  private async coletarCrianca(sessao: EsusDataSessao) {
    const resposta = await sessao.get<{ quadrimestre_corrente?: unknown }>(`${PAINEIS_ESUS.crianca.rota}/indicador`);
    const quadrimestre = lerQuadrimestre(resposta.quadrimestre_corrente);
    if (!quadrimestre) throw new Error(`Quadrimestre do painel infantil não reconhecido: ${JSON.stringify(resposta.quadrimestre_corrente)}`);
    return { quadrimestres: [rotuloQuadrimestre(quadrimestre)], observacoes: extrairObservacoes('crianca', resposta, quadrimestre) };
  }
}
