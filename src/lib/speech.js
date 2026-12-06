// Speech engines for Auditory Zoom.
// 1. LocalSpeechEngine: Web Speech API restricted to voices that report localService = true.
//    If no verified local voice exists, offline narration is disabled; candidate text is
//    never sent to a remote voice silently.
// 2. ElevenLabsEngine: optional adapter that calls the local proxy (/api/tts). The API key
//    lives only on the server. The app only enables it for synthetic demonstration data.

export function localVoices() {
  if (typeof window === 'undefined' || !window.speechSynthesis) return [];
  return window.speechSynthesis.getVoices().filter((v) => v.localService === true);
}

export function waitForVoices(timeout = 1500) {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !window.speechSynthesis) return resolve([]);
    const now = localVoices();
    if (now.length) return resolve(now);
    const done = () => resolve(localVoices());
    window.speechSynthesis.addEventListener?.('voiceschanged', done, { once: true });
    setTimeout(done, timeout);
  });
}

export function preferredVoice(voices, voiceURI) {
  if (voiceURI) {
    const v = voices.find((x) => x.voiceURI === voiceURI);
    if (v) return v;
  }
  return voices.find((v) => /^en(-|_)GB/i.test(v.lang)) || voices.find((v) => /^en/i.test(v.lang)) || voices[0] || null;
}

export class LocalSpeechEngine {
  constructor(voice) {
    this.voice = voice;
    this.utterance = null;
    this.name = 'local';
  }
  speak(text, rate, { onBoundary } = {}) {
    return new Promise((resolve) => {
      const synth = window.speechSynthesis;
      synth.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.voice = this.voice;
      u.lang = this.voice?.lang || 'en-GB';
      u.rate = Math.min(3, Math.max(0.5, rate));
      let settled = false;
      const finish = (reason) => {
        if (settled) return;
        settled = true;
        resolve(reason);
      };
      u.onend = () => finish('end');
      u.onerror = (e) => finish(e.error === 'interrupted' || e.error === 'canceled' ? 'cancel' : 'error');
      u.onboundary = (e) => onBoundary?.(e.charIndex);
      this.utterance = u;
      this._cancel = () => finish('cancel');
      synth.speak(u);
    });
  }
  cancel() {
    this._cancel?.();
    window.speechSynthesis?.cancel();
  }
}

export async function elevenLabsAvailable() {
  try {
    const r = await fetch('/api/tts/health');
    if (!r.ok) return false;
    const j = await r.json();
    return !!j.configured;
  } catch {
    return false;
  }
}

export class ElevenLabsEngine {
  constructor() {
    this.audio = null;
    this.name = 'elevenlabs';
  }
  async speak(text, rate, { onBoundary } = {}) {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, syntheticDemo: true }),
    });
    if (!res.ok) return 'error';
    const { audioBase64, alignment } = await res.json();
    return new Promise((resolve) => {
      const a = new Audio(`data:audio/mpeg;base64,${audioBase64}`);
      a.playbackRate = Math.min(3, Math.max(0.5, rate));
      this.audio = a;
      let settled = false;
      const finish = (r) => {
        if (settled) return;
        settled = true;
        resolve(r);
      };
      // Timestamp-based synchronisation: report character positions as audio time advances.
      if (alignment?.character_start_times_seconds && onBoundary) {
        a.ontimeupdate = () => {
          const t = a.currentTime;
          const idx = alignment.character_start_times_seconds.findIndex((s) => s > t);
          onBoundary(idx < 0 ? text.length : Math.max(0, idx - 1));
        };
      }
      a.onended = () => finish('end');
      a.onerror = () => finish('error');
      this._cancel = () => {
        a.pause();
        finish('cancel');
      };
      a.play().catch(() => finish('error'));
    });
  }
  cancel() {
    this._cancel?.();
  }
}

/**
 * Plays a list of segments in order. Each segment carries candidateId, competenceId and
 * evidenceId so the workspace can outline the matching cell while it is spoken.
 */
export class Narrator {
  constructor({ onState }) {
    this.onState = onState;
    this.engine = null;
    this.segments = [];
    this.index = 0;
    this.playing = false;
    this.rate = 1;
    this.token = 0;
    this.charIndex = 0;
  }
  setEngine(engine) {
    this.stop();
    this.engine = engine;
  }
  load(segments, key) {
    this.stop();
    this.segments = segments;
    this.key = key;
    this.index = 0;
    this.emit();
  }
  emit() {
    this.onState({ playing: this.playing, index: this.index, key: this.key, rate: this.rate, charIndex: this.charIndex, segments: this.segments });
  }
  async playFrom(i) {
    if (!this.engine || !this.segments.length) return;
    this.index = Math.max(0, Math.min(i, this.segments.length - 1));
    const token = ++this.token;
    this.playing = true;
    this.charIndex = 0;
    this.emit();
    while (this.playing && token === this.token && this.index < this.segments.length) {
      const seg = this.segments[this.index];
      const r = await this.engine.speak(seg.text, this.rate, {
        onBoundary: (c) => {
          if (token !== this.token) return;
          this.charIndex = c;
          this.emit();
        },
      });
      if (token !== this.token) return;
      if (r !== 'end') {
        this.playing = false;
        this.emit();
        return;
      }
      if (this.index >= this.segments.length - 1) {
        this.playing = false;
        this.emit();
        return;
      }
      this.index += 1;
      this.charIndex = 0;
      this.emit();
    }
  }
  toggle() {
    if (this.playing) this.pause();
    else this.playFrom(this.index);
  }
  pause() {
    this.token++;
    this.playing = false;
    this.engine?.cancel();
    this.emit();
  }
  stop() {
    this.token++;
    this.playing = false;
    this.engine?.cancel();
    this.index = 0;
    this.charIndex = 0;
    this.emit();
  }
  replay() {
    this.playFrom(this.index);
  }
  next() {
    const i = Math.min(this.segments.length - 1, this.index + 1);
    if (this.playing) this.playFrom(i);
    else {
      this.index = i;
      this.emit();
    }
  }
  prev() {
    const i = Math.max(0, this.index - 1);
    if (this.playing) this.playFrom(i);
    else {
      this.index = i;
      this.emit();
    }
  }
  setRate(r) {
    this.rate = r;
    if (this.playing) this.playFrom(this.index);
    else this.emit();
  }
}
