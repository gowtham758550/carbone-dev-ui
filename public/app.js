const STORAGE_KEY = "carbone-dev-ui-api-key";
const STORAGE_TPL = "carbone-dev-ui-template-id";

const $ = (id) => document.getElementById(id);

const apiKeyEl = $("apiKey");
const templateSelect = $("templateSelect");
const templateIdEl = $("templateId");
const templateStatus = $("templateStatus");
const htmlInput = $("htmlInput");
const jsonData = $("jsonData");
const logEl = $("log");
const downloadEl = $("download");

htmlInput.value = `<html><body>
  <h1>Carbone test</h1>
  <p>Generated at ${new Date().toISOString()}</p>
</body></html>`;

const savedKey = localStorage.getItem(STORAGE_KEY);
if (savedKey) apiKeyEl.value = savedKey;

const savedTpl = localStorage.getItem(STORAGE_TPL);
if (savedTpl) templateIdEl.value = savedTpl;

templateSelect.addEventListener("change", () => {
  if (templateSelect.value) {
    templateIdEl.value = templateSelect.value;
    localStorage.setItem(STORAGE_TPL, templateSelect.value);
  }
});

templateIdEl.addEventListener("change", () => {
  if (templateIdEl.value) localStorage.setItem(STORAGE_TPL, templateIdEl.value);
});

$("saveKey").addEventListener("click", () => {
  const key = apiKeyEl.value.trim();
  if (!key) {
    setStatus(templateStatus, "Enter an API key first", true);
    return;
  }
  localStorage.setItem(STORAGE_KEY, key);
  setStatus(templateStatus, "API key saved in this browser", false);
});

$("loadTemplates").addEventListener("click", () => loadTemplates());
$("htmlRender").addEventListener("click", () => renderHtml());
$("tplRender").addEventListener("click", () => renderTemplate());
$("fileRender").addEventListener("click", () => renderFile());

function getKey() {
  const key = apiKeyEl.value.trim();
  if (!key) throw new Error("Set your Carbone API key in Configuration");
  return key;
}

function headers() {
  return { "X-Carbone-Api-Key": getKey(), "Content-Type": "application/json" };
}

function setStatus(el, msg, isError) {
  el.textContent = msg;
  el.className = "status" + (isError ? " err" : msg ? " ok" : "");
}

function log(msg) {
  logEl.textContent = msg;
}

function hideDownload() {
  if (downloadEl.href) URL.revokeObjectURL(downloadEl.href);
  downloadEl.classList.add("hidden");
  downloadEl.removeAttribute("href");
}

function offerDownload(blob, filename) {
  hideDownload();
  const url = URL.createObjectURL(blob);
  downloadEl.href = url;
  downloadEl.download = filename;
  downloadEl.textContent = `Download ${filename}`;
  downloadEl.classList.remove("hidden");
}

function filenameFromDisposition(header, fallback) {
  if (!header) return fallback;
  const m = header.match(/filename[*]?=(?:UTF-8''|"?)([^";]+)/i);
  return m ? decodeURIComponent(m[1].replace(/"/g, "")) : fallback;
}

async function loadTemplates() {
  hideDownload();
  setStatus(templateStatus, "Loading…", false);
  try {
    const resp = await fetch("/api/templates?limit=100", { headers: headers() });
    const ct = resp.headers.get("content-type") ?? "";
    if (!resp.ok) {
      const err = ct.includes("json") ? JSON.stringify(await resp.json()) : await resp.text();
      throw new Error(`${resp.status}: ${err.slice(0, 300)}`);
    }
    const json = await resp.json();
    const items = normalizeTemplateList(json);
    templateSelect.innerHTML = '<option value="">— select template —</option>';
    for (const t of items) {
      const id = t.versionId ?? t.id;
      const label = [t.name || "Unnamed", t.type || "", id?.slice(0, 12)].filter(Boolean).join(" · ");
      const opt = document.createElement("option");
      opt.value = id;
      opt.textContent = label;
      templateSelect.appendChild(opt);
    }
    setStatus(templateStatus, `${items.length} template(s) loaded`, false);
  } catch (err) {
    setStatus(templateStatus, err instanceof Error ? err.message : String(err), true);
  }
}

function normalizeTemplateList(json) {
  if (Array.isArray(json)) return json;
  if (Array.isArray(json?.data)) return json.data;
  if (Array.isArray(json?.templates)) return json.templates;
  if (Array.isArray(json?.data?.templates)) return json.data.templates;
  if (Array.isArray(json?.data?.data)) return json.data.data;
  return [];
}

async function postRender(url, body, defaultName) {
  hideDownload();
  log("Rendering…");
  const resp = await fetch(url, { method: "POST", headers: headers(), body: JSON.stringify(body) });
  const ct = resp.headers.get("content-type") ?? "";

  if (!resp.ok) {
    const err = ct.includes("json") ? JSON.stringify(await resp.json()) : await resp.text();
    throw new Error(`${resp.status}: ${err.slice(0, 400)}`);
  }

  if (ct.includes("application/json")) {
    const j = await resp.json();
    throw new Error(`Expected file, got JSON: ${JSON.stringify(j).slice(0, 300)}`);
  }

  const blob = await resp.blob();
  const name = filenameFromDisposition(resp.headers.get("content-disposition"), defaultName);
  offerDownload(blob, name);
  log(`OK — ${name} (${blob.size} bytes, ${ct})`);
}

async function renderHtml() {
  try {
    const convertTo = $("htmlFormat").value;
    const b64 = btoa(unescape(encodeURIComponent(htmlInput.value)));
    await postRender("/api/render/template", { template: b64, convertTo, data: {} }, `output.${convertTo}`);
  } catch (err) {
    log(`Error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function renderTemplate() {
  try {
    const id = templateIdEl.value.trim() || templateSelect.value;
    if (!id) throw new Error("Select or enter a template ID");
    const convertTo = $("tplFormat").value;
    let data;
    try {
      data = JSON.parse(jsonData.value);
    } catch {
      throw new Error("JSON data is invalid");
    }
    await postRender(`/api/render/${encodeURIComponent(id)}`, { data, convertTo }, `output.${convertTo}`);
  } catch (err) {
    log(`Error: ${err instanceof Error ? err.message : String(err)}`);
  }
}

async function renderFile() {
  try {
    const file = $("fileInput").files?.[0];
    if (!file) throw new Error("Choose a source file");
    const convertTo = $("fileFormat").value;
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    let binary = "";
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    const template = btoa(binary);
    const ext = file.name.includes(".") ? file.name.split(".").pop() : "bin";
    await postRender(
      "/api/render/template",
      { template, convertTo, data: {} },
      `converted.${convertTo || ext}`,
    );
  } catch (err) {
    log(`Error: ${err instanceof Error ? err.message : String(err)}`);
  }
}
