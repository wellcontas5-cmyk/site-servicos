# Site de Serviços — Wellington

## O que é

Site web responsivo (abre no celular via QR Code) para divulgação e agendamento
dos serviços freelance. O cliente escaneia o QR Code no cartão de visita físico
ou na tela do celular do Wellington, cria uma conta, escolhe o serviço, responde
perguntas de triagem e agenda um horário disponível.

**URL de acesso:** `https://wellcontas5-cmyk.github.io/site-servicos`
**QR Code:** gerado a partir dessa URL e impresso no cartão de visita.

---

## Serviços oferecidos (fase 1)

| Serviço | Modalidade | Observação |
|---|---|---|
| Manutenção de computadores | Domicílio / A combinar | Notebook, desktop, lentidão, vírus, formatação |
| Fotografia | A combinar | Eventos, retratos, produto |
| Motorista particular | Deslocamento | Viagens, traslados, eventos |

---

## Tecnologias — decisão final

| Camada | Tecnologia | Custo |
|---|---|---|
| Hospedagem | GitHub Pages | R$0 para sempre |
| Frontend | HTML + CSS + JavaScript puro | R$0 para sempre |
| Backend / banco de dados | Google Sheets + Apps Script | R$0 para sempre |
| Agenda do Wellington | Google Calendar (via Apps Script) | R$0 para sempre |
| QR Code | Gerado offline / lib JS | R$0 para sempre |
| **Total** | | **R$0/mês** |

**Por que Google Sheets e não Firebase?**
- Gratuito definitivamente (sem risco de cobrar no futuro)
- Mesmo padrão já conhecido dos apps Flutter (I Speaking, CF, CE, etc.)
- Dados de agendamento são texto simples — para encher 15 GB seriam
  ~15 milhões de agendamentos. Risco zero de estourar.
- Latência de 2–5s por requisição é aceitável num formulário de agendamento
- Os dados ficam numa planilha Google que Wellington abre direto no Drive

---

## Integração com Google Agenda ⭐

Quando um cliente confirma um agendamento, o Apps Script cria automaticamente
um evento no Google Calendar do Wellington. Zero trabalho manual.

**O evento criado contém:**
- Título: `[Serviço] — Nome do Cliente`
  - Ex.: `Manutenção — João Silva`
- Data e hora: o slot escolhido pelo cliente
- Duração: configurável por serviço (ex.: 1h para manutenção, 2h para fotografia)
- Descrição: problema descrito + respostas da triagem + telefone
- Lembrete automático: 1 hora antes (configurável)

**Vantagens práticas:**
- Wellington abre o Google Agenda no celular e vê o dia todo organizado
- Funciona offline (o app do Google Agenda sincroniza)
- Se precisar reagendar, edita direto no Agenda — o Sheets atualiza via webhook
- Compartilhável: se quiser, cria um calendário secundário "Serviços" e
  compartilha com alguém de confiança (parceiro, familiar)

**Pedidos de horário extra:**
- Ficam no Sheets com status `aguardando_aprovação`
- Wellington abre a planilha, aprova → GAS cria o evento no Calendar
- Ou futuramente: botão de aprovação direto no painel admin do site

---

## Fluxo do cliente (passo a passo)

```
1. Escaneia QR Code no cartão de visita ou no celular do Wellington
       ↓
2. Abre site no Chrome/Safari do celular (GitHub Pages)
       ↓
3. Tela de boas-vindas com foto + 3 cards de serviço
       ↓
4. Clica no serviço desejado
       ↓
5. Triagem: responde 3–5 perguntas rápidas (varia por serviço)
       ↓
6. Cria conta (nome, e-mail, telefone) OU faz login se já tem conta
       ↓
7. Vê agenda com horários disponíveis (seg–sex, horário comercial)
       ↓
8. Escolhe data e hora → confirma
       ↓
9. GAS grava no Sheets + cria evento no Google Calendar do Wellington
       ↓
10. Cliente vê confirmação na tela com resumo do agendamento
```

---

## Triagem por serviço

### Manutenção de computadores
- Qual o problema? (lista: não liga / lento / vírus / tela / outro)
- Marca e modelo (campo livre)
- O problema é urgente? (Sim / Não)
- Tem backup dos dados? (Sim / Não / Não sei)
- Preferência de atendimento? (Domicílio / Levar até mim)

### Fotografia
- Tipo de serviço? (Evento / Retrato / Produto / Outro)
- Data prevista (campo de data)
- Local aproximado (campo livre)
- Número estimado de fotos/horas (campo livre)

### Motorista particular
- Origem e destino (campos livres)
- Data e hora preferida (campo de data/hora)
- Número de passageiros (1–4)
- Bagagem? (Sim / Não)

---

## Agenda e horários

### Horário padrão (aparece automaticamente na agenda do site)
- Segunda a sexta: 08h00 – 18h00
- Slots de 1h (manutenção e fotografia) ou 30 min (consulta rápida)
- Sábado e domingo: bloqueados por padrão

### Horário extra (pedido especial)
- Cliente marca "Preciso de horário fora do padrão" na triagem
- Descreve o horário desejado (ex.: "sábado às 10h" ou "depois das 18h")
- Agendamento fica com status **Aguardando aprovação** no Sheets
- Wellington aprova na planilha → GAS cria evento no Google Calendar
- Cliente recebe e-mail automático com o resultado

### Bloqueio de datas
- Wellington adiciona uma linha na aba "Bloqueios" da planilha
- O site consulta essa aba e oculta esses slots automaticamente
- Funciona para: feriados, férias, compromissos pessoais

---

## Estrutura da planilha Google Sheets

### Aba `usuarios`
| id | nome | email | telefone | senha_hash | criado_em |
|---|---|---|---|---|---|

### Aba `agendamentos`
| id | usuario_id | servico | data_hora | status | descricao | triagem_json | criado_em |
|---|---|---|---|---|---|---|---|
| | | | | pendente / confirmado / concluido / cancelado | | | |

### Aba `bloqueios`
| data | hora_inicio | hora_fim | motivo |
|---|---|---|---|

### Aba `avaliacoes`
| id | agendamento_id | usuario_id | nota | comentario | resposta_wellington | oculta | criado_em |
|---|---|---|---|---|---|---|---|

### Aba `indicacoes`
| id | codigo_indicador | usuario_indicador_id | usuario_indicado_id | desconto_aplicado | criado_em |
|---|---|---|---|---|---|

### Aba `config`
| chave | valor |
|---|---|
| horario_inicio | 08:00 |
| horario_fim | 18:00 |
| duracao_manutencao_min | 60 |
| duracao_foto_min | 120 |
| duracao_motorista_min | 60 |
| calendar_id | (ID do calendário do Google) |
| whatsapp_numero | 55XXXXXXXXXXX |
| desconto_indicacao_pct | 10 |

---

## Apps Script — funções planejadas

| Função | O que faz |
|---|---|
| `doGet(e)` | Roteador principal — recebe todas as chamadas do frontend |
| `cadastrar(nome, email, senha, tel)` | Cria usuário na aba usuarios |
| `login(email, senha)` | Valida credenciais, retorna token de sessão |
| `buscarHorariosDisponiveis(servico, data)` | Retorna slots livres do dia |
| `criarAgendamento(dados)` | Grava no Sheets + cria evento no Calendar |
| `aprovarHorarioExtra(agendamentoId)` | Aprova pedido especial + cria evento |
| `cancelarAgendamento(id)` | Cancela + remove evento do Calendar |
| `buscarAgendamentosDoUsuario(usuarioId)` | Histórico do cliente |
| `buscarAgendamentosAdmin()` | Todos os agendamentos (só Wellington) |
| `salvarAvaliacao(agendamentoId, nota, comentario)` | Grava avaliação + notifica Wellington se < 3 estrelas |
| `responderAvaliacao(avaliacaoId, resposta)` | Resposta pública do Wellington |
| `ocultarAvaliacao(avaliacaoId)` | Modera avaliação inadequada |
| `buscarAvaliacoes(pagina)` | Lista pública de avaliações |
| `cadastrarIndicacao(codigoIndicador)` | Vincula indicador ao novo cadastro |
| `buscarCodigoIndicacao(usuarioId)` | Retorna código único do usuário |

---

## Painel do Wellington (admin)

**Acesso:** página `admin.html` no mesmo site, protegida por login.
Funciona no celular e no computador — sem app separado, sem Dart.
Wellington bookmarks a URL na tela inicial do celular: vira ícone igual a um app.

| Funcionalidade | Como funciona |
|---|---|
| Ver agendamentos do dia | Lista de hoje com nome, serviço, horário e status |
| Aprovar/recusar pedidos extras | Botão inline → GAS cria ou cancela evento no Calendar |
| Bloquear datas | Formulário rápido → grava na aba Bloqueios do Sheets |
| Ver histórico de clientes | Lista com nome, telefone, serviços anteriores e avaliações |
| Marcar como concluído | Atualiza status → GAS dispara e-mail de avaliação para o cliente |
| Ver avaliações recebidas | Lista de notas e comentários, ordenadas por data |
| Responder avaliações | Campo de resposta público (cliente vê no site) |
| Ver mensagens do chat | Se usar Tawk.to: abre o app deles; se WhatsApp: abre o app |
| Aprovar indicações | Ver quem indicou quem e confirmar descontos concedidos |

**Por que web e não Dart?**
- Zero instalação — abre em qualquer celular, tablet ou computador
- Mesmo site que o cliente usa — só uma tela a mais, protegida por e-mail
- Se um dia quiser um app nativo, o backend (GAS + Sheets) já está pronto — só muda o frontend

---

## Avaliações e comentários

Após cada serviço concluído, GAS envia e-mail automático para o cliente:
"Olá [nome], como foi o serviço? Clique aqui para avaliar."

**O que o cliente vê:**
- Estrelas de 1 a 5 (toque para selecionar)
- Campo de comentário livre (opcional)
- Botão "Enviar avaliação"

**O que aparece no site:**
- Média de estrelas na página inicial (ex.: ⭐ 4,8 — 23 avaliações)
- Carrossel com os 3 melhores comentários na página inicial
- Página `/avaliacoes.html` com todas as avaliações, foto do serviço, resposta do Wellington
- Avaliações ficam vinculadas ao perfil do cliente logado — não é anônimo

**Moderação:**
- Wellington pode ocultar avaliação inadequada pelo painel admin
- Campo de resposta: Wellington pode responder publicamente cada avaliação
- Avaliações com menos de 3 estrelas notificam Wellington por e-mail imediatamente

---

## Compartilhamento e indicações

### Botão "Compartilhar cartão de visita"
Em toda página do site, botão discreto no rodapé:
"📤 Compartilhar este contato"

Ao tocar, abre a opção nativa do celular (Web Share API):
- WhatsApp, Instagram, SMS, copiar link — o que o cliente preferir
- Mensagem pré-preenchida: "Precisa de manutenção de computador, fotógrafo ou motorista?
  Recomendo o Wellington — agenda pelo site: [URL]"

### Sistema de indicação com código
- Cada cliente logado tem um código único (ex.: `JOAO42`)
- Aba "Indicar amigos" no perfil: mostra o código + botão de compartilhar
- Novo cliente ao se cadastrar informa "Fui indicado por" + código
- Wellington vê no painel quem indicou quem
- Desconto configurável para o indicador (ex.: 10% no próximo serviço)

### QR Code pessoal do cartão de visita
- Página `/qrcode.html` mostra o QR em tela cheia com fundo branco
- Wellington abre essa página no celular → cliente aponta a câmera → escaneia
- Versão para imprimir: QR com logo no centro, cores personalizadas, gerado offline

---

## Chat e contato rápido

### Opção 1 — WhatsApp (fase 1, já na primeira versão)
Botão flutuante fixo em todas as páginas:
```
💬 Falar no WhatsApp
```
Abre: `https://wa.me/55XXXXXXXXXXX?text=Olá, vim pelo site e gostaria de saber mais sobre...`

**Vantagens:** zero configuração, todo mundo usa WhatsApp, Wellington responde pelo app que já usa.

### Opção 2 — Tawk.to (chat em tempo real, gratuito para sempre)
Widget embutido no site — uma linha de JS na página:
- Chat em tempo real no site
- Wellington responde pelo app Tawk.to no celular (iOS/Android, gratuito)
- Histórico de todas as conversas
- Se Wellington estiver offline, cliente deixa mensagem e recebe resposta por e-mail
- **Gratuito para sempre** — sem limite de conversas ou agentes

**Recomendação:** começar com o botão WhatsApp (fase 1) e adicionar Tawk.to quando o volume de contatos crescer (fase 2).

### O que NÃO fazer
- **Chat construído do zero com Sheets:** polling a cada 10s = site lento, experiência ruim
- **Telegram bot:** adiciona complexidade desnecessária para o volume atual

---

## Cartão de visita digital (QR Code)

A página inicial do site já funciona como cartão de visita:
- Foto do Wellington
- Nome, profissão e slogan curto
- 3 cards de serviço com ícone e breve descrição
- Botão "Agendar" em cada card
- Contato (WhatsApp, e-mail) no rodapé

**Para usar como cartão físico:**
1. Publicar o site no GitHub Pages
2. Gerar QR Code a partir da URL (ferramentas gratuitas online)
3. Imprimir o QR Code (mínimo 3×3 cm para leitura fácil)
4. Colocar no cartão de visita físico

**Para mostrar no celular:**
- Abrir `qrcode.html` — página dedicada, fundo branco, QR enorme
- Colocar em tela cheia — cliente aponta a câmera e escaneia

---

## Estrutura de arquivos do projeto

```
Site_Servicos/
├── index.html              # Página inicial / cartão de visita
├── login.html              # Login / cadastro
├── agendar.html            # Escolha de serviço + triagem + agenda
├── confirmacao.html        # Confirmação do agendamento
├── admin.html              # Painel do Wellington (protegido)
├── qrcode.html             # Só o QR Code em tela cheia
├── css/
│   └── estilo.css          # Estilos globais (mobile-first)
├── js/
│   ├── config.js           # URL do GAS e constantes
│   ├── auth.js             # Login, cadastro, sessão (localStorage)
│   ├── agenda.js           # Busca slots disponíveis e agendamento
│   └── admin.js            # Painel admin
├── img/
│   ├── foto_wellington.jpg # Foto de perfil (a adicionar)
│   └── qrcode.png          # QR Code gerado após publicar
├── backend/
│   └── codigo.gs           # Apps Script (deploy como Web App)
├── PLANEJAMENTO.md         # Este arquivo
└── README.md               # Instruções de deploy
```

---

## Ideias para fases futuras

### Experiência do cliente

| Ideia | Como funciona | Impacto |
|---|---|---|
| **Avaliação pós-serviço** | GAS envia e-mail 24h após o serviço com link para dar nota 1–5 + comentário. Notas ficam no Sheets e aparecem no site | Credibilidade — clientes novos veem depoimentos reais |
| **Lembretes automáticos** | GAS envia e-mail para o cliente 24h antes e 1h antes do horário agendado | Reduz faltas e esquecimentos |
| **Reagendamento pelo site** | Botão "Remarcar" na tela de confirmação — cancela o slot antigo e abre a agenda novamente | Menos ligações, mais autonomia para o cliente |
| **Histórico pessoal** | Área do cliente com todos os serviços anteriores, datas e status | Fidelização — cliente vê o relacionamento construído |
| **Orçamento estimado** | Triagem calcula faixa de preço com base nas respostas (ex.: "Formatação: R$80–120") | Filtra clientes antes do contato, economiza tempo |
| **Link de indicação** | Cada cliente tem um código único. Se indicar alguém, ganha desconto no próximo serviço | Crescimento por indicação — marketing gratuito |

### Divulgação e presença digital

| Ideia | Como funciona | Impacto |
|---|---|---|
| **Depoimentos em destaque** | As melhores avaliações aparecem na página inicial automaticamente | Prova social logo de cara |
| **Contador de serviços** | "Mais de 47 serviços realizados" (número real do Sheets) | Transmite experiência |
| **Galeria de fotos** | Para o serviço de fotografia, carrossel de exemplos do trabalho | Cliente vê o estilo antes de contratar |
| **WhatsApp direto** | Botão flutuante "Falar no WhatsApp" em todas as páginas | Canal de contato rápido para quem prefere |
| **Compartilhar o site** | Botão "Indicar para amigo" que copia o link ou compartilha via WhatsApp | Clientes satisfeitos viram divulgadores |
| **QR Code personalizado** | QR Code com logo/foto no centro, cores personalizadas | Mais profissional no cartão de visita |

### Gestão do negócio (para o Wellington)

| Ideia | Como funciona | Impacto |
|---|---|---|
| **Relatório mensal** | GAS gera resumo no primeiro dia do mês: total de serviços, faturamento estimado, serviço mais popular | Visão do negócio sem planilha manual |
| **PIX integrado** | Link de pagamento PIX gerado na confirmação — cliente paga sinal de 30% para garantir o horário | Reduz faltas, adianta o fluxo de caixa |
| **Painel de faturamento** | No admin, gráfico simples: receita do mês vs mês anterior | Controle financeiro do freelance |
| **Blacklist de clientes** | Campo no Sheets para marcar clientes que não compareceram sem avisar | Protege o tempo do Wellington |
| **Tempo médio por serviço** | Análise do histórico para ajustar os slots (ex.: manutenção leva em média 1h40) | Agenda mais precisa |
| **Multi-serviço no mesmo agendamento** | Cliente agenda fotografia + transporte no mesmo horário | Ticket médio maior |

### Expansão do negócio

| Ideia | Como funciona | Impacto |
|---|---|---|
| **Multi-profissional** | Outros prestadores criam conta, têm sua própria agenda e painel. Wellington vira gestor da plataforma | De freelance para pequena agência |
| **Plano mensal** | Cliente de empresa fecha pacote mensal de manutenção (ex.: 4 visitas/mês). Pagamento via PIX recorrente | Renda fixa todo mês |
| **Atendimento remoto** | Para diagnósticos simples de computador via acesso remoto (AnyDesk/TeamViewer). Cliente agenda online, atendimento via internet | Sem deslocamento — mais produtivo |
| **Loja de produtos** | Venda de cabos, mouse, teclado, pen drive junto com a manutenção. Pedido pelo site, entrega na visita | Margem extra sem custo de estoque |
| **Blog / dicas** | Artigos simples: "Como saber se meu notebook precisa de manutenção?". Aparece no Google e atrai novos clientes | SEO gratuito — tráfego orgânico |

### Ideias específicas por serviço

#### Manutenção de computadores
- **Diagnóstico pré-visita:** formulário detalhado faz perguntas técnicas e já dá ao Wellington um briefing antes de chegar
- **Termo de serviço digital:** cliente assina digitalmente (checkbox no site) antes do atendimento
- **Checklist de entrega:** no fim, Wellington marca o que foi feito e o cliente recebe por e-mail
- **Garantia registrada:** "30 dias de garantia no serviço" aparece no e-mail de conclusão

#### Fotografia
- **Moodboard:** cliente envia referências de fotos que gosta antes do ensaio
- **Entrega de fotos:** link privado para download das fotos editadas (Google Drive compartilhado), enviado pelo GAS
- **Pacotes:** Básico (10 fotos), Standard (30 fotos), Premium (50+ fotos + álbum digital)

#### Motorista particular
- **Calculadora de rota:** cliente informa origem e destino, site mostra distância estimada e valor aproximado
- **Viagem compartilhada:** até 4 passageiros dividem o custo — cada um se cadastra e paga sua parte
- **Rastreamento:** link compartilhável de localização em tempo real durante a viagem (Google Maps)

---

## Próximos passos antes de programar

- [x] Usuário GitHub: **wellcontas5-cmyk**
- [x] URL do site: **https://wellcontas5-cmyk.github.io/site-servicos**
- [ ] Wellington cria repositório `site-servicos` em github.com/wellcontas5-cmyk
- [ ] Habilitar GitHub Pages no repositório (Settings → Pages → branch main → / root)
- [ ] Ter foto para o perfil do site
- [ ] Definir cor/estilo preferido (escuro, claro, cor principal)
- [ ] Criar planilha Google Sheets e compartilhar com a conta do GAS
- [ ] Depois: implementar as páginas na ordem acima
