// Injeta os leads dos TXT (LEAD CEMIG / LEAD EDP) no Supabase.
// Reproduz EXATAMENTE a lógica do site (parseTxt + novoLead + sbLinha).
// Uso: node injeta_leads.js
const fs = require('fs');

const SB_URL = 'https://feccogerdeteogcazser.supabase.co';
const SB_KEY = 'sb_publishable_CCGKS9lSO2ywcdA9uaykjw_xqj0XL-u';

const ARQS = [
  'C:/Users/Darlan Souza/AppData/Roaming/le-chat-desktop/code-attachments/e958bbb6-01b7-710d-0369-ca4f5c2fd2dc/16a7ce1c-a379-4634-a594-7738387c642e/9d72c30e-1e66-41ff-9630-3b6852860823-LEAD CEMIG.txt',
  'C:/Users/Darlan Souza/AppData/Roaming/le-chat-desktop/code-attachments/e958bbb6-01b7-710d-0369-ca4f5c2fd2dc/16a7ce1c-a379-4634-a594-7738387c642e/c0f7a9f7-7cf8-48f3-985d-961b7d2e6864-LEAD EDP.txt',
];

function ehPV(nome) { return /\bPV\b|P[ÓO]S[- ]?VENDA/i.test(nome); }
function dddConc(digits, rawName) {
  const ddd = digits.slice(0, 2);
  const up = (rawName || '').toUpperCase();
  if (up.includes('EDP') || ddd === '27' || ddd === '28') return 'EDP';
  if (up.includes('CEMIG') || ddd === '31' || ddd === '32' || ddd === '33') return 'CEMIG';
  return 'OUTRO';
}
function etapa(nome) {
  if (/^PV\b|P[ÓO]S[- ]?VENDA/i.test(nome)) return 'Pós-Venda';
  if (/CLIENTE SE|CLIENTE TOTAL|FECHADO/i.test(nome)) return 'Cliente base';
  if (/\bIND\b|INDICA[ÇC][ÃA]O/i.test(nome)) return 'Indicação';
  return 'Lead';
}
function novoLead(digits, rawName, lista) {
  let nome = (rawName || '').trim();
  if (!nome) nome = 'Contato ' + digits;
  nome = nome.replace(/^(EDP|CEMIG)\s*[-:]?\s*/i, '');
  const conc = dddConc(digits, rawName);
  if (conc !== 'OUTRO') nome = conc + ' ' + nome;
  const fmt = digits.length === 11
    ? `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`
    : `(${digits.slice(0, 2)}) ${digits.slice(2, 6)}-${digits.slice(6)}`;
  return { tel: digits, nome, conc, etapa: etapa(nome), feito: false, nota: '', lista: lista || '' };
}

const leads = new Map();
for (const arq of ARQS) {
  const text = fs.readFileSync(arq, 'utf-8');
  const linhas = text.split(/\r?\n/).map(x => x.trim()).filter(Boolean);
  let lista = '';
  if (linhas.length && !linhas[0].includes(',') && !/^Conversas Vis/i.test(linhas[0])) {
    lista = linhas[0]; linhas.shift();
  }
  if (lista && ehPV(lista)) continue;
  for (const line of linhas) {
    const i = line.indexOf(',');
    if (i === -1) continue;
    const rawId = line.slice(0, i).trim(), rawName = line.slice(i + 1).trim();
    if (!rawName) continue;
    if (/^(17|144|0712|0612|4894|8619)/.test(rawId)) continue;
    if (rawName.includes('+55 ') || rawName.includes('e mais ')) continue;
    if (/Souza Energia|Atendimento Loja/i.test(rawName)) continue;
    if (ehPV(rawName)) continue;
    let d = rawId.replace(/\D/g, '');
    if (d.startsWith('0') && d.length === 11) d = d.slice(1);
    if (/^55\d{10,11}$/.test(d)) d = d.slice(2);
    if (d.length !== 10 && d.length !== 11) continue;
    if (leads.has(d)) { if (lista) leads.get(d).lista = lista; continue; }
    leads.set(d, novoLead(d, rawName, lista));
  }
}
console.log('leads montados:', leads.size);

async function main() {
  const linhas = [...leads.values()].map(l => ({
    tel: l.tel, nome: l.nome, conc: l.conc, etapa: l.etapa,
    feito: l.feito, nota: l.nota, lista: l.lista,
    atualizado: new Date().toISOString(),
  }));
  for (let i = 0; i < linhas.length; i += 300) {
    const lote = linhas.slice(i, i + 300);
    const r = await fetch(`${SB_URL}/rest/v1/leads`, {
      method: 'POST',
      headers: {
        apikey: SB_KEY,
        Authorization: `Bearer ${SB_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates',
      },
      body: JSON.stringify(lote),
    });
    if (!r.ok) {
      console.error(`lote ${i}: ${r.status}`, (await r.text()).slice(0, 300));
      process.exit(1);
    }
    console.log(`lote ${i}-${i + lote.length - 1}: OK`);
  }
  const r2 = await fetch(`${SB_URL}/rest/v1/leads?select=tel`, { headers: { apikey: SB_KEY } });
  const todos = await r2.json();
  console.log('TOTAL na nuvem:', todos.length);
}
main().catch(e => { console.error(e); process.exit(1); });
