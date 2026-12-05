import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..", "..", "..");

const pages = readdirSync(root)
  .filter((name) => name.endsWith(".html"))
  .sort();

function attr(tag, name) {
  const match = tag.match(new RegExp(`${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, "i"));
  return match ? (match[2] ?? match[3] ?? match[4] ?? "") : "";
}

function hasAttr(tag, name) {
  return new RegExp(`\\b${name}\\b`, "i").test(tag);
}

function stripUrl(value) {
  return value.split("#")[0].split("?")[0];
}

const localLinks = new Map();
const missingLinks = [];
const externalAssets = new Map();
const forms = [];
const pageChecks = [];

for (const page of pages) {
  const html = readFileSync(join(root, page), "utf8");
  const tags = [...html.matchAll(/<(?:a|link|script|img)\b[^>]*>/gi)].map((m) => m[0]);
  for (const tag of tags) {
    for (const name of ["href", "src"]) {
      if (!hasAttr(tag, name)) continue;
      const value = attr(tag, name).trim();
      if (!value || value.startsWith("#")) continue;
      if (/^(https?:|mailto:|tel:|data:|javascript:)/i.test(value)) {
        if (/^https?:/i.test(value)) {
          const key = value.split("?")[0];
          externalAssets.set(key, (externalAssets.get(key) || 0) + 1);
        }
        continue;
      }
      const target = stripUrl(value);
      if (!target) continue;
      const list = localLinks.get(target) || [];
      list.push(page);
      localLinks.set(target, list);
      if (!existsSync(join(root, target))) missingLinks.push({ page, target });
    }
  }

  const formMatches = [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/gi)];
  for (const match of formMatches) {
    const openTag = match[0].slice(0, match[0].indexOf(">") + 1);
    const body = match[1];
    const fields = [];
    for (const fieldMatch of body.matchAll(/<(input|select|textarea)\b[^>]*>/gi)) {
      const tag = fieldMatch[0];
      const type = fieldMatch[1].toLowerCase() === "input" ? (attr(tag, "type") || "text").toLowerCase() : fieldMatch[1].toLowerCase();
      const name = attr(tag, "name") || attr(tag, "id") || "";
      fields.push({
        name,
        type,
        required: hasAttr(tag, "required"),
        minlength: attr(tag, "minlength"),
        maxlength: attr(tag, "maxlength"),
        min: attr(tag, "min"),
        max: attr(tag, "max"),
        placeholder: attr(tag, "placeholder"),
      });
    }
    forms.push({ page, action: attr(openTag, "action"), method: (attr(openTag, "method") || "get").toLowerCase(), fields });
  }

  pageChecks.push({
    page,
    lang: /<html\b[^>]*\blang=/i.test(html),
    charset: /<meta\b[^>]*charset=/i.test(html),
    viewport: /<meta\b[^>]*name=["']viewport["']/i.test(html),
    title: /<title>[^<]+<\/title>/i.test(html),
    appJs: /<script\b[^>]*src=["']app\.js["']/i.test(html),
    tailwindCdn: /cdn\.tailwindcss\.com/i.test(html),
    inlineScript: /<script(?![^>]*\bsrc=)[^>]*>[\s\S]*?<\/script>/i.test(html),
    inlineStyle: /<style\b/i.test(html),
  });
}

const appJs = existsSync(join(root, "app.js")) ? readFileSync(join(root, "app.js"), "utf8") : "";
const storageKeys = [...appJs.matchAll(/["'](dulces-delicias-[a-z-]+)["']/gi)].map((m) => m[1]);
const seedBlock = appJs.match(/const seedProducts = \[([\s\S]*?)\];/);
const seedProducts = seedBlock
  ? [...seedBlock[1].matchAll(/\{\s*id:\s*"([^"]+)",\s*name:\s*"([^"]+)"[\s\S]*?price:\s*([\d.]+)[\s\S]*?stock:\s*(\d+)/g)].map((m) => ({
      id: m[1],
      name: m[2],
      price: Number(m[3]),
      stock: Number(m[4]),
    }))
  : [];

const expectedBackend = [
  "package.json",
  "package-lock.json",
  "docker-compose.yml",
  "Dockerfile",
  "src/app.js",
  "src/config",
  "migrations",
  "views",
  "public",
  ".env.example",
];
const backendState = expectedBackend.map((path) => ({ path, exists: existsSync(join(root, path)) }));

const contradictions = [
  ["PayPal", /paypal/i],
  ["CLABE", /clabe/i],
  ["SPEI", /spei/i],
  ["Pago con tarjeta en línea", /tarjeta en línea|tarjeta en linea/i],
  ["Costo de envío $35", /\$35(?:\.00)?|costo de envío|envío<\/dt>|data-order-shipping/i],
  ["Efectivo", /efectivo/i],
  ["Cancelado / cancelación", /\bCancelado\b|cancelación|cancelacion/],
  ["Promoción 2x1", /2x1/i],
  ["Pago aprobado / pagado", /pago fue aprobado|pagado/i],
  ["Credenciales demo antiguas", /jose@gmail\.com|admin@dulcesdelicias\.com|Admin123!|prueba123/],
];
const contradictionHits = [];
for (const page of [...pages, "app.js"]) {
  const text = page === "app.js" ? appJs : readFileSync(join(root, page), "utf8");
  for (const [label, regex] of contradictions) {
    if (regex.test(text)) contradictionHits.push({ label, page });
  }
}

const storageState = [...new Set(storageKeys)].sort();
const lines = [];
lines.push("# Verificación estática de la sesión 01");
lines.push("");
lines.push(`Raíz: \`${root}\``);
lines.push(`Páginas HTML: ${pages.length}`);
lines.push("");
lines.push("## Archivos y enlaces locales");
lines.push("");
lines.push(`- Enlaces/recursos locales distintos: ${localLinks.size}`);
lines.push(`- Enlaces locales roto(s): ${missingLinks.length}`);
if (missingLinks.length) {
  for (const item of missingLinks) lines.push(`  - \`${item.page}\` → \`${item.target}\``);
} else {
  lines.push("- Resultado: todos los enlaces locales apuntan a archivos existentes.");
}
lines.push("");
lines.push("## Recursos externos");
lines.push("");
for (const [url, count] of [...externalAssets.entries()].sort()) lines.push(`- ${url} (${count} referencia(s))`);
lines.push("");
lines.push("## Formularios detectados");
lines.push("");
lines.push("| Página | Acción | Método | Campos |");
lines.push("|---|---|---|---|");
for (const form of forms) {
  const fields = form.fields.map((f) => `${f.name || "(sin nombre)"}:${f.type}${f.required ? "*" : ""}`).join(", ");
  lines.push(`| ${form.page} | ${form.action || "(sin acción)"} | ${form.method} | ${fields || "(sin campos)"} |`);
}
lines.push("");
lines.push("## Estado del stack backend");
lines.push("");
for (const item of backendState) lines.push(`- ${item.exists ? "OK" : "FALTA"} \`${item.path}\``);
lines.push("");
lines.push("## Persistencia actual (app.js)");
lines.push("");
lines.push(`- Claves de localStorage: ${storageState.length ? storageState.map((k) => `\`${k}\``).join(", ") : "(ninguna)"}`);
lines.push(`- Productos semilla: ${seedProducts.length}`);
for (const product of seedProducts) lines.push(`  - ${product.id} · ${product.name} · $${product.price.toFixed(2)} · stock ${product.stock}`);
lines.push("");
lines.push("## Señales que contradicen las reglas acordadas");
lines.push("");
if (contradictionHits.length) {
  const grouped = new Map();
  for (const hit of contradictionHits) {
    const list = grouped.get(hit.label) || [];
    list.push(hit.page);
    grouped.set(hit.label, list);
  }
  for (const [label, files] of grouped) lines.push(`- ${label}: ${[...new Set(files)].join(", ")}`);
} else {
  lines.push("- Sin coincidencias.");
}
lines.push("");
lines.push("## Comprobaciones por página");
lines.push("");
lines.push("| Página | lang | charset | viewport | title | app.js | Tailwind CDN | script inline | style inline |");
lines.push("|---|---|---|---|---|---|---|---|---|");
for (const check of pageChecks) {
  const mark = (value) => (value ? "sí" : "no");
  lines.push(`| ${check.page} | ${mark(check.lang)} | ${mark(check.charset)} | ${mark(check.viewport)} | ${mark(check.title)} | ${mark(check.appJs)} | ${mark(check.tailwindCdn)} | ${mark(check.inlineScript)} | ${mark(check.inlineStyle)} |`);
}
lines.push("");
lines.push("## Resultado");
lines.push("");
const fatal = missingLinks.length > 0 || pageChecks.some((p) => !p.lang || !p.charset || !p.viewport || !p.title);
lines.push(fatal ? "FALLO: hay enlaces rotos o páginas sin metadatos básicos." : "OK: no hay enlaces locales rotos ni páginas sin metadatos básicos.");
lines.push("");
lines.push("Las señales de contradicción son esperadas en la demo y se resuelven en las sesiones 03 a 07; no bloquean la sesión 02.");

console.log(lines.join("\n"));
