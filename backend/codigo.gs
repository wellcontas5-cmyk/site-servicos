// ============================================================
//  Site Serviços — Backend (Apps Script) v1.4.0
//  Após implantar, execute UMA VEZ manualmente: configurarLembrete()
// ============================================================

const VERSAO      = '1.6.0';
const SHEET_ID    = '1HjC9UZL-PX5uQK4j2Lje8hXcptrJ7lvHWutqocjaXo0';
const ADMIN_TOKEN = 'TROQUE_ESTA_SENHA'; // ← usado só se não houver senha salva na planilha
// Pasta "downloads" no Drive — subpasta "ferramentas/" é lida automaticamente
const DOWNLOADS_FOLDER_ID = '1oZFn2y1xU7kf57XWRzygnZ_VjhDnwpf4';
const _SALT = 'wsite_' + SHEET_ID.slice(-6); // salt fixo — evita rainbow table na planilha

// SHA-256 com salt → hex 64 chars (nunca reversível)
function _hash(str) {
  const bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    _SALT + String(str),
    Utilities.Charset.UTF_8
  );
  return bytes.map(b => ('0' + (b & 0xFF).toString(16)).slice(-2)).join('');
}
const SITE_URL    = 'https://wellcontas5-cmyk.github.io/site-servicos';

const HEADERS = {
  usuarios:     ['id','nome','whatsapp','email','data_cadastro','total_agendamentos'],
  agendamentos: [
    'id','data_criacao','cliente_nome','cliente_whatsapp','cliente_email',
    'servico','subservico','data_agendada','hora_agendada',
    'status',           // agendado|confirmado|em_andamento|concluido|cancelado
    'observacoes','duracao_contratada_horas',
    'inicio_servico','fim_servico','duracao_minutos',
    'valor_estimado','valor_final','avaliacao_nota','avaliacao_texto',
    'lembrete_enviado','encaixe_notificado',
    'forma_pagamento','valor_pago','notas_admin','codigo_desconto',
  ],
  avaliacoes:   ['id','agendamento_id','cliente_nome','nota','texto','data'],
  indicacoes:   ['id','codigo','referenciador_whatsapp','indicado_whatsapp','data','convertido'],
  bloqueios:    ['id','data_inicio','data_fim','motivo','criado_em'],
  lista_espera: ['id','nome','email','whatsapp','servico','data_desejada','criado_em','notificado'],
  descontos:    ['id','agendamento_id','codigo','cliente_nome','cliente_whatsapp','cliente_email','percentual','valido','usado','criado_em'],
  ferramentas:  ['id','nome','descricao','link_drive','categoria','ativo','criado_em'],
  config: [
    'servico','nome_exibicao','descricao',
    'tempo_estimado_min','valor_base','valor_hora_extra',
    'media_minutos','total_execucoes','ativo',
    'dias_semana',    // 'seg-sex' | 'todos'
    'precificacao',   // 'flat' | 'horas'
    'precos_json',    // JSON: [{horas,label,valor}] para fotografia
  ],
};

// ─── Roteador ────────────────────────────────────────────────
function doGet(e) {
  const p    = e.parameter || {};
  const acao = p.acao || '';
  if (acao === 'confirmarPresenca') return _confirmarPresencaHtml(p);
  try {
    _garantirCabecalhos();
    _garantirConfigInicial();
    _migrarConfig();
    switch (acao) {
      // Públicas
      case 'agendar':                 return _ok(agendarServico(p));
      case 'buscarHorarios':          return _ok(buscarHorarios(p));
      case 'buscarDisponibilidadeMes':return _ok(buscarDisponibilidadeMes(p));
      case 'buscarAvaliacoes':        return _ok(buscarAvaliacoes(p));
      case 'salvarAvaliacao':         return _ok(salvarAvaliacao(p));
      case 'obterConfig':             return _ok(obterConfig(p));
      case 'cadastrarEspera':         return _ok(cadastrarEspera(p));
      case 'ping':                    return _ok(_ping());
      case 'listarFerramentas':       return _ok(listarFerramentas(p));
      // Admin
      case 'buscarAgendamentos':      return _ok(_adm(p, buscarAgendamentos));
      case 'iniciarServico':          return _ok(_adm(p, iniciarServico));
      case 'finalizarServico':        return _ok(_adm(p, finalizarServico));
      case 'cancelarServico':         return _ok(_adm(p, cancelarServico));
      case 'cancelarComNotificacao':  return _ok(_adm(p, cancelarComNotificacao));
      case 'registrarPagamento':      return _ok(_adm(p, registrarPagamento));
      case 'toggleServico':           return _ok(_adm(p, toggleServico));
      case 'atualizarPrecos':         return _ok(_adm(p, atualizarPrecos));
      case 'bloquearDatas':           return _ok(_adm(p, bloquearDatas));
      case 'listarBloqueios':         return _ok(_adm(p, listarBloqueios));
      case 'removerBloqueio':         return _ok(_adm(p, removerBloqueio));
      case 'listarEspera':            return _ok(_adm(p, listarEspera));
      case 'estatisticas':            return _ok(_adm(p, obterEstatisticas));
      case 'mudarSenha':              return _ok(mudarSenha(p)); // verificação própria via senha_atual
      case 'adicionarFerramenta':     return _ok(_adm(p, adicionarFerramenta));
      case 'removerFerramenta':       return _ok(_adm(p, removerFerramenta));
      case 'toggleFerramenta':        return _ok(_adm(p, toggleFerramenta));
      default:                        return _ok(_ping());
    }
  } catch (err) { return _erro(err.message); }
}

// Senha pode estar em texto puro (recém criada pelo usuário na planilha)
// ou em hash SHA-256 (após primeiro login ou mudarSenha).
// Na primeira vez que o texto puro bate, converte para hash automaticamente.
function _verificarToken(token) {
  if (!token) return false;
  const tokenStr = String(token);
  const aba = _aba('config');
  const { linha, dados } = _encontrarLinha(aba, 'servico', '_admin_config');
  if (dados && dados.descricao) {
    const stored = String(dados.descricao);
    // Valor já é hash (64 hex chars)
    if (/^[0-9a-f]{64}$/.test(stored)) return _hash(tokenStr) === stored;
    // Valor ainda é texto puro — compara e converte para hash na hora
    if (stored === tokenStr) {
      if (linha) _setarCelula(aba, linha, 'descricao', _hash(tokenStr));
      return true;
    }
    return false;
  }
  // Fallback para a constante no código (sem row na planilha)
  return tokenStr === String(ADMIN_TOKEN);
}

function _adm(p, fn) {
  if (!_verificarToken(p.token)) throw new Error('Acesso negado.');
  return fn(p);
}

// ─── Ferramentas (lê direto do Drive) ────────────────────────
// Basta subir arquivos na pasta "ferramentas/" dentro de "downloads/".
// Subpastas viram categorias: ferramentas/antivirus/ → "antivirus".
function listarFerramentas(p) {
  try {
    const parent = DriveApp.getFolderById(DOWNLOADS_FOLDER_ID);
    const subs   = parent.getFoldersByName('ferramentas');
    if (!subs.hasNext()) return { ferramentas: [] };
    const folder = subs.next();
    const result = [];
    _coletarArquivos(folder, 'Geral', result);
    const cats = folder.getFolders();
    while (cats.hasNext()) {
      const sf = cats.next();
      _coletarArquivos(sf, sf.getName(), result);
    }
    result.sort((a,b) => a.categoria.localeCompare(b.categoria) || a.nome.localeCompare(b.nome));
    return { ferramentas: result };
  } catch(e) {
    return { ferramentas: [], erro: e.message };
  }
}

function _coletarArquivos(folder, categoria, result) {
  const files = folder.getFiles();
  while (files.hasNext()) {
    const f = files.next();
    result.push({
      id:          f.getId(),
      nome:        f.getName(),
      descricao:   f.getDescription() || '',
      link_drive:  f.getUrl(),
      categoria:   categoria,
      tamanho_kb:  Math.round(f.getSize() / 1024),
      criado_em:   f.getDateCreated().toISOString(),
    });
  }
}

// ─── Mudar senha (admin) ─────────────────────────────────────
// Verificação própria via senha_atual — não usa _adm() para evitar
// problema de token desatualizado quando o usuário ainda não reimplantou.
function mudarSenha(p) {
  if (!p.senha_atual) throw new Error('Informe a senha atual.');
  if (!_verificarToken(p.senha_atual)) throw new Error('Senha atual incorreta.');
  if (!p.senha_nova || p.senha_nova.trim().length < 6) throw new Error('Nova senha: mínimo 6 caracteres.');
  const aba = _aba('config');
  const { linha } = _encontrarLinha(aba, 'servico', '_admin_config');
  const novaHash = _hash(p.senha_nova.trim());
  if (linha) {
    _setarCelula(aba, linha, 'descricao', novaHash);
  } else {
    aba.appendRow(['_admin_config','Admin Config', novaHash, 0,0,0,0,0, false,'','','']);
  }
  return { mensagem: 'Senha alterada com sucesso.' };
}

// ─── Disponibilidade mensal (calendário) ─────────────────────
function buscarDisponibilidadeMes(p) {
  if (!p.servico || !p.ano || !p.mes) throw new Error('servico, ano, mes obrigatorios');
  const cfg        = _obterLinhaConfig(p.servico);
  const diasSemana = cfg ? String(cfg.dias_semana || 'todos') : 'todos';
  const anoN  = Number(p.ano);
  const mesN  = Number(p.mes);
  const prefix = `${p.ano}-${String(mesN).padStart(2,'0')}`;
  const diasNoMes  = new Date(anoN, mesN, 0).getDate();
  const bloqueios  = _todasAsLinhas(_aba('bloqueios'));
  const bookings   = _todasAsLinhas(_aba('agendamentos'))
    .filter(r => String(r.data_agendada).startsWith(prefix) && r.status !== 'cancelado');

  const hoje    = _isoData(new Date());
  const resultado = [];
  for (let d = 1; d <= diasNoMes; d++) {
    const data      = `${p.ano}-${String(mesN).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
    const diaSem    = new Date(anoN, mesN - 1, d).getDay(); // 0=Dom, 6=Sab
    let   status;

    if (data < hoje) {
      status = 'passado';
    } else if (diasSemana === 'seg-sex' && (diaSem === 0 || diaSem === 6)) {
      status = 'nao_util';
    } else if (bloqueios.some(b => data >= b.data_inicio && data <= b.data_fim)) {
      status = 'bloqueado';
    } else {
      const count      = bookings.filter(r => r.data_agendada === data).length;
      const totalSlots = 20; // 8:00–17:30, 30 min cada
      status = count >= totalSlots ? 'lotado' : 'disponivel';
    }
    resultado.push({ data, status, dia: d, dia_semana: diaSem });
  }
  return { resultado, servico: p.servico, mes: mesN, ano: anoN };
}

// ─── Horários disponíveis no dia ─────────────────────────────
function buscarHorarios(p) {
  if (!p.data) throw new Error('data obrigatória');
  if (_verificarBloqueio(p.data)) return { data: p.data, bloqueado: true, slots: [] };

  const cfg        = p.servico ? _obterLinhaConfig(p.servico) : null;
  const diasSemana = cfg ? String(cfg.dias_semana || 'todos') : 'todos';
  const diaSem     = new Date(p.data + 'T12:00:00').getDay();
  if (diasSemana === 'seg-sex' && (diaSem === 0 || diaSem === 6)) {
    return { data: p.data, bloqueado: true, motivo: 'nao_util', slots: [] };
  }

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

// ─── Agendar ─────────────────────────────────────────────────
function agendarServico(p) {
  const campos = ['cliente_nome','cliente_whatsapp','servico','data_agendada','hora_agendada'];
  for (const c of campos) if (!p[c]) throw new Error('Campo obrigatório: ' + c);
  if (_verificarBloqueio(p.data_agendada)) throw new Error('Esta data não está disponível.');
  const cfg = _obterLinhaConfig(p.servico);
  if (!cfg) throw new Error('Serviço desconhecido.');
  const ativo = cfg.ativo;
  if (ativo === false || ativo === 'FALSE') throw new Error('Serviço temporariamente indisponível.');

  const diasSemana = String(cfg.dias_semana || 'todos');
  const diaSem     = new Date(p.data_agendada + 'T12:00:00').getDay();
  if (diasSemana === 'seg-sex' && (diaSem === 0 || diaSem === 6)) {
    throw new Error('Este serviço atende apenas de segunda a sexta-feira.');
  }

  let valorEstimado = Number(cfg.valor_base) || 0;
  if (cfg.precificacao === 'horas' && p.duracao_horas) {
    try {
      const precos = JSON.parse(cfg.precos_json || '[]');
      const pk = precos.find(x => String(x.horas) === String(p.duracao_horas));
      if (pk && pk.valor) valorEstimado = Number(pk.valor);
    } catch (_) {}
  }

  const tempoEst = Number(cfg.media_minutos) > 0 ? Number(cfg.media_minutos) : Number(cfg.tempo_estimado_min);
  const horarioFim = _calcularHorarioFim(p.hora_agendada, tempoEst);

  const id = _novoId();
  _aba('agendamentos').appendRow([
    id, new Date().toISOString(),
    p.cliente_nome.trim(), _limparTelefone(p.cliente_whatsapp), (p.cliente_email||'').trim(),
    p.servico, (p.subservico||'').trim(), p.data_agendada, p.hora_agendada, 'agendado',
    (p.observacoes||'').trim(), (p.duracao_horas||''),
    '','','', valorEstimado, '','','', false, false,
    '','','','',
  ]);
  _garantirUsuario(p.cliente_nome, p.cliente_whatsapp, p.cliente_email||'');

  return {
    id, servico: cfg.nome_exibicao,
    data: p.data_agendada, hora: p.hora_agendada,
    horario_fim_estimado: horarioFim, tempo_estimado_min: tempoEst,
    valor_estimado: valorEstimado,
  };
}

// ─── Registrar pagamento (admin) ─────────────────────────────
function registrarPagamento(p) {
  if (!p.id) throw new Error('id obrigatorio');
  const aba = _aba('agendamentos');
  const { linha } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Agendamento não encontrado.');
  if (p.forma_pagamento !== undefined) _setarCelula(aba, linha, 'forma_pagamento', String(p.forma_pagamento).trim());
  if (p.valor_pago      !== undefined) _setarCelula(aba, linha, 'valor_pago',      Number(p.valor_pago)||0);
  if (p.notas_admin     !== undefined) _setarCelula(aba, linha, 'notas_admin',     String(p.notas_admin).trim());
  return { salvo: true };
}

// ─── Lista de espera (encaixe) ───────────────────────────────
function cadastrarEspera(p) {
  if (!p.nome || !p.servico || !p.data_desejada) throw new Error('nome, servico e data_desejada obrigatorios');
  if (!p.email && !p.whatsapp) throw new Error('Informe e-mail ou WhatsApp para ser notificado.');
  const id = _novoId();
  _aba('lista_espera').appendRow([
    id, p.nome.trim(), (p.email||'').trim(), _limparTelefone(p.whatsapp||''),
    p.servico, p.data_desejada, new Date().toISOString(), false,
  ]);
  return { id, mensagem: 'Você será avisado por e-mail se um horário abrir neste dia.' };
}

function listarEspera(p) {
  const rows = _todasAsLinhas(_aba('lista_espera'));
  rows.sort((a,b) => a.data_desejada.localeCompare(b.data_desejada));
  return { espera: rows.filter(r => !(r.notificado === true || r.notificado === 'TRUE')) };
}

// ─── Toggle serviço ativo (admin) ────────────────────────────
function toggleServico(p) {
  if (!p.servico) throw new Error('servico obrigatorio');
  const ativo = p.ativo === 'true' || p.ativo === true;
  const aba   = _aba('config');
  const { linha } = _encontrarLinha(aba, 'servico', p.servico);
  if (!linha) throw new Error('Serviço não encontrado.');
  _setarCelula(aba, linha, 'ativo', ativo);
  return { servico: p.servico, ativo };
}

// ─── Atualizar preços / descrição de um serviço (admin) ──────
function atualizarPrecos(p) {
  if (!p.servico) throw new Error('servico obrigatorio');
  const aba = _aba('config');
  const { linha } = _encontrarLinha(aba, 'servico', p.servico);
  if (!linha) throw new Error('Serviço não encontrado: ' + p.servico);
  const numericos = ['valor_base','valor_hora_extra','tempo_estimado_min'];
  for (const campo of numericos) {
    if (p[campo] !== undefined && p[campo] !== '') _setarCelula(aba, linha, campo, Number(p[campo])||0);
  }
  if (p.descricao !== undefined) _setarCelula(aba, linha, 'descricao', p.descricao.trim());
  if (p.precos_json !== undefined) {
    if (p.precos_json) { try { JSON.parse(p.precos_json); } catch(_) { throw new Error('precos_json invalido.'); } }
    _setarCelula(aba, linha, 'precos_json', p.precos_json);
  }
  return { mensagem: 'Preços atualizados com sucesso.' };
}

// ─── Bloqueio de datas (admin) ───────────────────────────────
function bloquearDatas(p) {
  if (!p.data_inicio || !p.data_fim) throw new Error('data_inicio e data_fim obrigatorios');
  if (p.data_inicio > p.data_fim) throw new Error('data_inicio deve ser ≤ data_fim');
  const id = _novoId();
  _aba('bloqueios').appendRow([id, p.data_inicio, p.data_fim, (p.motivo||'').trim(), new Date().toISOString()]);
  return { id };
}

function listarBloqueios(p) {
  const rows = _todasAsLinhas(_aba('bloqueios'));
  rows.sort((a,b) => a.data_inicio.localeCompare(b.data_inicio));
  return { bloqueios: rows };
}

function removerBloqueio(p) {
  if (!p.id) throw new Error('id obrigatorio');
  const aba = _aba('bloqueios');
  const { linha } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Bloqueio não encontrado.');
  aba.deleteRow(linha);
  return { removido: true };
}

function _verificarBloqueio(data) {
  return _todasAsLinhas(_aba('bloqueios')).some(b => data >= b.data_inicio && data <= b.data_fim);
}

// ─── Iniciar / Finalizar (admin) ─────────────────────────────
function iniciarServico(p) {
  if (!p.id) throw new Error('id obrigatorio');
  const aba = _aba('agendamentos');
  const { linha, dados } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Agendamento não encontrado.');
  if (dados.status === 'em_andamento') throw new Error('Já iniciado.');
  if (dados.status === 'concluido')    throw new Error('Já concluído.');
  _setarCelula(aba, linha, 'inicio_servico', new Date().toISOString());
  _setarCelula(aba, linha, 'status', 'em_andamento');
  const cfg = _obterLinhaConfig(dados.servico);
  const tempoEst = Number(cfg&&cfg.media_minutos>0?cfg.media_minutos:cfg&&cfg.tempo_estimado_min)||60;
  return { tempo_estimado_min: tempoEst };
}

function finalizarServico(p) {
  if (!p.id) throw new Error('id obrigatorio');
  const aba = _aba('agendamentos');
  const { linha, dados } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Não encontrado.');
  if (dados.status !== 'em_andamento') throw new Error('Não está em andamento.');
  const agora   = new Date();
  const duracao = Math.ceil((agora - new Date(dados.inicio_servico)) / 60000);
  const cfg     = _obterLinhaConfig(dados.servico);
  const tempoBase = Number(cfg&&cfg.media_minutos>0?cfg.media_minutos:cfg&&cfg.tempo_estimado_min)||60;
  const valBase   = Number(cfg&&cfg.valor_base)||0;
  const valExtra  = Number(cfg&&cfg.valor_hora_extra)||0;
  let   valFinal  = valBase;
  if (duracao > tempoBase && valExtra > 0) valFinal = valBase + ((duracao - tempoBase) / 60 * valExtra);
  valFinal = Math.round(valFinal * 100) / 100;
  _setarCelula(aba, linha, 'fim_servico',     agora.toISOString());
  _setarCelula(aba, linha, 'duracao_minutos', duracao);
  _setarCelula(aba, linha, 'valor_final',     valFinal);
  _setarCelula(aba, linha, 'status',          'concluido');
  _atualizarMedia(dados.servico, duracao);
  return { duracao_minutos: duracao, valor_final: valFinal, cobrou_extra: valFinal > valBase };
}

function cancelarServico(p) {
  if (!p.id) throw new Error('id obrigatorio');
  const aba = _aba('agendamentos');
  const { linha, dados } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Não encontrado.');
  if (dados.status === 'concluido') throw new Error('Não pode cancelar serviço concluído.');
  _setarCelula(aba, linha, 'status', 'cancelado');
  return { cancelado: true };
}

function cancelarComNotificacao(p) {
  if (!p.id) throw new Error('id obrigatorio');
  const aba = _aba('agendamentos');
  const { linha, dados } = _encontrarLinha(aba, 'id', p.id);
  if (!linha) throw new Error('Não encontrado.');
  if (dados.status === 'concluido') throw new Error('Não pode cancelar serviço concluído.');
  _setarCelula(aba, linha, 'status', 'cancelado');

  let codigoDesconto = '';
  const descPct = Number(p.desconto || 0);
  if (descPct > 0) {
    codigoDesconto = 'DESC-' + _novoId().replace(/-/g,'').slice(0,8).toUpperCase();
    _setarCelula(aba, linha, 'codigo_desconto', codigoDesconto);
    _aba('descontos').appendRow([
      _novoId(), dados.id, codigoDesconto,
      dados.cliente_nome, dados.cliente_whatsapp, dados.cliente_email,
      descPct, true, false, new Date().toISOString(),
    ]);
  }

  const email = String(dados.cliente_email || '').trim();
  if (email && email.includes('@')) {
    const motivo = (p.motivo || 'Imprevisto surgido no dia').trim();
    const cfg    = _obterLinhaConfig(dados.servico);
    const nomeS  = cfg ? cfg.nome_exibicao : dados.servico;
    let corpo = `Olá, ${dados.cliente_nome}!\n\n`;
    corpo += `Precisamos cancelar o agendamento de ${nomeS} do dia ${dados.data_agendada} às ${dados.hora_agendada}.\n\n`;
    corpo += `Motivo: ${motivo}\n\n`;
    if (codigoDesconto && descPct > 0) {
      corpo += `Para compensar o transtorno, gerou um cupom de ${descPct}% de desconto na próxima visita:\n`;
      corpo += `Código: ${codigoDesconto}\n\n`;
      corpo += `Informe este código ao reagendar. Válido por 60 dias.\n\n`;
    }
    corpo += `Para reagendar acesse: ${SITE_URL}/agendar.html?servico=${dados.servico}\n\n`;
    corpo += `Pedimos desculpas pelo inconveniente.\n\nAtenciosamente,\nWellington Andrade`;
    try {
      MailApp.sendEmail({
        to: email,
        subject: `Cancelamento: ${nomeS} em ${dados.data_agendada}`,
        body: corpo,
      });
    } catch(_) {}
  }

  return { cancelado: true, codigo_desconto: codigoDesconto, notificado: !!(email && email.includes('@')) };
}

function buscarAgendamentos(p) {
  let rows = _todasAsLinhas(_aba('agendamentos'));
  if (p.status)      rows = rows.filter(r => r.status === p.status);
  if (p.servico)     rows = rows.filter(r => r.servico === p.servico);
  if (p.data)        rows = rows.filter(r => r.data_agendada === p.data);
  if (p.data_inicio) rows = rows.filter(r => r.data_agendada >= p.data_inicio);
  if (p.data_fim)    rows = rows.filter(r => r.data_agendada <= p.data_fim);
  if (p.mes && p.ano) {
    const prefix = `${p.ano}-${String(Number(p.mes)).padStart(2,'0')}`;
    rows = rows.filter(r => String(r.data_agendada).startsWith(prefix));
  }
  rows.sort((a,b) => (a.data_agendada+a.hora_agendada).localeCompare(b.data_agendada+b.hora_agendada));
  return { agendamentos: rows.slice(0, 500) };
}

// ─── Confirmação de presença (HTML) ──────────────────────────
function _confirmarPresencaHtml(p) {
  let html;
  try {
    _garantirCabecalhos();
    if (!p.id) throw new Error('ID inválido');
    const aba = _aba('agendamentos');
    const { linha, dados } = _encontrarLinha(aba, 'id', p.id);
    if (!linha) throw new Error('Agendamento não encontrado.');
    if (dados.status === 'cancelado') throw new Error('Este agendamento foi cancelado.');
    if (dados.status === 'agendado') _setarCelula(aba, linha, 'status', 'confirmado');
    const cfg = _obterLinhaConfig(dados.servico);
    html = `<!DOCTYPE html><html lang="pt-BR"><head><meta charset="UTF-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <title>Presença Confirmada</title>
      <style>body{font-family:system-ui,sans-serif;background:#F4F6F9;display:flex;
        align-items:center;justify-content:center;min-height:100vh;margin:0;padding:16px;box-sizing:border-box;}
        .c{background:#fff;border-radius:16px;padding:32px 24px;max-width:400px;width:100%;
          text-align:center;box-shadow:0 4px 24px rgba(0,0,0,.1);}
        h1{color:#1A3A5C;margin:0 0 8px;font-size:1.3rem;}
        p{color:#5A6478;line-height:1.6;margin:0 0 8px;}
        .info{background:#EBF2FB;border-radius:10px;padding:12px 16px;margin:16px 0;text-align:left;}
        .info span{display:block;font-size:.85rem;color:#1A3A5C;margin-bottom:4px;}</style></head>
      <body><div class="c"><div style="font-size:3rem;margin-bottom:12px">✅</div>
        <h1>Presença confirmada!</h1>
        <p>Obrigado, ${_esc(dados.cliente_nome)}. Te esperamos!</p>
        <div class="info">
          <span>📋 ${_esc(cfg?cfg.nome_exibicao:dados.servico)}</span>
          <span>📅 ${_esc(dados.data_agendada)} às ${_esc(dados.hora_agendada)}</span>
        </div></div></body></html>`;
  } catch (err) {
    html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Erro</title>
      <style>body{font-family:system-ui;display:flex;align-items:center;justify-content:center;
        min-height:100vh;margin:0;background:#F4F6F9;}
        .c{background:#fff;border-radius:16px;padding:32px 24px;max-width:360px;text-align:center;}</style></head>
      <body><div class="c"><h1 style="color:#C0392B">⚠️ ${_esc(err.message)}</h1></div></body></html>`;
  }
  return HtmlService.createHtmlOutput(html);
}

// ─── Lembrete + notificação de encaixe (trigger horário) ─────
function _enviarLembretes() {
  const agora  = new Date();
  const aba    = _aba('agendamentos');
  const rows   = _todasAsLinhas(aba);
  const gasUrl = ScriptApp.getService().getUrl();

  for (const r of rows) {
    if (r.status !== 'agendado' && r.status !== 'confirmado') continue;
    const dtAg  = new Date(`${r.data_agendada}T${r.hora_agendada}:00`);
    const diffMs = dtAg - agora;

    if (diffMs > 60*60*1000 && diffMs <= 2*60*60*1000
        && r.status === 'agendado'
        && !(r.lembrete_enviado === true || r.lembrete_enviado === 'TRUE')) {
      const email = String(r.cliente_email||'').trim();
      if (email && email.includes('@')) {
        const cfg    = _obterLinhaConfig(r.servico);
        const nomeS  = cfg ? cfg.nome_exibicao : r.servico;
        const tempoE = Number(cfg&&cfg.media_minutos>0?cfg.media_minutos:cfg&&cfg.tempo_estimado_min)||60;
        const horFim = _calcularHorarioFim(r.hora_agendada, tempoE);
        const urlConf = `${gasUrl}?acao=confirmarPresenca&id=${r.id}`;
        try {
          MailApp.sendEmail({
            to: email,
            subject: `Lembrete: ${nomeS} às ${r.hora_agendada} — confirme sua presença`,
            body: `Olá, ${r.cliente_nome}!\n\nLembrete do seu agendamento:\n\n`+
              `📋 Serviço: ${nomeS}\n📅 Data: ${r.data_agendada}\n`+
              `🕐 Horário: ${r.hora_agendada} → término previsto ~${horFim}\n\n`+
              `Confirme sua presença: ${urlConf}\n\nSe não puder comparecer, avise o quanto antes. Obrigado!`,
          });
          const { linha } = _encontrarLinha(aba, 'id', r.id);
          if (linha) _setarCelula(aba, linha, 'lembrete_enviado', true);
        } catch (_) {}
      }
    }

    if (diffMs > 0 && diffMs <= 30*60*1000
        && r.status === 'agendado'
        && !(r.encaixe_notificado === true || r.encaixe_notificado === 'TRUE')) {
      _notificarEspera(r.data_agendada, r.servico, r.hora_agendada);
      const { linha } = _encontrarLinha(aba, 'id', r.id);
      if (linha) _setarCelula(aba, linha, 'encaixe_notificado', true);
    }
  }
}

function _notificarEspera(data, servico, hora) {
  const abaE   = _aba('lista_espera');
  const espera = _todasAsLinhas(abaE)
    .filter(r => r.servico === servico && r.data_desejada === data
      && !(r.notificado === true || r.notificado === 'TRUE'));
  if (!espera.length) return;

  const cfg    = _obterLinhaConfig(servico);
  const nomeS  = cfg ? cfg.nome_exibicao : servico;
  const urlSite = `${SITE_URL}/agendar.html?servico=${servico}`;

  for (const r of espera) {
    const email = String(r.email||'').trim();
    if (!email || !email.includes('@')) continue;
    try {
      MailApp.sendEmail({
        to: email,
        subject: `🔓 Horário pode abrir — ${nomeS} em ${data}`,
        body: `Olá, ${r.nome}!\n\n`+
          `Boa notícia: o horário das ${hora} para ${nomeS} em ${data} pode ficar disponível.\n\n`+
          `Acesse agora para tentar agendar (corra — a vaga é por ordem de chegada):\n${urlSite}\n\n`+
          `Atenção: o horário só é garantido após confirmação do agendamento.`,
      });
      const { linha } = _encontrarLinha(abaE, 'id', r.id);
      if (linha) _setarCelula(abaE, linha, 'notificado', true);
    } catch (_) {}
  }
}

function configurarLembrete() {
  ScriptApp.getProjectTriggers()
    .filter(t => t.getHandlerFunction() === '_enviarLembretes')
    .forEach(t => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('_enviarLembretes').timeBased().everyHours(1).create();
  Logger.log('Trigger criado!');
}

// ─── Configurações (públicas = apenas ativos) ─────────────────
function obterConfig(p) {
  _garantirConfigInicial();
  _migrarConfig();
  const rows    = _todasAsLinhas(_aba('config'));
  const isAdmin = p && _verificarToken(p.token);
  const servicos = rows.filter(r => {
    if (String(r.servico).startsWith('_')) return false; // ocultar linhas internas
    if (isAdmin) return true;
    const a = r.ativo;
    return a === true || a === 'TRUE' || a === '' || a === undefined || a === null;
  });
  return { servicos };
}

// ─── Avaliações ───────────────────────────────────────────────
function salvarAvaliacao(p) {
  if (!p.agendamento_id || !p.nota) throw new Error('agendamento_id e nota obrigatorios.');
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
  todas.sort((a,b) => new Date(b.data) - new Date(a.data));
  return { avaliacoes: todas.slice(0, Number(p&&p.limite)||10) };
}

// ─── Estatísticas (admin) ─────────────────────────────────────
function obterEstatisticas(p) {
  const todos      = _todasAsLinhas(_aba('agendamentos'));
  const concluidos = todos.filter(r => r.status === 'concluido');
  const receita    = concluidos.reduce((s,r) => s + (Number(r.valor_final)||0), 0);
  const notas      = todos.filter(r => r.avaliacao_nota).map(r => Number(r.avaliacao_nota));
  return {
    total_agendamentos: todos.length,
    concluidos:   concluidos.length, agendados: todos.filter(r=>r.status==='agendado').length,
    confirmados:  todos.filter(r=>r.status==='confirmado').length,
    em_andamento: todos.filter(r=>r.status==='em_andamento').length,
    cancelados:   todos.filter(r=>r.status==='cancelado').length,
    receita_total: Math.round(receita*100)/100,
    nota_media: notas.length ? Math.round(_mediaDe(notas)*10)/10 : null,
  };
}

// ─── Ping ─────────────────────────────────────────────────────
function _ping() {
  let sheetOk = false, abas = [];
  try { const ss = SpreadsheetApp.openById(SHEET_ID); abas = ss.getSheets().map(s=>s.getName()); sheetOk = true; } catch(_) {}
  return { versao: VERSAO, timestamp: new Date().toISOString(), sheet_ok: sheetOk, abas, sheet_id: SHEET_ID.slice(-8) };
}

// ─── Config inicial + migração ────────────────────────────────
const _PACOTES_FOTO = JSON.stringify([
  { horas: 4,  label: '4 horas', valor: 400 },
  { horas: 6,  label: '6 horas', valor: 550 },
  { horas: 8,  label: '8 horas', valor: 700 },
]);

function _garantirConfigInicial() {
  const aba  = _aba('config');
  const rows = _todasAsLinhas(aba).filter(r => !String(r.servico).startsWith('_'));
  if (rows.length > 0) return;
  const servicos = [
    ['manutencao','Manutenção de Computadores','Notebook, desktop, formatação, vírus',120,150,50,0,0,true,'seg-sex','flat',''],
    ['fotografia', 'Fotografia',               'Eventos, retratos, produto',          240,400,  0,0,0,true,'todos', 'horas',_PACOTES_FOTO],
    ['motorista',  'Motorista Particular',      'Viagens, traslados, eventos',          60, 80, 40,0,0,true,'todos', 'flat', ''],
  ];
  for (const s of servicos) aba.appendRow(s);
}

function _migrarConfig() {
  const aba  = _aba('config');
  const rows = _todasAsLinhas(aba).filter(r => !String(r.servico).startsWith('_'));
  if (!rows.length) return;
  const defaults = {
    manutencao: { dias_semana:'seg-sex', precificacao:'flat',  precos_json:'' },
    fotografia:  { dias_semana:'todos',   precificacao:'horas', precos_json:_PACOTES_FOTO },
    motorista:   { dias_semana:'todos',   precificacao:'flat',  precos_json:'' },
  };
  for (const r of rows) {
    if (r.dias_semana) continue;
    const def  = defaults[r.servico] || {};
    const { linha } = _encontrarLinha(aba, 'servico', r.servico);
    if (!linha) continue;
    for (const [campo, valor] of Object.entries(def)) _setarCelula(aba, linha, campo, valor);
  }
}

// ─── Helpers ─────────────────────────────────────────────────
function _garantirUsuario(nome, whatsapp, email) {
  const aba  = _aba('usuarios');
  const fone = _limparTelefone(whatsapp);
  const rows = _todasAsLinhas(aba);
  const exist = rows.find(r => _limparTelefone(r.whatsapp) === fone);
  if (exist) {
    const { linha, dados } = _encontrarLinha(aba, 'whatsapp', exist.whatsapp);
    if (linha) _setarCelula(aba, linha, 'total_agendamentos', (Number(dados.total_agendamentos)||0)+1);
  } else {
    aba.appendRow([_novoId(), nome.trim(), fone, email.trim(), new Date().toISOString(), 1]);
  }
}

function _atualizarMedia(servico, duracao) {
  const aba = _aba('config');
  const { linha, dados } = _encontrarLinha(aba, 'servico', servico);
  if (!linha) return;
  const total = (Number(dados.total_execucoes)||0) + 1;
  const media = Math.round(((Number(dados.media_minutos)||0)*(total-1) + duracao) / total);
  _setarCelula(aba, linha, 'media_minutos',   media);
  _setarCelula(aba, linha, 'total_execucoes', total);
}

function _aba(nome) {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  return ss.getSheetByName(nome) || ss.insertSheet(nome);
}

function _garantirCabecalhos() {
  const ss = SpreadsheetApp.openById(SHEET_ID);
  for (const [nome, headers] of Object.entries(HEADERS)) {
    let aba = ss.getSheetByName(nome);
    if (!aba) aba = ss.insertSheet(nome);
    const ultCol = aba.getLastColumn();
    const atual  = ultCol > 0 ? aba.getRange(1,1,1,ultCol).getValues()[0] : [];
    if (!atual[0]) {
      aba.getRange(1,1,1,headers.length).setValues([headers]);
    } else {
      const faltando = headers.filter(h => !atual.includes(h));
      if (faltando.length > 0) aba.getRange(1,atual.length+1,1,faltando.length).setValues([faltando]);
    }
  }
}

function _todasAsLinhas(aba) {
  const data = aba.getDataRange().getValues();
  if (data.length < 2) return [];
  const h = data[0];
  return data.slice(1).map(row => { const o={}; h.forEach((k,i)=>o[k]=row[i]??''); return o; });
}

function _encontrarLinha(aba, campo, valor) {
  const data = aba.getDataRange().getValues();
  const h    = data[0];
  const ci   = h.indexOf(campo);
  if (ci === -1) return { linha:null, dados:null };
  for (let i=1; i<data.length; i++) {
    if (String(data[i][ci]) === String(valor)) {
      const o={}; h.forEach((k,j)=>o[k]=data[i][j]??'');
      return { linha:i+1, dados:o };
    }
  }
  return { linha:null, dados:null };
}

function _setarCelula(aba, linha, campo, valor) {
  const h   = aba.getRange(1,1,1,aba.getLastColumn()).getValues()[0];
  const col = h.indexOf(campo)+1;
  if (col>0) aba.getRange(linha,col).setValue(valor);
}

function _obterLinhaConfig(servico) {
  const { dados } = _encontrarLinha(_aba('config'), 'servico', servico);
  return dados;
}

function _calcularHorarioFim(hora, minutos) {
  const [h,m] = hora.split(':').map(Number);
  const t = h*60+m+Number(minutos);
  return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;
}

function _isoData(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

function _esc(s) {
  return String(s||'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function _novoId()          { return Utilities.getUuid(); }
function _limparTelefone(t) { return String(t||'').replace(/\D/g,''); }
function _mediaDe(arr)      { return arr.length ? arr.reduce((a,b)=>a+b,0)/arr.length : 0; }

function _ok(d)   { return ContentService.createTextOutput(JSON.stringify({ok:true,...d})).setMimeType(ContentService.MimeType.JSON); }
function _erro(m) { return ContentService.createTextOutput(JSON.stringify({ok:false,erro:m})).setMimeType(ContentService.MimeType.JSON); }
