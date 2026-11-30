# Dashboard SEMUSA

Guia de implementação, configuração e execução do Dashboard da Secretaria Municipal de Saúde (SEMUSA) de Divinópolis, MG.

## 1. Introdução

O Dashboard SEMUSA é uma aplicação web para consultar e acompanhar indicadores de saúde organizados por linhas de cuidado. O projeto foi desenvolvido no contexto da disciplina **Projetos Integradores para Solução de Problemas Reais**, do CEFET-MG, em colaboração com a SEMUSA.

A aplicação reúne uma interface de consulta, uma API e integração com Supabase. Inclui páginas para visão geral, linhas de cuidado, catálogo e fichas de indicadores, além de autenticação, administração de acessos e funcionalidades de importação e consulta de resultados materno-infantis.

> **Situação dos dados:** os dados e indicadores ainda estão em desenvolvimento e validação. Dados demonstrativos ou importados não devem ser considerados oficiais ou homologados sem validação da SEMUSA. As regras e limitações dos resultados materno-infantis estão detalhadas em [docs/materno-resultados-validacao.md](docs/materno-resultados-validacao.md).

## 2. Implementação, linguagens e ferramentas

O repositório está dividido em frontend e backend, com o Supabase como serviço externo de autenticação e persistência:

```text
Navegador (React) → API NestJS (/api) → Supabase (Auth e PostgreSQL)
```

| Parte | Linguagens e ferramentas | Versões declaradas |
| --- | --- | --- |
| Frontend | JavaScript (ES modules), JSX, React, Vite | React e React DOM `^19.3.1`; Vite `^8.3.5` |
| Backend | TypeScript, Node.js, NestJS | NestJS `^11.2.8`; TypeScript `^5.5.0` |
| Dados | SQL, Supabase/PostgreSQL | Migrações SQL em `database/migrations/` |
| Gráficos | Recharts | `^3.10.1` |
| Integração Supabase | `@supabase/supabase-js` | `^2.118.0` no frontend e backend |
| Testes e qualidade | Jest, Node.js Test Runner e Oxlint | Jest `^30.5.2`; Oxlint `^1.90.0` |

As versões acima são as faixas definidas nos `package.json`; os arquivos `package-lock.json` registram as versões resolvidas. O frontend usa Vite 8, que requer Node.js `^20.19.0` ou `>=22.12.0`. Para executar as duas partes, use uma dessas versões do Node.js e o npm.

## 3. Dependências e serviços necessários

### Ferramentas locais

- **Node.js e npm:** para instalar dependências, executar testes e iniciar os servidores. Instale o Node.js em [nodejs.org](https://nodejs.org/); o npm é distribuído com ele.
- **Git:** necessário somente para clonar o repositório, disponível em [git-scm.com](https://git-scm.com/).
- **Navegador moderno** e conexão com a internet.

As bibliotecas JavaScript/TypeScript são instaladas pelos manifestos e lockfiles incluídos no repositório; não é necessário instalá-las uma a uma. Rode `npm ci` separadamente em `backend/` e `frontend/`.

Principais dependências:

- **Frontend:** React e React DOM (interface), Vite e plugin React (desenvolvimento e build), Recharts (gráficos) e Supabase JS (autenticação).
- **Backend:** NestJS (API), Supabase JS (acesso ao Supabase), Passport e JWT (autenticação), `class-validator` e `class-transformer` (validação), ExcelJS (leitura de planilhas), Helmet (cabeçalhos HTTP), `@nestjs/schedule` (agendamento) e `@nestjs/throttler` (limite de requisições).
- **Desenvolvimento e testes:** TypeScript, Nest CLI, Jest e Oxlint.

### Supabase e configuração

É necessário ter acesso a um projeto Supabase configurado para este sistema. O banco contém tabelas consumidas pela API; as migrações presentes no repositório devem ser aplicadas em ordem numérica pelo SQL Editor do Supabase. As migrações incluem perfis, políticas de segurança (RLS), auditoria e administração de usuários. Elas não substituem a configuração nem a disponibilidade das tabelas de indicadores usadas pela aplicação.

Na raiz do repositório, crie `.env` copiando `.env.example`:

```powershell
Copy-Item .env.example .env
```

Preencha os valores apropriados:

| Variável | Uso |
| --- | --- |
| `SUPABASE_URL` | URL do projeto; usada pelo backend |
| `SUPABASE_KEY` | Chave usada pelas consultas existentes do backend |
| `SUPABASE_SERVICE_ROLE_KEY` | Chave privilegiada usada no servidor para importações e sincronização VIEP; mantenha-a secreta e nunca a prefixe com `VITE_` |
| `VITE_SUPABASE_URL` | URL do projeto usada no frontend |
| `VITE_SUPABASE_ANON_KEY` | Chave pública/anon usada pelo cliente Supabase no navegador |
| `VITE_API_BASE_URL` | Endereço-base da API; padrão `http://localhost:3000/api` |
| `PORT` | Porta da API; padrão `3000` |
| `CORS_ORIGIN` | Origens autorizadas separadas por vírgula; configure em produção |
| `VIEP_ANO_INICIAL` | Primeiro ano da sincronização VIEP; padrão `2026` |
| `VIEP_SINCRONIZACAO_ATIVA` | Defina `false` para desativar a coleta VIEP agendada |

O arquivo `.env.example` contém os nomes das variáveis, sem credenciais. O backend também procura `backend/.env` como alternativa; o frontend carrega as variáveis da raiz. Não compartilhe nem versione arquivos `.env` preenchidos. A chave `SUPABASE_SERVICE_ROLE_KEY` deve existir somente no ambiente do backend.

## 4. Como instalar e executar

### Instalar dependências

Na raiz do projeto, instale os pacotes de cada aplicação em terminais separados:

```bash
cd backend
npm ci
```

```bash
cd frontend
npm ci
```

Configure o Supabase e o `.env` conforme a seção anterior antes de iniciar as aplicações.

### Iniciar em desenvolvimento

Em um terminal:

```bash
cd backend
npm run start:dev
```

A API fica disponível em `http://localhost:3000/api` (ou na porta definida em `PORT`).

Em outro terminal:

```bash
cd frontend
npm run dev
```

Abra no navegador o endereço informado pelo Vite, normalmente `http://localhost:5173`.

### Build e testes

Backend, a partir de `backend/`:

```bash
npm test
npm run test:integracao
npm run build
```

Frontend, a partir de `frontend/`:

```bash
npm test
npm run lint
npm run build
```

Para servir o build do frontend localmente, rode `npm run preview` após o build. O backend compilado pode ser iniciado com `npm run start:prod`.

## 5. Partes do projeto

### `frontend/` — aplicação web

Aplicação React construída com Vite. `src/App.jsx` integra autenticação, navegação, páginas e consulta compartilhada de resultados materno-infantis.

- `src/pages/`: visão geral, páginas das linhas Materno-Infantil, Câncer Colorretal, Navegação do Cuidado, Conexão Colaborativa e ODS, catálogo, login e administração de usuários.
- `src/components/`: elementos de interface reutilizáveis, como navegação lateral, cabeçalho, cartões, fichas de indicadores, diálogos e troca de senha inicial.
- `src/contexts/` e `src/hooks/`: estado compartilhado de autenticação e resultados e hooks de interface.
- `src/services/`: chamadas à API e ao Supabase, catálogo, indicadores e formatação/apresentação dos resultados.
- `src/assets/` e arquivos CSS: imagens, ícones e estilos.
- `tests/`: testes do frontend; os testes de serviços também estão junto dos módulos em `src/services/`.

### `backend/` — API

API modular em NestJS; `src/main.ts` configura o prefixo `/api`, CORS, Helmet, validação de entrada e porta HTTP.

- `src/dashboard/`: endpoints de consulta de dados do dashboard no Supabase.
- `src/auth/`: autenticação por JWT, papéis, guards e informações do usuário atual.
- `src/admin-users/`: operações administrativas de usuários e auditoria administrativa.
- `src/audit/`: registro de acessos.
- `src/materno-importacao/`: validação e importação de planilhas `.xlsx` e consolidação/consulta dos resultados materno-infantis.
- `src/powerbi-viep/`: coleta de indicadores publicados nos painéis Power BI da VIEP; há sincronização agendada e endpoint para execução manual.
- `test/`: testes de integração e validação HTTP; `scripts/` contém utilitários de simulação e sincronização VIEP.

### `database/` — migrações

`migrations/` contém scripts SQL numerados para configurar perfis, autenticação, RLS, auditoria, administração de usuários e retenção de logs. Aplique-os na ordem indicada no nome dos arquivos no banco Supabase correspondente.

### `docs/` — documentação complementar

Documentação de validação, arquitetura, requisitos, API e segurança. Consulte também [backend/README.md](backend/README.md) para detalhes dos endpoints, importação materno-infantil e coleta VIEP, e [Contributing.md](Contributing.md) para orientações de contribuição.
