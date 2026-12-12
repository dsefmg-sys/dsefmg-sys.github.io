/* Ponte (contexto ISOLADO da extensão) — recebe mensagens do script principal
 * (MAIN world) via window.postMessage e faz o trabalho que o contexto da
 * página não pode: fetch para http://localhost:8765 (a CSP do WhatsApp bloqueia
 * fetch direto do MAIN world) e download de arquivos. */
(() => {
  const LOG_URL = 'http://localhost:8765/log';
  window.addEventListener('message', (ev) => {
    const d = ev.data;
    if (!d || typeof d !== 'object' || !d.__xp) return;
    if (d.__xp === 'log') {
      try {
        fetch(LOG_URL, { method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ msg: d.msg, dados: d.dados }) }).catch(() => {});
      } catch (e) { /* servidor desligado */ }
    } else if (d.__xp === 'download') {
      try {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(new Blob([d.conteudo], { type: 'text/plain;charset=utf-8' }));
        a.download = d.nome || 'export.txt';
        document.body.appendChild(a); a.click(); a.remove();
      } catch (e) {}
    }
  });
})();
