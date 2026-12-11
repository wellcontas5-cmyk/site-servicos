// Configuração central do site — não suba chaves sensíveis aqui
const CONFIG = {
  GAS_URL:   'https://script.google.com/macros/s/AKfycbxDXRkwEVOuaWK0GeV9vQ22t07b9QBDx28k2jxhapyAsxBbMnYsQ5n44XkbVNKrYbY/exec',
  VERSAO_ESPERADA: '1.5.0',   // deve bater com VERSAO no codigo.gs
  WHATSAPP:  '5512988055085',
  EMAIL:     'siteservicos2999@gmail.com',
  URL_SITE:  'https://wellcontas5-cmyk.github.io/site-servicos',
};

// Chama o backend com GET — Apps Script não aceita POST (retorna 302)
async function chamarGAS(params) {
  const url = new URL(CONFIG.GAS_URL);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  const resp = await fetch(url.toString());
  if (!resp.ok) throw new Error('Erro HTTP: ' + resp.status);
  return resp.json();
}
