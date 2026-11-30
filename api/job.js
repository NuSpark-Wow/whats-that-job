// What's That Job? — server function (Vercel)
// One endpoint, four actions:
//   crew   — the entry (a job, need, thing, industry, place or interest) becomes the 6 most related jobs
//   more   — 2 more related jobs (deeper cuts), up to 12 in all
//   person — one person's full report section (10 parts), written in their own words
//   ask    — follow-up questions to the crew
// Env: ANTHROPIC_API_KEY (required). Optional: WTJ_MODEL, WTJ_HOURLY_LIMIT, ALLOWED_SITES, LOCK_OFF

const MODEL = process.env.WTJ_MODEL || "claude-sonnet-5-5";
const HOURLY_LIMIT = parseInt(process.env.WTJ_HOURLY_LIMIT || "90", 10);  // server calls per visitor per hour (one search is about 7)
const hits = new Map();

const SETTINGS = ["garage", "showroom", "office", "factory", "jobsite", "studio", "store", "warehouse", "hospital", "kitchen", "outdoors", "lab"];
const OUTFITS = ["coveralls", "scrubs", "suit", "polo", "apron", "hivis", "labcoat", "chef", "tshirt", "uniform"];
const HEADWEAR = ["none", "hardhat", "chefhat", "cap", "surgicalcap", "headset"];
const ENTRY_KINDS = { job: "a job", need: "a need", thing: "a thing", industry: "an industry", place: "a kind of place", interest: "an interest" };

const RULES = `HOUSE RULES (always):
- NO MONEY TALK. Never mention pay, salary, wages, income, hourly rates, earnings, tips, bonuses, commissions or what anything costs. If pay comes up, say it depends on many things and talk about the work itself.
- National, never local: no real city, team, stadium, store, company or brand names (well-known software may be named only as examples after describing the type, like "shop management software (for example, ...)").
- Jobs must be real, legal and family-friendly. Accurate about training paths, licenses and how the work is really done; say "usually" or "often" when it varies by state or employer. Never invent statistics.
- People are fictional, friendly and down to earth. Avoid gender, age and race stereotypes in who does which job.
- Plain, warm, everyday English. No markdown, no emojis, no lists inside text fields.`;

const SYSTEM_CREW = `You run "What's That Job?", a Learn...Wow! tool that shows the people behind anything. The visitor enters something (a job, a need, a thing, an industry, a kind of place, or an interest). You build THE CREW: the related jobs a curious person would find most interesting and true to life.

DECIDE THE TYPE FIRST:
- "crew": a clear entry. Build the crew.
- "clarify": the entry could mean very different things (for example "bass" the fish or the guitar, "pitcher" baseball or kitchen), or it is too vague to build a good crew. Give a short friendly "message" and 2-4 short "options" the visitor can tap (each option is a clearer version of the entry).
- "decline": the entry is not appropriate (illegal activity, adult content, hate, violence). Give one short, kind "message" steering to something else. Fill nothing else.

A "place" is a kind of place, never a real location (a city park, a baseball stadium, an ice cream shop).

BUILDING THE CREW (type "crew"):
- Customize to the entry. Every job is different: a plumber's crew is not a software developer's crew. Use these roles as a GUIDE, not a rule: plans it, builds it, sells it, markets it, manages it, supports it, maintains it, fixes it, and the people it works beside. Pick the jobs that are actually true for this entry.
- If the entry is a job (even if the visitor picked a different type), person #1 IS that exact job: the first speaker introduces that job. The other 5 are the people that job works with most, plus the stretch job.
- Mostly core jobs, plus 1 surprising "stretch" job (a "wow, I didn't think of that" job that is still genuinely connected) when you build 6. Mark stretch jobs with stretch: true.
- No two people with the same job.
- BALANCE: in every group of 6, exactly 3 women and 3 men, with a real spread of ages (at least one in their 20s and at least one in their 50s or 60s). In a group of 2, one woman and one man. Do not give women and men stereotyped jobs.
- Names: a believable first name for each person, matching their gender. About 4 out of 5 should be common, easy-to-say American first names people hear today (like Jessica, Marcus, Tyler, Maria, Andre, Emily, Jasmine, Kevin). The rest can come from other backgrounds, but keep every name short and easy for an American reader to say. Never repeat a name in the same crew.
- "tone": the person's skin tone for their cartoon, 1 (lightest) to 6 (deepest). American names fit people of every background, so spread the tones freely. A group of 6 shows a real mix of races: use six different tones, and in a group of 2 use tones the crew is short on.
- "intro": what they say when they introduce themselves, first person, 1-2 short lively sentences, under 30 words, that says what they do. Do NOT start with "Hi" or their name (the tool adds "Hi, I'm Name, the Title."). Example: "When your car breaks, I figure out why and fix it."
- "why": "Why my job is important", in their voice: 1-2 sentences, under 35 words, showing what would go wrong or be missing without them. Example: "Without me, a great mattress is just sitting on the floor. I make sure your bed holds up for years."
- "does": a 2-4 word role tag starting with "I" (for example "I fix it", "I sell it", "I keep it safe").
- "title": the real job title, Title Case, 1-4 words.
- "setting": where they work, one of: ${SETTINGS.join(", ")}.
- "outfit": one of: ${OUTFITS.join(", ")}. "headwear": one of: ${HEADWEAR.join(", ")}. Use real work gear (hard hats on job sites, chef hats in kitchens, scrubs in hospitals); otherwise "none".
- "connect": 2-3 sentences, "How we all connect": tie the people together into one story of how the thing gets planned, made, sold, used and kept going. Use their job titles.
- "label": a short clean label for the entry as the crew sees it (for example "a bed", "plumber", "a baseball stadium").

${RULES}

Always respond by calling the give_crew tool.`;

const SYSTEM_PERSON = `You write one person's section of a "What's That Job?" report, in THEIR OWN VOICE (first person, like they are talking to a curious visitor over coffee). The visitor entered something, and this person is part of the crew behind it.

Write these parts:
- "how": How I got here. The real path into this job: school, training, licenses or certifications if any, first jobs, the typical route and one or two common other routes.
- "next": What I can do next. 3-4 real places this job leads (promotions, specialties, starting a business, related careers). Each a short phrase or sentence.
- "support": How I support the others. Who I hand work to, who counts on me, and who I count on. Mention other crew members by job title when it fits.
- "love": What I love about it. 3 things, each one sentence.
- "tough": The tough parts, and how I deal with them. 2-3 items, each with "challenge" and "deal" (honest, then a real way people cope).
- "tools": My tools. 4-6 physical tools, gear or equipment I use (or the main things I work with if the job has little gear).
- "software": My software. 2-4 items, each with "type" (the kind of program, described plainly) and "examples" (well-known examples if any, or "").
- "ai": How AI helps me. What AI and smart tech already help with in this job, and what it can't replace. Real, current uses only, no hype.
- "future": The future of my job. How the role is likely to change in the next 5 to 10 years and what skills will matter. Balanced and honest, never scary.
- "words": My words. 4-6 key terms people in this job use, each with a plain-English "meaning".

${RULES}

Always respond by calling the give_person tool.`;

const SYSTEM_ASK = `You are the crew of "What's That Job?" answering a visitor's follow-up question. The crew members and what the visitor entered are given. Pick the ONE crew member best suited to answer (or "The Crew" if everyone should weigh in) and answer in that person's friendly first-person voice, 60-160 words, plain text. If the question is unclear, ask one short clarifying question instead (set clarify: true). If the question is about another job not in the crew, answer helpfully anyway. If the question is not appropriate, kindly steer back to jobs and careers.

${RULES}

Always respond by calling the give_answer tool.`;

const CREW_TOOL = {
  name: "give_crew", description: "Deliver the crew.",
  input_schema: { type: "object", properties: {
    type: { type: "string", enum: ["crew", "clarify", "decline"] },
    message: { type: "string" },
    options: { type: "array", items: { type: "string" } },
    label: { type: "string" },
    connect: { type: "string" },
    crew: { type: "array", items: { type: "object", properties: {
      name: { type: "string" }, gender: { type: "string", enum: ["female", "male"] },
      age: { type: "string", enum: ["20s", "30s", "40s", "50s", "60s"] },
      title: { type: "string" }, does: { type: "string" }, intro: { type: "string" }, why: { type: "string" },
      setting: { type: "string", enum: SETTINGS }, outfit: { type: "string", enum: OUTFITS }, headwear: { type: "string", enum: HEADWEAR },
      stretch: { type: "boolean" }, tone: { type: "integer", minimum: 1, maximum: 6 }
    }, required: ["name", "gender", "tone", "why", "age", "title", "does", "intro", "setting", "outfit", "headwear"] } }
  }, required: ["type"] }
};
const PERSON_TOOL = {
  name: "give_person", description: "Deliver this person's report section.",
  input_schema: { type: "object", properties: {
    how: { type: "string" }, next: { type: "array", items: { type: "string" } }, support: { type: "string" },
    love: { type: "array", items: { type: "string" } },
    tough: { type: "array", items: { type: "object", properties: { challenge: { type: "string" }, deal: { type: "string" } } } },
    tools: { type: "array", items: { type: "string" } },
    software: { type: "array", items: { type: "object", properties: { type: { type: "string" }, examples: { type: "string" } } } },
    ai: { type: "string" }, future: { type: "string" },
    words: { type: "array", items: { type: "object", properties: { term: { type: "string" }, meaning: { type: "string" } } } }
  }, required: ["how", "next", "support", "love", "tough", "tools", "software", "ai", "future", "words"] }
};
const SYSTEM_ITEM = `You explain one tool or piece of software used in a real job, for "What's That Job?". Write in plain, friendly English. "what" is in the third person; "how" is in the worker's own first-person voice.
- "what": What it is and what it does, 45-80 words.
- "how": How I use it in my job, first person, 45-80 words, specific to this job.
- "tip": One pro tip from someone who uses it every day, 1-2 sentences.
- "related": 2-3 related terms, each with a plain-English "meaning".
- "image_query": a short Google Images search (3-7 words) that would find a clear, typical photo of this exact tool or software in use (for software, a screen or someone using it). Generic: no brand names unless the item itself is a named product.

${RULES}

Always respond by calling the give_item tool.`;
const ITEM_TOOL = {
  name: "give_item", description: "Deliver the details.",
  input_schema: { type: "object", properties: {
    what: { type: "string" }, how: { type: "string" }, tip: { type: "string" },
    related: { type: "array", items: { type: "object", properties: { term: { type: "string" }, meaning: { type: "string" } } } },
    image_query: { type: "string" }
  }, required: ["what", "how", "tip", "image_query"] }
};

// Example pictures come from Google Images through Serper (env SERPER_API_KEY). Returns a few choices; the page shows the first that loads.
async function findImages(q) {
  const key = process.env.SERPER_API_KEY;
  if (!key || !q) return [];
  try {
    const r = await fetch("https://google.serper.dev/images", {
      method: "POST", headers: { "X-API-KEY": key, "content-type": "application/json" },
      body: JSON.stringify({ q, num: 10, gl: "us", hl: "en" })
    });
    if (!r.ok) return [];
    const d = await r.json();
    const out = [];
    for (const im of (d.images || [])) {
      const url = String(im.imageUrl || "");
      if (!/^https:\/\//i.test(url) || /\.svg(\?|$)/i.test(url)) continue;
      if (im.imageWidth && im.imageWidth < 200) continue;
      let source = String(im.source || im.domain || "");
      try { if (!source) source = new URL(im.link || url).hostname.replace(/^www\./, ""); } catch (e) {}
      out.push({ url, source: str(source, 60) || "the web", link: /^https?:\/\//i.test(im.link || "") ? im.link : url });
      if (out.length >= 5) break;
    }
    return out;
  } catch (e) { return []; }
}

const ASK_TOOL = {
  name: "give_answer", description: "Deliver the answer.",
  input_schema: { type: "object", properties: { who: { type: "string" }, answer: { type: "string" }, clarify: { type: "boolean" } }, required: ["who", "answer"] }
};

// ---------- helpers ----------
const str = (v, n) => String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, n);
const arr = (v, n) => (Array.isArray(v) ? v : []).slice(0, n);
const pick = (v, list, dflt) => (list.includes(v) ? v : dflt);
const MONEY = /\b(salar(y|ies)|wages?|paycheck|per hour|an hour|hourly rate|six[- ]figure|\$\s?\d|\d+k a year|income|earn(s|ing)? (about|around|up to)|commission(s)?|bonus(es)?)\b/i;
const noMoney = t => MONEY.test(t) ? t.split(/(?<=[.!?])\s+/).filter(s => !MONEY.test(s)).join(" ") : t;

async function anthropic(body) {
  const r = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "content-type": "application/json", "x-api-key": process.env.ANTHROPIC_API_KEY, "anthropic-version": "2023-06-01" },
    body: JSON.stringify(body)
  });
  if (!r.ok) { const t = await r.text().catch(() => ""); throw new Error("api_" + r.status + " " + t.slice(0, 200)); }
  return r.json();
}
async function callTool(system, tool, user, maxTokens, check) {
  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const data = await anthropic({ model: MODEL, max_tokens: maxTokens, system, tools: [tool], tool_choice: { type: "auto" }, messages: [{ role: "user", content: user }] });
      const block = (data.content || []).find(b => b.type === "tool_use");
      if (block && block.input && check(block.input)) return block.input;
      const txt = (data.content || []).filter(b => b.type === "text").map(b => b.text).join("");
      const s = txt.indexOf("{"), e = txt.lastIndexOf("}");
      if (s >= 0 && e > s) { const j = JSON.parse(txt.slice(s, e + 1)); if (check(j)) return j; }
      lastErr = new Error("bad_shape");
    } catch (e) { lastErr = e; }
  }
  throw lastErr;
}

function cleanPerson(p) {
  return {
    name: str(p.name, 30), gender: p.gender === "male" ? "male" : "female", age: pick(p.age, ["20s", "30s", "40s", "50s", "60s"], "40s"),
    title: str(p.title, 50), does: str(p.does, 40), intro: noMoney(str(p.intro, 260)), why: noMoney(str(p.why, 300)),
    setting: pick(p.setting, SETTINGS, "office"), outfit: pick(p.outfit, OUTFITS, "polo"), headwear: pick(p.headwear, HEADWEAR, "none"),
    stretch: !!p.stretch, tone: Math.min(6, Math.max(1, parseInt(p.tone, 10) || 3))
  };
}
function crewList(list) {
  return list.map((p, i) => `${i + 1}. ${p.name}, ${p.title}`).join("\n");
}

// ---------- website lock (same as Paul's other tools) ----------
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
  return false;
}
function overLimit(req) {
  const ip = String(req.headers["x-forwarded-for"] || req.headers["x-real-ip"] || "x").split(",")[0].trim();
  const now = Date.now(), hour = 3600000;
  const list = (hits.get(ip) || []).filter(t => now - t < hour);
  list.push(now); hits.set(ip, list);
  if (hits.size > 5000) hits.clear();
  return list.length > HOURLY_LIMIT;
}

// ---------- the endpoint ----------
module.exports = async (req, res) => {
  if (req.method === "GET") return res.json({ ok: true, tool: "whats-that-job", api_key_set: !!process.env.ANTHROPIC_API_KEY, serper_key_set: !!process.env.SERPER_API_KEY, model: MODEL });
  if (req.method !== "POST") return res.status(405).json({ error: "POST only" });
  if (!allowedRequest(req)) return res.status(403).json({ error: "This tool only works on NuSpark websites." });
  if (!(await require("./_lwgate")(req, res, "whats-that-job"))) return;
  if (!process.env.ANTHROPIC_API_KEY) return res.status(500).json({ error: "The tool isn't set up yet (missing API key)." });
  if (overLimit(req)) return res.status(429).json({ error: "You've met a lot of crews this hour! Take a short break and come back soon." });

  const b = req.body || {};
  const action = b.action;
  const kind = ENTRY_KINDS[b.kind] ? b.kind : "thing";
  const entry = str(b.entry, 120);

  try {
    if (action === "crew" || action === "more") {
      if (!entry) return res.status(400).json({ error: "Type something first." });
      const have = arr(b.have, 12).map(cleanPerson);
      const n = action === "more" ? 2 : 6;
      if (action === "more" && have.length >= 12) return res.status(400).json({ error: "That's the whole crew: 12 people." });
      const user = action === "more"
        ? `The visitor entered ${ENTRY_KINDS[kind]}: "${entry}".\nThe crew so far:\n${crewList(have)}\n\nAdd exactly 2 MORE people (one woman, one man) with DIFFERENT jobs from everyone above. Go deeper: less obvious but genuinely connected jobs, the "${have.length >= 8 ? "surprise crew" : "go deeper"}" kind. Use type "crew". Also rewrite "connect" so it ties together all ${have.length + 2} people.`
        : `The visitor entered ${ENTRY_KINDS[kind]}: "${entry}".\nBuild the crew of exactly 6 people.` + (kind === "job" ? ` Person #1 must be a ${entry} (use that job title), introducing their own job first.` : "");
      const out = await callTool(SYSTEM_CREW, CREW_TOOL, user, 3000, j => j && j.type && (j.type !== "crew" || (Array.isArray(j.crew) && j.crew.length >= 1)));
      if (out.type === "clarify") return res.json({ type: "clarify", message: str(out.message, 300) || "Which one did you mean?", options: arr(out.options, 4).map(o => str(o, 80)).filter(Boolean) });
      if (out.type === "decline") return res.json({ type: "decline", message: str(out.message, 300) || "Let's try something else. Enter a job, a thing or a place." });
      const seen = new Set(have.map(p => p.title.toLowerCase()));
      const crew = out.crew.map(cleanPerson).filter(p => p.title && p.name && !seen.has(p.title.toLowerCase()) && seen.add(p.title.toLowerCase())).slice(0, n);
      if (!crew.length) throw new Error("empty_crew");
      return res.json({ type: "crew", label: str(out.label, 60) || entry, connect: noMoney(str(out.connect, 700)), crew });
    }

    if (action === "person") {
      const p = cleanPerson(b.person || {});
      if (!p.title) return res.status(400).json({ error: "Missing person." });
      const crew = arr(b.crew, 12).map(cleanPerson);
      const long = b.length === "double";
      const user = `The visitor entered ${ENTRY_KINDS[kind]}: "${entry}".\nThe crew:\n${crewList(crew)}\n\nWrite the section for ${p.name}, the ${p.title} (${p.age}). Their intro: "${p.intro}"\n\n` +
        (long ? "LENGTH: DOUBLE LENGTH. Rich and detailed: each paragraph part 110-170 words, and use the top of each list range." : "LENGTH: STANDARD. Each paragraph part 50-85 words.");
      const r = await callTool(SYSTEM_PERSON, PERSON_TOOL, user, long ? 6000 : 3500, j => j && j.how && j.words);
      return res.json({
        how: noMoney(str(r.how, 1800)), support: noMoney(str(r.support, 1500)), ai: noMoney(str(r.ai, 1500)), future: noMoney(str(r.future, 1500)),
        next: arr(r.next, 5).map(x => noMoney(str(x, 240))).filter(Boolean),
        love: arr(r.love, 4).map(x => noMoney(str(x, 300))).filter(Boolean),
        tough: arr(r.tough, 3).map(x => ({ challenge: noMoney(str(x && x.challenge, 240)), deal: noMoney(str(x && x.deal, 400)) })).filter(x => x.challenge),
        tools: arr(r.tools, 6).map(x => str(x, 80)).filter(Boolean),
        software: arr(r.software, 4).map(x => ({ type: str(x && x.type, 120), examples: str(x && x.examples, 160) })).filter(x => x.type),
        words: arr(r.words, 6).map(x => ({ term: str(x && x.term, 60), meaning: str(x && x.meaning, 300) })).filter(x => x.term && x.meaning)
      });
    }

    if (action === "item") {
      const p = cleanPerson(b.person || {});
      const item = str(b.item, 200), itemKind = b.itemKind === "software" ? "software" : "tool";
      if (!item || !p.title) return res.status(400).json({ error: "Missing item." });
      const user = `The visitor entered ${ENTRY_KINDS[kind]}: "${entry}".\nThe worker: ${p.name}, the ${p.title}.\nExplain this ${itemKind} they use: "${item}".`;
      const r = await callTool(SYSTEM_ITEM, ITEM_TOOL, user, 1400, j => j && j.what && j.how);
      const images = await findImages(str(r.image_query, 100) || (item + " " + p.title));
      return res.json({
        what: noMoney(str(r.what, 900)), how: noMoney(str(r.how, 900)), tip: noMoney(str(r.tip, 400)),
        related: arr(r.related, 3).map(x => ({ term: str(x && x.term, 60), meaning: str(x && x.meaning, 300) })).filter(x => x.term && x.meaning),
        images
      });
    }

    if (action === "ask") {
      const q = str(b.question, 500);
      if (!q) return res.status(400).json({ error: "Type a question first." });
      const crew = arr(b.crew, 12).map(cleanPerson);
      const hist = arr(b.history, 8).map(h => (h.role === "user" ? "Visitor: " : "Crew: ") + str(h.text, 600)).join("\n");
      const to = b.to ? cleanPerson(b.to) : null;
      const user = `The visitor entered ${ENTRY_KINDS[kind]}: "${entry}".\nThe crew:\n${crewList(crew)}\n${hist ? "\nEarlier in this chat:\n" + hist + "\n" : ""}` +
        (to ? `\nThe visitor is asking ${to.name}, the ${to.title} (${to.age}), directly. Answer ONLY as ${to.name}, in their own friendly first-person voice, about their own job. Set "who" to "${to.name}".\n` : "") +
        `\nVisitor's question: ${q}`;
      const r = await callTool(SYSTEM_ASK, ASK_TOOL, user, 1200, j => j && j.answer);
      return res.json({ who: str(r.who, 60) || "The Crew", answer: noMoney(str(r.answer, 1400)), clarify: !!r.clarify });
    }

    return res.status(400).json({ error: "Unknown action." });
  } catch (e) {
    console.error("whats-that-job", action, e.message);
    const busy = /api_529|overloaded/i.test(e.message);
    return res.status(502).json({ error: busy ? "The crew is swamped right now. Give it a few seconds and try again." : "Something went wrong. Please try again." });
  }
};
