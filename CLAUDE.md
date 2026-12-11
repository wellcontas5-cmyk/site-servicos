# Instruções para o Claude Code — Site de Serviços Wellington

## Regra obrigatória: revisor após qualquer criação ou edição

**Toda vez que criar ou editar qualquer arquivo deste projeto — HTML, CSS, JS ou GAS —
o último passo da rodada é rodar um agente revisor.** Sem exceções.

### Como rodar o revisor

Ao final de cada rodada, usar `Agent` com `subagent_type: "fork"`:

```
Revisar os seguintes arquivos do projeto Site_Servicos:
[listar os arquivos alterados com caminhos completos]

Verificar e corrigir diretamente nos arquivos:

HTML:
- Ortografia e gramática de todos os textos visíveis ao usuário
- Tags sem fechar, atributos faltando, estrutura semântica correta
- Formulários: todos os campos têm label, placeholder e validação?
- Links e botões: todos têm texto descritivo e destino correto?
- Responsividade: o layout faz sentido em tela pequena (celular)?
- Acessibilidade: imagens têm alt, contraste suficiente?

CSS:
- Variáveis definidas e usadas consistentemente
- Mobile-first: media queries fazem sentido?
- Cores com contraste adequado para leitura
- Nenhum texto ou botão invisível sobre o fundo

JavaScript:
- Funções assíncronas têm try/catch?
- Erros de rede mostram mensagem amigável ao usuário (nunca console.log sozinho)?
- localStorage: dados sensíveis (senha) NUNCA são gravados — só token de sessão
- Formulários: validação antes de enviar ao GAS?
- Nenhuma credencial, URL ou chave hardcoded no JS (usar config.js)

Apps Script (GAS):
- Todas as funções têm try/catch com retorno de erro legível?
- Senhas NUNCA gravadas em texto puro — só hash
- Autenticação: toda função que modifica dados verifica o token antes
- doGet() valida o parâmetro `acao` antes de executar
- Respostas sempre em JSON com campos `ok` (bool) e `erro` (string)

Qualidade geral:
- O fluxo faz sentido para um usuário que nunca viu o site?
- Mensagens de erro são amigáveis (não técnicas)?
- Confirmações de ação existem onde necessário?
- Consistência de tom e vocabulário em todos os textos?

Aplicar todas as correções diretamente nos arquivos. Reportar o que foi encontrado e corrigido.
```

---

## Arquitetura — decisões já tomadas

| Decisão | Escolha | Motivo |
|---|---|---|
| Hospedagem | GitHub Pages | Gratuito, domínio padrão sem custo |
| Backend | Google Sheets + Apps Script | Gratuito definitivo, padrão já conhecido |
| Banco de dados | Google Sheets | Sem custo, visível no Drive |
| Agenda | Google Calendar via GAS | Integração nativa, zero configuração extra |
| Autenticação | E-mail + senha (hash) no Sheets | Simples, sem dependência externa |
| Frontend | HTML + CSS + JS puro | Sem framework — menor complexidade, sem build |

**Nunca mudar para Firebase, React, Node ou qualquer outra tecnologia sem registrar
o motivo neste arquivo.** A escolha foi deliberada — simples e gratuita para sempre.

## Padrão de comunicação frontend → GAS

Toda chamada ao backend usa GET com parâmetro `acao`:

```javascript
// config.js
const GAS_URL = 'https://script.google.com/macros/s/SEU_ID/exec';

async function chamarGAS(params) {
  const url = new URL(GAS_URL);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));
  const resp = await fetch(url.toString());
  const json = await resp.json();
  if (!json.ok) throw new Error(json.erro || 'Erro desconhecido');
  return json;
}
```

**Por que GET e não POST?** Apps Script responde 302 a POST e o browser não
segue o redirect corretamente — mesmo problema dos apps Flutter. GET funciona.

**Nunca passar senha em texto puro na URL.** Usar hash SHA-256 no browser antes:
```javascript
async function hashSenha(senha) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(senha));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2,'0')).join('');
}
```

## Padrão de resposta do GAS

Toda função retorna JSON com esse formato:

```javascript
// Sucesso
return ContentService.createTextOutput(
  JSON.stringify({ ok: true, dados: { ... } })
).setMimeType(ContentService.MimeType.JSON);

// Erro
return ContentService.createTextOutput(
  JSON.stringify({ ok: false, erro: 'Mensagem legível para o usuário' })
).setMimeType(ContentService.MimeType.JSON);
```

## Segurança — regras inegociáveis

- **Senha nunca em texto puro** — nem no Sheets, nem na URL, nem no localStorage
- **Token de sessão** = string aleatória de 32 chars gerada pelo GAS, gravada no Sheets
  com validade de 7 dias; frontend guarda no `localStorage` (nunca `sessionStorage`)
- **Admin protegido por e-mail hardcoded no GAS** — não por campo de "admin" no Sheets
  (campo editável na planilha não é controle de acesso)
- **CORS**: GAS com `doGet` não tem problema de CORS para leitura; funciona
- **Dados sensíveis** (telefone, e-mail de clientes) ficam só no Sheets, nunca
  expostos no HTML ou no JS do frontend

## Regras de UX — mobile-first obrigatório

O cliente típico acessa pelo celular, via QR Code. Toda tela deve:
- Funcionar perfeitamente em tela de 360px de largura (mínimo)
- Botões com altura mínima de 48px (toque fácil com o polegar)
- Formulários com `font-size: 16px` nos inputs (evita zoom automático no iOS)
- Feedback visual imediato em qualquer ação (spinner, mensagem, cor)
- Nunca mostrar erro técnico — sempre mensagem em português claro

## Estrutura de arquivos

```
Site_Servicos/
├── index.html              # Cartão de visita + escolha de serviço
├── login.html              # Login / cadastro
├── agendar.html            # Triagem + agenda + confirmação
├── admin.html              # Painel Wellington (protegido)
├── qrcode.html             # QR Code em tela cheia (para mostrar no celular)
├── css/
│   └── estilo.css          # Estilos globais, variáveis CSS, mobile-first
├── js/
│   ├── config.js           # GAS_URL e constantes (NUNCA credenciais)
│   ├── auth.js             # Login, cadastro, token de sessão
│   ├── agenda.js           # Slots disponíveis + agendamento
│   └── admin.js            # Painel admin
├── img/
│   ├── foto_wellington.jpg # Foto de perfil
│   └── qrcode.png          # Gerado após publicar no GitHub Pages
├── backend/
│   └── codigo.gs           # Apps Script completo
├── PLANEJAMENTO.md         # Visão geral, fluxos, estrutura do Sheets
├── CLAUDE.md               # Este arquivo
└── README.md               # Como fazer deploy e configurar
```

## Ordem de implementação

Seguir esta ordem — cada etapa depende da anterior:

1. `estilo.css` — variáveis de cor, tipografia, componentes base
2. `index.html` — cartão de visita, 3 cards de serviço
3. `backend/codigo.gs` — funções de cadastro, login, agenda, agendamento
4. `login.html` + `auth.js` — cadastro e login
5. `agendar.html` + `agenda.js` — triagem + slots + confirmação
6. `admin.html` + `admin.js` — painel Wellington
7. `qrcode.html` — tela do QR Code
8. `README.md` — instruções de deploy

**Rodar o revisor após cada etapa concluída.**
