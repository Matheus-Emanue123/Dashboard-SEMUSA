const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const {
  lerQuadrimestre, periodoDoQuadrimestre, quadrimestresParaColetar, extrairObservacoes, paraLinhas, INDICADORES_ESUS,
} = require('../dist/esus-data/indicadores-esus');
const { EsusDataClient, CredenciaisInvalidasError } = require('../dist/esus-data/esus-data.client');

// Trechos reais das respostas de /gestante/indicador (Q3/2026) e /infantil-indicador/indicador (29/11/2026).
const pratica = (count, percentage) => ({ count, percentage });
const GESTANTE = {
  total: 2576,
  otimo: pratica(171, '6.6'),
  captacao_precoce: pratica(2009, '78.0'), consultas_prenatal: pratica(1129, '43.8'),
  afericao_pressao: pratica(1184, '46.0'), peso_altura: pratica(1040, '40.4'), visitas_acs: pratica(1063, '41.3'),
  vacina_dtpa: pratica(1452, '56.4'), exames_1trimestre: pratica(912, '35.4'), exames_3trimestre: pratica(733, '28.5'),
  consulta_puerperio: pratica(1144, '44.4'), visita_puerperio: pratica(635, '24.7'), saude_bucal_gestacao: pratica(0, '0.0'),
  metodologia: 'C3-2026',
};
const CRIANCA = {
  total: 5420, quadrimestre_corrente: '3º Quadrimestre/2026',
  primeira_consulta_30dias: pratica(3472, '64,1'), nove_consultas_ate_2anos: pratica(1746, '32,2'), peso_altura: pratica(152, '2,8'),
  visita_acs_30dias: pratica(3064, '56,5'), visita_acs_6meses: pratica(3085, '56,9'), vacina_penta: pratica(3462, '63,9'),
  vacina_vip: pratica(3096, '57,1'), vacina_scr: pratica(2401, '44,3'), vacina_vpc: pratica(1777, '32,8'),
};

test('lê os dois formatos de quadrimestre da API', () => {
  assert.deepEqual(lerQuadrimestre('Q1/2026'), { ano: 2026, numero: 1 });
  assert.deepEqual(lerQuadrimestre('3º Quadrimestre/2026'), { ano: 2026, numero: 3 });
  assert.equal(lerQuadrimestre('2026'), null);
  assert.equal(periodoDoQuadrimestre({ ano: 2026, numero: 2 }), '2026-05-01');
  assert.equal(periodoDoQuadrimestre({ ano: 2026, numero: 3 }), '2026-09-01');
});

test('gestante: só quadrimestres da DPP entre o ano inicial e o corrente, em ordem', () => {
  const disponiveis = ['Q2/2027', 'Q1/2027', 'Q3/2026', 'Q2/2026', 'Q1/2026', 'Q3/2025', 'Q1/2016', 'lixo'];
  assert.deepEqual(quadrimestresParaColetar(disponiveis, 2026, new Date('2026-11-29T12:00:00Z')), ['Q1/2026', 'Q2/2026', 'Q3/2026']);
});

test('não coleta o que já vem da VIEP (captação precoce e 7 consultas) nem saúde bucal zerada', () => {
  const chaves = INDICADORES_ESUS.map(i => i.chave);
  assert.ok(!chaves.includes('captacao_precoce'));
  assert.ok(!chaves.includes('consultas_prenatal'));
  assert.ok(!chaves.includes('saude_bucal_gestacao'));
  assert.equal(new Set(INDICADORES_ESUS.map(i => i.codigo)).size, INDICADORES_ESUS.length);
});

test('extrai contagem/total por indicador, ignorando o percentage formatado', () => {
  const g = extrairObservacoes('gestante', GESTANTE, { ano: 2026, numero: 3 });
  assert.equal(g.length, 8);
  assert.deepEqual(g.find(o => o.codigo === 'ESUS_GESTANTE_DTPA'), { codigo: 'ESUS_GESTANTE_DTPA', periodo: '2026-09-01', numerador: 1452, denominador: 2576 });
  const c = extrairObservacoes('crianca', CRIANCA, lerQuadrimestre(CRIANCA.quadrimestre_corrente));
  assert.equal(c.length, 9);
  assert.deepEqual(c.find(o => o.codigo === 'ESUS_CRIANCA_1A_CONSULTA_30D'), { codigo: 'ESUS_CRIANCA_1A_CONSULTA_30D', periodo: '2026-09-01', numerador: 3472, denominador: 5420 });
});

test('quadrimestre sem gestantes não gera linhas; resposta incompleta ou incoerente é erro', () => {
  assert.deepEqual(extrairObservacoes('gestante', { total: 0 }, { ano: 2026, numero: 1 }), []);
  assert.throws(() => extrairObservacoes('crianca', { total: 10 }, { ano: 2026, numero: 1 }), /sem o indicador/);
  assert.throws(() => extrairObservacoes('crianca', { ...CRIANCA, vacina_vip: pratica(9999, '') }, { ano: 2026, numero: 1 }), /maior que o total/);
  assert.throws(() => extrairObservacoes('crianca', { error: 'x' }, { ano: 2026, numero: 1 }), /total/);
});

test('linhas no formato de materno_resultados (fração crua, Geral/Sem detalhamento)', () => {
  const [linha] = paraLinhas([{ codigo: 'ESUS_GESTANTE_DTPA', periodo: '2026-09-01', numerador: 1452, denominador: 2576 }], '2026-11-29T10:00:00.000Z');
  assert.equal(linha.tipo_atendimento, 'Geral');
  assert.equal(linha.detalhamento, 'Sem detalhamento');
  assert.equal(linha.resultado, 1452 / 2576);
  assert.equal(linha.relatorio_fonte, 'e-SUS Data - Cuidado da Mulher: Gestação e Puerpério');
  assert.equal(linha.data_registro, '2026-11-29');
});

// Servidor falso com o mesmo contrato da API do e-SUS Data.
function servidorFalso() {
  const chamadas = [];
  const server = http.createServer((req, res) => {
    let corpo = '';
    req.on('data', c => (corpo += c));
    req.on('end', () => {
      chamadas.push({ metodo: req.method, url: req.url, auth: req.headers.authorization, cookie: req.headers.cookie, corpo });
      if (req.url === '/api/login') {
        const { cpf, password } = JSON.parse(corpo);
        if (cpf !== '12345678901' || password !== 'certa') { res.writeHead(401); return res.end('{"error":"Login inválido"}'); }
        res.writeHead(200, { 'Content-Type': 'application/json', 'Set-Cookie': ['laravel_session=abc; Path=/; HttpOnly', 'XSRF-TOKEN=x; Path=/'] });
        return res.end(JSON.stringify({ token_auth: 'tok', usuario: {} }));
      }
      if (req.headers.authorization !== 'Bearer tok') { res.writeHead(401); return res.end('{}'); }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(req.url.startsWith('/api/infantil-indicador/indicador') ? CRIANCA : {}));
    });
  });
  return new Promise(ok => server.listen(0, '127.0.0.1', () => ok({ server, chamadas, base: `http://127.0.0.1:${server.address().port}/api` })));
}

test('client: login manda token e cookies nas consultas e encerra a sessão', async () => {
  const { server, chamadas, base } = await servidorFalso();
  try {
    const sessao = await new EsusDataClient(base).entrar('12345678901', 'certa');
    const r = await sessao.get('/infantil-indicador/indicador', { cnes: '1' });
    assert.equal(r.total, 5420);
    await sessao.sair();
    const consulta = chamadas.find(c => c.url.startsWith('/api/infantil'));
    assert.equal(consulta.url, '/api/infantil-indicador/indicador?cnes=1');
    assert.equal(consulta.cookie, 'laravel_session=abc; XSRF-TOKEN=x');
    assert.ok(chamadas.some(c => c.metodo === 'POST' && c.url === '/api/logout' && c.auth === 'Bearer tok'));
  } finally {
    server.close();
  }
});

test('client: credencial errada vira CredenciaisInvalidasError', async () => {
  const { server, base } = await servidorFalso();
  try {
    await assert.rejects(new EsusDataClient(base).entrar('12345678901', 'errada'), CredenciaisInvalidasError);
  } finally {
    server.close();
  }
});
