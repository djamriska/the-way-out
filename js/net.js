// Phones talk straight to the TV's browser (WebRTC). PeerJS's free public
// server only introduces them to each other; no game data is stored anywhere.
// To use your own PeerServer, add ?broker=host:port to the address.
const q = new URLSearchParams(location.search);
export const broker = q.get('broker');
export const peerId = code => 'the-way-out-' + code;
export function peerOptions() {
  if (!broker) return {};
  const [host, port] = broker.split(':');
  return { host, port: +port || 443, path: '/', secure: location.protocol === 'https:' };
}
