let loader;

function loadSocketIO(endpoint) {
  if (loader) return loader;
  loader = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = new URL('/socket.io/socket.io.js', endpoint);
    script.onload = () => resolve(window.io);
    script.onerror = () => {
      script.remove();
      loader = null;
      reject(new Error('Klienta Socket.IO se nepodařilo načíst.'));
    };
    document.head.append(script);
  });
  return loader;
}

export async function connectMultiplayer(serverUrl) {
  const endpoint = new URL(serverUrl || location.origin);
  if (location.protocol === 'https:' && endpoint.protocol !== 'https:') {
    throw new Error('Zadej HTTPS adresu herního serveru.');
  }
  // HTTP probe starts a sleeping Render service before loading the Socket.IO script.
  const deadline = Date.now() + 100_000;
  do {
    try {
      const response = await fetch(new URL('/healthz', endpoint), {
        cache: 'no-store', signal: AbortSignal.timeout(6000),
      });
      if (response.ok && (await response.json()).protocol === 1) {
        const io = await loadSocketIO(endpoint);
        return io(endpoint.origin, {
          transports: ['websocket', 'polling'],
          tryAllTransports: true,
          reconnectionAttempts: 12,
          autoConnect: false,
        });
      }
    } catch (error) {
      if (Date.now() >= deadline) throw error;
    }
    await new Promise(resolve => setTimeout(resolve, 2000));
  } while (Date.now() < deadline);
  throw new Error('Herní server neodpověděl. Zkontroluj jeho adresu a zkus to znovu.');
}
