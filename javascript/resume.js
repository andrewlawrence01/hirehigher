const KEY = "resumeV2";
const FIELDS = ["name", "email", "phone", "location", "link", "summary", "skills", "accent", "preset", "template"];
const SECTIONS = ["summary", "skills", "jobs", "schools", "projects"];
const DEFAULT_ACCENT = "#0e3a60";

// Convert old named accent colors to their hexadecimal values.
// This allows previously saved resumes to continue working.
const OLD_ACCENTS = {
  navy: "#0e3a60",
  forest: "#1d5a33",
  plum: "#6b2d8f",
  rose: "#b0245f",
  slate: "#333a44"
};

/* ---------- templates ----------
   The Template dropdown is built from this list. A template's whole look,
   including its font, lives in resume-templates.css under "#preview.tpl-NAME".
   To add one: add a line here, then add its rules in resume-templates.css. */

const TEMPLATES = {
  classic: "Classic",
  modern: "Modern",
  compact: "Compact",
  minimal: "Minimal",
  bold: "Bold",
  executive: "Executive",
};

/* ---------- resume types ----------
   Each type decides: which sections appear, what order they go in,
   and what each section heading says. The look comes from the Template picker.
   (template below is only used to give resumes saved before the Template
   picker existed the look they used to have.) */

const PRESETS = {
  professional: {
    template: "classic",
    hint: "Summary, Experience, Skills, then Education. Best if you have work history.",
    order: ["summary", "jobs", "skills", "projects", "schools"],
    titles: {
      summary: "Summary",
      jobs: "Experience",
      skills: "Skills",
      schools: "Education",
      projects: "Projects"
    },
  },

  student: {
    template: "modern",
    hint: "Leads with Education and Projects. Best for students and first jobs.",
    order: ["summary", "schools", "projects", "skills", "jobs"],
    titles: {
      summary: "Objective",
      jobs: "Work & Volunteer Experience",
      skills: "Skills",
      schools: "Education",
      projects: "Projects"
    },
  },

  changer: {
    template: "compact",
    hint: "Leads with Skills and Projects so your abilities stand out. Best when switching fields.",
    order: ["summary", "skills", "projects", "jobs", "schools"],
    titles: {
      summary: "Profile",
      skills: "Key Skills",
      projects: "Relevant Projects",
      jobs: "Relevant Experience",
      schools: "Education"
    },
  },
};

const KINDS = {
  jobs: {
    container: "jobs",
    noun: "job",
    fields: [
      { key: "title", label: "Job title", ph: "Cashier" },
      { key: "company", label: "Company", ph: "Fresh Mart" },
      { type: "dates", startLabel: "Start date", endLabel: "End date", currentLabel: "I currently work here" },
      {
        key: "bullets",
        label: "What you did",
        ph: "Helped 100+ customers per shift\nBalanced the register at close",
        rows: 3,
        hint: "Put each bullet on its own line."
      },
    ],
  },

  schools: {
    container: "schools",
    noun: "school",
    fields: [
      { key: "school", label: "School", ph: "Rexburg High School" },
      { key: "degree", label: "Degree or program", ph: "Diploma" },
      { type: "dates", startLabel: "Start date", endLabel: "End date (or expected)", currentLabel: "I currently attend here" },
      { key: "details", label: "Details (optional)", ph: "GPA 3.8, Honor Roll", rows: 2 },
    ],
  },

  projects: {
    container: "projects",
    noun: "project",
    fields: [
      { key: "name", label: "Project name", ph: "Class website" },
      { key: "link", label: "Link (optional)", ph: "github.com/jordanlee/site" },
      {
        key: "bullets",
        label: "What it is / what you did",
        ph: "Built a 5-page site with HTML and CSS\nPresented it to the class",
        rows: 3,
        hint: "Put each bullet on its own line."
      },
    ],
  },
};

const el = (id) => document.getElementById(id);
const preview = el("preview");

/* ---------- helpers ---------- */

function add(tag, text, parent = preview, cls) {
  const node = document.createElement(tag);

  if (text) node.textContent = text; // textContent keeps user input from running as HTML
  if (cls) node.className = cls;

  parent.appendChild(node);
  return node;
}

// Dark text on light accent colors, white text on dark ones, so headings never vanish
function readableOn(hex) {
  const n = parseInt(hex.slice(1), 16);
  const brightness = (299 * (n >> 16) + 587 * ((n >> 8) & 255) + 114 * (n & 255)) / 1000;

  return brightness > 160 ? "#111111" : "#ffffff";
}

const lines = (text) =>
  text.split("\n")
    .map((l) => l.replace(/^\s*[-•*]\s*/, "").trim())
    .filter(Boolean);

// "current" is only a checkbox flag, so it doesn't count as text on its own
const hasText = (obj) =>
  Object.entries(obj).some(([k, x]) => k !== "current" && typeof x === "string" && x.trim());

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

// "2024-06" (from the month picker) becomes "Jun 2024".
// Anything else (like text typed in a browser with no month picker) is shown as typed.
function formatMonth(v) {
  v = (v || "").trim();

  const m = /^(\d{4})-(\d{2})$/.exec(v);

  return m && MONTHS[+m[2] - 1] ? `${MONTHS[+m[2] - 1]} ${m[1]}` : v;
}

function dateRange(item) {
  const start = formatMonth(item.start);
  const end = item.current === "1" ? "Present" : formatMonth(item.end);

  if (start || end) return start && end ? `${start} – ${end}` : start || end;

  return (item.dates || "").trim(); // dates typed in an older version of this page
}

/* ---------- resume types ---------- */

// Show only the form parts the chosen type uses. With reset = true, also
// tick the section boxes to that type's defaults.

function applyPreset(id, reset) {
  const p = PRESETS[id] || PRESETS.professional;

  const hint = el("presetHint"); // the Resume type dropdown was removed from the page

  if (hint) hint.textContent = p.hint;

  SECTIONS.forEach((s) => {
    const used = p.order.includes(s);
    const box = el("show-" + s);

    box.closest("label").hidden = !used;

    const group = el("group-" + s); // summary lives inside "About you", so it has no group of its own

    if (group) group.hidden = !used;

    if (reset) box.checked = used;
  });
}

/* ---------- repeatable entries (jobs, schools, projects) ---------- */

// Start / end month pickers plus a "currently here" checkbox
function buildDates(box, f, data) {
  const row = add("div", "", box, "two-col date-row");

  const month = (key, text) => {
    const wrap = add("div", "", row, "field");
    const label = add("label", text, wrap);
    const input = document.createElement("input");

    input.type = "month"; // browsers without a month picker fall back to a text box
    input.placeholder = "Jun 2024";
    input.dataset.key = key;
    input.value = data[key] || "";

    label.appendChild(input);
    return input;
  };

  const start = month("start", f.startLabel);
  const end = month("end", f.endLabel);

  const wrap = add("div", "", box, "field");
  const label = add("label", "", wrap);
  const current = document.createElement("input");

  current.type = "checkbox";
  current.dataset.key = "current";
  current.checked = data.current === "1";

  label.append(current, " " + f.currentLabel);

  // Older saved resumes kept dates as one text line. Keep it until a date is picked.
  const legacy = document.createElement("input");

  legacy.type = "hidden";
  legacy.dataset.key = "dates";
  legacy.value = data.dates || "";
  box.appendChild(legacy);

  const sync = () => {
    end.disabled = current.checked;
    end.min = /^\d{4}-\d{2}$/.test(start.value) ? start.value : "";
  };

  [start, end, current].forEach((i) =>
    i.addEventListener("input", () => {
      legacy.value = "";
      sync();
    })
  );

  sync();
}

function buildEntry(kind, data = {}) {
  const { fields, noun } = KINDS[kind];

  const box = document.createElement("div");
  box.className = "entry";

  const bar = add("div", "", box, "entry-bar");
  add("strong", "", bar, "entry-title");

  const tools = add("div", "", bar, "entry-tools");

  [
    ["up", "↑", `Move ${noun} up`],
    ["down", "↓", `Move ${noun} down`],
    ["remove", "✕", `Remove ${noun}`],
  ].forEach(([action, symbol, label]) => {
    const b = add("button", symbol, tools, "icon-btn");

    b.type = "button";
    b.dataset.action = action;
    b.setAttribute("aria-label", label);
  });

  fields.forEach((f) => {
    if (f.type === "dates") {
      buildDates(box, f, data);
      return;
    }

    const wrap = add("div", "", box, "field");
    const label = add("label", f.label, wrap);

    const input = document.createElement(f.rows ? "textarea" : "input");

    if (f.rows) input.rows = f.rows;
    else input.type = "text";

    input.placeholder = f.ph;
    input.dataset.key = f.key;
    input.value = data[f.key] || "";

    label.appendChild(input);

    if (f.hint) add("p", f.hint, wrap, "hint");
  });

  return box;
}

function numberEntries() {
  Object.values(KINDS).forEach(({ container, noun }) => {
    const boxes = [...el(container).children];
    const name = noun[0].toUpperCase() + noun.slice(1);

    boxes.forEach((box, i) => {
      box.querySelector(".entry-title").textContent = `${name} ${i + 1}`;
      box.querySelector('[data-action="up"]').disabled = i === 0;
      box.querySelector('[data-action="down"]').disabled = i === boxes.length - 1;
    });
  });
}

function setEntries(kind, items) {
  el(KINDS[kind].container).replaceChildren(
    ...items.map((item) => buildEntry(kind, item))
  );

  numberEntries();
}

/* ---------- reading the form ---------- */

function collect() {
  const data = {};

  FIELDS.forEach((id) => (data[id] = el(id).value));

  data.show = {};

  SECTIONS.forEach((s) => (data.show[s] = el("show-" + s).checked));

  Object.entries(KINDS).forEach(([kind, { container }]) => {
    data[kind] = [...el(container).children].map((box) =>
      Object.fromEntries(
        [...box.querySelectorAll("[data-key]")].map((i) => [
          i.dataset.key,
          i.type === "checkbox" ? (i.checked ? "1" : "") : i.value
        ])
      )
    );
  });

  return data;
}

/* ---------- drawing the resume ---------- */

function render(v) {
  preview.replaceChildren();

  // Use the custom color selected by the user.
  const accent = /^#[0-9a-fA-F]{6}$/.test(v.accent) ? v.accent : DEFAULT_ACCENT;

  preview.style.setProperty("--accent", accent);
  preview.style.setProperty("--on-accent", readableOn(accent)); // text that sits on top of the accent color

  const preset = PRESETS[v.preset] || PRESETS.professional;
  const T = preset.titles;

  // The Template picker decides the whole look, font included (see style.css)
  preview.className = "tpl-" + (TEMPLATES[v.template] ? v.template : "classic");

  const jobs = v.show.jobs ? v.jobs.filter(hasText) : [];
  const schools = v.show.schools ? v.schools.filter(hasText) : [];
  const projects = v.show.projects ? v.projects.filter(hasText) : [];

  const basics = ["name", "email", "phone", "location", "link", "summary", "skills"];

  if (!basics.some((k) => v[k].trim()) && !jobs.length && !schools.length && !projects.length) {
    add("p", "Your resume preview will appear here.");
    return;
  }

  const head = add("div", "", preview, "r-head");

  add("h1", v.name.trim() || "Your Name", head);

  const contact = [v.location, v.email, v.phone, v.link]
    .map((s) => s.trim())
    .filter(Boolean)
    .join("  •  ");

  if (contact) add("p", contact, head, "r-contact");

  const draw = {
    summary() {
      if (v.show.summary && v.summary.trim()) {
        add("h2", T.summary);
        add("p", v.summary.trim());
      }
    },

    skills() {
      const skills = v.skills.split(",").map((s) => s.trim()).filter(Boolean);

      if (v.show.skills && skills.length) {
        add("h2", T.skills);
        add("p", skills.join("  •  "));
      }
    },

    jobs() {
      if (!jobs.length) return;

      add("h2", T.jobs);

      jobs.forEach((j) => {
        const box = add("div", "", preview, "r-entry");
        const row = add("div", "", box, "r-row");

        add("strong", j.title.trim() || j.company.trim(), row);

        const when = dateRange(j);

        if (when) add("span", when, row, "r-dates");

        if (j.title.trim() && j.company.trim()) {
          add("div", j.company.trim(), box, "r-sub");
        }

        const bullets = lines(j.bullets);

        if (bullets.length) {
          const ul = add("ul", "", box);
          bullets.forEach((l) => add("li", l, ul));
        }
      });
    },

    schools() {
      if (!schools.length) return;

      add("h2", T.schools);

      schools.forEach((s) => {
        const box = add("div", "", preview, "r-entry");
        const row = add("div", "", box, "r-row");

        add("strong", s.school.trim() || s.degree.trim(), row);

        const when = dateRange(s);

        if (when) add("span", when, row, "r-dates");

        if (s.school.trim() && s.degree.trim()) {
          add("div", s.degree.trim(), box, "r-sub");
        }

        lines(s.details).forEach((l) => add("p", l, box));
      });
    },

    projects() {
      if (!projects.length) return;

      add("h2", T.projects);

      projects.forEach((p) => {
        const box = add("div", "", preview, "r-entry");
        const row = add("div", "", box, "r-row");

        add("strong", p.name.trim() || p.link.trim(), row);

        if (p.name.trim() && p.link.trim()) {
          add("span", p.link.trim(), row, "r-dates");
        }

        const bullets = lines(p.bullets);

        if (bullets.length) {
          const ul = add("ul", "", box);
          bullets.forEach((l) => add("li", l, ul));
        }
      });
    },
  };

  preset.order.forEach((name) => draw[name]());
}

/* ---------- saving and loading ---------- */

function update() {
  const data = collect();

  render(data);
  markTemplate();

  try {
    localStorage.setItem(KEY, JSON.stringify(data));
  } catch { }
}

// Pull in a resume saved by the older, simpler version of this page

function migrateOld() {
  try {
    const old = JSON.parse(localStorage.getItem("resume") || "null");

    if (!old) return null;

    const eduLines = (old.education || "")
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean);

    return {
      name: old.name,
      email: old.email,
      phone: old.phone,
      summary: old.summary,
      skills: old.skills,
      jobs: old.experience ? [{ bullets: old.experience }] : [],
      schools: eduLines.length
        ? [{ school: eduLines[0], details: eduLines.slice(1).join("\n") }]
        : [],
    };
  } catch {
    return null;
  }
}

/* ---------- template picker cards ---------- */

// One clickable card per template, each showing a tiny drawing of its layout.
// (The look of the drawings is in style.css under ".thumb-NAME".)
function buildTemplateCards() {
  el("templatePicker").replaceChildren(
    ...Object.entries(TEMPLATES).map(([key, label]) => {
      const card = document.createElement("button");

      card.type = "button";
      card.className = "tpl-card";
      card.dataset.template = key;
      card.setAttribute("role", "radio");

      const thumb = add("span", "", card, "tpl-thumb thumb-" + key);
      const head = add("span", "", thumb, "t-head");

      add("span", "", head, "t-name");
      add("span", "", head, "t-sub");

      for (let i = 0; i < 5; i++) {
        const sec = add("span", "", thumb, "t-sec");

        add("span", "", sec, "t-h");
        add("span", "", sec, "t-l");
        add("span", "", sec, "t-l t-short");
      }

      add("span", label, card, "tpl-name");

      return card;
    })
  );
}

// Highlight the chosen card and tint every drawing with the current accent color
function markTemplate() {
  const current = el("template").value;

  document.querySelectorAll(".tpl-card").forEach((card) => {
    const on = card.dataset.template === current;

    card.classList.toggle("selected", on);
    card.setAttribute("aria-checked", String(on));
  });

  el("templatePicker").style.setProperty("--thumb-accent", el("accent").value || DEFAULT_ACCENT);
}

function load() {
  buildTemplateCards();

  let saved = null;

  try {
    saved = JSON.parse(localStorage.getItem(KEY) || "null");
  } catch { }

  if (!saved) saved = migrateOld() || {};

  // Load previously saved values.
  FIELDS.forEach((id) => {
    if (typeof saved[id] === "string") {
      el(id).value = saved[id];
    }
  });

  // A resume saved before the Template picker existed gets the look its type used to have.
  if (typeof saved.template !== "string") {
    el("template").value = (PRESETS[el("preset").value] || PRESETS.professional).template;
  }

  if (!TEMPLATES[el("template").value]) el("template").value = "classic";

  // Convert any older named accent color to a hex color.
  if (OLD_ACCENTS[el("accent").value]) {
    el("accent").value = OLD_ACCENTS[el("accent").value];
  }

  // If the saved accent is missing or invalid, use the default.
  if (!/^#[0-9a-fA-F]{6}$/.test(el("accent").value)) {
    el("accent").value = DEFAULT_ACCENT;
  }

  SECTIONS.forEach((s) => {
    if (saved.show && typeof saved.show[s] === "boolean") {
      el("show-" + s).checked = saved.show[s];
    }
  });

  if (!PRESETS[el("preset").value]) {
    el("preset").value = "professional";
  }

  applyPreset(el("preset").value, false); // keep the saved style and checkboxes

  Object.keys(KINDS).forEach((kind) => {
    setEntries(
      kind,
      Array.isArray(saved[kind]) && saved[kind].length
        ? saved[kind]
        : [{}]
    );
  });
}

/* ---------- wiring ---------- */

document.addEventListener("DOMContentLoaded", () => {
  load();

  const form = el("resumeForm");

  // Picking a resume type resets the section boxes to that type's defaults.
  // This runs before the form-wide listener below redraws the resume.
  el("preset").addEventListener("input", () => {
    applyPreset(el("preset").value, true);
  });

  form.addEventListener("input", update);

  // Clicking a template card sets the hidden #template value and redraws the resume
  el("templatePicker").addEventListener("click", (e) => {
    const card = e.target.closest(".tpl-card");

    if (!card) return;

    el("template").value = card.dataset.template;
    el("template").dispatchEvent(new Event("input", { bubbles: true }));
  });

  // Move / remove buttons inside job, school and project entries
  form.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-action]");

    if (!btn) return;

    const box = btn.closest(".entry");
    const tools = btn.parentElement;
    const action = btn.dataset.action;

    if (action === "remove") {
      const filled = [...box.querySelectorAll("[data-key]")]
        .some((i) => i.type !== "checkbox" && i.value.trim());

      if (filled && !confirm("Remove this entry?")) return;

      box.remove();
    } else if (action === "up" && box.previousElementSibling) {
      box.previousElementSibling.before(box);
    } else if (action === "down" && box.nextElementSibling) {
      box.nextElementSibling.after(box);
    }

    numberEntries();
    update();

    if (btn.isConnected) {
      (btn.disabled ? tools.querySelector("button:not(:disabled)") : btn)?.focus();
    }
  });

  [["addJob", "jobs"], ["addSchool", "schools"], ["addProject", "projects"]]
    .forEach(([btnId, kind]) => {
      el(btnId).addEventListener("click", () => {
        const box = buildEntry(kind);

        el(KINDS[kind].container).appendChild(box);

        numberEntries();
        update();

        box.querySelector("[data-key]").focus();
      });
    });

  el("printBtn").addEventListener("click", () => window.print());

  el("clearBtn").addEventListener("click", () => {
    if (!confirm("Clear everything in your resume?")) return;

    FIELDS.forEach((id) => (el(id).value = ""));

    el("preset").value = "professional";
    el("template").value = "classic";

    // Reset the color picker to the default navy.
    el("accent").value = DEFAULT_ACCENT;

    applyPreset(el("preset").value, true); // also puts the checkboxes back to defaults

    Object.keys(KINDS).forEach((kind) => setEntries(kind, [{}]));

    update();
  });

  // Name the saved PDF after the person
  let originalTitle = document.title;

  window.addEventListener("beforeprint", () => {
    originalTitle = document.title;

    const name = el("name").value.trim();

    document.title = name ? `${name} - Resume` : "Resume";
  });

  window.addEventListener("afterprint", () => {
    document.title = originalTitle;
  });

  /* ---------- floating "see your resume" / "back to editing" button ---------- */
  // Only used when the layout is stacked (mobile): the preview sits below the form.

  const jumpBtn = document.createElement("button");
  jumpBtn.type = "button";
  jumpBtn.id = "jumpBtn";
  jumpBtn.hidden = true;
  document.body.appendChild(jumpBtn);

  let edited = false; // true once the person has typed since they last looked at the preview

  const isStacked = () =>
    preview.getBoundingClientRect().top >= form.getBoundingClientRect().bottom - 1;

  const previewInView = () => {
    const r = preview.getBoundingClientRect();
    return r.top < window.innerHeight * 0.5 && r.bottom > 0;
  };

  function setMode(mode) {
    if (jumpBtn.dataset.mode !== mode) {
      jumpBtn.dataset.mode = mode;
      jumpBtn.textContent =
        mode === "back" ? "Back to editing \u2191" : "Click me to see your resume \u2193";
    }

    jumpBtn.hidden = false;
  }

  function refreshJump() {
    if (!isStacked()) {
      jumpBtn.hidden = true;
    } else if (previewInView()) {
      setMode("back");
    } else if (edited) {
      setMode("see");
    } else {
      jumpBtn.hidden = true;
    }
  }

  form.addEventListener("input", () => {
    edited = true;
    refreshJump();
  });

  // Lift the button above the on-screen keyboard. The keyboard covers fixed
  // elements on phones, so measure the visible area with visualViewport.
  function positionJump() {
    const vv = window.visualViewport;

    if (!vv) return;

    const covered = document.documentElement.clientHeight - (vv.offsetTop + vv.height);

    if (covered > 1) jumpBtn.style.setProperty("--kb", covered + "px");
    else jumpBtn.style.removeProperty("--kb");
  }

  function syncJump() {
    positionJump();
    refreshJump();
  }

  window.addEventListener("scroll", syncJump, { passive: true });
  window.addEventListener("resize", syncJump);

  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", syncJump);
    window.visualViewport.addEventListener("scroll", syncJump);
  }

  jumpBtn.addEventListener("click", () => {
    if (jumpBtn.dataset.mode === "back") {
      form.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      edited = false;
      preview.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  });

  update();
});