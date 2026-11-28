/**
 * The upload page the phone opens (Id 29): German, phone-first, everything inline, no framework.
 * Works over plain HTTP: only file inputs and fetch, nothing that needs a secure context.
 * Each chosen picture is sent at once as the raw body of a POST to the page's own URL.
 */
export function uploadPage(maxBytes: number): string {
  return `<!doctype html>
<html lang="de">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta name="apple-mobile-web-app-title" content="SSF">
<title>SSF Fotos</title>
<style>
  :root { color-scheme: light; --accent: #2f6feb; --ok: #1a7f37; --danger: #cf222e; --muted: #59636e; }
  * { box-sizing: border-box; }
  body {
    margin: 0; padding: 16px 16px calc(16px + env(safe-area-inset-bottom));
    font: 17px/1.4 -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif;
    color: #1f2328; background: #fff;
  }
  h1 { font-size: 20px; margin: 0 0 12px; }
  .buttons { display: grid; gap: 12px; }
  .button {
    position: relative; display: block; padding: 22px 16px; border-radius: 14px;
    text-align: center; font-size: 20px; font-weight: 600; user-select: none;
    -webkit-user-select: none; -webkit-tap-highlight-color: transparent;
  }
  .button:active { opacity: 0.7; }
  .camera { background: var(--accent); color: #fff; }
  .library { background: #e6e9ed; color: #1f2328; }
  /* visually hidden, still clickable through its label (display:none is unreliable on iOS) */
  .button input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; }
  #count { margin: 16px 0 8px; color: var(--muted); }
  ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 8px; }
  li { display: flex; align-items: center; gap: 12px; }
  li img { width: 64px; height: 64px; object-fit: cover; border-radius: 8px; background: #eff1f3; }
  .state { flex: 1; }
  .loading { color: var(--muted); }
  .done { color: var(--ok); }
  .failed { color: var(--danger); }
  li button {
    font: inherit; font-size: 15px; padding: 8px 12px; border: 0; border-radius: 8px;
    background: #e6e9ed; color: #1f2328;
  }
</style>
</head>
<body>
<h1>Fotos an SSF schicken</h1>
<div class="buttons">
  <label class="button camera">Foto aufnehmen
    <input id="camera" type="file" accept="image/*" capture="environment">
  </label>
  <label class="button library">Aus Mediathek wählen
    <input id="library" type="file" accept="image/*" multiple>
  </label>
</div>
<p id="count">Noch keine Fotos geschickt.</p>
<ul id="list"></ul>
<script>
  const MAX_BYTES = ${maxBytes};
  const list = document.getElementById('list');
  const count = document.getElementById('count');
  const items = [];
  let queue = Promise.resolve();

  function updateCount() {
    const done = items.filter((item) => item.state === 'done').length;
    const loading = items.filter((item) => item.state === 'loading').length;
    const failed = items.length - done - loading;
    count.textContent = done + ' von ' + items.length + ' angekommen' +
      (loading ? ', ' + loading + ' lädt hoch' : '') +
      (failed ? ', ' + failed + ' fehlgeschlagen' : '') + '.';
  }

  function show(item, state, text) {
    item.state = state;
    item.text.className = 'state ' + state;
    item.text.textContent = text;
    item.retry.hidden = state !== 'failed';
    updateCount();
  }

  async function send(item) {
    show(item, 'loading', 'lädt hoch …');
    if (item.file.size > MAX_BYTES) {
      show(item, 'failed', 'fehlgeschlagen: zu groß (höchstens ' + MAX_BYTES / 1048576 + ' MB)');
      item.retry.hidden = true;
      return;
    }
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 120000);
    try {
      const response = await fetch(location.pathname, {
        method: 'POST',
        headers: { 'Content-Type': item.file.type || 'application/octet-stream' },
        body: item.file,
        signal: abort.signal
      });
      if (response.ok) show(item, 'done', 'angekommen ✓');
      else show(item, 'failed', 'fehlgeschlagen: ' + (await response.text()));
    } catch (error) {
      show(item, 'failed', 'fehlgeschlagen: Mac nicht erreichbar. Läuft SSF? Gleiches WLAN?');
    } finally {
      clearTimeout(timer);
    }
  }

  function add(file) {
    const li = document.createElement('li');
    const img = document.createElement('img');
    img.alt = '';
    img.src = URL.createObjectURL(file);
    const text = document.createElement('span');
    const retry = document.createElement('button');
    retry.type = 'button';
    retry.textContent = 'Erneut senden';
    const item = { file, text, retry, state: 'loading' };
    retry.onclick = () => { queue = queue.then(() => send(item)); };
    li.append(img, text, retry);
    list.prepend(li);
    items.push(item);
    show(item, 'loading', 'wartet …');
    // one after the other: a batch from the library does not choke the Wi-Fi
    queue = queue.then(() => send(item));
  }

  for (const input of [document.getElementById('camera'), document.getElementById('library')]) {
    input.addEventListener('change', () => {
      for (const file of input.files) add(file);
      // ready for the next picture at once (and the same file can be chosen again)
      input.value = '';
    });
  }
</script>
</body>
</html>
`
}
