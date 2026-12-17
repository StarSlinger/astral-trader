"use strict";

/* Loads the same nwot package into Pyodide and answers /api calls in the page. */

const PYODIDE_BASE = "https://cdn.jsdelivr.net/pyodide/v0.28.2/full/";
const STORE_KEY = "astral-trader-save";
const OFFLINE = "Astral Trader could not reach the Python runtime. Check the connection and reload the page.";

(async function () {
  try {
    await loadScript(PYODIDE_BASE + "pyodide.js");
    if (typeof loadPyodide !== "function") {
      throw new Error(OFFLINE);
    }
    const pyodide = await loadPyodide({
      indexURL: PYODIDE_BASE,
      stdout: function () {},
      stderr: function (line) {
        window.__astralFault = (window.__astralFault || "") + line + "\n";
      },
    });
    const bundleUrl = new URL("nwot-bundle.json", document.baseURI);
    const response = await fetch(bundleUrl);
    if (!response.ok) throw new Error(OFFLINE);
    const bundle = await response.json();
    installBundle(pyodide, bundle);
    const store = readStore();
    pyodide.globals.set("astral_files_json", JSON.stringify(store.files || {}));
    await pyodide.runPythonAsync(
      "import sys\n" +
      "if '/astral' not in sys.path:\n" +
      "    sys.path.insert(0, '/astral')\n" +
      "from nwot.web.static_bridge import start, handle as astral_handle\n" +
      "start('/astral/saves', astral_files_json)\n"
    );
    window.astralStaticApi = function (method, path, body) {
      return callGame(pyodide, method, path, body);
    };
    window.dispatchEvent(new Event("astral-ready"));
  } catch (err) {
    window.__astralFault = (err && err.stack) || String(err);
    fail(OFFLINE);
  }
})();

function loadScript(src) {
  return new Promise(function (resolve, reject) {
    const script = document.createElement("script");
    script.src = src;
    script.onload = function () { resolve(); };
    script.onerror = function () { reject(new Error(OFFLINE)); };
    document.head.appendChild(script);
  });
}

function installBundle(pyodide, bundle) {
  const fs = pyodide.FS;
  const files = (bundle && bundle.files) || {};
  Object.keys(files).forEach(function (rel) {
    const full = "/astral/" + rel;
    mkdirp(fs, full.slice(0, full.lastIndexOf("/")));
    fs.writeFile(full, files[rel]);
  });
}

function mkdirp(fs, dir) {
  const parts = String(dir).split("/").filter(Boolean);
  let cur = "";
  parts.forEach(function (part) {
    cur += "/" + part;
    try {
      fs.mkdir(cur);
    } catch (_err) {
      /* The folder is already there. */
    }
  });
}

function readStore() {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return { sid: "", files: {} };
    const data = JSON.parse(raw);
    if (!data || typeof data !== "object") return { sid: "", files: {} };
    return { sid: String(data.sid || ""), files: data.files || {} };
  } catch (_err) {
    return { sid: "", files: {} };
  }
}

function writeStore(sid, files) {
  localStorage.setItem(STORE_KEY, JSON.stringify({ sid: sid || "", files: files || {} }));
}

async function callGame(pyodide, method, path, body) {
  const store = readStore();
  const route = splitRoute(path);
  pyodide.globals.set("astral_method", method);
  pyodide.globals.set("astral_path", route.pathname);
  pyodide.globals.set("astral_query", JSON.stringify(route.query));
  pyodide.globals.set("astral_body", body === undefined ? "" : JSON.stringify(body));
  pyodide.globals.set("astral_sid", store.sid || "");
  const raw = await pyodide.runPythonAsync(
    "astral_handle(astral_method, astral_path, astral_query, astral_body, astral_sid)"
  );
  const result = JSON.parse(raw);
  if (result.body && result.body.fault) window.__astralFault = result.body.fault;
  try {
    writeStore(result.sid || "", result.files || {});
  } catch (_err) {
    const err = new Error("This browser could not keep the save.");
    err.data = result.body || {};
    throw err;
  }
  if (result.status >= 400) {
    const err = new Error((result.body && result.body.error) || "The game could not do that.");
    err.data = result.body || {};
    throw err;
  }
  return result.body;
}

function splitRoute(path) {
  const text = String(path || "");
  const mark = text.indexOf("?");
  const pathname = mark === -1 ? text : text.slice(0, mark);
  const query = {};
  if (mark !== -1) {
    const params = new URLSearchParams(text.slice(mark + 1));
    params.forEach(function (value, key) {
      if (!query[key]) query[key] = [];
      query[key].push(value);
    });
  }
  return { pathname: pathname, query: query };
}

function fail(message) {
  const splash = document.getElementById("splash");
  const text = document.getElementById("splash-text");
  if (splash) splash.dataset.hold = "1";
  if (text) text.textContent = message;
  window.dispatchEvent(new CustomEvent("astral-failed", { detail: message }));
}
