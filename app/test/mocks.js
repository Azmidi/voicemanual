// Fake Capacitor plugins for app/test/bridge.test.mjs. They record calls on window.__log.
const log = (window.__log = []);
const q = (window.__speech = []); // queued recognition results: strings, or { error }
export const Capacitor = { isNativePlatform: () => true, getPlatform: () => "android" };
let perm = "prompt";
export const SpeechRecognition = {
  async checkPermissions() { log.push("checkPermissions"); return { speechRecognition: perm }; },
  async requestPermissions() { log.push("requestPermissions"); perm = window.__denyMic ? "denied" : "granted"; return { speechRecognition: perm }; },
  async available() { return { available: true }; },
  start(opts) {
    log.push("start:" + opts.language);
    const next = q.shift();
    if (next === undefined) return new Promise(() => {}); // keeps listening (like a real recognizer that was then cancelled)
    return new Promise((ok, fail) => setTimeout(() => (next.error ? fail(new Error(next.error)) : ok({ status: "success", matches: [next] })), 30));
  },
  async stop() { log.push("stop"); },
};
export const TextToSpeech = {
  speak(o) { log.push("speak:" + o.text); return new Promise((ok) => setTimeout(ok, 30)); },
  async stop() { log.push("ttsStop"); },
};
export const KeepAwake = { async keepAwake() { log.push("keepAwake"); } };
