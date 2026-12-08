// Native bridge for the voice manual app (Capacitor).
//
// Manuel (manuel/manuel.js) was written for Chrome and Edge, where the browser
// itself can listen (SpeechRecognition) and talk (speechSynthesis). Inside the
// Android app the built-in web view can do neither reliably, so this file fills
// in those two browser features with the phone's own speech services. Manuel
// itself stays exactly the same code as the website.
//
// It also keeps the screen on while the app is open, for hands-free use.
//
// This file is bundled into www/app/native-bridge.js by scripts/build-www.mjs and
// loaded BEFORE manuel.js. In a normal browser it does nothing.
import { Capacitor } from "@capacitor/core";
import { SpeechRecognition as NativeRec } from "@capacitor-community/speech-recognition";
import { TextToSpeech } from "@capacitor-community/text-to-speech";
import { KeepAwake } from "@capacitor-community/keep-awake";

const APP = window.MANUEL_APP || {};

// ---------------------------------------------------------------------------
// Microphone permission: asked once, then remembered by Android.
// (An MDM can also pre-grant it, so technicians never see the prompt.)
// ---------------------------------------------------------------------------
let micGranted = false;
async function ensureMic() {
  if (micGranted) return true;
  let s = await NativeRec.checkPermissions();
  if (s.speechRecognition !== "granted") s = await NativeRec.requestPermissions();
  micGranted = s.speechRecognition === "granted";
  return micGranted;
}

let serviceAvailable = null;
async function recognitionAvailable() {
  if (serviceAvailable === null) {
    try { serviceAvailable = !!(await NativeRec.available()).available; } catch (_) { serviceAvailable = false; }
  }
  return serviceAvailable;
}

// Turn the plugin's error text into the error names browsers use, which Manuel understands.
export function mapRecognitionError(err) {
  const msg = String((err && err.message) || err || "");
  if (/missing permission|insufficient permissions/i.test(msg)) return "not-allowed";
  if (/not available/i.test(msg)) return "service-not-allowed";
  if (/network|server/i.test(msg)) return "network";
  if (/audio recording/i.test(msg)) return "audio-capture";
  // "No match", "No speech input", "busy", and anything else: just listen again.
  return "no-speech";
}

// ---------------------------------------------------------------------------
// SpeechRecognition, backed by Android's / iOS's own speech recognizer
// ---------------------------------------------------------------------------
let current = null;      // the session whose results still count
let pendingStop = null;  // a stop that a new start can cancel (the new start replaces the old one anyway)

export class NativeSpeechRecognition {
  constructor() {
    this.lang = "en-US";
    this.continuous = false;
    this.interimResults = false;
    this.maxAlternatives = 1;
    this.onstart = this.onresult = this.onerror = this.onend = null;
    this._running = false;
  }

  start() {
    if (this._running) throw new DOMException("Recognition has already started.", "InvalidStateError");
    this._running = true;
    clearTimeout(pendingStop);
    current = this;
    this._run();
  }

  stop() { this._halt(); }
  abort() { this._halt(); }

  _halt() {
    if (current !== this) return;
    current = null;
    this._running = false;
    clearTimeout(pendingStop);
    pendingStop = setTimeout(() => NativeRec.stop().catch(() => {}), 0);
  }

  _fire(name, event) {
    const fn = this["on" + name];
    if (typeof fn === "function") { try { fn.call(this, event); } catch (e) { console.error(e); } }
  }

  async _run() {
    let error = null;
    let text = "";
    try {
      if (!(await ensureMic())) error = "not-allowed";
      else if (!(await recognitionAvailable())) error = "service-not-allowed";
      else {
        if (current !== this) return;
        this._fire("start", {});
        const res = await NativeRec.start({
          language: this.lang,
          maxResults: Math.max(1, this.maxAlternatives),
          partialResults: false,
          popup: false,
        });
        if (res && res.status === "error") error = mapRecognitionError(res.message);
        else text = (res && res.matches && res.matches[0]) || "";
        if (!error && !text) error = "no-speech";
      }
    } catch (e) {
      error = mapRecognitionError(e);
    }
    if (current !== this) return; // stopped or replaced: Manuel no longer cares
    current = null;
    this._running = false;
    if (error) this._fire("error", { error });
    else {
      const alt = { transcript: text, confidence: 1 };
      const result = Object.assign([alt], { isFinal: true });
      this._fire("result", { resultIndex: 0, results: [result] });
    }
    this._fire("end", {});
  }
}

// ---------------------------------------------------------------------------
// speechSynthesis, backed by the phone's text-to-speech engine
// ---------------------------------------------------------------------------
export class NativeUtterance {
  constructor(text = "") {
    this.text = text;
    this.lang = "en-US";
    this.rate = 1;
    this.pitch = 1;
    this.volume = 1;
    this.voice = null;
    this.onstart = this.onend = this.onerror = null;
  }
}

export function createSynth(tts) {
  let active = null; // { u, done }
  const finish = (entry, type, extra) => {
    if (!entry || entry.done) return;
    entry.done = true;
    if (active === entry) { active = null; synth.speaking = false; }
    const fn = entry.u["on" + type];
    if (typeof fn === "function") { try { fn({ type, ...extra }); } catch (e) { console.error(e); } }
  };
  const synth = {
    speaking: false,
    pending: false,
    paused: false,
    speak(u) {
      if (active) finish(active, "error", { error: "interrupted" });
      const entry = { u, done: false };
      active = entry;
      synth.speaking = true;
      if (typeof u.onstart === "function") { try { u.onstart({ type: "start" }); } catch (_) {} }
      tts.speak({ text: String(u.text || ""), lang: u.lang || "en-US", rate: Number(u.rate) || 1, pitch: Number(u.pitch) || 1, volume: u.volume == null ? 1 : Number(u.volume), category: "playback" })
        .then(() => finish(entry, "end"), (e) => finish(entry, "error", { error: String((e && e.message) || e) }));
    },
    cancel() {
      if (active) finish(active, "error", { error: "interrupted" });
      tts.stop().catch(() => {});
    },
    pause() {},
    resume() {},
    getVoices() { return []; },
    addEventListener() {},
    removeEventListener() {},
  };
  return synth;
}

// ---------------------------------------------------------------------------
// Install (only inside the app)
// ---------------------------------------------------------------------------
function install() {
  window.SpeechRecognition = NativeSpeechRecognition;
  window.webkitSpeechRecognition = NativeSpeechRecognition;
  window.SpeechSynthesisUtterance = NativeUtterance;
  Object.defineProperty(window, "speechSynthesis", { value: createSynth(TextToSpeech), configurable: true, writable: true });

  if (APP.keepAwake !== false) {
    KeepAwake.keepAwake().catch((e) => console.warn("[app] Could not keep the screen on:", e));
  }
  console.log(`[app] Native speech bridge installed (${Capacitor.getPlatform()}).`);
}

if (Capacitor.isNativePlatform()) install();
