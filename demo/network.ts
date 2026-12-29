// The demo server may not reach the internet: any outside request fails.
export function guardNetwork() {
  const real = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), "http://localhost");
    if (url.protocol.startsWith("http") && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
      return Promise.reject(new Error(`The demo doesn't call ${url.hostname}.`));
    }
    return real(input, init);
  };
}
