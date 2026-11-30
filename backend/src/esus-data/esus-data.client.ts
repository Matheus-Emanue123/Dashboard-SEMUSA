import { URL_ESUS_DATA } from './indicadores-esus';

export class CredenciaisInvalidasError extends Error {}

// Sessão autenticada no e-SUS Data. O login (POST /login) devolve um token Bearer e também
// define cookies de sessão; mandamos os dois nas consultas, como o navegador faz.
// As credenciais só existem durante a chamada: não são guardadas nem registradas em log.
export class EsusDataSessao {
  constructor(
    private readonly baseUrl: string,
    private readonly token: string | null,
    private readonly cookies: string,
    private readonly timeoutMs: number,
  ) {}

  async get<T = unknown>(rota: string, params: Record<string, string> = {}): Promise<T> {
    const qs = new URLSearchParams(params).toString();
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (this.cookies) headers.Cookie = this.cookies;
    const resposta = await fetch(`${this.baseUrl}${rota}${qs ? `?${qs}` : ''}`, { headers, signal: AbortSignal.timeout(this.timeoutMs) });
    if (resposta.status === 401) throw new Error('Sessão do e-SUS Data expirou durante a coleta.');
    if (!resposta.ok) throw new Error(`e-SUS Data respondeu HTTP ${resposta.status} em ${rota}.`);
    return resposta.json() as Promise<T>;
  }

  // Encerra a sessão aberta para a coleta. Falha aqui não invalida o que já foi coletado.
  async sair(): Promise<void> {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (this.token) headers.Authorization = `Bearer ${this.token}`;
    if (this.cookies) headers.Cookie = this.cookies;
    await fetch(`${this.baseUrl}/logout`, { method: 'POST', headers, signal: AbortSignal.timeout(this.timeoutMs) }).catch(() => undefined);
  }
}

export class EsusDataClient {
  constructor(private readonly baseUrl = URL_ESUS_DATA, private readonly timeoutMs = 60_000) {}

  async entrar(cpf: string, senha: string): Promise<EsusDataSessao> {
    const resposta = await fetch(`${this.baseUrl}/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ cpf, password: senha }),
      signal: AbortSignal.timeout(this.timeoutMs),
    });
    if (resposta.status === 401 || resposta.status === 403 || resposta.status === 422) {
      throw new CredenciaisInvalidasError('CPF ou senha do e-SUS Data inválidos.');
    }
    if (!resposta.ok) throw new Error(`e-SUS Data respondeu HTTP ${resposta.status} no login.`);
    const corpo = (await resposta.json().catch(() => ({}))) as { token_auth?: unknown };
    const cookies = resposta.headers.getSetCookie().map(c => c.split(';')[0]).join('; ');
    const token = typeof corpo.token_auth === 'string' && corpo.token_auth ? corpo.token_auth : null;
    if (!token && !cookies) throw new Error('Login no e-SUS Data não devolveu token nem cookie de sessão.');
    return new EsusDataSessao(this.baseUrl, token, cookies, this.timeoutMs);
  }
}
