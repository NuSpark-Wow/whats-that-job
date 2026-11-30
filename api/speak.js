// What's That Job? voices — ElevenLabs text-to-speech
// Each crew member speaks in one of Paul's saved ElevenLabs voices, matched to their gender (and roughly their age).
// Env: ELEVENLABS_API_KEY (required for the voices; without it the page uses the device's own voice)
// Optional: ELEVENLABS_MODEL (default eleven_flash_v2_5)
// Only the crew's own words are sent here. No visitor audio ever reaches this server.

// Paul's saved voices (My Voices). The page picks from these; nothing else is allowed.
const VOICES = {
  // women
  "7li2FesTkwg1glJviKzT": "Frankie - Friendly Instructor",
  "c1uwEpPUcC16tq1udqxk": "Harper Lawson",
  "r1KmysJdVYZjJCm4mL3b": "Jessica - Playful, Bright, Warm",
  "bb2q8Tox15YHJ7ceE9tu": "Liza",
  "yVdudGMGLMywTF0cxVIw": "Amy Ann",
  "bmAn0TLASQN7ctGBMHgN": "Bennett",
  "W3Rk2MrllOWWYVX9H2B1": "Instructional Marina",
  "rCuVrCHOUMY3OwyJBJym": "Maryanne",
  "5MxhuJFpo9hpzbxa88y6": "Megan",
  "h2OBoQqre8SPfGehinER": "Melanie",
  "Nhs7eitvQWFTQBsf0yiT": "Sarah - Approachable",
  // men
  "MlIxnl4hUPbFzWffsZ76": "Louis - Friendly Instructor",
  "g14YnDYCsy3k7XLlcKlO": "Todd - Clear, Engaging",
  "UPlXPHEQFgDFTFd0qJ9R": "Charismatic Chris",
  "O5TYS1yUXiYQFGY4QSlY": "Asher 2.0",
  "eVbXsk380msCd98VvvmQ": "Brady J",
  "bPMKpgEe88vKSwusXTMU": "Bryan",
  "fIoDqeVKE9jI9AGvEvZU": "CJ",
  "x8EpqJ1pKzP4vo35tTCm": "David",
  "34lPwSZ54D8fWbX1aHzk": "Guy - Upbeat Announcer",
  "HKFOb9iktHA85uKXydRT": "Russ - Deep Baritone",
  "AQ6yxtsTonfHLHY2zUcO": "Todd - Deep, Well-spoken"
};
const DEFAULT_VOICE = "x8EpqJ1pKzP4vo35tTCm";
const cache = new Map(); // repeat lines don't cost twice (resets when the server sleeps)

module.exports = async (req, res) => {
  if (!allowedRequest(req)) return blockRequest(res);
  const key = process.env.ELEVENLABS_API_KEY;
  // Health check you can open in a browser: /api/speak  (never shows the key)
  if (req.method === "GET") {
    const out = { api_key_set: !!key, voices: Object.keys(VOICES).length };
    if (key) {
      try {
        const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${DEFAULT_VOICE}?output_format=mp3_22050_32`, {
          method: "POST", headers: { "xi-api-key": key, "content-type": "application/json" },
          body: JSON.stringify({ text: "Hi.", model_id: process.env.ELEVENLABS_MODEL || "eleven_flash_v2_5" })
        });
        out.test = r.ok ? "working" : `error ${r.status}: ${(await r.text()).slice(0, 200)}`;
      } catch (e) { out.test = "error: " + e.message; }
    }
    return res.json(out);
  }
  if (!(await require("./_lwgate")(req, res, "whats-that-job"))) return;
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!key) return res.status(501).json({ error: "voice_off" });

  const b = req.body || {};
  const voice = VOICES[b.voice] ? b.voice : DEFAULT_VOICE;
  const text = String(b.text || "").replace(/\s+/g, " ").trim().slice(0, 4000);
  if (!text) return res.status(400).json({ error: "empty" });
  let speed = parseFloat(b.speed); if (!(speed >= 0.7 && speed <= 1.2)) speed = 1.0;   // ElevenLabs allows 0.7 to 1.2
  speed = Math.round(speed * 20) / 20;
  const ck = voice + "|" + speed + "|" + text;
  if (cache.has(ck)) return res.json(cache.get(ck));

  try {
    const r = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voice}?output_format=mp3_44100_128`, {
      method: "POST",
      headers: { "xi-api-key": key, "content-type": "application/json" },
      body: JSON.stringify({
        text,
        model_id: process.env.ELEVENLABS_MODEL || "eleven_flash_v2_5",
        voice_settings: { stability: 0.5, similarity_boost: 0.8, style: 0.25, speed }
      })
    });
    if (!r.ok) return res.status(502).json({ error: "voice_failed" });
    const buf = Buffer.from(await r.arrayBuffer());
    const out = { audio: buf.toString("base64") };
    if (cache.size > 300) cache.clear();
    cache.set(ck, out);
    return res.json(out);
  } catch (e) {
    return res.status(502).json({ error: "voice_failed" });
  }
};

// ---------- website lock ----------
// Only answer this tool's own pages and Paul's websites, so nobody else can run the tool on his credits.
// Add more sites in Vercel with an ALLOWED_SITES setting (comma separated); set LOCK_OFF to 1 to switch the lock off.
function allowedRequest(req) {
  if (String(process.env.LOCK_OFF || "") === "1") return true;
  const sites = ["nusparkpublishing.com", "nusparkmarketing.com", "nusparklearnwow.com"]
    .concat(String(process.env.ALLOWED_SITES || "").split(",").map(s => s.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "")).filter(Boolean));
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").toLowerCase().split(":")[0];
  const ok = u => {
    try {
      const h = new URL(u).hostname.toLowerCase();
      return h === host || h === "localhost" || h === "127.0.0.1" || sites.some(d => h === d || h.endsWith("." + d));
    } catch (e) { return false; }
  };
  const origin = req.headers.origin, ref = req.headers.referer || req.headers.referrer;
  if (origin && origin !== "null") return ok(origin);
  if (ref) return ok(ref);
  return req.method === "GET";
}
function blockRequest(res) {
  res.statusCode = 403;
  res.setHeader("content-type", "application/json");
  res.end(JSON.stringify({ error: "not_allowed", message: "This tool only works on NuSpark websites." }));
}
