// The Pages package stores the optional Godot runtime as small gzip parts.
// Stream decompression so WebAssembly can compile while the parts download.
(() => {
  const originalFetch = window.fetch.bind(window);
  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : input, location.href);
    if (url.origin !== location.origin || url.pathname !== '/farm-game/index.wasm') {
      return originalFetch(input, init);
    }
    const parts = __PARTS__;
    const signal = init?.signal ?? (input instanceof Request ? input.signal : undefined);
    const compressed = new ReadableStream({
      async start(controller) {
        try {
          for (let i = 0; i < parts; i++) {
            const part = new URL('index.wasm.part-' + String(i).padStart(2, '0'), url);
            const response = await originalFetch(part, { credentials: 'same-origin', signal });
            if (!response.ok || !response.body) throw new Error('3D runtime part failed: ' + i);
            const reader = response.body.getReader();
            try {
              for (;;) {
                const { done, value } = await reader.read();
                if (done) break;
                controller.enqueue(value);
              }
            } finally { reader.releaseLock(); }
          }
          controller.close();
        } catch (error) { controller.error(error); }
      },
    });
    return new Response(compressed.pipeThrough(new DecompressionStream('gzip')), {
      headers: { 'Content-Type': 'application/wasm', 'Content-Length': '__SIZE__' },
    });
  };
})();
