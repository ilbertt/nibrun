import { createServer } from 'node:http';

const socketPath = process.argv[2];
if (!socketPath) {
  throw new Error('Missing socket path');
}

const server = createServer();
// biome-ignore lint/complexity/useMaxParams: Node supplies the CONNECT request and its stream.
server.on('connect', (_request, socket) => {
  socket.on('error', () => socket.destroy());
  socket.on('end', () => console.log('closed'));
  socket.resume();
  console.log('observed');
});
server.listen(socketPath, () => console.log('listening'));
