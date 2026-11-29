#!/usr/bin/env node
/**
 * RepoAudit - générateur du rapport hebdomadaire du samedi (SecuriNets FST, Pôle R&D).
 *
 * Source de vérité : docs/tracker/tasks.json (+ docs/tracker/config.json).
 * Les statuts sont recalculés à partir des Pull Requests GitHub qui citent un ID de tâche
 * (ex. S1-M1-02) :
 *   - PR fusionnée, ID dans le titre, la branche ou après "Closes/Fixes/Done/Resolves" -> Fait
 *   - PR fusionnée qui cite l'ID autrement (ex. "Refs S1-M1-02")                         -> En cours
 *   - PR ouverte qui cite l'ID                                                           -> En cours
 *   - PR ouverte portant le label `blocked` (ou `bloque`)                                -> Bloque
 * Un statut "Fait" n'est jamais rétrogradé.
 *
 * Usage :
 *   node .github/scripts/saturday-report.mjs [--out out] [--persist] [--offline]
 *                                            [--week N] [--sprint N] [--date YYYY-MM-DD]
 *
 *   --persist  réécrit docs/tracker/tasks.json avec les statuts/PR résolus
 *   --offline  n'appelle pas `gh` (utilise uniquement tasks.json)
 *
 * Dépendance optionnelle : le paquet npm `docx` (pour le .docx). Sans lui, seuls le CSV et le
 * Markdown sont produits. Le CLI `gh` (GH_TOKEN) est requis hors mode --offline.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, "..", "..");
const trackerDir = path.join(root, "docs", "tracker");

// ---------------------------------------------------------------- arguments
const argv = process.argv.slice(2);
const flag = (n) => argv.includes(`--${n}`);
const opt = (n, d) => {
  const i = argv.indexOf(`--${n}`);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : d;
};
const outDir = path.resolve(opt("out", path.join(root, "out")));
const offline = flag("offline");
const persist = flag("persist");

const STATUSES = ["A faire", "En cours", "Fait", "Bloque"];
const ID_RE = /\bS[1-4]-M[1-4]-\d{2}\b/g;
const CLOSING_RE = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|done|fait|ferme)\s*:?\s+((?:S[1-4]-M[1-4]-\d{2}[\s,;&et]*)+)/gi;

const data = JSON.parse(fs.readFileSync(path.join(trackerDir, "tasks.json"), "utf8"));
const config = JSON.parse(fs.readFileSync(path.join(trackerDir, "config.json"), "utf8"));
const tasks = data.tasks;
const byId = new Map(tasks.map((t) => [t.id, t]));

// ---------------------------------------------------------------- dates
const reportDate = new Date(`${opt("date", new Date().toISOString().slice(0, 10))}T12:00:00Z`);
const fmt = (d) => `${String(d.getUTCDate()).padStart(2, "0")}/${String(d.getUTCMonth() + 1).padStart(2, "0")}/${d.getUTCFullYear()}`;
const sprintLen = config.sprintLengthWeeks ?? 3;
let week = opt("week") ? Number(opt("week")) : undefined;
let sprint = opt("sprint") ? Number(opt("sprint")) : undefined;
if (config.startDate && week === undefined) {
  const start = new Date(`${config.startDate}T00:00:00Z`);
  week = Math.max(1, Math.floor((reportDate - start) / (7 * 864e5)) + 1);
}
if (sprint === undefined && week !== undefined) sprint = Math.min(4, Math.ceil(week / sprintLen));
if (sprint === undefined) sprint = Math.min(...tasks.filter((t) => t.status !== "Fait").map((t) => t.sprint));
const weekStart = new Date(reportDate.getTime() - 5 * 864e5);

function isoWeek(d) {
  const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  t.setUTCDate(t.getUTCDate() + 4 - (t.getUTCDay() || 7));
  return Math.ceil(((t - Date.UTC(t.getUTCFullYear(), 0, 1)) / 864e5 + 1) / 7);
}
// --print-week : numéro de semaine du projet (ou semaine ISO si startDate est absent), pour le workflow.
if (flag("print-week")) {
  console.log(week ?? isoWeek(reportDate));
  process.exit(0);
}

// ---------------------------------------------------------------- GitHub
function gh(args) {
  return JSON.parse(execFileSync("gh", args, { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 }));
}

function idsIn(text) {
  return [...new Set(String(text ?? "").match(ID_RE) ?? [])];
}

function closingIds(text) {
  const out = new Set();
  for (const m of String(text ?? "").matchAll(CLOSING_RE)) idsIn(m[1]).forEach((i) => out.add(i));
  return out;
}

const mergedThisWeek = new Set();
let prs = [];
if (!offline) {
  try {
    const fields = "number,title,body,headRefName,labels,mergedAt,url,state,isDraft";
    prs = [
      ...gh(["pr", "list", "--state", "merged", "--base", "main", "--limit", "300", "--json", fields]),
      ...gh(["pr", "list", "--state", "open", "--limit", "100", "--json", fields]),
    ];
  } catch (e) {
    console.warn("[warn] gh indisponible, statuts non recalculés :", e.message.split("\n")[0]);
  }
}

const links = new Map(); // id -> [{n, url, merged}]
for (const pr of prs) {
  const merged = pr.state === "MERGED";
  const labels = (pr.labels ?? []).map((l) => l.name.toLowerCase());
  const strong = new Set([...idsIn(pr.title), ...idsIn(pr.headRefName), ...closingIds(pr.body)]);
  const mentioned = new Set([...strong, ...idsIn(pr.body)]);
  for (const id of mentioned) {
    const t = byId.get(id);
    if (!t) continue;
    if (!links.has(id)) links.set(id, []);
    links.get(id).push({ n: pr.number, url: pr.url, merged });
    if (merged && strong.has(id)) {
      t.status = "Fait";
      t.doneAt = pr.mergedAt?.slice(0, 10) ?? t.doneAt;
      if (new Date(pr.mergedAt) >= weekStart) mergedThisWeek.add(id);
    } else if (t.status !== "Fait") {
      if (!merged && (labels.includes("blocked") || labels.includes("bloque"))) t.status = "Bloque";
      else if (t.status !== "Bloque" || merged) t.status = "En cours";
    }
  }
}
for (const t of tasks) {
  const l = links.get(t.id);
  if (l?.length) t.pr = [...new Set(l.map((x) => `#${x.n}`))].join(", ");
  if (!STATUSES.includes(t.status)) throw new Error(`Statut invalide pour ${t.id}: ${t.status}`);
}

// ---------------------------------------------------------------- retours d'équipe (issue)
const feedback = { 1: {}, 2: {}, 3: {}, 4: {} };
let feedbackIssue;
if (!offline) {
  try {
    const label = config.feedbackLabel ?? "weekly-feedback";
    const issues = gh(["issue", "list", "--label", label, "--state", "all", "--limit", "5", "--json", "number,title,url"]);
    feedbackIssue = issues.find((i) => week !== undefined && new RegExp(`semaine\\s*${week}\\b`, "i").test(i.title)) ?? issues[0];
    if (feedbackIssue) {
      const full = gh(["issue", "view", String(feedbackIssue.number), "--json", "comments"]);
      const handles = Object.fromEntries(
        Object.entries(config.members ?? {}).map(([m, v]) => [String(v.handle ?? "").replace(/^@/, "").toLowerCase(), m]),
      );
      for (const c of full.comments ?? []) {
        const body = c.body ?? "";
        const m = body.match(/^\s*(?:#+\s*)?(?:membre\s*|m)([1-4])\b/i);
        const member = m?.[1] ?? handles[(c.author?.login ?? "").toLowerCase()];
        if (!member) continue;
        const pick = (re) => body.match(re)?.[1]?.trim();
        feedback[member] = {
          done: pick(/accompli[^:\n]*:\s*([\s\S]*?)(?=\n\s*(?:blocages?|avis)[^:\n]*:|$)/i),
          blockers: pick(/blocages?[^:\n]*:\s*([\s\S]*?)(?=\n\s*(?:accompli|avis)[^:\n]*:|$)/i),
          opinion: pick(/avis[^:\n]*:\s*([\s\S]*?)(?=\n\s*(?:accompli|blocages?)[^:\n]*:|$)/i),
        };
      }
    }
  } catch (e) {
    console.warn("[warn] retours d'équipe non lus :", e.message.split("\n")[0]);
  }
}

// ---------------------------------------------------------------- calculs
const sprintTasks = tasks.filter((t) => t.sprint === sprint).sort((a, b) => a.id.localeCompare(b.id));
const count = (arr, s) => arr.filter((t) => t.status === s).length;
const done = count(sprintTasks, "Fait");
const pct = sprintTasks.length ? Math.round((done / sprintTasks.length) * 100) : 0;
const blocked = sprintTasks.filter((t) => t.status === "Bloque");
const weekInSprint = week !== undefined ? ((week - 1) % sprintLen) + 1 : undefined;
const expected = weekInSprint !== undefined ? Math.round((weekInSprint / sprintLen) * 100) : undefined;
const calendar =
  expected === undefined ? "[À définir : renseigner startDate dans docs/tracker/config.json]"
  : pct >= expected - 10 ? "Dans les temps"
  : pct >= expected - 25 ? "Léger retard"
  : "Retard important";
const global = blocked.length ? "🔴 Bloqué" : calendar.startsWith("Dans") ? "🟢 Dans les temps" : calendar.startsWith("[") ? "[🟢 / 🟡 / 🔴]" : "🟡 Légèrement en retard";
const feedbackCount = Object.values(feedback).filter((f) => f.done || f.blockers || f.opinion).length;
const ph = (m, k, label) => feedback[m][k] || `[${label} M${m}]`;

const summary = [
  ["Avancement du sprint", `${done}/${sprintTasks.length} Fait (${pct} %)`, `${count(sprintTasks, "En cours")} en cours, ${count(sprintTasks, "A faire")} à faire, ${blocked.length} bloquée(s).`],
  ["Calendrier (Planning)", calendar, expected === undefined ? "—" : `Semaine ${weekInSprint}/${sprintLen} du sprint : ${expected} % attendu, ${pct} % réalisé.`],
  ["Avancées de la semaine", mergedThisWeek.size ? `${mergedThisWeek.size} tâche(s) Fait` : "Aucune PR liée fusionnée", mergedThisWeek.size ? [...mergedThisWeek].sort().join(", ") : "Aucune tâche marquée Fait cette semaine."],
  ["Risques & Blocages", blocked.length ? "Élevé" : "[Faible / Modéré]", blocked.length ? blocked.map((t) => `${t.id} ${t.title}`).join(" ; ") : "[Aucun blocage remonté / À surveiller : …]"],
  ["Qualité & CI", "[À vérifier]", "[pnpm typecheck / pnpm build:web / CI sur main]"],
  ["Ressources & Équipe", `${feedbackCount}/4 retours reçus`, feedbackIssue ? `Retours collectés dans ${feedbackIssue.url}` : "[Retours à collecter]"],
];

const memberRows = [1, 2, 3, 4].map((m) => {
  const mem = data.members[m];
  return [
    `Membre ${m} — ${mem.role}\n(${mem.paths})`,
    ph(m, "done", "À remplir par"),
    ph(m, "blockers", "À remplir par"),
    ph(m, "opinion", "Avis de"),
  ];
});

const checklist = [
  "Toutes les Pull Requests de la semaine sont revues et mergées sur main",
  "Le build et le contrôle de type passent sans erreur (pnpm typecheck & pnpm build:web)",
  "Les 4 membres ont rempli leur ligne dans la section \"Avis & Retours de l'équipe\"",
  "Les blocages et besoins R&D sont remontés dans le résumé ci-dessous",
];

const header = [
  ["Nom du projet :", "RepoAudit (Audit Sécurité & Supply Chain)", "Période du rapport :", `Semaine ${week ?? "[N°]"} — ${week ? fmt(weekStart) : "[JJ/MM/AAAA]"} au ${week ? fmt(reportDate) : "[JJ/MM/AAAA]"}`],
  ["Pôle / Club :", "SecuriNets FST — Pôle R&D", "Sprint actif :", `Sprint ${sprint} — ${sprintTasks[0]?.sprintTitle ?? ""} (Livraison : ${sprintTasks[0]?.targetWeek ?? "[Date]"})`],
  ["Destinataire :", "Chef du Pôle Recherche & Développement", "Date du rapport :", `Samedi ${fmt(reportDate)}`],
];

// ---------------------------------------------------------------- sorties
fs.mkdirSync(outDir, { recursive: true });
const sorted = [...tasks].sort((a, b) => a.id.localeCompare(b.id));

// CSV (UTF-8 avec BOM, ouvrable dans Excel et importable dans Google Sheets)
const csvCell = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
const csvHead = ["ID", "Sprint", "Semaine cible", "Membre", "Rôle", "Chemins", "Tâche", "Description", "Statut", "PR / Issue", "Livré le", "Note d'audit"];
const csv = [csvHead, ...sorted.map((t) => [t.id, t.sprint, t.targetWeek, `M${t.member}`, t.role, t.ownedPaths, t.title, t.description, t.status, t.pr, t.doneAt ?? "", t.note])]
  .map((r) => r.map(csvCell).join(","))
  .join("\n");
fs.writeFileSync(path.join(outDir, "tracker.csv"), "﻿" + csv + "\n");

// Markdown
const mdTable = (head, rows) =>
  [`| ${head.join(" | ")} |`, `| ${head.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${r.map((c) => String(c).replaceAll("\n", "<br>").replaceAll("|", "\\|")).join(" | ")} |`)].join("\n");
const md = [
  "# Rapport d'avancement hebdomadaire — RepoAudit",
  "*SecuriNets FST • Pôle R&D*",
  "",
  mdTable(header[0], header.slice(1)),
  "",
  `**Statut global :** ${global}`,
  "",
  "## Checklist de vérification du samedi (usage interne avant envoi)",
  mdTable(["Statut", "Point de contrôle"], checklist.map((c) => ["☐", c])),
  "",
  "## Résumé de l'état du projet",
  mdTable(["Domaine", "État actuel", "Résumé"], summary),
  "",
  `## Suivi des tâches du Sprint ${sprint}`,
  mdTable(["ID", "Tâche & Pôle", "État", "Objectif", "Livraison prévue", "Livraison réelle", "PR"], sprintTasks.map((t) => [t.id, `${t.title} (M${t.member})`, t.status, t.description, t.targetWeek, t.doneAt ?? "—", t.pr || "—"])),
  "",
  "## Avis & Retours des membres de l'équipe",
  mdTable(["Pôle / Membre", "Accompli cette semaine", "Blocages / Besoins", "Avis personnel"], memberRows),
  "",
].join("\n");
fs.writeFileSync(path.join(outDir, "rapport-hebdo.md"), md);

// DOCX (optionnel)
let docxWritten = false;
try {
  const { Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell, WidthType, BorderStyle, ShadingType, AlignmentType, VerticalAlign } = require("docx");
  const W = 10540, BLUE = "1B4965", INK = "111111", FONT = "Arial";
  const line = { style: BorderStyle.SINGLE, size: 8, color: "000000" };
  const borders = { top: line, bottom: line, left: line, right: line, insideHorizontal: line, insideVertical: line };
  const run = (text, o = {}) => new TextRun({ text, font: FONT, size: o.size || 20, bold: !!o.bold, color: o.color || INK });
  const cell = (text, width, o = {}) =>
    new TableCell({
      width: { size: width, type: WidthType.DXA },
      shading: o.fill ? { fill: o.fill, type: ShadingType.CLEAR, color: "auto" } : undefined,
      margins: { top: 70, bottom: 70, left: 100, right: 100 },
      verticalAlign: VerticalAlign.CENTER,
      children: String(text).split("\n").map((t) => new Paragraph({ spacing: { before: 0, after: 0 }, children: [run(t, o)] })),
    });
  const head = (labels, w, size) => new TableRow({ tableHeader: true, cantSplit: true, children: labels.map((l, i) => cell(l, w[i], { fill: BLUE, bold: true, color: "FFFFFF", size })) });
  const body = (vals, w, size) => new TableRow({ cantSplit: true, children: vals.map((v, i) => cell(v, w[i], { fill: "FFFFFF", size })) });
  const table = (w, rows) => new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: w, borders, rows });
  const h = (t) => new Paragraph({ keepNext: true, spacing: { before: 300, after: 140 }, children: [run(t, { size: 24, bold: true, color: BLUE })] });

  const hW = [2300, 3070, 2300, 2870];
  const headerTable = table(hW, header.map((r) => new TableRow({ cantSplit: true, children: r.map((v, i) => (i % 2 === 0 ? cell(v, hW[i], { fill: BLUE, bold: true, color: "FFFFFF" }) : cell(v, hW[i], { fill: "FFFFFF" }))) })));
  const cW = [1800, 8740], sW = [2600, 2600, 5340], tW = [1150, 2650, 1000, 2300, 1050, 1200, 1190], mW = [2600, 2800, 2600, 2540];

  const doc = new Document({
    styles: { default: { document: { run: { font: FONT, size: 20, color: INK } } } },
    sections: [{
      properties: { page: { size: { width: 12240, height: 15840 }, margin: { top: 850, bottom: 850, left: 850, right: 850 } } },
      children: [
        new Paragraph({ alignment: AlignmentType.RIGHT, spacing: { before: 0, after: 60 }, children: [run("SecuriNets FST • Pôle R&D", { size: 18, bold: true, color: BLUE })] }),
        new Paragraph({ spacing: { before: 0, after: 120 }, children: [run("Rapport d'avancement hebdomadaire — RepoAudit", { size: 38, bold: true })] }),
        new Paragraph({ spacing: { before: 0, after: 160 }, children: [run(`Statut global : ${global}`, { size: 22, bold: true })] }),
        headerTable,
        h("Checklist de vérification du samedi (usage interne avant envoi)"),
        table(cW, [head(["Statut [☐ / ☑]", "Point de contrôle avant envoi au Chef du Pôle R&D"], cW, 20), ...checklist.map((c) => body(["☐", c], cW, 20))]),
        h("Résumé de l'état du projet"),
        table(sW, [head(["Domaine", "État actuel", "Résumé"], sW, 20), ...summary.map((r) => body(r, sW, 20))]),
        h(`Suivi des tâches du Sprint ${sprint}`),
        table(tW, [head(["ID", "Tâche & Pôle", "État", "Objectif", "Livraison prévue", "Livraison réelle", "PR"], tW, 18), ...sprintTasks.map((t) => body([t.id, `${t.title} (M${t.member})`, t.status, t.description, t.targetWeek, t.doneAt ?? "—", t.pr || "—"], tW, 18))]),
        h("Avis & Retours des membres de l'équipe (à remplir chaque vendredi/samedi)"),
        table(mW, [head(["Pôle / Membre", "Accompli cette semaine", "Blocages / Besoins", "Avis personnel sur l'avancement"], mW, 20), ...memberRows.map((r) => body(r, mW, 20))]),
        new Paragraph({ spacing: { before: 0, after: 120 }, children: [] }),
      ],
    }],
  });
  fs.writeFileSync(path.join(outDir, "rapport-hebdo.docx"), await Packer.toBuffer(doc));
  docxWritten = true;
} catch (e) {
  console.warn("[warn] .docx non généré (paquet `docx` absent ?) :", e.message.split("\n")[0]);
}

// Persistance de l'état résolu
if (persist) {
  fs.writeFileSync(path.join(trackerDir, "tasks.json"), JSON.stringify(data, null, 2) + "\n");
}

console.log(JSON.stringify({
  sprint, week, done: `${done}/${sprintTasks.length}`, mergedThisWeek: [...mergedThisWeek], outDir, docx: docxWritten, persisted: persist,
}));
