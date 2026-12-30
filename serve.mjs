// Runs the same code on your own machine: node serve.mjs, then http://localhost:8788/elevenlabs/v1
import { createServer } from 'node:http';
import { Readable } from 'node:stream';
import worker from './worker.js';

const port = Number(process.env.PORT ?? 8788), host = process.env.HOST ?? '127.0.0.1';
createServer(async (from, to) => {
  const body = from.method === 'POST' ? Readable.toWeb(from) : undefined;
  const answer = await worker.fetch(new Request(`http://${host}:${port}${from.url}`, { method: from.method, headers: from.headers, body, duplex: 'half' }));
  to.writeHead(answer.status, Object.fromEntries(answer.headers));
  if (answer.body) Readable.fromWeb(answer.body).on('error', () => to.destroy()).pipe(to); else to.end();
}).listen(port, host, () => console.log(`http://localhost:${port}/elevenlabs/v1  /inworld/v1  /fish/v1`));
