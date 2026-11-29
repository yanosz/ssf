/**
 * The upload page the phone opens (Id 29): German, phone-first, everything inline, no framework.
 * Works over plain HTTP: only file inputs and fetch, nothing that needs a secure context.
 * Each chosen picture is sent at once as the raw body of a POST to the page's own URL.
 * Built for taking one picture after the other: the camera button fills the screen, what was
 * sent is a small strip of pictures, not a list to look at.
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
  html, body { height: 100%; }
  body {
    margin: 0; padding: 12px 12px calc(12px + env(safe-area-inset-bottom));
    display: flex; flex-direction: column; gap: 10px;
    font: 17px/1.4 -apple-system, BlinkMacSystemFont, "Helvetica Neue", sans-serif;
    color: #1f2328; background: #fff;
  }
  #status { margin: 0; min-height: 24px; color: var(--muted); }
  #status.failed { color: var(--danger); }
  .button {
    position: relative; display: flex; flex-direction: column; align-items: center;
    justify-content: center; gap: 8px; border-radius: 18px; text-align: center;
    font-weight: 600; user-select: none; -webkit-user-select: none;
    -webkit-tap-highlight-color: transparent;
  }
  .button:active { opacity: 0.7; }
  /* The camera button is nearly the whole screen: after "Foto benutzen" the next picture is one
     tap anywhere, without looking for a button. */
  .camera { flex: 1; min-height: 0; background: var(--accent); color: #fff; font-size: 28px; }
  .camera small { font-size: 15px; font-weight: 400; opacity: 0.85; padding: 0 24px; }
  .library { padding: 12px; background: #e6e9ed; color: #1f2328; font-size: 16px; }
  /* visually hidden, still clickable through its label (display:none is unreliable on iOS) */
  .button input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; }
  /* what was sent: a strip of small pictures instead of a list, newest first */
  #strip { display: flex; gap: 6px; overflow-x: auto; min-height: 0; }
  #strip:empty { display: none; }
  .shot { position: relative; flex: 0 0 56px; height: 56px; padding: 0; border: 0;
    border-radius: 8px; overflow: hidden; background: #eff1f3; }
  .shot img { width: 100%; height: 100%; object-fit: cover; display: block; }
  .shot span { position: absolute; right: 2px; bottom: 2px; min-width: 20px; height: 20px;
    border-radius: 10px; font-size: 13px; line-height: 20px; text-align: center; color: #fff; }
  .shot.loading img { opacity: 0.45; }
  .shot.loading span { background: var(--muted); }
  .shot.done span { background: var(--ok); }
  .shot.failed span { background: var(--danger); }
</style>
</head>
<body>
<p id="status">Fotos landen direkt in SSF auf dem Mac.</p>
<label class="button camera"><span id="cameraText">Foto aufnehmen</span>
  <small>Nach „Foto benutzen“ einfach wieder irgendwo hier tippen.</small>
  <input id="camera" type="file" accept="image/*" capture="environment">
</label>
<div id="strip"></div>
<label class="button library">Aus Mediathek wählen
  <input id="library" type="file" accept="image/*" multiple>
</label>
<script>
  const MAX_BYTES = ${maxBytes};
  const strip = document.getElementById('strip');
  const status = document.getElementById('status');
  const camera = document.getElementById('camera');
  const items = [];
  let queue = Promise.resolve();

  function updateStatus() {
    const done = items.filter((item) => item.state === 'done').length;
    const loading = items.filter((item) => item.state === 'loading').length;
    const failed = items.filter((item) => item.state === 'failed');
    status.className = failed.length ? 'failed' : '';
    status.textContent = failed.length
      ? failed.length + ' nicht angekommen: ' + failed[0].problem + ' Rotes Bild antippen = erneut senden.'
      : done + ' von ' + items.length + ' angekommen' + (loading ? ', ' + loading + ' lädt hoch …' : ' ✓');
  }

  function show(item, state, problem) {
    item.state = state;
    item.problem = problem || '';
    item.button.className = 'shot ' + state;
    item.mark.textContent = state === 'done' ? '✓' : state === 'failed' ? '!' : '…';
    item.button.disabled = state !== 'failed';
    updateStatus();
  }

  async function send(item) {
    show(item, 'loading');
    if (item.file.size > MAX_BYTES) {
      show(item, 'failed', 'zu groß (höchstens ' + MAX_BYTES / 1048576 + ' MB).');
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
      if (response.ok) show(item, 'done');
      else show(item, 'failed', await response.text());
    } catch (error) {
      show(item, 'failed', 'Mac nicht erreichbar. Läuft SSF? Gleiches WLAN?');
    } finally {
      clearTimeout(timer);
    }
  }

  function add(file) {
    const button = document.createElement('button');
    button.type = 'button';
    const img = document.createElement('img');
    img.alt = '';
    img.src = URL.createObjectURL(file);
    const mark = document.createElement('span');
    const item = { file, button, mark, state: 'loading', problem: '' };
    // only a failed picture reacts to a tap: send it again
    button.onclick = () => { queue = queue.then(() => send(item)); };
    button.append(img, mark);
    strip.prepend(button);
    strip.scrollLeft = 0;
    items.push(item);
    show(item, 'loading');
    // one after the other: a batch from the library does not choke the Wi-Fi
    queue = queue.then(() => send(item));
  }

  for (const input of [camera, document.getElementById('library')]) {
    input.addEventListener('change', () => {
      const fromCamera = input === camera && input.files.length > 0;
      for (const file of input.files) add(file);
      // ready for the next picture at once (and the same file can be chosen again)
      input.value = '';
      if (fromCamera) {
        document.getElementById('cameraText').textContent = 'Nächstes Foto';
        // Straight back into the camera where the browser lets a page do that without a new
        // tap; where it does not (it ignores this), the big button is one tap away.
        try { camera.click(); } catch (error) { /* not allowed: the button is there */ }
      }
    });
  }
</script>
</body>
</html>
`
}
