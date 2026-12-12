/* Exportador de Listas — Souza Energia (v3 — MAIN + IndexedDB + DOM)
 *
 * 3 estratégias de exportação, da mais completa para a mais simples:
 *   A) Módulos webpack (coleções Chat/Label completas) — só se estiver no
 *      mundo MAIN e o WA expuser o array webpackChunk*;
 *   B) IndexedDB do WhatsApp ("wawc") — lê as stores label/chat direto do
 *      banco, funciona em qualquer mundo (IndexedDB é compartilhado);
 *   C) DOM visível (fallback parcial).
 * Loga cada passo via ponte para http://localhost:8765/log.
 */
(() => {
  const _post = (d) => { try { window.postMessage(d, '*'); } catch (e) {} };
  const LOG = (msg, dados) => _post({ __xp: 'log', msg, dados });

  // ---- SONDA DE MUNDO: no mundo MAIN não existe chrome.runtime ----
  const emMain = (typeof chrome === 'undefined') || !chrome.runtime || !chrome.runtime.id;
  LOG('script injetado (v3)', { url: location.href, mundo: emMain ? 'MAIN' : 'ISOLATED (webpack nunca vai funcionar)' });

  // ============ A. INTERCEPTAÇÃO DOS MÓDULOS WEBPACK ============
  const MODS = {};
  const CHAVES = new Set();
  let _wrapFeito = false;

  function wrap(arr, chave) {
    if (!arr || _wrapFeito) return;
    _wrapFeito = true;
    CHAVES.add(chave);
    LOG('webpackChunk detectado — drenando e cercando push', { chave, n0: arr.length });
    try { arr.splice(0, arr.length).forEach(d => { if (d && d[1]) Object.assign(MODS, d[1]); }); }
    catch (e) { LOG('dreno inicial falhou', { err: String(e) }); }
    const origPush = arr.push.bind(arr);
    arr.push = (data) => {
      try { if (data && data[1]) Object.assign(MODS, data[1]); } catch (e) {}
      return origPush(data);
    };
  }

  const KEYS = ['webpackChunkwhatsapp_web_client', 'webpackChunkwhatsapp', 'webpackChunk'];
  for (const KEY of KEYS) {
    if (window[KEY]) { wrap(window[KEY], KEY); break; }
  }
  if (!_wrapFeito) {
    for (const KEY of KEYS) {
      let _v;
      try {
        Object.defineProperty(window, KEY, {
          configurable: true,
          get() { return _v; },
          set(v) { _v = v; wrap(v, KEY); },
        });
      } catch (e) { LOG('defineProperty falhou', { key: KEY, err: String(e) }); }
    }
  }
  // rede de segurança: qualquer outro array webpackChunk*
  setInterval(() => {
    Object.keys(window).filter(k => k.startsWith('webpackChunk') && !CHAVES.has(k))
      .forEach(k => { CHAVES.add(k); wrap(window[k], k); LOG('chunk EXTRA cercado', { k }); });
    if (!Object.keys(MODS).length && emMain) {
      const suspeitos = Object.keys(window).filter(k => /webpack|chunk/i.test(k)).slice(0, 10);
      if (suspeitos.length) LOG('globals suspeitos na janela', { suspeitos });
    }
  }, 2000);

  function buildRequire() {
    const cache = {};
    function req(id) {
      if (cache[id]) return cache[id].exports;
      const factory = MODS[id];
      if (!factory) throw new Error('modulo inexistente: ' + id);
      const module = { id, exports: {} };
      cache[id] = module;
      try { factory.call(module.exports, module, module.exports, req); }
      catch (e) { delete cache[id]; throw e; }
      return module.exports;
    }
    req.m = MODS; req.c = cache;
    req.o = (o, p) => Object.prototype.hasOwnProperty.call(o, p);
    req.d = (exports, defs) => { for (const k in defs) if (!req.o(exports, k)) Object.defineProperty(exports, k, { enumerable: true, get: defs[k] }); };
    req.r = (exports) => { if (typeof Symbol !== 'undefined') Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' }); };
    req.n = (m) => { const g = m && m.__esModule ? () => m['default'] : () => m; req.d(g, { a: g }); return g; };
    req.nmd = (m) => m;
    req.g = window;
    return req;
  }

  function varrerColecoes() {
    if (!Object.keys(MODS).length) { log('nenhum módulo capturado ainda'); return null; }
    const req = buildRequire();
    log('varredura iniciada', { modulos: Object.keys(MODS).length });
    const col = {};
    let varridos = 0, erros = 0;
    for (const id of Object.keys(MODS)) {
      try {
        const m = req(id); varridos++;
        const examinar = (obj, via) => {
          if (!obj || typeof obj !== 'object') return;
          for (const k of Object.keys(obj)) {
            const v = obj[k];
            if (v && Array.isArray(v.models)) {
              if (!col[k]) col[k] = { modId: id, via: via === 'top' ? k : via + '.' + k, obj: v, tam: v.models.length };
            }
          }
        };
        examinar(m, 'top');
        if (m && m.default) examinar(m.default, 'default');
      } catch (e) { erros++; }
    }
    log('varredura concluída', { varridos, erros,
      colecoes: Object.entries(col).filter(([k]) => /chat|label|contact/i.test(k))
        .map(([k, v]) => `${k}(${v.tam})`).slice(0, 30) });
    return col;
  }

  // ============ B. INDEXEDDB (wawc) ============
  function idbAbrir() {
    return new Promise((res, rej) => {
      const r = indexedDB.open('wawc');
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.onblocked = () => rej(new Error('blocked'));
    });
  }
  function idbLer(db, store) {
    return new Promise((res, rej) => {
      try {
        const tx = db.transaction(store, 'readonly');
        const rq = tx.objectStore(store).getAll();
        rq.onsuccess = () => res(rq.result || []);
        rq.onerror = () => rej(rq.error);
      } catch (e) { rej(e); }
    });
  }
  function idbChaves(db, store) {
    return new Promise((res, rej) => {
      try {
        const tx = db.transaction(store, 'readonly');
        const rq = tx.objectStore(store).getAllKeys();
        rq.onsuccess = () => res(rq.result || []);
        rq.onerror = () => rej(rq.error);
      } catch (e) { rej(e); }
    });
  }

  let _db = null, _stores = [];
  async function idbDiagnosticar() {
    try {
      // model-storage é onde o WA guarda os modelos (chat/contact/label)
      const r = await new Promise((res, rej) => {
        const q = indexedDB.open('model-storage');
        q.onsuccess = () => res(q.result);
        q.onerror = () => rej(q.error);
      });
      _db = r;
      _stores = Array.from(r.objectStoreNames);
      const contagens = {};
      for (const s of _stores) {
        try {
          contagens[s] = await new Promise((res, rej) => {
            const tx = r.transaction(s, 'readonly');
            const rq = tx.objectStore(s).count();
            rq.onsuccess = () => res(rq.result);
            rq.onerror = () => rej(rq.error);
          });
        } catch (e) { contagens[s] = 'err'; }
      }
      log('model-storage aberto', { stores: contagens });
      return _stores;
    } catch (e) {
      log('model-storage FALHOU', { err: String(e) });
      try {
        _db = await idbAbrir(); // wawc, como antes
        _stores = Array.from(_db.objectStoreNames);
        log('IndexedDB wawc aberto (fallback)', { stores: _stores });
      } catch (e2) { log('wawc também falhou', { err: String(e2) }); }
      return _stores;
    }
  }

  const _num = (s) => (String(s || '').match(/\d{10,13}/) || [''])[0];
  const _jidLimpo = (j) => String(j || '').replace(/@.*/, '');

  async function exportarViaIDB() {
    status('lendo IndexedDB…');
    try {
      if (!_db || !_stores.includes('label')) await idbDiagnosticar();
      if (!_db) return;

      // labels
      const labelsRaw = await idbLer(_db, 'label');
      const labels = labelsRaw.map(l => ({ id: String(l.id), nome: l.name || '' })).filter(l => l.nome);
      log('labels', { total: labels.length });

      // A LIGAÇÃO: store label-association
      if (!_stores.includes('label-association')) {
        status('sem label-association'); log('FALHA: stores', { stores: _stores }); return;
      }
      const assoc = await idbLer(_db, 'label-association');
      log('label-association', { total: assoc.length,
        amostra: assoc.slice(0, 3).map(a => JSON.stringify(a).slice(0, 300)) });

      // nomes dos chats
      let chatsRaw = [];
      if (_stores.includes('chat')) chatsRaw = await idbLer(_db, 'chat');
      const nomeDe = new Map();
      for (const c of chatsRaw) {
        const jid = typeof c.id === 'string' ? c.id : (c.id?._serialized ?? c.jid ?? '');
        if (jid) nomeDe.set(jid, c.name || '');
      }

      // contatos (para resolver número a partir de @lid)
      let contatosRaw = [];
      if (_stores.includes('contact')) {
        contatosRaw = await idbLer(_db, 'contact');
        log('contatos lidos', { total: contatosRaw.length,
          amostra: contatosRaw.slice(0, 3).map(c => JSON.stringify(c).slice(0, 250)) });
      }
      const _num = (s) => { const m = String(s || '').match(/\d{10,15}/); return m ? m[0] : ''; };
      const numeroDe = new Map();
      const pushDe = new Map();
      // nome completo possível: pushname, name, verifiedName do contato
      for (const c of contatosRaw) {
        const jid = typeof c.id === 'string' ? c.id : (c.id?._serialized ?? c.jid ?? c.key ?? '');
        if (!jid) continue;
        const chave = jid.replace(/@.*/, '');
        let num = _num(jid.endsWith('@c.us') ? jid : (c.phoneNumber ?? c.number ?? ''));
        if (!num) num = _num(c.phoneNumber ?? c.number ?? '');
        if (num) numeroDe.set(chave, num);
        const nome = c.pushname || c.name || c.verifiedName || '';
        if (nome) pushDe.set(chave, nome);
      }

      // monta etiqueta → jids a partir das associações
      const agrupado = {};
      let usados = 0;
      for (const a of assoc) {
        const etId = String(a.labelId ?? a.labelID ?? a.label ?? '');
        let jid = a.associationId ?? a.chatId ?? a.chatJid ?? a.chat ?? a.parentKey ?? '';
        if (typeof jid === 'object') jid = jid._serialized ?? jid.id ?? jid.jid ?? '';
        if (!etId || !jid) continue;
        usados++;
        (agrupado[etId] = agrupado[etId] || []).push(jid);
      }
      log('associações usadas', { usados, etiquetas_com_chats: Object.keys(agrupado).length });

      let exportadas = 0;
      const filtro = (painel.querySelector('#xp_filtro')?.value || '')
        .split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
      for (const [etId, jids] of Object.entries(agrupado)) {
        const et = labels.find(l => l.id === etId);
        const nomeLista = (et && et.nome) || ('lista_' + etId);
        if (filtro.length && !filtro.some(f => nomeLista.toLowerCase().includes(f))) continue;
        const linhas = [];
        let semNome = 0;
        for (const jid of jids) {
          const chave = jid.replace(/@.*/, '');
          const num = numeroDe.get(chave);
          const nome = nomeDe.get(jid) || pushDe.get(chave) || '';
          if (!nome) semNome++;
          if (num) linhas.push(`${num},${nome}`);
        }
        if (!linhas.length) continue;
        baixar(nomeLista + '.txt', nomeLista + '\n' + [...new Set(linhas)].join('\n'));
        exportadas++;
        log('exportada (IDB)', { lista: nomeLista, contatos: linhas.length, sem_nome: semNome });
      }
      if (!exportadas && filtro.length) status(`nenhuma lista casou com o filtro "${filtro.join(',')}"`);
      else status(exportadas ? `✅ ${exportadas} lista(s) exportada(s) via IndexedDB` : 'IDB: sem número resolvível — veja log');
    } catch (e) {
      log('ERRO em exportarViaIDB', { err: String(e && e.stack || e).slice(0, 800) });
      status('erro IDB — veja log');
    }
  }

  // ============ PAINEL ============
  const painel = document.createElement('div');
  painel.style.cssText = `position:fixed;bottom:14px;right:14px;z-index:99999;
    background:#0b1120;color:#e2e8f0;border:1px solid #334155;border-radius:12px;
    padding:12px;font:12px/1.5 -apple-system,Segoe UI,Roboto,sans-serif;
    width:300px;max-height:45vh;overflow:auto;box-shadow:0 8px 30px rgba(0,0,0,.5)`;
  painel.innerHTML = `
    <b style="color:#22c55e">📋 Exportador Souza Energia</b>
    <div id="xp_status" style="color:#94a3b8;margin:4px 0 8px">aguardando…</div>
    <button id="xp_exp" style="margin:2px 0;width:100%;padding:7px;border-radius:8px;border:0;background:#22c55e;color:#052e16;cursor:pointer">⬇️ Exportar etiquetas (webpack)</button>
    <button id="xp_idb" style="margin:2px 0;width:100%;padding:7px;border-radius:8px;border:0;background:#9333ea;color:#fff;cursor:pointer">🗄️ Exportar via IndexedDB</button>
    <input id="xp_filtro" style="margin:2px 0;width:100%;padding:6px;border-radius:8px;border:1px solid #334155;background:#0f172a;color:#e2e8f0;font:12px sans-serif" value="LEAD CEMIG,LEAD EDP" title="Listas a exportar, separadas por vírgula (vazio = todas)"></input>
    <button id="xp_diag" style="margin:2px 0;width:100%;padding:7px;border-radius:8px;border:0;background:#2563eb;color:#fff;cursor:pointer">🔍 Diagnosticar módulos</button>
    <button id="xp_dom" style="margin:2px 0;width:100%;padding:7px;border-radius:8px;border:0;background:#334155;color:#fff;cursor:pointer">👁 Exportar lista visível (fallback)</button>
    <div id="xp_log" style="margin-top:8px;color:#94a3b8;white-space:pre-wrap;font-size:10px;max-height:18vh;overflow:auto"></div>`;
  document.documentElement.appendChild(painel);
  const _logEl = painel.querySelector('#xp_log');
  const _stEl = painel.querySelector('#xp_status');
  const status = (t) => { if (_stEl) _stEl.textContent = t; };
  function log(msg, dados) {
    const linha = `[${new Date().toLocaleTimeString('pt-BR')}] ${msg}` +
      (dados !== undefined ? ' ' + JSON.stringify(dados).slice(0, 800) : '');
    console.log('[Exportador]', msg, dados || '');
    if (_logEl) _logEl.textContent = linha + '\n' + _logEl.textContent;
    LOG(msg, dados);
  }
  function baixar(nome, conteudo) { _post({ __xp: 'download', nome, conteudo }); }

  // ============ EXPORTAÇÃO VIA WEBPACK ============
  function exportarEtiquetas() {
    try {
      status('varrendo módulos…');
      const col = _colecoes || varrerColecoes() || {};
      _colecoes = col;
      const chatC = col.Chat || col.ChatCollection;
      const labelC = col.Label || col.LabelCollection;
      if (!chatC) { status('coleção Chat não achada — tente IndexedDB'); log('FALHA: sem Chat', Object.keys(col).filter(k => /chat|label/i.test(k))); return; }
      const chats = chatC.obj.models;
      log('chats', { total: chats.length });

      let etiquetas = [];
      if (labelC) {
        etiquetas = labelC.obj.models.map(l => ({ id: l.id, nome: l.name, link: l }));
        log('etiquetas (coleção Label)', { total: etiquetas.length });
      }

      const vinculos = {};
      let via = '';
      for (const c of chats) {
        const cid = c.id && c.id._serialized;
        if (!cid) continue;
        let ls = null;
        if (Array.isArray(c.labels) && c.labels.length) { ls = c.labels; via = 'chat.labels'; }
        else if (c.labelIds) { ls = c.labelIds; via = 'chat.labelIds'; }
        if (ls && ls.length) vinculos[cid] = ls.map(l => (typeof l === 'object' ? (l.id ?? l.toString()) : l));
      }
      log('vínculo chat→etiqueta', { via, chats_com_etiqueta: Object.keys(vinculos).length });

      const porEtiqueta = {};
      if (labelC && !Object.keys(vinculos).length) {
        for (const l of labelC.obj.models) {
          let ms = null;
          try { ms = typeof l.getChats === 'function' ? l.getChats() : null; } catch (e) {}
          if (!ms && l.linkedChats) try { ms = l.linkedChats.getModels?.() || l.linkedChats.models; } catch (e) {}
          if (ms && ms.length) {
            via = 'label.getChats/linkedChats';
            porEtiqueta[l.id] = ms.map(c => c.id && c.id._serialized).filter(Boolean);
          }
        }
      }

      const porId = new Map(chats.map(c => [c.id && c.id._serialized, c]));
      const nomeContato = (c) => c.contact?.pushname || c.contact?.name || c.contact?.verifiedName || c.name || '';
      let exportadas = 0;
      const fontes = Object.keys(vinculos).length ? agrupar(vinculos)
        : (Object.keys(porEtiqueta).length ? porEtiqueta : null);
      if (!fontes) {
        status('vínculo não achado — tente IndexedDB');
        log('FALHA: nenhum vínculo; atributos de um chat', Object.keys(chats[0] || {}));
        if (labelC) log('FALHA: atributos de uma etiqueta', Object.keys(labelC.obj.models[0] || {}));
        return;
      }
      for (const [etId, chatIds] of Object.entries(fontes)) {
        const et = etiquetas.find(e => String(e.id) === String(etId));
        const linhas = chatIds.map(id => porId.get(id))
          .filter(c => c)
          .map(c => `${(c.id._serialized || '').replace(/@.*/, '')},${nomeContato(c)}`)
          .filter(l => /^\d{10,13},/.test(l));
        if (!linhas.length) continue;
        const nomeLista = (et && et.nome) || ('lista_' + etId);
        baixar(nomeLista + '.txt', nomeLista + '\n' + linhas.join('\n'));
        exportadas++;
        log('exportada', { lista: nomeLista, contatos: linhas.length });
      }
      status(`✅ ${exportadas} lista(s) exportada(s)`);
    } catch (e) {
      log('ERRO em exportarEtiquetas', { err: String(e && e.stack || e).slice(0, 800) });
      status('erro — veja log');
    }
    function agrupar(vinc) {
      const g = {};
      for (const [cid, ls] of Object.entries(vinc)) for (const lid of ls) (g[lid] = g[lid] || []).push(cid);
      return g;
    }
  }

  // ============ EXPORTAÇÃO DOM (fallback) ============
  function exportarListaVisivel() {
    const linhas = [];
    document.querySelectorAll('#pane-side div[role="listitem"], #pane-side [role="row"]').forEach(r => {
      const t = r.querySelector('span[title]');
      if (t && t.title) linhas.push(t.title);
    });
    log('lista visível (fallback DOM)', { itens: linhas.length, amostra: linhas.slice(0, 5) });
    if (linhas.length) baixar('lista_visivel.txt', 'LISTA VISIVEL (fallback)\n' + linhas.map(n => '?,' + n).join('\n'));
    status(`fallback: ${linhas.length} nomes visíveis`);
  }

  painel.querySelector('#xp_exp').onclick = exportarEtiquetas;
  painel.querySelector('#xp_idb').onclick = exportarViaIDB;
  painel.querySelector('#xp_diag').onclick = async () => { status('diagnosticando…'); varrerColecoes(); await idbDiagnosticar(); status('diagnóstico no log'); };
  painel.querySelector('#xp_dom').onclick = exportarListaVisivel;

  // diagnóstico automático: 8s após o load tenta webpack e lista o IDB
  let tent = 0;
  const timer = setInterval(() => {
    tent++;
    if (Object.keys(MODS).length > 50) {
      clearInterval(timer);
      _colecoes = varrerColecoes();
      status(_colecoes && (_colecoes.Chat || _colecoes.Label)
        ? '✅ webpack OK — pode exportar' : 'módulos capturados, coleções não achadas — tente IndexedDB');
    } else if (tent === 6) {
      idbDiagnosticar(); // lista stores no log
    } else if (tent > 40) {
      clearInterval(timer);
      status('⚠️ webpack vazio — use Exportar via IndexedDB');
      log('FALHA: nenhum módulo em 40 tentativas', { mundo: emMain ? 'MAIN' : 'ISOLATED' });
    }
  }, 1500);

  let _colecoes = null;
})();
