// AI resume review using Firebase AI Logic (same setup as the interview coach).
// Load as a module AFTER resume.js (resume.js defines the global collect()).

import "./firebase.js"; // makes sure Firebase is initialized (modules only run once)
import { getApp } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js";
import { getAI, getGenerativeModel, GoogleAIBackend } from "https://www.gstatic.com/firebasejs/12.19.0/firebase-ai.js";

const ai = getAI(getApp(), { backend: new GoogleAIBackend() });

const model = getGenerativeModel(ai, {
  model: "gemini-3.5-flash-lite", // same model as the coach; swap for a stronger one if reviews feel shallow
  systemInstruction: `You are an expert resume reviewer for a career-prep website.
You receive a resume as JSON and return a review as JSON ONLY (no markdown, no preamble).

Rules:
- Check for: strong action verbs, quantified results, specificity over vague phrasing ("responsible for", "helped with"), tense consistency, conciseness, and ATS-friendly keywords.
- NEVER invent facts or numbers. If a bullet would benefit from a metric, use a placeholder like "[X%]" or "[number]" in the rewrite so the user fills in the real figure.
- Only use information that appears in the resume. Do NOT add skills, tools, responsibilities, achievements, career goals, or job titles the person hasn't mentioned. Reword what is there; don't add new claims.
- If the summary or skills don't contain enough real content to rewrite, do NOT write a replacement. Either give a fill-in template with bracketed placeholders like "[your field of study] student with experience in [what you did]", or skip the suggestion and add a note to "missing".
- If any text looks like placeholder or gibberish (e.g. "asdf", "nice amazing"), do not create a suggestion for it. Add a "missing" item saying it looks like placeholder text and asking the user to list their real skills.
- Tailor advice to the resume type: "student" (emphasize education, projects, skills, transferable experience), "changer" (emphasize transferable skills and a strong summary), "professional" (emphasize impact and results).
- Be encouraging but specific. Give at most 8 suggestions, prioritizing the highest-impact ones.
- For "original", copy the exact text of one bullet, the summary, or the skills list. For "rewrite" of a bullet, return just the single improved bullet.
- For "skills", "rewrite" is the full comma-separated skills list. For "summary", it is the full new summary.

Return this exact shape:
{
  "scores": { "impact": 0-100, "clarity": 0-100, "conciseness": 0-100, "keywords": 0-100, "completeness": 0-100 },
  "summary": "2-3 sentence overall take",
  "suggestions": [
    {
      "section": "summary|skills|jobs|schools|projects",
      "itemIndex": number or null (the "index" of the job/school/project it refers to),
      "original": "exact original text",
      "issue": "what's weak, in one sentence",
      "rewrite": "improved version",
      "reason": "why this is better"
    }
  ],
  "missing": ["short list of things the resume lacks"]
}`,
  generationConfig: {
    maxOutputTokens: 4000,
    responseMimeType: "application/json",
  },
});

const $ = (id) => document.getElementById(id);
const btn = $("reviewBtn");
const out = $("reviewResults");

const SECTION_LABELS = { summary: "Summary", skills: "Skills", jobs: "Experience", schools: "Education", projects: "Projects" };
const cleanLine = (l) => l.replace(/^\s*[-•*]\s*/, "").trim();


/* ---------- build the payload from the form ---------- */

function buildPayload() {
  const v = window.collect(); // defined in resume.js
  const bullets = (t) => (t || "").split("\n").map(cleanLine).filter(Boolean);
  const entries = (kind, map) =>
    v.show[kind]
      ? v[kind].map((item, index) => ({ index, ...map(item) })).filter((e) => Object.entries(e).some(([k, x]) => k !== "index" && x && x.length))
      : [];

  return {
    type: v.preset, // professional | student | changer
    summary: v.show.summary ? v.summary : "",
    skills: v.show.skills ? v.skills : "",
    jobs: entries("jobs", (j) => ({ title: j.title, company: j.company, dates: j.dates, bullets: bullets(j.bullets) })),
    schools: entries("schools", (s) => ({ school: s.school, degree: s.degree, dates: s.dates, details: bullets(s.details) })),
    projects: entries("projects", (p) => ({ name: p.name, bullets: bullets(p.bullets) })),
  };
}


/* ---------- apply an accepted suggestion to the form ---------- */

function fire(input) {
  input.dispatchEvent(new Event("input", { bubbles: true })); // triggers resume.js update() + autosave
}

function replaceInTextarea(ta, original, rewrite) {
  const lines = ta.value.split("\n");
  const i = lines.findIndex((l) => cleanLine(l) === (original || "").trim());
  if (i === -1) return false;
  lines[i] = rewrite;
  ta.value = lines.join("\n");
  fire(ta);
  return true;
}

function applySuggestion(s) {
  if (s.section === "summary") {
    $("summary").value = s.rewrite;
    fire($("summary"));
    return true;
  }
  if (s.section === "skills") {
    $("skills").value = s.rewrite;
    fire($("skills"));
    return true;
  }
  const container = $(s.section); // "jobs" | "schools" | "projects"
  if (!container) return false;
  const boxes = [...container.children];
  // try the entry the AI pointed at first, then search the rest
  const ordered = Number.isInteger(s.itemIndex) && boxes[s.itemIndex]
    ? [boxes[s.itemIndex], ...boxes.filter((_, i) => i !== s.itemIndex)]
    : boxes;
  for (const box of ordered) {
    for (const ta of box.querySelectorAll("textarea")) {
      if (replaceInTextarea(ta, s.original, s.rewrite)) return true;
    }
  }
  return false;
}


/* ---------- rendering ---------- */

function el(tag, text, parent, cls) {
  const n = document.createElement(tag);
  if (text) n.textContent = text; // textContent: model output never runs as HTML
  if (cls) n.className = cls;
  if (parent) parent.appendChild(n);
  return n;
}

function scoreClass(n) {
  n = Number(n);

  if (n >= 80) return "rv-good";
  if (n >= 60) return "rv-ok";
  return "rv-low";
}

// previousScores = the scores from the last review (or null on the first one)
function renderReview(r, previousScores) {
  out.replaceChildren();

  if (r.summary) el("p", r.summary, out, "rv-summary");

  if (r.scores) {
    const row = el("div", "", out, "rv-scores");

    Object.entries(r.scores).forEach(([k, val]) => {
      const s = el("div", "", row, "rv-score " + scoreClass(val));
      el("strong", String(val), s);
      el("span", k, s);

      // show how much the score changed since the last review
      const before = previousScores ? Number(previousScores[k]) : NaN;
      const diff = Number(val) - before;
      if (!Number.isNaN(diff) && diff !== 0) {
        const arrow = diff > 0 ? "▲ " : "▼ ";
        el("em", arrow + Math.abs(diff), s, "rv-delta " + (diff > 0 ? "rv-up" : "rv-down"));
      }
    });
  }

  if (Array.isArray(r.missing) && r.missing.length) {
    el("h4", "Missing or worth adding", out);
    const ul = el("ul", "", out);
    r.missing.forEach((m) => el("li", String(m), ul));
  }

  const suggestions = (r.suggestions || []).filter((s) => s && s.rewrite);

  if (!suggestions.length) {
    el("p", "No more suggestions. Nice work!", out, "rv-summary");
  }

  suggestions.forEach((s) => {
    const card = el("div", "", out, "rv-card");
    el("div", SECTION_LABELS[s.section] || s.section, card, "rv-tag");
    el("p", s.issue, card, "rv-issue");
    if (s.original) el("p", s.original, card, "rv-old");
    el("p", s.rewrite, card, "rv-new");
    el("p", s.reason, card, "rv-reason");

    if (/\[[^\]]+\]/.test(s.rewrite)) {
      el("p", "Replace the [bracketed] placeholder with your real number before using this.", card, "rv-warn");
    }

    const actions = el("div", "", card, "rv-actions");
    const accept = el("button", "Accept", actions, "btn small");
    const dismiss = el("button", "Dismiss", actions, "btn alt small");
    accept.type = dismiss.type = "button";

    accept.addEventListener("click", () => {
      if (applySuggestion(s)) {
        card.remove();
      } else {
        el("p", "Couldn't find that text anymore. It may have been edited.", card, "rv-warn");
        accept.disabled = true;
      }
    });
    dismiss.addEventListener("click", () => card.remove());
  });

  // second button at the bottom, so you don't have to scroll back up
  const again = el("button", "Review again", out, "btn rv-again");
  again.type = "button";
  again.addEventListener("click", runReview);
}

function parseReview(raw) {
  return JSON.parse(raw.replace(/```json|```/g, "").trim());
}


/* ---------- run the review ---------- */

let lastRun = 0;
let currentScores = null; // scores from the most recent review

async function runReview() {
  if (Date.now() - lastRun < 5000) return; // simple cooldown against double clicks

  const payload = buildPayload();
  const hasContent = payload.summary.trim() || payload.skills.trim() || payload.jobs.length || payload.schools.length || payload.projects.length;
  if (!hasContent) {
    out.replaceChildren(el("p", "Add some content to your resume first, then run the review."));
    return;
  }

  lastRun = Date.now();
  btn.disabled = true;
  btn.textContent = "Reviewing...";
  out.replaceChildren(el("p", "Reading your resume. This usually takes 10 to 20 seconds."));

  const prompt = `Today's date: ${new Date().toDateString()}\n\nResume (JSON):\n${JSON.stringify(payload)}`;

  try {
    const result = await model.generateContent(prompt);
    const review = parseReview(result.response.text());

    renderReview(review, currentScores); // compare against the previous review
    currentScores = review.scores || null;
  } catch (err) {
    console.error(err);
    out.replaceChildren(el("p", "Something went wrong with the review. Please try again in a moment."));
  } finally {
    btn.disabled = false;
    btn.textContent = currentScores ? "Review again" : "Review my resume";
  }
}

btn.addEventListener("click", runReview);
