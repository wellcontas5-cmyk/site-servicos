// ============================================================
//  Site Serviços — Backend (Apps Script)
//  Cole todo este código no editor do Apps Script e implante
//  como "Aplicativo da Web" (acesso: Qualquer pessoa)
// ============================================================

const VERSAO   = '1.1.0';   // ← incrementar a cada reimplantação
const SHEET_ID = '1HjC9UZL-PX5uQK4j2Lje8hXcptrJ7lvHWutqocjaXo0';

// Cabeçalhos de cada aba — criados automaticamente se ausentes
const HEADERS = {
  usuarios:     ['id', 'nome', 'whatsapp', 'email', 'data_cadastro', 'total_agendamentos'],
  agendamentos: [
    'id', 'data_criacao', 'cliente_nome', 'cliente_whatsapp', 'cliente_email',
    'servico', 'subservico', 'data_agendada', 'hora_agendada',
    'status',           // agendado | em_andamento | concluido | cancelado
    'observacoes',
    'inicio_servico',   // ISO timestamp — preenchido ao clicar Iniciar
    'fim_servico',      // ISO timestamp — preenchido ao clicar Finalizar
    'duracao_minutos',  // calculado automaticamente
    'valor_estimado',   // calculado na hora do agendamento
    'valor_final',      // calculado ao finalizar (pode cobrar extra)
    'avaliacao_nota',
    'avaliacao_texto',
  ],
  avaliacoes:   ['id', 'agendamento_id', 'cliente_nome', 'nota', 'texto', 'data'],
  indicacoes:   ['id', 'codigo', 'referenciador_whatsapp', 'indicado_whatsapp', 'data', 'convertido'],
  config: [
    'servico',              // chave interna: manutencao | fotografia | motorista
    'nome_exibicao',
    'descricao',
    'tempo_estimado_min',   // tempo padrão do serviço em minutos
    'valor_base',           // valor mínimo (cobre até tempo_estimado_min)
    'valor_hora_extra',     // R$ por hora excedente
    'media_minutos',        // média calculada automaticamente pelos históricos reais
    'total_execucoes',      // quantas execuções reais existem (para a média)
  ],
};

// ─── Roteador principal ───────────────────────────────────────
function doGet(e) {
  const params = e.parameter || {};
  const acao   = params.acao || '';

  try {
    _garantirCabecalhos();
    _garantirConfigInicial();

    switch (acao) {
      case 'agendar':          return _ok(agendarServico(params));
      case 'buscarHorarios':   return _ok(buscarHorarios(params));
      case 'iniciarServico':   return _ok(iniciarServico(params));
      case 'finalizarServico': return _ok(finalizarServico(params));
      case 'cancelarServico':  return _ok(cancelarServico(params));
      case 'buscarAvaliacoes': return _ok(buscarAvaliacoes(params));
      case 'salvarAvaliacao':  return _ok(salvarAvaliacao(params));
      case 'obterConfig':      return _ok(obterConfig());
      case 'buscarAgendamentos': return _ok(buscarAgendamentos(params));
      case 'estatisticas':     return _ok(obterEstatisticas());
      case 'ping':             return _ok(_ping());
      default:                 return _ok(_ping());
    }
  } catch (err) {
    return _erro(err.message);
  }
}

// ─── Agendar novo serviço ─────────────────────────────────────
function agendarServico(p) {
  const campos = ['cliente_nome', 'cliente_whatsapp', 'servico', 'data_agendada', 'hora_agendada'];
  for (const c of campos) {
    if (!p[c]) throw new Error('Campo obrigatório ausente: ' + c);
  }

  const cfg = _obterLinhaConfig(p.servico);
  if (!cfg) throw new Error('Serviço desconhecido: ' + p.servico);

  const id = _novoId();
  const aba = _aba('agendamentos');

  aba.appendRow([
    id,
    new Date().toISOString(),
    p.cliente_nome.trim(),
    _limparTelefone(p.cliente_whatsapp),
    (p.cliente_email || '').trim(),
    p.servico,
    (p.subservico || '').trim(),
    p.data_agendada,
    p.hora_agendada,
    'agendado',
    (p.observacoes || '').trim(),
    '', '', '',                                   // inicio, fim, duracao
    cfg.valor_base,                               // valor_estimado
    '',                                           // valor_final (calculado ao finalizar)
    '', '',                                       // avaliacao
  ]);

  _garantirUsuario(p.cliente_nome, p.cliente_whatsapp, p.cliente_email || '');

  return {
    id,
    servico: cfg.nome_exibicao,
    data: p.data_agendada,
    hora: p.hora_agendada,
    valor_estimado: cfg.valor_base,
    tempo_estimado_min: cfg.media_minutos > 0 ? cfg.media_minutos : cfg.tempo_estimado_min,
    mensagem: `Agendamento confirmado! ${cfg.nome_exibicao} em ${p.data_agendada} às ${p.hora_agendada}.`,
  };
}

// ─── Iniciar execução (Wellington clica "Iniciar") ───────────
function iniciarServico(p) {
  if (!p.id) throw new Error('id obrigatório');
  const aba     = _aba('agendamentos');
  const { linha, dados } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Agendamento não encontrado: ' + p.id);
  if (dados.status === 'em_andamento') throw new Error('Serviço já iniciado.');
  if (dados.status === 'concluido')    throw new Error('Serviço já concluído.');

  const agora = new Date().toISOString();
  _setarCelula(aba, linha, 'inicio_servico', agora);
  _setarCelula(aba, linha, 'status', 'em_andamento');

  const cfg = _obterLinhaConfig(dados.servico);
  const tempoEstimado = cfg.media_minutos > 0 ? cfg.media_minutos : cfg.tempo_estimado_min;

  return {
    iniciado: agora,
    tempo_estimado_min: tempoEstimado,
    valor_base: cfg.valor_base,
    valor_hora_extra: cfg.valor_hora_extra,
    mensagem: `Serviço iniciado. Tempo estimado: ${tempoEstimado} min.`,
  };
}

// ─── Finalizar execução (Wellington clica "Finalizar") ────────
function finalizarServico(p) {
  if (!p.id) throw new Error('id obrigatório');
  const aba = _aba('agendamentos');
  const { linha, dados } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Agendamento não encontrado: ' + p.id);
  if (dados.status !== 'em_andamento') throw new Error('Serviço não está em andamento.');

  const agora    = new Date();
  const inicio   = new Date(dados.inicio_servico);
  const duracao  = Math.ceil((agora - inicio) / 60000); // minutos, arredonda para cima

  const cfg          = _obterLinhaConfig(dados.servico);
  const tempoBase    = cfg.media_minutos > 0 ? cfg.media_minutos : cfg.tempo_estimado_min;
  const valorBase    = Number(cfg.valor_base)       || 0;
  const valorExtra   = Number(cfg.valor_hora_extra)  || 0;
  let   valorFinal   = valorBase;

  if (duracao > tempoBase && valorExtra > 0) {
    const minutosExtra = duracao - tempoBase;
    const horasExtra   = minutosExtra / 60;
    valorFinal = valorBase + (horasExtra * valorExtra);
  }
  valorFinal = Math.round(valorFinal * 100) / 100; // 2 casas

  const fimISO = agora.toISOString();
  _setarCelula(aba, linha, 'fim_servico',      fimISO);
  _setarCelula(aba, linha, 'duracao_minutos',  duracao);
  _setarCelula(aba, linha, 'valor_final',       valorFinal);
  _setarCelula(aba, linha, 'status',            'concluido');

  // Atualiza a média do tipo de serviço
  _atualizarMedia(dados.servico, duracao);

  const cobrandoExtra = valorFinal > valorBase;
  return {
    id: p.id,
    duracao_minutos: duracao,
    valor_base: valorBase,
    valor_final: valorFinal,
    cobrou_extra: cobrandoExtra,
    mensagem: cobrandoExtra
      ? `Serviço concluído em ${duracao} min. Extra de ${duracao - tempoBase} min cobrado. Total: R$ ${valorFinal.toFixed(2)}.`
      : `Serviço concluído em ${duracao} min dentro do prazo. Total: R$ ${valorFinal.toFixed(2)}.`,
  };
}

// ─── Cancelar agendamento ─────────────────────────────────────
function cancelarServico(p) {
  if (!p.id) throw new Error('id obrigatório');
  const aba = _aba('agendamentos');
  const { linha, dados } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Agendamento não encontrado.');
  if (dados.status === 'concluido') throw new Error('Não é possível cancelar um serviço já concluído.');

  _setarCelula(aba, linha, 'status', 'cancelado');
  return { cancelado: true, mensagem: 'Agendamento cancelado.' };
}

// ─── Listar agendamentos (painel admin) ───────────────────────
function buscarAgendamentos(p) {
  const aba   = _aba('agendamentos');
  const todos = _todasAsLinhas(aba);

  let filtrado = todos;
  if (p.status)  filtrado = filtrado.filter(r => r.status === p.status);
  if (p.servico) filtrado = filtrado.filter(r => r.servico === p.servico);
  if (p.data)    filtrado = filtrado.filter(r => r.data_agendada === p.data);

  // Mais recentes primeiro
  filtrado.sort((a, b) => new Date(b.data_criacao) - new Date(a.data_criacao));

  return { agendamentos: filtrado.slice(0, 100) };
}

// ─── Horários disponíveis (simples: lista slots do dia) ───────
function buscarHorarios(p) {
  if (!p.data) throw new Error('data obrigatória');
  const aba     = _aba('agendamentos');
  const todos   = _todasAsLinhas(aba);
  const ocupados = todos
    .filter(r => r.data_agendada === p.data && r.status !== 'cancelado')
    .map(r => r.hora_agendada);

  const slots = [];
  for (let h = 8; h <= 17; h++) {
    for (const m of [0, 30]) {
      const hora = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      slots.push({ hora, disponivel: !ocupados.includes(hora) });
    }
  }
  return { data: p.data, slots };
}

// ─── Avaliações ───────────────────────────────────────────────
function salvarAvaliacao(p) {
  if (!p.agendamento_id || !p.nota) throw new Error('agendamento_id e nota obrigatórios.');
  const nota = Number(p.nota);
  if (nota < 1 || nota > 5) throw new Error('Nota deve ser de 1 a 5.');

  const aba = _aba('avaliacoes');
  const id  = _novoId();
  const aba2 = _aba('agendamentos');
  const { linha, dados } = _encontrarLinha(aba2, 'id', p.agendamento_id);
  if (!linha) throw new Error('Agendamento não encontrado.');

  aba.appendRow([
    id, p.agendamento_id,
    dados.cliente_nome, nota,
    (p.texto || '').trim(),
    new Date().toISOString(),
  ]);

  _setarCelula(aba2, linha, 'avaliacao_nota',  nota);
  _setarCelula(aba2, linha, 'avaliacao_texto', (p.texto || '').trim());

  return { id, mensagem: 'Avaliação registrada. Obrigado!' };
}

function buscarAvaliacoes(p) {
  const aba   = _aba('avaliacoes');
  const todas = _todasAsLinhas(aba);
  todas.sort((a, b) => new Date(b.data) - new Date(a.data));
  const limite = p.limite ? Number(p.limite) : 10;
  return { avaliacoes: todas.slice(0, limite) };
}

// ─── Configurações de serviços ────────────────────────────────
function obterConfig() {
  _garantirConfigInicial();
  const aba  = _aba('config');
  const rows = _todasAsLinhas(aba);
  return { servicos: rows };
}

// ─── Estatísticas (dashboard admin) ──────────────────────────
function obterEstatisticas() {
  const aba   = _aba('agendamentos');
  const todos = _todasAsLinhas(aba);

  const concluidos = todos.filter(r => r.status === 'concluido');
  const receita    = concluidos.reduce((s, r) => s + (Number(r.valor_final) || 0), 0);
  const mediaNota  = _mediaDe(todos.filter(r => r.avaliacao_nota).map(r => Number(r.avaliacao_nota)));

  const porServico = {};
  for (const r of concluidos) {
    if (!porServico[r.servico]) porServico[r.servico] = { count: 0, duracao_total: 0, receita: 0 };
    porServico[r.servico].count++;
    porServico[r.servico].duracao_total += Number(r.duracao_minutos) || 0;
    porServico[r.servico].receita       += Number(r.valor_final)     || 0;
  }

  return {
    total_agendamentos: todos.length,
    concluidos: concluidos.length,
    agendados:  todos.filter(r => r.status === 'agendado').length,
    em_andamento: todos.filter(r => r.status === 'em_andamento').length,
    receita_total: Math.round(receita * 100) / 100,
    nota_media: mediaNota,
    por_servico: porServico,
  };
}

// ─── Atualiza média de tempo do serviço ───────────────────────
function _atualizarMedia(servico, novasDuracao) {
  const aba = _aba('config');
  const { linha, dados } = _encontrarLinha(aba, 'servico', servico);
  if (!linha) return;

  const total = (Number(dados.total_execucoes) || 0) + 1;
  const mediaAtual = Number(dados.media_minutos) || 0;
  const novaMedia  = Math.round(((mediaAtual * (total - 1)) + novasDuracao) / total);

  _setarCelula(aba, linha, 'media_minutos',   novaMedia);
  _setarCelula(aba, linha, 'total_execucoes', total);
}

// ─── Configuração inicial dos serviços ────────────────────────
function _garantirConfigInicial() {
  const aba  = _aba('config');
  const rows = _todasAsLinhas(aba);
  if (rows.length > 0) return;

  // Dados iniciais — ajuste os valores conforme necessário
  const servicos = [
    ['manutencao', 'Manutenção de Computadores', 'Notebook, desktop, formatação, vírus', 120, 150, 50, 0, 0],
    ['fotografia', 'Fotografia',                 'Eventos, retratos, produto',           180, 200, 60, 0, 0],
    ['motorista',  'Motorista Particular',        'Viagens, traslados, eventos',           60,  80, 40, 0, 0],
  ];

  for (const s of servicos) aba.appendRow(s);
}

// ─── Garantir usuário ─────────────────────────────────────────
function _garantirUsuario(nome, whatsapp, email) {
  const aba  = _aba('usuarios');
  const rows = _todasAsLinhas(aba);
  const fone = _limparTelefone(whatsapp);
  const existente = rows.find(r => _limparTelefone(r.whatsapp) === fone);

  if (existente) {
    const { linha, dados } = _encontrarLinha(aba, 'whatsapp', existente.whatsapp);
    if (linha) _setarCelula(aba, linha, 'total_agendamentos', (Number(dados.total_agendamentos) || 0) + 1);
  } else {
    aba.appendRow([_novoId(), nome.trim(), fone, email.trim(), new Date().toISOString(), 1]);
  }
}

// ─── Ping / health-check ─────────────────────────────────────
function _ping() {
  // Testa conexão real com a planilha
  let sheetOk = false;
  let abas    = [];
  try {
    const ss = SpreadsheetApp.openById(SHEET_ID);
    abas     = ss.getSheets().map(s => s.getName());
    sheetOk  = abas.length > 0;
  } catch (_) {}

  return {
    versao:    VERSAO,
    timestamp: new Date().toISOString(),
    sheet_ok:  sheetOk,
    abas:      abas,
    sheet_id:  SHEET_ID.slice(-8), // últimos 8 chars — identifica sem expor tudo
  };
}

// ─── Helpers de Sheets ────────────────────────────────────────
function _aba(nome) {
  const ss  = SpreadsheetApp.openById(SHEET_ID);
  const aba = ss.getSheetByName(nome);
  if (!aba) throw new Error('Aba não encontrada: ' + nome);
  return aba;
}

function _garantirCabecalhos() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  for (const [nome, headers] of Object.entries(HEADERS)) {
    const aba = ss.getSheetByName(nome);
    if (!aba) continue;
    const primeira = aba.getRange(1, 1, 1, headers.length).getValues()[0];
    if (!primeira[0]) {
      aba.getRange(1, 1, 1, headers.length).setValues([headers]);
    }
  }
}

function _todasAsLinhas(aba) {
  const data = aba.getDataRange().getValues();
  if (data.length < 2) return [];
  const headers = data[0];
  return data.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => obj[h] = row[i] ?? '');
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
      headers.forEach((h, j) => obj[h] = data[i][j] ?? '');
      return { linha: i + 1, dados: obj }; // linha 1-indexed
    }
  }
  return { linha: null, dados: null };
}

function _setarCelula(aba, linha, campo, valor) {
  const headers = aba.getRange(1, 1, 1, aba.getLastColumn()).getValues()[0];
  const col     = headers.indexOf(campo) + 1;
  if (col > 0) aba.getRange(linha, col).setValue(valor);
}

function _obterLinhaConfig(servico) {
  const aba = _aba('config');
  const { dados } = _encontrarLinha(aba, 'servico', servico);
  return dados;
}

function _novoId() {
  return Utilities.getUuid();
}

function _limparTelefone(tel) {
  return String(tel || '').replace(/\D/g, '');
}

function _mediaDe(arr) {
  if (!arr.length) return 0;
  return Math.round((arr.reduce((a, b) => a + b, 0) / arr.length) * 10) / 10;
}

function _ok(dados) {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: true, ...dados }))
    .setMimeType(ContentService.MimeType.JSON);
}

function _erro(msg) {
  return ContentService
    .createTextOutput(JSON.stringify({ ok: false, erro: msg }))
    .setMimeType(ContentService.MimeType.JSON);
}
