// ============================================================
//  Site Serviços — Backend (Apps Script)
//  Cole todo este código no editor do Apps Script e implante
//  como "Aplicativo da Web" (acesso: Qualquer pessoa)
//
//  APÓS colar e implantar, rode manualmente no editor:
//    configurarLembrete()   ← cria o trigger horário de lembretes
// ============================================================

const VERSAO      = '1.2.0';   // ← incrementar a cada reimplantação
const SHEET_ID    = '1HjC9UZL-PX5uQK4j2Lje8hXcptrJ7lvHWutqocjaXo0';
const ADMIN_TOKEN = 'TROQUE_ESTA_SENHA';  // ← MUDE ANTES DE IMPLANTAR

// Cabeçalhos de cada aba — criados/migrados automaticamente
const HEADERS = {
  usuarios:     ['id', 'nome', 'whatsapp', 'email', 'data_cadastro', 'total_agendamentos'],
  agendamentos: [
    'id', 'data_criacao', 'cliente_nome', 'cliente_whatsapp', 'cliente_email',
    'servico', 'subservico', 'data_agendada', 'hora_agendada',
    'status',           // agendado | confirmado | em_andamento | concluido | cancelado
    'observacoes',
    'inicio_servico',   // ISO timestamp — preenchido ao clicar Iniciar
    'fim_servico',      // ISO timestamp — preenchido ao clicar Finalizar
    'duracao_minutos',  // calculado automaticamente
    'valor_estimado',
    'valor_final',
    'avaliacao_nota',
    'avaliacao_texto',
    'lembrete_enviado', // true quando o e-mail de lembrete foi disparado
  ],
  avaliacoes:   ['id', 'agendamento_id', 'cliente_nome', 'nota', 'texto', 'data'],
  indicacoes:   ['id', 'codigo', 'referenciador_whatsapp', 'indicado_whatsapp', 'data', 'convertido'],
  bloqueios:    ['id', 'data_inicio', 'data_fim', 'motivo', 'criado_em'],
  config: [
    'servico',
    'nome_exibicao',
    'descricao',
    'tempo_estimado_min',
    'valor_base',
    'valor_hora_extra',
    'media_minutos',
    'total_execucoes',
    'ativo',            // TRUE | FALSE — controla se aparece no site
  ],
};

// ─── Roteador principal ───────────────────────────────────────
function doGet(e) {
  const params = e.parameter || {};
  const acao   = params.acao || '';

  // Confirmação de presença retorna HTML (para o link funcionar no e-mail)
  if (acao === 'confirmarPresenca') return _confirmarPresencaHtml(params);

  try {
    _garantirCabecalhos();
    _garantirConfigInicial();

    switch (acao) {
      // Públicas
      case 'agendar':            return _ok(agendarServico(params));
      case 'buscarHorarios':     return _ok(buscarHorarios(params));
      case 'buscarAvaliacoes':   return _ok(buscarAvaliacoes(params));
      case 'salvarAvaliacao':    return _ok(salvarAvaliacao(params));
      case 'obterConfig':        return _ok(obterConfig());
      case 'estatisticas':       return _ok(obterEstatisticas());
      case 'ping':               return _ok(_ping());

      // Admin (exigem token)
      case 'buscarAgendamentos': return _ok(_admin(params, buscarAgendamentos));
      case 'iniciarServico':     return _ok(_admin(params, iniciarServico));
      case 'finalizarServico':   return _ok(_admin(params, finalizarServico));
      case 'cancelarServico':    return _ok(_admin(params, cancelarServico));
      case 'toggleServico':      return _ok(_admin(params, toggleServico));
      case 'bloquearDatas':      return _ok(_admin(params, bloquearDatas));
      case 'listarBloqueios':    return _ok(_admin(params, listarBloqueios));
      case 'removerBloqueio':    return _ok(_admin(params, removerBloqueio));

      default:                   return _ok(_ping());
    }
  } catch (err) {
    return _erro(err.message);
  }
}

// ─── Verificação de admin ─────────────────────────────────────
function _admin(params, fn) {
  if (!params.token || params.token !== ADMIN_TOKEN) throw new Error('Acesso negado.');
  return fn(params);
}

// ─── SERVIÇOS: toggle ativo/inativo (admin) ──────────────────
function toggleServico(p) {
  if (!p.servico) throw new Error('servico obrigatório');
  const ativo = p.ativo === 'true' || p.ativo === true;
  const aba   = _aba('config');
  const { linha } = _encontrarLinha(aba, 'servico', p.servico);
  if (!linha) throw new Error('Serviço não encontrado.');
  _setarCelula(aba, linha, 'ativo', ativo);
  return { servico: p.servico, ativo };
}

// ─── BLOQUEIO DE DATAS (admin) ───────────────────────────────
function bloquearDatas(p) {
  if (!p.data_inicio || !p.data_fim) throw new Error('data_inicio e data_fim obrigatórios');
  if (p.data_inicio > p.data_fim) throw new Error('data_inicio deve ser ≤ data_fim');
  const id = _novoId();
  _aba('bloqueios').appendRow([id, p.data_inicio, p.data_fim, (p.motivo || '').trim(), new Date().toISOString()]);
  return { id, data_inicio: p.data_inicio, data_fim: p.data_fim };
}

function listarBloqueios(p) {
  const rows = _todasAsLinhas(_aba('bloqueios'));
  rows.sort((a, b) => a.data_inicio.localeCompare(b.data_inicio));
  return { bloqueios: rows };
}

function removerBloqueio(p) {
  if (!p.id) throw new Error('id obrigatório');
  const aba = _aba('bloqueios');
  const { linha } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Bloqueio não encontrado.');
  aba.deleteRow(linha);
  return { removido: true };
}

function _verificarBloqueio(data) {
  const bloqueios = _todasAsLinhas(_aba('bloqueios'));
  return bloqueios.some(b => data >= b.data_inicio && data <= b.data_fim);
}

// ─── Agendar novo serviço ─────────────────────────────────────
function agendarServico(p) {
  const campos = ['cliente_nome', 'cliente_whatsapp', 'servico', 'data_agendada', 'hora_agendada'];
  for (const c of campos) if (!p[c]) throw new Error('Campo obrigatório ausente: ' + c);

  if (_verificarBloqueio(p.data_agendada)) throw new Error('Esta data não está disponível para agendamento.');

  const cfg = _obterLinhaConfig(p.servico);
  if (!cfg) throw new Error('Serviço desconhecido: ' + p.servico);
  if (cfg.ativo === false || cfg.ativo === 'FALSE') throw new Error('Serviço temporariamente indisponível.');

  const id = _novoId();
  _aba('agendamentos').appendRow([
    id, new Date().toISOString(),
    p.cliente_nome.trim(), _limparTelefone(p.cliente_whatsapp),
    (p.cliente_email || '').trim(), p.servico, (p.subservico || '').trim(),
    p.data_agendada, p.hora_agendada, 'agendado',
    (p.observacoes || '').trim(), '', '', '',
    cfg.valor_base, '', '', '', false,
  ]);

  _garantirUsuario(p.cliente_nome, p.cliente_whatsapp, p.cliente_email || '');

  const tempoEst = Number(cfg.media_minutos) > 0 ? Number(cfg.media_minutos) : Number(cfg.tempo_estimado_min);
  const horarioFim = _calcularHorarioFim(p.hora_agendada, tempoEst);

  return {
    id, servico: cfg.nome_exibicao,
    data: p.data_agendada, hora: p.hora_agendada,
    tempo_estimado_min: tempoEst,
    horario_fim_estimado: horarioFim,
    valor_estimado: cfg.valor_base,
    mensagem: `Agendamento confirmado! ${cfg.nome_exibicao} em ${p.data_agendada} às ${p.hora_agendada}. Término previsto: ~${horarioFim}.`,
  };
}

// ─── Horários disponíveis ─────────────────────────────────────
function buscarHorarios(p) {
  if (!p.data) throw new Error('data obrigatória');

  if (_verificarBloqueio(p.data)) return { data: p.data, bloqueado: true, slots: [] };

  const ocupados = _todasAsLinhas(_aba('agendamentos'))
    .filter(r => r.data_agendada === p.data && r.status !== 'cancelado')
    .map(r => r.hora_agendada);

  const slots = [];
  for (let h = 8; h <= 17; h++) {
    for (const m of [0, 30]) {
      const hora = `${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}`;
      slots.push({ hora, disponivel: !ocupados.includes(hora) });
    }
  }
  return { data: p.data, bloqueado: false, slots };
}

// ─── Configurações (apenas serviços ativos para o público) ────
function obterConfig(p) {
  _garantirConfigInicial();
  const rows = _todasAsLinhas(_aba('config'));
  // Sem token: apenas ativos. Com token admin: todos
  const isAdmin = p && p.token === ADMIN_TOKEN;
  const servicos = isAdmin ? rows : rows.filter(r => {
    const a = r.ativo;
    return a === true || a === 'TRUE' || a === '' || a === undefined; // blank = ativo
  });
  return { servicos };
}

// ─── Iniciar / Finalizar serviço (admin) ─────────────────────
function iniciarServico(p) {
  if (!p.id) throw new Error('id obrigatório');
  const aba = _aba('agendamentos');
  const { linha, dados } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Agendamento não encontrado.');
  if (dados.status === 'em_andamento') throw new Error('Já iniciado.');
  if (dados.status === 'concluido')    throw new Error('Já concluído.');

  const agora = new Date().toISOString();
  _setarCelula(aba, linha, 'inicio_servico', agora);
  _setarCelula(aba, linha, 'status', 'em_andamento');

  const cfg = _obterLinhaConfig(dados.servico);
  const tempoEst = Number(cfg.media_minutos) > 0 ? Number(cfg.media_minutos) : Number(cfg.tempo_estimado_min);
  return { iniciado: agora, tempo_estimado_min: tempoEst, valor_base: cfg.valor_base, valor_hora_extra: cfg.valor_hora_extra };
}

function finalizarServico(p) {
  if (!p.id) throw new Error('id obrigatório');
  const aba = _aba('agendamentos');
  const { linha, dados } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Agendamento não encontrado.');
  if (dados.status !== 'em_andamento') throw new Error('Serviço não está em andamento.');

  const agora    = new Date();
  const duracao  = Math.ceil((agora - new Date(dados.inicio_servico)) / 60000);
  const cfg      = _obterLinhaConfig(dados.servico);
  const tempoBase = Number(cfg.media_minutos) > 0 ? Number(cfg.media_minutos) : Number(cfg.tempo_estimado_min);
  const valBase   = Number(cfg.valor_base) || 0;
  const valExtra  = Number(cfg.valor_hora_extra) || 0;
  let   valFinal  = valBase;

  if (duracao > tempoBase && valExtra > 0) {
    valFinal = valBase + ((duracao - tempoBase) / 60 * valExtra);
  }
  valFinal = Math.round(valFinal * 100) / 100;

  _setarCelula(aba, linha, 'fim_servico',      agora.toISOString());
  _setarCelula(aba, linha, 'duracao_minutos',  duracao);
  _setarCelula(aba, linha, 'valor_final',       valFinal);
  _setarCelula(aba, linha, 'status',            'concluido');
  _atualizarMedia(dados.servico, duracao);

  return {
    id: p.id, duracao_minutos: duracao,
    valor_base: valBase, valor_final: valFinal,
    cobrou_extra: valFinal > valBase,
    mensagem: `Concluído em ${duracao} min. Total: R$ ${valFinal.toFixed(2)}.`,
  };
}

function cancelarServico(p) {
  if (!p.id) throw new Error('id obrigatório');
  const aba = _aba('agendamentos');
  const { linha, dados } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Não encontrado.');
  if (dados.status === 'concluido') throw new Error('Não pode cancelar serviço já concluído.');
  _setarCelula(aba, linha, 'status', 'cancelado');
  return { cancelado: true };
}

// ─── Listar agendamentos (admin) ─────────────────────────────
function buscarAgendamentos(p) {
  let rows = _todasAsLinhas(_aba('agendamentos'));
  if (p.status)   rows = rows.filter(r => r.status === p.status);
  if (p.servico)  rows = rows.filter(r => r.servico === p.servico);
  if (p.data)     rows = rows.filter(r => r.data_agendada === p.data);
  rows.sort((a, b) => (a.data_agendada + a.hora_agendada).localeCompare(b.data_agendada + b.hora_agendada));
  return { agendamentos: rows.slice(0, 200) };
}

// ─── Confirmação de presença pelo cliente ─────────────────────
// Chamado pelo link no e-mail de lembrete — retorna HTML
function _confirmarPresencaHtml(params) {
  const id = params.id || '';
  let html = '';
  try {
    _garantirCabecalhos();
    if (!id) throw new Error('ID inválido');
    const aba = _aba('agendamentos');
    const { linha, dados } = _encontrarLinha(aba, 'id', id);
    if (!linha) throw new Error('Agendamento não encontrado.');
    if (dados.status === 'cancelado') throw new Error('Este agendamento foi cancelado.');

    if (dados.status === 'agendado') {
      _setarCelula(aba, linha, 'status', 'confirmado');
    }

    const cfg = _obterLinhaConfig(dados.servico);
    html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Presença Confirmada</title>
      <style>
        body { font-family: system-ui, sans-serif; background:#F4F6F9; display:flex;
          align-items:center; justify-content:center; min-height:100vh; margin:0; }
        .card { background:#fff; border-radius:16px; padding:40px 32px;
          max-width:400px; text-align:center; box-shadow:0 4px 24px rgba(0,0,0,.1); }
        .emoji { font-size:3rem; margin-bottom:12px; }
        h1 { color:#1A3A5C; margin:0 0 8px; font-size:1.4rem; }
        p  { color:#5A6478; line-height:1.6; margin:0 0 8px; }
        .info { background:#EBF2FB; border-radius:10px; padding:12px 16px; margin:16px 0; text-align:left; }
        .info span { display:block; font-size:.85rem; color:#1A3A5C; margin-bottom:4px; }
      </style></head><body><div class="card">
        <div class="emoji">✅</div>
        <h1>Presença confirmada!</h1>
        <p>Obrigado, ${_escaparHtml(dados.cliente_nome)}. Te esperamos!</p>
        <div class="info">
          <span>📋 ${_escaparHtml(cfg ? cfg.nome_exibicao : dados.servico)}</span>
          <span>📅 ${_escaparHtml(dados.data_agendada)} às ${_escaparHtml(dados.hora_agendada)}</span>
        </div>
        <p style="font-size:.85rem">Em caso de imprevisto, entre em contato pelo WhatsApp.</p>
      </div></body></html>`;
  } catch (err) {
    html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Erro</title>
      <style>body{font-family:system-ui,sans-serif;display:flex;align-items:center;
        justify-content:center;min-height:100vh;margin:0;background:#F4F6F9;}
        .card{background:#fff;border-radius:16px;padding:40px 32px;max-width:360px;
          text-align:center;box-shadow:0 4px 24px rgba(0,0,0,.1);}
        h1{color:#C0392B;}</style></head>
      <body><div class="card"><h1>⚠️ Ops!</h1>
        <p style="color:#5A6478">${_escaparHtml(err.message)}</p>
      </div></body></html>`;
  }
  return HtmlService.createHtmlOutput(html);
}

// ─── Lembrete automático por e-mail ───────────────────────────
// Rodado pelo trigger horário. Para configurar, execute uma vez:
//   configurarLembrete()
function _enviarLembretes() {
  const agora     = new Date();
  const em2horas  = new Date(agora.getTime() + 2 * 60 * 60 * 1000);
  const dataAlvo  = _isoData(em2horas);
  const horaAlvo  = _isoHora(em2horas);

  const aba  = _aba('agendamentos');
  const rows = _todasAsLinhas(aba);

  for (const r of rows) {
    if (r.data_agendada !== dataAlvo) continue;
    if (r.status !== 'agendado' && r.status !== 'confirmado') continue;
    if (r.lembrete_enviado === true || r.lembrete_enviado === 'TRUE') continue;

    // Checa se a hora do agendamento está a ~2h do agora
    const [hA, mA] = r.hora_agendada.split(':').map(Number);
    const [hAlvo, mAlvo] = horaAlvo.split(':').map(Number);
    const diffMin = (hA * 60 + mA) - (hAlvo * 60 + mAlvo);
    if (diffMin < -15 || diffMin > 75) continue; // janela de ~1h

    const email = String(r.cliente_email || '').trim();
    if (!email || !email.includes('@')) continue; // sem e-mail, pula

    const cfg       = _obterLinhaConfig(r.servico);
    const nomeServ  = cfg ? cfg.nome_exibicao : r.servico;
    const tempoEst  = Number(cfg && cfg.media_minutos > 0 ? cfg.media_minutos : cfg && cfg.tempo_estimado_min) || 60;
    const horarioFim = _calcularHorarioFim(r.hora_agendada, tempoEst);

    // Monta GAS URL de confirmação
    const gasUrl = ScriptApp.getService().getUrl();
    const urlConfirmar = `${gasUrl}?acao=confirmarPresenca&id=${r.id}`;

    const assunto = `Lembrete: ${nomeServ} às ${r.hora_agendada} — confirme sua presença`;
    const corpo   = `Olá, ${r.cliente_nome}!\n\n` +
      `Lembrando do seu agendamento:\n\n` +
      `📋 Serviço: ${nomeServ}\n` +
      `📅 Data: ${r.data_agendada}\n` +
      `🕐 Horário: ${r.hora_agendada} → término previsto ~${horarioFim}\n\n` +
      `Por favor, confirme sua presença clicando no link abaixo:\n${urlConfirmar}\n\n` +
      `Se não puder comparecer, entre em contato o quanto antes. Obrigado!`;

    try {
      MailApp.sendEmail({ to: email, subject: assunto, body: corpo });
      const { linha } = _encontrarLinha(aba, 'id', r.id);
      if (linha) _setarCelula(aba, linha, 'lembrete_enviado', true);
    } catch (_) {}
  }
}

// Cria trigger de 1 em 1 hora. Execute UMA VEZ manualmente no editor.
function configurarLembrete() {
  // Remove triggers duplicados antes de criar
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === '_enviarLembretes')
    .forEach(t => ScriptApp.deleteTrigger(t));

  ScriptApp.newTrigger('_enviarLembretes')
    .timeBased()
    .everyHours(1)
    .create();

  Logger.log('Trigger de lembrete criado com sucesso!');
}

// ─── Avaliações ───────────────────────────────────────────────
function salvarAvaliacao(p) {
  if (!p.agendamento_id || !p.nota) throw new Error('agendamento_id e nota obrigatórios.');
  const nota = Number(p.nota);
  if (nota < 1 || nota > 5) throw new Error('Nota de 1 a 5.');
  const aba2 = _aba('agendamentos');
  const { linha, dados } = _encontrarLinha(aba2, 'id', p.agendamento_id);
  if (!linha) throw new Error('Agendamento não encontrado.');
  _aba('avaliacoes').appendRow([_novoId(), p.agendamento_id, dados.cliente_nome, nota, (p.texto||'').trim(), new Date().toISOString()]);
  _setarCelula(aba2, linha, 'avaliacao_nota',  nota);
  _setarCelula(aba2, linha, 'avaliacao_texto', (p.texto||'').trim());
  return { mensagem: 'Avaliação registrada. Obrigado!' };
}

function buscarAvaliacoes(p) {
  const todas = _todasAsLinhas(_aba('avaliacoes'));
  todas.sort((a, b) => new Date(b.data) - new Date(a.data));
  return { avaliacoes: todas.slice(0, Number(p && p.limite) || 10) };
}

// ─── Estatísticas (admin) ─────────────────────────────────────
function obterEstatisticas() {
  const todos      = _todasAsLinhas(_aba('agendamentos'));
  const concluidos = todos.filter(r => r.status === 'concluido');
  const receita    = concluidos.reduce((s,r) => s + (Number(r.valor_final)||0), 0);
  const notas      = todos.filter(r => r.avaliacao_nota).map(r => Number(r.avaliacao_nota));
  return {
    total_agendamentos: todos.length,
    concluidos:   concluidos.length,
    agendados:    todos.filter(r => r.status === 'agendado').length,
    confirmados:  todos.filter(r => r.status === 'confirmado').length,
    em_andamento: todos.filter(r => r.status === 'em_andamento').length,
    cancelados:   todos.filter(r => r.status === 'cancelado').length,
    receita_total: Math.round(receita * 100) / 100,
    nota_media:    notas.length ? Math.round(_mediaDe(notas) * 10) / 10 : null,
  };
}

// ─── Ping / health-check ─────────────────────────────────────
function _ping() {
  let sheetOk = false, abas = [];
  try {
    const ss = SpreadsheetApp.openById(SHEET_ID);
    abas     = ss.getSheets().map(s => s.getName());
    sheetOk  = abas.length > 0;
  } catch (_) {}
  return { versao: VERSAO, timestamp: new Date().toISOString(), sheet_ok: sheetOk, abas, sheet_id: SHEET_ID.slice(-8) };
}

// ─── Config inicial ───────────────────────────────────────────
function _garantirConfigInicial() {
  const aba  = _aba('config');
  const rows = _todasAsLinhas(aba);
  if (rows.length > 0) return;
  const servicos = [
    ['manutencao', 'Manutenção de Computadores', 'Notebook, desktop, formatação, vírus', 120, 150, 50, 0, 0, true],
    ['fotografia', 'Fotografia',                 'Eventos, retratos, produto',           180, 200, 60, 0, 0, true],
    ['motorista',  'Motorista Particular',        'Viagens, traslados, eventos',           60,  80, 40, 0, 0, true],
  ];
  for (const s of servicos) aba.appendRow(s);
}

// ─── Garantir usuário ─────────────────────────────────────────
function _garantirUsuario(nome, whatsapp, email) {
  const aba   = _aba('usuarios');
  const fone  = _limparTelefone(whatsapp);
  const rows  = _todasAsLinhas(aba);
  const exist = rows.find(r => _limparTelefone(r.whatsapp) === fone);
  if (exist) {
    const { linha, dados } = _encontrarLinha(aba, 'whatsapp', exist.whatsapp);
    if (linha) _setarCelula(aba, linha, 'total_agendamentos', (Number(dados.total_agendamentos)||0)+1);
  } else {
    aba.appendRow([_novoId(), nome.trim(), fone, email.trim(), new Date().toISOString(), 1]);
  }
}

// ─── Atualiza média de tempo ──────────────────────────────────
function _atualizarMedia(servico, duracao) {
  const aba = _aba('config');
  const { linha, dados } = _encontrarLinha(aba, 'servico', servico);
  if (!linha) return;
  const total  = (Number(dados.total_execucoes)||0) + 1;
  const media  = Math.round(((Number(dados.media_minutos)||0) * (total-1) + duracao) / total);
  _setarCelula(aba, linha, 'media_minutos',   media);
  _setarCelula(aba, linha, 'total_execucoes', total);
}

// ─── Helpers de Sheets ────────────────────────────────────────
function _aba(nome) {
  const ss  = SpreadsheetApp.openById(SHEET_ID);
  let   aba = ss.getSheetByName(nome);
  if (!aba) aba = ss.insertSheet(nome); // cria aba automaticamente
  return aba;
}

function _garantirCabecalhos() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  for (const [nome, headers] of Object.entries(HEADERS)) {
    let aba = ss.getSheetByName(nome);
    if (!aba) aba = ss.insertSheet(nome);

    const ultimaCol = aba.getLastColumn();
    const atual = ultimaCol > 0 ? aba.getRange(1,1,1,ultimaCol).getValues()[0] : [];

    if (!atual[0]) {
      // Vazio — preenche tudo
      aba.getRange(1,1,1,headers.length).setValues([headers]);
    } else {
      // Migração: adiciona colunas novas que ainda não existem
      const faltando = headers.filter(h => !atual.includes(h));
      if (faltando.length > 0) {
        aba.getRange(1, atual.length+1, 1, faltando.length).setValues([faltando]);
      }
    }
  }
}

function _todasAsLinhas(aba) {
  const data = aba.getDataRange().getValues();
  if (data.length < 2) return [];
  const headers = data[0];
  return data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h,i) => obj[h] = row[i] ?? '');
    return obj;
  });
}

function _encontrarLinha(aba, campo, valor) {
  const data    = aba.getDataRange().getValues();
  const headers = data[0];
  const colIdx  = headers.indexOf(campo);
  if (colIdx === -1) return { linha: null, dados: null };
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][colIdx]) === String(valor)) {
      const obj = {};
      headers.forEach((h,j) => obj[h] = data[i][j] ?? '');
      return { linha: i+1, dados: obj };
    }
  }
  return { linha: null, dados: null };
}

function _setarCelula(aba, linha, campo, valor) {
  const headers = aba.getRange(1,1,1,aba.getLastColumn()).getValues()[0];
  const col     = headers.indexOf(campo) + 1;
  if (col > 0) aba.getRange(linha, col).setValue(valor);
}

function _obterLinhaConfig(servico) {
  const { dados } = _encontrarLinha(_aba('config'), 'servico', servico);
  return dados;
}

function _calcularHorarioFim(hora, minutos) {
  const [h, m] = hora.split(':').map(Number);
  const totalMin = h * 60 + m + Number(minutos);
  return `${String(Math.floor(totalMin/60)).padStart(2,'0')}:${String(totalMin%60).padStart(2,'0')}`;
}

function _isoData(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function _isoHora(d) {
  return `${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
}

function _escaparHtml(str) {
  return String(str||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function _novoId()           { return Utilities.getUuid(); }
function _limparTelefone(t)  { return String(t||'').replace(/\D/g,''); }
function _mediaDe(arr)       { return arr.length ? arr.reduce((a,b)=>a+b,0)/arr.length : 0; }

function _ok(dados) {
  return ContentService.createTextOutput(JSON.stringify({ok:true,...dados})).setMimeType(ContentService.MimeType.JSON);
}
function _erro(msg) {
  return ContentService.createTextOutput(JSON.stringify({ok:false,erro:msg})).setMimeType(ContentService.MimeType.JSON);
}
