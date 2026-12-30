import assert from 'node:assert/strict';
import { test } from 'node:test';
import worker, { vendorOf, vendorSpeech } from './worker.js';

const ask = (key, body) => new Request('https://x/', { method: 'POST', headers: { authorization: `Bearer ${key}` }, body: JSON.stringify(body) });
async function send(vendor, body, key = 'k', voice) {
  let sent; const answer = await vendorSpeech(vendor, voice, ask(key, body), async (url, o) => { sent = { url, headers: o.headers, body: JSON.parse(o.body) }; return new Response('audio'); });
  return { sent, answer };
}

test('an OpenAI request reaches ElevenLabs in its own words', async () => {
  const { sent, answer } = await send('elevenlabs', { model: 'tts-1', voice: 'nova', input: 'Hello.' });
  assert.equal(sent.url, 'https://api.elevenlabs.io/v1/text-to-speech/WQP7cQUF5aAS6Axh5yaa/stream?output_format=mp3_44100_128');
  assert.equal(sent.headers['xi-api-key'], 'k'); assert.deepEqual(sent.body, { text: 'Hello.', model_id: 'eleven_flash_v2_5' });
  assert.equal(answer.headers.get('content-type'), 'audio/mpeg'); assert.equal(await answer.text(), 'audio');
});
test('Inworld follows instructions, the others say they were left out', async () => {
  assert.equal((await send('inworld', { model: 'gpt-4o-mini-tts', input: 'Hi', instructions: 'Whisper' })).sent.body.instructions, 'Whisper');
  assert.equal((await send('fish', { model: 'gpt-4o-mini-tts', input: 'Hi', instructions: 'Whisper' })).answer.headers.get('x-voice-ignored'), 'instructions');
});
test('own model names and voice ids pass through', async () => {
  const { sent } = await send('elevenlabs', { model: 'eleven_v4', input: 'Hi', voice: 'nova' }, 'k', 'OZ0L6eISlOejga3XjDFt');
  assert.match(sent.url, /OZ0L6eISlOejga3XjDFt/); assert.equal(sent.body.model_id, 'eleven_v4');
});
test('WAV from ElevenLabs gets a header', async () => {
  const wav = Buffer.from(await (await send('elevenlabs', { input: 'Hi', response_format: 'wav' })).answer.arrayBuffer());
  assert.equal(wav.subarray(0, 4).toString(), 'RIFF'); assert.equal(wav.readUInt32LE(24), 24000); assert.equal(wav.length, 49);
});
test('a key for another company is refused before anything is sent', async () => {
  for (const key of ['', 'free', 'sk-proj-abc', 'fgv_abc']) { const { sent, answer } = await send('fish', { input: 'Hi' }, key); assert.equal(sent, undefined); assert.equal(answer.status, 401); }
});
test('errors arrive in the shape OpenAI’s libraries read', async () => {
  const answer = await vendorSpeech('elevenlabs', '', ask('k', { input: 'Hi' }), async () => Response.json({ detail: { status: 'voice_not_found', message: 'A voice with the voice_id x was not found.' } }, { status: 404 }));
  assert.equal(answer.status, 404); assert.deepEqual((await answer.json()).error, { message: 'ElevenLabs: A voice with the voice_id x was not found.', type: 'invalid_request_error', param: null, code: 'voice_not_found' });
});
test('addresses', async () => {
  for (const p of ['/fish/v1/audio/speech', '/fish/audio/speech', '/fish/v1/v1/audio/speech']) assert.equal(vendorOf(p).voice, undefined);
  assert.equal(vendorOf('/elevenlabs/abc123/v1/audio/speech').voice, 'abc123'); assert.equal(vendorOf('/v1/audio/speech'), null);
  assert.equal((await worker.fetch(new Request('https://x/openai/v1/audio/speech'))).status, 404);
});
