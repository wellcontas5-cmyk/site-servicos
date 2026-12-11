#!/usr/bin/env bash
# Verifica se o backend GAS está no ar e com a versão correta
# Uso: bash scripts/ping_backend.sh

GAS_URL="https://script.google.com/macros/s/AKfycbxDXRkwEVOuaWK0GeV9vQ22t07b9QBDx28k2jxhapyAsxBbMnYsQ5n44XkbVNKrYbY/exec"
VERSAO_ESPERADA="1.4.0"

echo "🔍 Pingando backend..."
RESPOSTA=$(curl -sL "${GAS_URL}?acao=ping")

if [ $? -ne 0 ]; then
  echo "❌ Falha na conexão com o GAS."
  exit 1
fi

echo "📦 Resposta bruta:"
echo "$RESPOSTA" | python3 -m json.tool 2>/dev/null || echo "$RESPOSTA"
echo ""

# Extrai versão sem dependência de jq
VERSAO_ATUAL=$(echo "$RESPOSTA" | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('versao','?'))" 2>/dev/null)
SHEET_OK=$(echo "$RESPOSTA"     | python3 -c "import sys,json; d=json.load(sys.stdin); print(d.get('sheet_ok','?'))" 2>/dev/null)

echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
if [ "$VERSAO_ATUAL" = "$VERSAO_ESPERADA" ]; then
  echo "✅ Versão correta: $VERSAO_ATUAL"
else
  echo "⚠️  Versão no ar: $VERSAO_ATUAL  |  Esperada: $VERSAO_ESPERADA"
  echo "   → Reimplante no Apps Script (Implantar → Gerenciar implantações → Editar → Nova versão)"
fi

if [ "$SHEET_OK" = "True" ]; then
  echo "✅ Planilha conectada"
else
  echo "❌ Planilha com problema — verifique o SHEET_ID no codigo.gs"
fi
echo "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
