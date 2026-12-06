// Optional ElevenLabs adapter for SYNTHETIC DEMONSTRATION DATA ONLY.
// Keeps the API key on the server (environment variable), never in frontend code.
// Start:  ELEVENLABS_API_KEY=... node server/tts-proxy.mjs
// The browser reaches it through the Vite dev proxy at /api/tts.
import http from 'node:http';

const PORT = Number(process.env.TTS_PORT || 8787);
const KEY = process.env.ELEVENLABS_API_KEY || '';
const VOICE = process.env.ELEVENLABS_VOICE_ID || 'EXAVITQu4vr4xnSDxMaL';
const MODEL = process.env.ELEVENLABS_MODEL_ID || 'eleven_multilingual_v2';
const MAX_CHARS = 1200;

function send(res, code, body) {
  res.writeHead(code, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'GET' && req.url === '/api/tts/health') return send(res, 200, { configured: !!KEY });
  if (req.method !== 'POST' || req.url !== '/api/tts') return send(res, 404, { error: 'Not found' });
  if (!KEY) return send(res, 503, { error: 'ELEVENLABS_API_KEY is not set on the server.' });
  let raw = '';
  for await (const chunk of req) {
    raw += chunk;
    if (raw.length > 20000) return send(res, 413, { error: 'Request too large' });
  }
  let body;
  try {
    body = JSON.parse(raw);
  } catch {
    return send(res, 400, { error: 'Invalid JSON' });
  }
  // The client only sends text from synthetic demonstration sessions and declares it.
  if (body.syntheticDemo !== true) return send(res, 403, { error: 'Only synthetic demonstration data may be sent to the external voice service.' });
  const text = String(body.text || '').slice(0, MAX_CHARS);
  if (!text) return send(res, 400, { error: 'No text' });
  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${VOICE}/with-timestamps`, {
      method: 'POST',
      headers: { 'xi-api-key': KEY, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ text, model_id: MODEL }),
    });
    if (!r.ok) return send(res, 502, { error: `Voice service returned ${r.status}` });
    const j = await r.json();
    send(res, 200, { audioBase64: j.audio_base64, alignment: j.alignment || j.normalized_alignment || null });
  } catch (e) {
    send(res, 502, { error: e.message });
  }
});

server.listen(PORT, () => console.log(`TTS adapter on http://localhost:${PORT} (configured: ${!!KEY})`));
