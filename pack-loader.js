'use strict';
// Reassemble the unchanged Godot pack from files that fit the repository limits.
window.InvokadorPackLoader = {
  async start(engine, options = {}) {
    const manifestResponse = await fetch('pack.manifest.json?v=20261203-balance', { cache: 'no-store' });
    if (!manifestResponse.ok) throw new Error('No se pudo cargar el juego. RecargÃ¡ para reintentar.');
    const manifest = await manifestResponse.json();
    const pack = new Uint8Array(manifest.totalSize);
    const wasmSize = 39514754;
    let downloaded = 0, wasmReady = false, next = 0;
    const progress = () => {
      const loaded = downloaded + (wasmReady ? wasmSize : 0);
      const total = manifest.totalSize + wasmSize;
      if (options.onProgress) options.onProgress(loaded, total);
      const label = document.getElementById('download-label');
      if (label) label.textContent = 'Cargando Invokadorâ€¦ ' + Math.floor(loaded / total * 100) + '%';
    };
    const hex = buffer => Array.from(new Uint8Array(buffer), b => b.toString(16).padStart(2, '0')).join('');
    async function download(chunk) {
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          const response = await fetch(chunk.path + "?v=" + chunk.sha256.slice(0,16));
          if (!response.ok) throw new Error('HTTP ' + response.status);
          const data = new Uint8Array(await response.arrayBuffer());
          if (data.byteLength !== chunk.size) throw new Error('Incomplete download');
          if (hex(await crypto.subtle.digest('SHA-256', data)) !== chunk.sha256) throw new Error('Integrity check failed');
          pack.set(data, chunk.offset);
          downloaded += data.byteLength;
          progress();
          return;
        } catch (error) {
          if (attempt === 2) { console.error('Invokador download failed', error); throw new Error('No se pudo cargar el juego. RecargÃ¡ para reintentar.'); }
          await new Promise(resolve => setTimeout(resolve, 400 * (attempt + 1)));
        }
      }
    }
    async function worker() {
      while (next < manifest.chunks.length) {
        const chunk = manifest.chunks[next++];
        await download(chunk);
      }
    }
    progress();
    await Promise.all([
      engine.init('index').then(() => { wasmReady = true; progress(); }),
      ...Array.from({ length: 3 }, () => worker()),
    ]);
    await engine.preloadFile(pack.buffer, 'index.pck');
    return engine.start({ ...options, args: ['--main-pack', 'index.pck'] });
  },
};
