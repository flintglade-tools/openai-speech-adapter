# OpenAI speech adapter

Keeps an app that calls OpenAI's `/v1/audio/speech` talking after OpenAI switches off `tts-1`, `tts-1-hd` and `gpt-4o-mini-tts` on January 6, 2027. The app sends the same request. ElevenLabs, Inworld or Fish Audio answers it with your own key.

```python
from openai import OpenAI

speech = OpenAI(base_url="http://localhost:8788/elevenlabs/v1", api_key="your ElevenLabs key")
speech.audio.speech.create(model="tts-1", voice="nova", input="Hello.").write_to_file("hello.mp3")
```

If your app shows one of these messages, this is for you:

```
The model `tts-1` has been deprecated, learn more here: https://platform.openai.com/docs/deprecations
The model `gpt-4o-mini-tts` does not exist or you do not have access to it.
```

## Run it

You need Node 22 or later.

```
git clone https://github.com/flintglade-tools/openai-speech-adapter
cd openai-speech-adapter
npm start
```

Then point the app's OpenAI address at one of these, with your key for that company:

| Company | Address | Formats | Speed |
|---|---|---|---|
| ElevenLabs | `http://localhost:8788/elevenlabs/v1` | mp3, opus, wav, pcm | 0.7 to 1.2 |
| Inworld | `http://localhost:8788/inworld/v1` | mp3, opus, flac, wav, pcm | 0.5 to 1.5 |
| Fish Audio | `http://localhost:8788/fish/v1` | mp3, opus, wav, pcm | 0.5 to 2 |

Set `PORT` and `HOST` to listen elsewhere. The server has no password of its own, and callers without a valid key get the company's own refusal.

To put it on Cloudflare's free plan, run `npx wrangler deploy`. We also run it at `https://voice.flintglade-tools.workers.dev/elevenlabs/v1`, `/inworld/v1` and `/fish/v1`, where your key is [passed on and not kept](https://voice.flintglade-tools.workers.dev/keys).

## Voices and models

OpenAI's 13 voice names choose one of the company's standard voices, and OpenAI's model names choose one of its models. The lists are at the top of [`worker.js`](worker.js). Your own voice ID or model name goes through unchanged.

If the app only lets you change the address, put the voice in it: `http://localhost:8788/elevenlabs/OZ0L6eISlOejga3XjDFt/v1`.

- **ElevenLabs** keeps its standard voices out of the API on the free plan. With a free key, use the ID of a voice you made.
- **Inworld** takes up to 4,000 characters in one request. OpenAI took 4,096.
- `instructions` works with Inworld. The other two leave it out, and the reply says so in the `x-voice-ignored` header. A speed outside the company's range is moved to the nearest one it has, and the header says that too.

## No key at all

[Flintglade Voice](https://voice.flintglade-tools.workers.dev), our service, answers the same request with open voices. 10,000 characters a day are free with the key `free`. [Kokoro-FastAPI](https://github.com/remsky/Kokoro-FastAPI) does it on your own machine.

To find every place your code names a model that is ending, use [shutdown-check](https://github.com/flintglade-tools/shutdown-check).

## Tests

`npm test` checks what each company is sent. MIT licence.
