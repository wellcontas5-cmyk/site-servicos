# Site de Serviços — Wellington

## O que é

Site web responsivo (abre no celular via QR Code) para divulgação e agendamento
dos serviços freelance. O cliente escaneia o QR Code no cartão de visita físico
ou na tela do celular do Wellington, cria uma conta, escolhe o serviço, responde
perguntas de triagem e agenda um horário disponível.

**URL de acesso:** `seu-usuario.github.io/Site_Servicos`
**QR Code:** gerado a partir dessa URL e impresso no cartão de visita.

---

## Serviços oferecidos (fase 1)

| Serviço | Modalidade | Observação |
|---|---|---|
| Manutenção de computadores | Domicílio / Presencial | Notebook, desktop, lentidão, vírus, formatação |
| Fotografia | A combinar | Eventos, retratos, produto |
| Motorista particular | Deslocamento | Viagens, traslados, eventos |

---

## Tecnologias

| Camada | Tecnologia | Custo |
|---|---|---|
| Hospedagem | GitHub Pages | Gratuito |
| Frontend | HTML + CSS + JavaScript puro | Gratuito |
| Autenticação | Firebase Authentication (e-mail/senha) | Gratuito (plano Spark) |
| Banco de dados | Firebase Firestore | Gratuito até 50k leituras/dia |
| QR Code | qr-code-styling (lib JS) ou gerado offline | Gratuito |

**Por que Firebase e não Google Sheets + Apps Script?**
Apps Script funciona bem para os apps Flutter (mobile), mas para web tem latência alta
(2–5s por requisição) e não escala bem para múltiplos usuários simultâneos.
Firebase responde em <200ms e tem SDK JavaScript nativo — melhor escolha para web.

---

## Fluxo do cliente (passo a passo)

```
1. Escaneia QR Code
       ↓
2. Abre site no Chrome/Safari do celular
       ↓
3. Tela de boas-vindas com foto do Wellington + 3 serviços em cards
       ↓
4. Clica em um serviço
       ↓
5. Triagem: responde 3–5 perguntas rápidas (varia por serviço)
       ↓
6. Cria conta (nome, e-mail, telefone) OU faz login se já tem conta
       ↓
7. Vê agenda com horários disponíveis (seg–sex, horário comercial)
       ↓
8. Escolhe data e hora → confirma
       ↓
9. Recebe confirmação na tela + e-mail automático
       ↓
10. Wellington recebe notificação do agendamento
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
- Data e hora (campo de data/hora)
- Número de passageiros (1–4)
- Bagagem? (Sim / Não)

---

## Agenda e horários

### Horário padrão (automático na agenda)
- Segunda a sexta: 08h00 – 18h00
- Slots de 1h (manutenção e fotografia) ou 30 min (consulta rápida)
- Sábado e domingo: bloqueados por padrão

### Horário extra (pedido especial)
- Cliente marca "Preciso de horário fora do padrão" na triagem
- Descreve o horário desejado (ex.: "sábado às 10h" ou "depois das 18h")
- Agendamento fica com status **Aguardando aprovação**
- Wellington aprova ou recusa no painel admin
- Cliente recebe e-mail com o resultado

---

## Painel do Wellington (admin)

Tela protegida por login, acessível só pelo e-mail do dono.

| Funcionalidade | Descrição |
|---|---|
| Ver agendamentos do dia | Lista de hoje com nome, serviço, horário e status |
| Aprovar/recusar pedidos extras | Horários fora do padrão |
| Bloquear datas | Feriados, férias, dias indisponíveis |
| Ver histórico de clientes | Nome, telefone, serviços anteriores |
| Marcar agendamento como concluído | Fecha o atendimento |

---

## Cartão de visita digital (QR Code)

A página inicial do site já funciona como cartão de visita:
- Foto do Wellington
- Nome e profissão
- Serviços em cards visuais (ícone + nome)
- Botão "Agendar" em cada card
- Contato (WhatsApp, e-mail) no rodapé

**Para usar como cartão físico:**
1. Gerar QR Code a partir da URL do GitHub Pages
2. Imprimir o QR Code (tamanho mínimo 3x3 cm para leitura fácil)
3. Incluir no cartão de visita físico ou mostrar em tela cheia no celular

**Para mostrar no celular:**
- Abrir `qrcode.html` (página dedicada ao QR Code, fundo branco, sem nada em volta)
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
├── qrcode.html             # Só o QR Code em tela cheia (para mostrar no celular)
├── css/
│   └── estilo.css          # Estilos globais
├── js/
│   ├── firebase.js         # Configuração do Firebase
│   ├── auth.js             # Login, cadastro, sessão
│   ├── agenda.js           # Lógica de horários e agendamento
│   └── admin.js            # Painel admin
├── img/
│   ├── foto_wellington.jpg # Foto de perfil (a adicionar)
│   └── qrcode.png          # QR Code gerado (a gerar após publicar)
├── PLANEJAMENTO.md         # Este arquivo
└── README.md               # Instruções de deploy
```

---

## Ideias para fases futuras

| Ideia | Valor |
|---|---|
| **Avaliação pós-serviço** | Cliente dá nota de 1–5 após o atendimento → aparece no perfil público |
| **Orçamento online** | Triagem gera um orçamento estimado antes do agendamento |
| **WhatsApp automático** | Confirmação via API do WhatsApp Business (gratuita até certo volume) |
| **Link de indicação** | Cliente ganha desconto ao indicar outro cliente |
| **Galeria de fotos** | Para o serviço de fotografia, mostrar portfólio antes de agendar |
| **Rastreamento de viagem** | Para motorista particular, link de localização em tempo real |
| **Pagamento antecipado** | Integração com PIX ou Mercado Pago para cobrar sinal |
| **Multi-profissional** | Adicionar outros prestadores com seus próprios painéis |

---

## Custos estimados

| Item | Custo |
|---|---|
| GitHub Pages (hospedagem) | R$ 0/mês |
| Firebase (banco + auth) | R$ 0/mês (plano Spark, uso pequeno) |
| Domínio próprio (opcional) | ~R$ 40/ano (`wellington.com.br` ou similar) |
| **Total mínimo** | **R$ 0** |
| **Com domínio próprio** | **~R$ 3,30/mês** |

---

## Próximos passos

- [ ] Wellington confirma: foto para o perfil, cores/estilo preferido
- [ ] Criar conta no Firebase e copiar as credenciais
- [ ] Implementar `index.html` (cartão de visita + serviços)
- [ ] Implementar autenticação (login.html + auth.js)
- [ ] Implementar triagem por serviço (agendar.html)
- [ ] Implementar agenda com slots (agenda.js)
- [ ] Implementar painel admin (admin.html)
- [ ] Publicar no GitHub Pages
- [ ] Gerar QR Code e criar qrcode.html
- [ ] Testar fluxo completo no celular
