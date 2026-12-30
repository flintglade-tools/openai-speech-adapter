// OpenAI's POST /v1/audio/speech, answered by ElevenLabs, Inworld or Fish Audio with the caller's own key.
// The key goes to the company named in the address and nowhere else. It is never written down.
// MIT licence, Flintglade. https://github.com/flintglade-tools/openai-speech-adapter

// OpenAI's voice names, each given one of the company's own standard voices of the same kind.
const ELEVEN = { alloy: 'dvbL7qkNGZY1IqPGZAjM', ash: 'l7kNoIfnJKPg7779LI2t', ballad: '6WwXjDDEMyNmFG95zycZ', cedar: 'gOupLcAkjEnguROwi4oS', coral: 'g7LVvkPWALzPxOQbF6OE', echo: 'AaOhDHYJ1XLZk74lXhdE', fable: 'fnYMz3F5gMEDGMWcH1ex',
  marin: 'BFd5oBc2DDna33pSi4Gf', nova: 'WQP7cQUF5aAS6Axh5yaa', onyx: '8dEUmyPMdDdK91vboYih', sage: 'OZ0L6eISlOejga3XjDFt', shimmer: 'QtY3JBOUKEB5xzrRfOKc', verse: '7QN34D2r3hCNwbOYIeK0' };
const FISH = { alloy: 'e3cd384158934cc9a01029cd7d278634', ash: '536d3a5e000945adb7038665781a4aca', ballad: 'bf322df2096a46f18c579d0baa36f41d', cedar: '79d0bd3e4e5444b18f7b6d89b5927bf1', coral: 'f3a2b90078d54a65af4b95f63bc7798e', echo: 'fa4c9eb3dccc4806b382b40d61c6b10a', fable: '2680da81de8348a68e1f4dbaa79272f1',
  marin: '933563129e564b19a115bedd57b7406a', nova: '9a9cf47702da476aa4629e2506d4a857', onyx: 'bf322df2096a46f18c579d0baa36f41d', sage: '933563129e564b19a115bedd57b7406a', shimmer: 'b347db033a6549378b48d00acb0d06cd', verse: '0db6e93af420470b9d9b9a886dbaa954' };
const INWORLD = { alloy: 'Ashley', ash: 'Alex', ballad: 'Dennis', cedar: 'Dennis', coral: 'Ashley', echo: 'Alex', fable: 'Dennis', marin: 'Ashley', nova: 'Ashley', onyx: 'Dennis', sage: 'Ashley', shimmer: 'Ashley', verse: 'Alex' };
const TYPES = { mp3: 'audio/mpeg', opus: 'audio/ogg', aac: 'audio/aac', flac: 'audio/flac', wav: 'audio/wav', pcm: 'audio/pcm' };
const between = (n, low, high) => Math.min(high, Math.max(low, n));
const openaiModel = /^(tts-1|gpt-|whisper)/;

const VENDORS = {
  elevenlabs: { name: 'ElevenLabs', bareWav: true, formats: ['mp3', 'opus', 'wav', 'pcm'], speeds: [0.7, 1.2], voices: ELEVEN, isVoice: /^[A-Za-z0-9]{20}$/,
    call: ({ model, input, voice, format, speed }, key) => [`https://api.elevenlabs.io/v1/text-to-speech/${voice}/stream?output_format=${{ mp3: 'mp3_44100_128', opus: 'opus_48000_96', wav: 'pcm_24000', pcm: 'pcm_24000' }[format]}`, { 'xi-api-key': key },
      { text: input, model_id: openaiModel.test(model) ? (model === 'tts-1-hd' ? 'eleven_multilingual_v2' : 'eleven_flash_v2_5') : model, ...(speed === 1 ? {} : { voice_settings: { speed } }) }] },
  inworld: { name: 'Inworld', formats: ['mp3', 'opus', 'flac', 'wav', 'pcm'], speeds: [0.5, 1.5], voices: INWORLD, isVoice: /^[\w-]{2,80}$/, instructions: true,
    call: ({ model, input, voice, format, speed, instructions }, key) => ['https://api.inworld.ai/v1/audio/speech', { authorization: `Bearer ${key}` },
      { model: openaiModel.test(model) ? (model === 'tts-1' ? 'inworld-tts-2-flash' : 'inworld-tts-2') : model, input, voice, response_format: format, speed, ...(instructions ? { instructions } : {}) }] },
  fish: { name: 'Fish Audio', formats: ['mp3', 'opus', 'wav', 'pcm'], speeds: [0.5, 2], voices: FISH, isVoice: /^[0-9a-f]{32}$/,
    call: ({ model, input, voice, format, speed }, key) => ['https://api.fish.audio/v1/tts', { authorization: `Bearer ${key}`, model: openaiModel.test(model) ? 's3-pro' : model.replace(/^fish-audio\//, '') },
      { text: input, reference_id: voice, format, ...(format === 'pcm' || format === 'wav' ? { sample_rate: 24000 } : {}), ...(speed === 1 ? {} : { prosody: { speed } }) }] },
};

const wrong = (status, message, param = null, code = null, headers = {}) => Response.json({ error: { message, type: status === 401 ? 'authentication_error' : status === 429 ? 'rate_limit_error' : status < 500 ? 'invalid_request_error' : 'server_error', param, code } }, { status, headers });

/** Every company words its errors differently. OpenAI's libraries show the caller `error.message`. */
function said(body) {
  let b; try { b = JSON.parse(body); } catch { return { message: body.slice(0, 300) }; }
  const d = b.detail ?? b.error ?? b;
  if (Array.isArray(d)) return { message: d.map((x) => x.msg ?? JSON.stringify(x)).join('; ').slice(0, 300) };
  return typeof d === 'string' ? { message: d } : { message: String(d.message ?? b.message ?? JSON.stringify(d)).slice(0, 400), code: d.code ?? d.status ?? b.error_code };
}

/** ElevenLabs streams samples without a WAV header. The length isn't known yet, so it is written as "until the end", as other streaming services do. */
function withHeader(body) {
  const h = new DataView(new ArrayBuffer(44)), word = (at, s) => [...s].forEach((c, i) => h.setUint8(at + i, c.charCodeAt(0)));
  word(0, 'RIFF'); h.setUint32(4, 0xffffffff, true); word(8, 'WAVEfmt '); h.setUint32(16, 16, true); h.setUint16(20, 1, true); h.setUint16(22, 1, true);
  h.setUint32(24, 24000, true); h.setUint32(28, 48000, true); h.setUint16(32, 2, true); h.setUint16(34, 16, true); word(36, 'data'); h.setUint32(40, 0xffffffff, true);
  return body.pipeThrough(new TransformStream({ start(c) { c.enqueue(new Uint8Array(h.buffer)); } }));
}

/** `forced` is a voice put into the address, for apps that only let you change the address. */
export async function vendorSpeech(vendor, forced, request, send = fetch) {
  const v = VENDORS[vendor], key = (request.headers.get('authorization') ?? '').replace(/^bearer\s*/i, '').trim();
  if (!key || key === 'free') return wrong(401, `Put your own ${v.name} API key where the OpenAI key was. It is passed to ${v.name} and not kept.`, null, 'missing_api_key');
  if (/^(sk-|fgv_)/.test(key)) return wrong(401, `That key belongs to ${key.startsWith('sk-') ? 'OpenAI' : 'Flintglade Voice'}, so it was not sent to ${v.name}. Put your ${v.name} API key there.`, null, 'invalid_api_key');
  const body = await request.json().catch(() => null);
  if (!body || typeof body.input !== 'string' || !body.input.trim()) return wrong(400, "Missing required parameter: 'input'.", 'input', 'missing_required_parameter');
  const format = body.response_format ?? 'mp3', asked = Number(body.speed ?? 1), speed = between(asked, ...v.speeds), name = String(forced || body.voice || 'alloy'), voice = v.voices[name.toLowerCase()] ?? name;
  if (!v.formats.includes(format)) return wrong(400, `${v.name} can't send '${format}'. Use one of: ${v.formats.join(', ')}.`, 'response_format', 'invalid_value');
  if (!v.isVoice.test(voice)) return wrong(400, `'${name.slice(0, 40)}' is neither an OpenAI voice name nor a ${v.name} voice id.`, 'voice', 'invalid_value');
  if (body.stream_format === 'sse') return wrong(400, "Only stream_format 'audio' works here.", 'stream_format', 'invalid_value');
  if (!(asked > 0)) return wrong(400, "'speed' has to be between 0.25 and 4.0.", 'speed', 'invalid_value');
  const [address, headers, sent] = v.call({ model: String(body.model ?? 'tts-1'), input: body.input, voice, format, speed, instructions: v.instructions && typeof body.instructions === 'string' ? body.instructions : '' }, key);
  const got = await send(address, { method: 'POST', headers: { ...headers, 'content-type': 'application/json' }, body: JSON.stringify(sent) }).catch(() => null);
  if (!got) return wrong(502, `${v.name} did not answer.`, null, 'vendor_unreachable');
  if (!got.ok) { const { message, code } = said(await got.text()); return wrong(got.status, `${v.name}: ${message}`, null, code ? String(code) : null, got.headers.has('retry-after') ? { 'retry-after': got.headers.get('retry-after') } : {}); }
  const changed = [speed !== asked && `speed ${speed}`, body.instructions && !v.instructions && 'instructions'].filter(Boolean).join(', ');
  return new Response(v.bareWav && format === 'wav' ? withHeader(got.body) : got.body, { headers: { 'content-type': TYPES[format], 'x-voice-engine': vendor, ...(changed ? { 'x-voice-ignored': changed } : {}) } });
}

/** /elevenlabs/v1/audio/speech, or /elevenlabs/VOICE_ID/v1/audio/speech. Apps differ on who adds the /v1, so it may be missing or doubled. */
export function vendorOf(path) {
  const [, vendor, voice, what] = path.match(/^\/(elevenlabs|inworld|fish)(?:\/(?!v1(?:\/|$)|audio\/|models)([\w-]{2,80}))?(?:\/v1)*\/(audio\/speech|models)\/?$/) ?? [];
  return vendor ? { vendor, voice, models: what === 'models' } : null;
}
export const models = (vendor) => Response.json({ object: 'list', data: ['tts-1', 'tts-1-hd', 'gpt-4o-mini-tts'].map((id) => ({ id, object: 'model', created: 1699046015, owned_by: vendor })) });

const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*, authorization', 'access-control-allow-methods': 'GET, POST, OPTIONS', 'access-control-expose-headers': 'x-voice-engine, x-voice-ignored' };
export default {
  async fetch(request) {
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const to = vendorOf(new URL(request.url).pathname);
    const answer = !to ? wrong(404, 'The address starts with /elevenlabs/v1, /inworld/v1 or /fish/v1.') : to.models ? models(to.vendor) : request.method === 'POST' ? await vendorSpeech(to.vendor, to.voice, request) : wrong(405, 'Send a POST request.');
    for (const [k, v] of Object.entries(CORS)) answer.headers.set(k, v);
    return answer;
  },
};
