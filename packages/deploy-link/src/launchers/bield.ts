import { chmod } from 'node:fs/promises';
import { join } from 'node:path';

const MAX_TCP_PORT = 65535;
const OWNER_EXECUTABLE_MODE = 0o700;
const HEALTH_TIMEOUT_MS = 1000;
const HEALTHY = 204;
const UNAVAILABLE = 503;

const [executableChecksum] = process.argv.slice(1);
const data = process.env.NIBRUN_DATA_DIR;
const port = Number(process.env.NIBRUN_HTTP_PORT);
if (!data || !Number.isInteger(port) || port < 1 || port > MAX_TCP_PORT) {
  throw new Error('Bield requires the nibrun data directory and HTTP port.');
}

const executable = join(data, 'bield');
const hash = new Bun.CryptoHasher('sha256');
for await (const chunk of Bun.file(executable).stream()) {
  hash.update(chunk);
}
if (hash.digest('hex') !== executableChecksum) {
  throw new Error('The imported Bield executable does not match the preset checksum.');
}
await chmod(executable, OWNER_EXECUTABLE_MODE);

const setupAddress = '127.0.0.1:4700';
const healthServer = Bun.serve({
  port,
  hostname: '0.0.0.0',
  routes: { '/health': { GET: health, HEAD: health } },
  fetch: notFound,
});
const child = Bun.spawn(
  [
    executable,
    'serve',
    '--tailscale',
    'embedded',
    '--setup-listen',
    setupAddress,
    '--data-dir',
    data,
  ],
  { env: process.env, stdin: 'ignore', stdout: 'inherit', stderr: 'inherit' },
);
let stopping = false;
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
try {
  process.exitCode = (await child.exited) || (child.signalCode && !stopping ? 1 : 0);
} finally {
  process.off('SIGINT', stop);
  process.off('SIGTERM', stop);
  await healthServer.stop(true);
}

function stop(): void {
  if (!stopping) {
    stopping = true;
    child.kill('SIGTERM');
  }
}

function notFound(): Response {
  return new Response(null, { status: 404 });
}

async function health(): Promise<Response> {
  try {
    const response = await fetch(`http://${setupAddress}`, {
      method: 'HEAD',
      redirect: 'manual',
      signal: AbortSignal.timeout(HEALTH_TIMEOUT_MS),
    });
    return new Response(null, { status: response.ok ? HEALTHY : UNAVAILABLE });
  } catch {
    return new Response(null, { status: UNAVAILABLE });
  }
}
