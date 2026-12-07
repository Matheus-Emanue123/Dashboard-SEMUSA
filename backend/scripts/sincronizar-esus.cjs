// Roda a coleta do e-SUS Data (BR Cursos) UMA VEZ e GRAVA em materno_resultados (Supabase).
// Pede CPF e senha do e-SUS Data no terminal (a senha não aparece nem é guardada).
// Uso (dentro de backend/):  npm run build  &&  npm run esus:sincronizar
const readline = require('node:readline');
const { NestFactory } = require('@nestjs/core');
const { AppModule } = require('../dist/app.module');
const { EsusDataService } = require('../dist/esus-data/esus-data.service');

function perguntar(texto, oculto = false) {
  return new Promise((ok) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    if (oculto) rl._writeToOutput = (s) => { if (s.includes(texto)) rl.output.write(s); };
    rl.question(texto, (r) => { rl.close(); if (oculto) process.stdout.write('\n'); ok(r.trim()); });
  });
}

(async () => {
  const cpf = (await perguntar('CPF do e-SUS Data: ')).replace(/\D/g, '');
  const senha = await perguntar('Senha: ', true);
  if (cpf.length !== 11 || !senha) throw new Error('Informe CPF (11 dígitos) e senha.');

  process.env.VIEP_SINCRONIZACAO_ATIVA = 'false'; // não agenda o job semanal neste processo
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const resultado = await app.get(EsusDataService).sincronizar(cpf, senha);
    for (const p of resultado.paineis) {
      console.log(`${p.painel}\n  ${p.erro ? `ERRO: ${p.erro}` : `${p.linhas} linhas (${p.quadrimestres.join(', ')})`}`);
    }
    console.log(`\nTotal: ${resultado.gravadas} linhas gravadas em materno_resultados.`);
  } finally {
    await app.close();
  }
})().catch((e) => {
  console.error(`Falhou: ${e.message}`);
  process.exit(1);
});
