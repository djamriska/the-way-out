// Phones talk straight to the TV's browser (WebRTC). PeerJS's free public
// server only introduces them to each other; no game data is stored anywhere.
// To use your own PeerServer, add ?broker=host:port to the address.
const q = new URLSearchParams(location.search);
export const broker = q.get('broker');
export const peerId = code => 'the-way-out-' + code;
// If a phone can't link directly, messages go through the relay named in
// game-night/relay.json. Without one, PeerJS's free shared relay is the backup.
// Add ?relay=only to an address to test the relay by itself.
const relay = await (async () => {
  const quick = (url, o) => fetch(url, { ...o, signal: AbortSignal.timeout(3000) }).then(r => { if (!r.ok) throw 0; return r.json(); });
  try { const { url } = await quick('../game-night/relay.json', { cache: 'no-cache' }); if (!url) return null; const list = await quick(url); return Array.isArray(list) && list.length ? list : null; } catch (e) { return null; }
})();
export function peerOptions() {
  const o = {};
  const only = q.get('relay') === 'only';
  if (relay || only) o.config = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }, ...(relay || [])], sdpSemantics: 'unified-plan', ...(only ? { iceTransportPolicy: 'relay' } : {}) };
  if (!broker) return o;
  const [host, port] = broker.split(':');
  return { ...o, host, port: +port || 443, path: '/', secure: location.protocol === 'https:' };
}
