// --- API helper (adds nice errors + JSON/text fallback) ---
async function j(path, opts = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...opts,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text);
  }
  const ct = res.headers.get("content-type") || "";
  return ct.includes("application/json") ? res.json() : res.text();
}

// Refs
// health element is injected by Navigation.js; query it at update time instead of at module load
function getHealthEl() {
  return document.getElementById("health");
}
const devicesEl = document.getElementById("devices");
const virtualsEl = document.getElementById("virtuals");
const solidVirtualSel = document.getElementById("solid-virtual");

// Global caches to avoid race conditions
window.__DEVICES = window.__DEVICES || [];
window.__VIRTUALS = window.__VIRTUALS || [];

// Main refresh (devices, virtuals, health)
async function refresh() {
  try {
    const h = await j("/api/health");
    const el = getHealthEl();
    if (el) {
      el.textContent = "healthy";
      el.className = "status ok";
    }
  } catch {
    const el = getHealthEl();
    if (el) {
      el.textContent = "unreachable";
      el.className = "status bad";
    }
  }

  const [devices, virtuals] = await Promise.all([
    j("/api/devices"),
    j("/api/virtuals"),
  ]);
  window.__DEVICES = devices;
  window.__VIRTUALS = virtuals;

  // devices list
  devicesEl.innerHTML = devices
    .map(
      (d) => `
      <div class="item">
        <div>
          <strong>${d.name}</strong> <span class="badge">(${d.id})</span><br>
          <span class="badge">${d.ip}</span> · <span class="badge">${d.numLeds} LEDs</span>
        </div>
        <div class="actions">
          <button data-edit-device="${d.id}">Edit</button>
          <button data-del-device="${d.id}">Delete</button>
        </div>
      </div>`
    )
    .join("");

  // device delete
  devicesEl.querySelectorAll("[data-del-device]").forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm("Delete device " + btn.dataset.delDevice + "?")) return;
      await j("/api/devices/" + btn.dataset.delDevice, { method: "DELETE" });
      refresh();
    };
  });

  // device edit
  devicesEl.querySelectorAll("[data-edit-device]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.editDevice;
      const d =
        (window.__DEVICES || []).find((x) => x.id === id) ||
        (await j(`/api/devices/${id}`));
      const form = document.getElementById("device-form");
      form.dataset.editing = id; // flag edit mode
      form.querySelector('[name="id"]').value = d.id;
      form.querySelector('[name="id"]').disabled = true;
      form.querySelector('[name="name"]').value = d.name || d.id;
      form.querySelector('[name="ip"]').value = d.ip;
      form.querySelector('[name="numLeds"]').value = d.numLeds;
    };
  });

  // virtuals list
  virtualsEl.innerHTML = virtuals
    .map((v) => {
      const total = (v.segments || []).reduce(
        (a, s) => a + (s.stop - s.start),
        0
      );
      const segs = (v.segments || [])
        .map((s) => `${s.deviceId}[${s.start}-${s.stop})`)
        .join(", ");
      return `
        <div class="item">
          <div>
            <strong>${v.name}</strong> <span class="badge">(${v.id})</span><br>
            <span class="badge">${total} LEDs</span> · <span class="badge">${segs}</span>
          </div>
          <div class="actions">
            <button data-edit-virtual="${v.id}">Edit</button>
            <button data-del-virtual="${v.id}">Delete</button>
          </div>
        </div>`;
    })
    .join("");

  // virtual delete
  virtualsEl.querySelectorAll("[data-del-virtual]").forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm("Delete virtual " + btn.dataset.delVirtual + "?")) return;
      await j("/api/virtuals/" + btn.dataset.delVirtual, { method: "DELETE" });
      refresh();
    };
  });

  // virtual edit
  virtualsEl.querySelectorAll("[data-edit-virtual]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.editVirtual;
      const v =
        (window.__VIRTUALS || []).find((x) => x.id === id) ||
        (await j(`/api/virtuals/${id}`));
      const form = document.getElementById("virtual-form");
      form.dataset.editing = id;
      form.querySelector('[name="id"]').value = v.id;
      form.querySelector('[name="id"]').disabled = true;
      form.querySelector('[name="name"]').value = v.name || v.id;
      // rebuild segments
      segWrap.innerHTML = "";
      v.segments.forEach((s) =>
        addSegRow({ deviceId: s.deviceId, start: s.start, stop: s.stop })
      );
    };
  });

  // solid virtual select
  solidVirtualSel.innerHTML = virtuals
    .map((v) => `<option value="${v.id}">${v.name} (${v.id})</option>`)
    .join("");

  // Repopulate Effects panel targets after every refresh
  if (typeof populateEffects === "function") {
    try {
      await populateEffects();
    } catch {}
  }

  // Scenes/Schedules refresh lists
  if (typeof loadScenes === "function") loadScenes();
  if (typeof loadSchedules === "function") loadSchedules();
}

// Device form (create or update)
document.getElementById("device-form").onsubmit = async (e) => {
  e.preventDefault();
  const form = e.target;
  const fd = new FormData(form);
  const body = Object.fromEntries(fd.entries());
  body.numLeds = Number(body.numLeds);

  const editingId = form.dataset.editing;
  if (editingId) {
    await j(`/api/devices/${editingId}`, {
      method: "PUT",
      body: JSON.stringify({
        name: body.name,
        ip: body.ip,
        numLeds: body.numLeds,
      }),
    });
    delete form.dataset.editing;
    form.querySelector('[name="id"]').disabled = false;
  } else {
    await j("/api/devices", { method: "POST", body: JSON.stringify(body) });
  }
  form.reset();
  refresh();
};

// Segments builder
const segWrap = document.getElementById("segments");
document.getElementById("add-seg").onclick = () => addSegRow();

async function addSegRow(data = { deviceId: "", start: "", stop: "" }) {
  const devices = window.__DEVICES.length
    ? window.__DEVICES
    : await j("/api/devices");
  const div = document.createElement("div");
  div.className = "row";
  div.innerHTML = `
  <label>Segment</label>
  <div class="segment-row-grid">
        <select name="deviceId">
          ${devices
            .map(
              (d) =>
                `<option value="${d.id}" ${
                  d.id === data.deviceId ? "selected" : ""
                }>${d.name} (${d.id})</option>`
            )
            .join("")}
        </select>
        <input name="start" type="number" min="0" placeholder="start" value="${
          data.start
        }">
        <input name="stop" type="number" min="1" placeholder="stop" value="${
          data.stop
        }">
      </div>
    `;
  segWrap.appendChild(div);
}

// Virtual form (create or update)
document.getElementById("virtual-form").onsubmit = async (e) => {
  e.preventDefault();
  const form = e.target;
  const fd = new FormData(form);
  const id = fd.get("id");
  const name = fd.get("name");
  const rows = segWrap.querySelectorAll(".row");
  const segments = [];
  rows.forEach((r) => {
    const sel = r.querySelector('select[name="deviceId"]');
    const start = r.querySelector('input[name="start"]');
    const stop = r.querySelector('input[name="stop"]');
    if (sel && start && stop && sel.value) {
      segments.push({
        deviceId: sel.value,
        start: Number(start.value),
        stop: Number(stop.value),
      });
    }
  });
  const editingId = form.dataset.editing;

  if (editingId) {
    await j(`/api/virtuals/${editingId}`, {
      method: "PUT",
      body: JSON.stringify({ name, segments }),
    });
    delete form.dataset.editing;
    form.querySelector('[name="id"]').disabled = false;
  } else {
    await j("/api/virtuals", {
      method: "POST",
      body: JSON.stringify({ id, name, segments }),
    });
  }
  form.reset();
  segWrap.innerHTML = "";
  refresh();
};

// Solid color test → virtual
document.getElementById("solid-form").onsubmit = async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const virtualId = fd.get("virtualId");
  const color = fd.get("color"); // #rrggbb
  const v =
    window.__VIRTUALS.find((x) => x.id === virtualId) ||
    (await j("/api/virtuals")).find((x) => x.id === virtualId);
  if (!v) return alert("Virtual not found");
  const total = (v.segments || []).reduce((a, s) => a + (s.stop - s.start), 0);
  const r = parseInt(color.slice(1, 3), 16);
  const g = parseInt(color.slice(3, 5), 16);
  const b = parseInt(color.slice(5, 7), 16);
  const bytes = new Uint8Array(total * 3);
  for (let i = 0; i < total; i++) {
    bytes[i * 3] = r;
    bytes[i * 3 + 1] = g;
    bytes[i * 3 + 2] = b;
  }
  const rgbBase64 = btoa(String.fromCharCode(...bytes));
  await j("/api/send/virtual-frame", {
    method: "POST",
    body: JSON.stringify({ virtualId, rgbBase64 }),
  });
};

// ===================== Effects UI (dynamic params) =====================
const effectsSection = document.createElement("section");
effectsSection.innerHTML = `
  <h2>Effects</h2>
  <form id="effects-form" class="card">
    <div class="row">
      <label>Target</label>
      <div style="display:grid;grid-template-columns:120px 1fr;gap:8px;">
        <select name="targetType">
          <option value="device">Device</option>
          <option value="virtual">Virtual</option>
        </select>
        <select name="targetId" id="effect-target"></select>
      </div>
    </div>
    <div class="row">
      <label>Effect</label>
      <select name="effectId" id="effect-id"></select>
    </div>

    <div id="effect-params"></div>

    <div class="row" style="grid-template-columns:1fr 1fr;">
      <button type="submit">Apply</button>
      <button type="button" id="stop-effect">Stop</button>
    </div>
  </form>
  <p class="hint">Parameters shown adapt to the selected effect.</p>
`;
document.querySelector("main").appendChild(effectsSection);

let __EFFECTS = [];

function buildParamRow(field, value) {
  const wrap = document.createElement("div");
  wrap.className = "row";
  const id = `param-${field.key}`;
  let control = "";
  if (field.type === "color") {
    control = `<input id="${id}" name="${field.key}" type="color" value="${value}">`;
  } else if (field.type === "checkbox") {
    control = `<input id="${id}" name="${field.key}" type="checkbox" ${
      value ? "checked" : ""
    }>`;
  } else if (field.type === "select") {
    const opts = (field.options || [])
      .map((o) => `<option value="${o.value}">${o.label}</option>`)
      .join("");
    control = `<select id="${id}" name="${field.key}">${opts}</select>`;
  } else {
    const min = field.min != null ? `min="${field.min}"` : "";
    const max = field.max != null ? `max="${field.max}"` : "";
    const step = field.step != null ? `step="${field.step}"` : "";
    const val = value != null ? `value="${value}"` : "";
    control = `<input id="${id}" name="${field.key}" type="number" ${min} ${max} ${step} ${val}>`;
  }
  wrap.innerHTML = `
    <label>${field.label}${
    field.help ? ` <span class="hint">${field.help}</span>` : ""
  }</label>
    ${control}
  `;
  return wrap;
}

function renderParamsFor(effectId) {
  const paramsWrap = document.getElementById("effect-params");
  paramsWrap.innerHTML = "";
  const meta = __EFFECTS.find((e) => e.id === effectId);
  if (!meta) return;
  (meta.ui || []).forEach((field) => {
    const value = meta.params[field.key];
    paramsWrap.appendChild(buildParamRow(field, value));
  });
}

async function populateEffects() {
  const devices = window.__DEVICES.length
    ? window.__DEVICES
    : await j("/api/devices");
  const virtuals = window.__VIRTUALS.length
    ? window.__VIRTUALS
    : await j("/api/virtuals");
  __EFFECTS = await j("/api/effects");

  const tgt = document.getElementById("effect-target");
  const ttSel = document.querySelector(
    '#effects-form select[name="targetType"]'
  );

  function refreshTargets() {
    const isDevice = ttSel.value === "device";
    const data = isDevice ? devices : virtuals;
    if (!data || data.length === 0) {
      tgt.innerHTML = '<option value="">(no targets found)</option>';
      return;
    }
    tgt.innerHTML = data
      .map((x) => `<option value="${x.id}">${x.name} (${x.id})</option>`)
      .join("");
  }
  ttSel.onchange = refreshTargets;
  refreshTargets();

  const effSel = document.getElementById("effect-id");
  effSel.innerHTML = __EFFECTS
    .map((e) => `<option value="${e.id}">${e.name}</option>`)
    .join("");

  // initial param set
  renderParamsFor(effSel.value);
  effSel.onchange = () => renderParamsFor(effSel.value);
}

// Apply effect (reads dynamic params)
const effectsForm = document.getElementById("effects-form");
effectsForm.onsubmit = async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const targetType = (fd.get("targetType") || "").trim();
  const targetId = (fd.get("targetId") || "").trim();
  const effectId = (fd.get("effectId") || "").trim();
  if (!targetType || !targetId || !effectId) {
    alert("Please select Target Type, Target, and Effect.");
    return;
  }

  // collect using schema
  const meta = __EFFECTS.find((x) => x.id === effectId);
  const params = {};
  (meta?.ui || []).forEach((f) => {
    if (f.type === "checkbox")
      params[f.key] = effectsForm.querySelector(`[name="${f.key}"]`).checked;
    else if (f.type === "number") params[f.key] = Number(fd.get(f.key));
    else params[f.key] = fd.get(f.key);
  });

  await j("/api/effects/apply", {
    method: "POST",
    body: JSON.stringify({ targetType, targetId, effectId, params }),
  });
};

document.getElementById("stop-effect").onclick = async () => {
  const fd = new FormData(document.getElementById("effects-form"));
  const targetType = (fd.get("targetType") || "").trim();
  const targetId = (fd.get("targetId") || "").trim();
  if (!targetType || !targetId) {
    alert("Select a target to stop.");
    return;
  }
  await j("/api/effects/stop", {
    method: "POST",
    body: JSON.stringify({ targetType, targetId }),
  });
};

// ===================== Scheduler UI (with sceneId + edit) =====================
const schedSection = document.createElement("section");
schedSection.innerHTML = `
    <h2>Scheduler</h2>
    <form id="sched-form" class="card">
      <div class="row"><label>ID</label><input name="id" placeholder="sch-evening"></div>
      <div class="row"><label>Name</label><input name="name" placeholder="Evening Rainbow"></div>
      <div class="row"><label>Scene ID (optional)</label><input name="sceneId" placeholder="scene-relax"></div>
      <div class="row">
        <label>Target</label>
        <div style="display:grid;grid-template-columns:120px 1fr;gap:8px;">
          <select name="targetType">
            <option value="device">Device</option>
            <option value="virtual">Virtual</option>
          </select>
          <select name="targetId" id="sched-target"></select>
        </div>
      </div>
      <div class="row"><label>Effect</label><select name="effectId" id="sched-effect"></select></div>
      <div class="row"><label>Params (JSON)</label><input name="params" placeholder='{"brightness":0.8}'></div>
      <div class="row">
        <label>Mode</label>
        <select name="mode" id="sched-mode">
          <option value="once">Once</option>
          <option value="daily">Daily</option>
          <option value="interval">Interval</option>
        </select>
      </div>
      <div class="row mode-once"><label>Once At</label><input name="onceAt" type="datetime-local"></div>
      <div class="row mode-daily"><label>Daily Time</label><input name="dailyTime" type="time"></div>
      <div class="row mode-daily"><label>Days (0=Sun, comma)</label><input name="days" placeholder="0,1,2,3,4,5,6"></div>
      <div class="row mode-interval"><label>Every (sec)</label><input name="intervalSec" type="number" min="1" placeholder="1800"></div>
      <div class="row"><label>Duration (sec)</label><input name="durationSec" type="number" min="1" placeholder="30"></div>
      <div class="row"><label>Enabled</label><input name="enabled" type="checkbox" checked></div>
      <button type="submit">Save Schedule</button>
    </form>
    <div id="schedules" class="list"></div>
  `;
document.querySelector("main").appendChild(schedSection);

function toggleModeFields() {
  const mode = document.getElementById("sched-mode").value;
  document
    .querySelectorAll(".mode-once")
    .forEach((el) => (el.style.display = mode === "once" ? "grid" : "none"));
  document
    .querySelectorAll(".mode-daily")
    .forEach((el) => (el.style.display = mode === "daily" ? "grid" : "none"));
  document
    .querySelectorAll(".mode-interval")
    .forEach(
      (el) => (el.style.display = mode === "interval" ? "grid" : "none")
    );
}
document.getElementById("sched-mode").onchange = toggleModeFields;
toggleModeFields();

async function populateSchedulerDeps() {
  const devices = window.__DEVICES.length
    ? window.__DEVICES
    : await j("/api/devices");
  const virtuals = window.__VIRTUALS.length
    ? window.__VIRTUALS
    : await j("/api/virtuals");
  const effects = await j("/api/effects");
  const tgt = document.getElementById("sched-target");
  tgt.innerHTML =
    devices
      .map((x) => `<option value="${x.id}">${x.name} (${x.id})</option>`)
      .join("") +
    virtuals
      .map((x) => `<option value="${x.id}">[V] ${x.name} (${x.id})</option>`)
      .join("");
  const effSel = document.getElementById("sched-effect");
  effSel.innerHTML = effects
    .map((e) => `<option value="${e.id}">${e.name}</option>`)
    .join("");

  // Disable effect fields when sceneId is filled
  const form = document.getElementById("sched-form");
  function toggleEffectRows() {
    const hasScene = !!form.sceneId.value.trim();
    form.effectId.disabled = hasScene;
    form.params.disabled = hasScene;
    form.targetType.disabled = hasScene;
    form.targetId.disabled = hasScene;
  }
  form.sceneId.addEventListener("input", toggleEffectRows);
  toggleEffectRows();
}
populateSchedulerDeps();

document.getElementById("sched-form").onsubmit = async (e) => {
  e.preventDefault();
  const form = e.target;
  const fd = new FormData(form);
  const mode = fd.get("mode");
  const payload = {
    name: fd.get("name"),
    enabled: !!fd.get("enabled"),
    sceneId: (fd.get("sceneId") || "").trim() || undefined,
    targetType: fd.get("targetType"),
    targetId: fd.get("targetId"),
    effectId: fd.get("effectId"),
    params: (() => {
      try {
        return JSON.parse(fd.get("params") || "{}");
      } catch {
        return {};
      }
    })(),
    mode,
  };
  if (mode === "once") {
    const dt = fd.get("onceAt");
    payload.onceAt = dt ? new Date(dt).toISOString() : null;
  } else if (mode === "daily") {
    payload.dailyTime = fd.get("dailyTime") || null;
    payload.days = (fd.get("days") || "")
      .split(",")
      .map((x) => x.trim())
      .filter(Boolean)
      .map((x) => parseInt(x, 10));
    if (!payload.days.length) delete payload.days;
  } else if (mode === "interval") {
    payload.intervalSec = Number(fd.get("intervalSec") || 0);
  }
  payload.durationSec = Number(fd.get("durationSec") || 0) || undefined;

  const editingId = form.dataset.editing;
  if (editingId) {
    await j(`/api/schedules/${editingId}`, {
      method: "PUT",
      body: JSON.stringify(payload),
    });
    delete form.dataset.editing;
    form.querySelector('[name="id"]').disabled = false;
  } else {
    // create requires id
    payload.id = fd.get("id");
    await j("/api/schedules", {
      method: "POST",
      body: JSON.stringify(payload),
    });
  }

  form.reset();
  document.getElementById("sched-mode").dispatchEvent(new Event("change"));
  loadSchedules();
};

async function loadSchedules() {
  const list = await j("/api/schedules");
  const html = list
    .map(
      (s) => `
      <div class="item">
        <div>
          <strong>${s.name || s.id}</strong> <span class="badge">(${
        s.id
      })</span><br>
          <span class="badge">${s.enabled ? "Enabled" : "Disabled"}</span>
          <span class="badge">mode: ${s.mode}${
        s.sceneId ? ` · scene: ${s.sceneId}` : ""
      }</span>
        </div>
        <div class="actions">
          <button data-edit-sched="${s.id}">Edit</button>
          <button data-toggle="${s.id}" data-enabled="${!s.enabled}">${
        s.enabled ? "Disable" : "Enable"
      }</button>
          <button data-del="${s.id}">Delete</button>
        </div>
      </div>`
    )
    .join("");
  document.getElementById("schedules").innerHTML = html;

  document.querySelectorAll("[data-toggle]").forEach((btn) => {
    btn.onclick = async () => {
      await j("/api/schedules/" + btn.dataset.toggle + "/toggle", {
        method: "POST",
        body: JSON.stringify({ enabled: btn.dataset.enabled === "true" }),
      });
      loadSchedules();
    };
  });
  document.querySelectorAll("[data-del]").forEach((btn) => {
    btn.onclick = async () => {
      if (!confirm("Delete schedule " + btn.dataset.del + "?")) return;
      await j("/api/schedules/" + btn.dataset.del, { method: "DELETE" });
      loadSchedules();
    };
  });

  // schedule edit loader
  document.querySelectorAll("[data-edit-sched]").forEach((btn) => {
    btn.onclick = async () => {
      const id = btn.dataset.editSched;
      const s = await j(`/api/schedules/${id}`);
      const form = document.getElementById("sched-form");
      form.dataset.editing = id;

      form.querySelector('[name="id"]').value = s.id;
      form.querySelector('[name="id"]').disabled = true;
      form.querySelector('[name="name"]').value = s.name || s.id;
      form.querySelector('[name="sceneId"]').value = s.sceneId || "";
      form.querySelector('[name="targetType"]').value =
        s.targetType || "device";

      // repopulate target list if needed
      const tgt = document.getElementById("sched-target");
      const devices = window.__DEVICES || [];
      const virtuals = window.__VIRTUALS || [];
      tgt.innerHTML =
        devices
          .map((x) => `<option value="${x.id}">${x.name} (${x.id})</option>`)
          .join("") +
        virtuals
          .map(
            (x) => `<option value="${x.id}">[V] ${x.name} (${x.id})</option>`
          )
          .join("");
      if (s.targetId) tgt.value = s.targetId;

      document.getElementById("sched-effect").value = s.effectId || "";
      document.getElementById("sched-mode").value = s.mode || "daily";
      document.getElementById("sched-mode").dispatchEvent(new Event("change"));
      if (s.onceAt)
        form.querySelector('[name="onceAt"]').value = new Date(s.onceAt)
          .toISOString()
          .slice(0, 16);
      if (s.dailyTime)
        form.querySelector('[name="dailyTime"]').value = s.dailyTime;
      form.querySelector('[name="days"]').value = Array.isArray(s.days)
        ? s.days.join(",")
        : "";
      form.querySelector('[name="intervalSec"]').value = s.intervalSec || "";
      form.querySelector('[name="durationSec"]').value = s.durationSec || "";
      form.querySelector('[name="enabled"]').checked = !!s.enabled;
    };
  });
}
loadSchedules();

// Ensure DOM is ready
window.addEventListener("DOMContentLoaded", () => {
  // Ensure we have a container to attach to
  let main = document.querySelector("main");
  if (!main) {
    console.warn("<main> not found; creating one.");
    main = document.createElement("main");
    document.body.appendChild(main);
  }

  // Build the section once
  const scenesSection = document.createElement("section");
  scenesSection.innerHTML = `
    <h2>Scenes</h2>
    <form id="scene-form" class="card">
      <div class="row"><label>ID</label><input name="id" placeholder="scene-relax" required></div>
      <div class="row"><label>Name</label><input name="name" placeholder="Relax"></div>
      <div class="row"><label>Build From</label>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">
          <button type="button" id="save-from-active">Save Current Active</button>
          <button type="button" id="activate-scene">Activate Scene</button>
        </div>
      </div>
    </form>
    <div id="scenes" class="list"></div>
  `;
  main.appendChild(scenesSection);

  const scenesContainer = document.getElementById("scenes");

  // tiny HTML escaper to avoid breaking innerHTML with user data
  const esc = (s = "") =>
    String(s).replace(
      /[&<>"']/g,
      (m) =>
        ({
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        }[m])
    );

  async function loadScenes() {
    try {
      const data = await j("/api/scenes");
      const scenes = Array.isArray(data) ? data : data?.scenes ?? [];
      if (!Array.isArray(scenes))
        throw new Error("Scenes payload is not an array");

      const html = scenes
        .map(
          (s) => `
        <div class="item">
          <div>
            <strong>${esc(s.name || s.id)}</strong>
            <span class="badge">(${esc(s.id)})</span><br>
            <span class="badge">${(s.entries || []).length} entries</span>
          </div>
          <div class="actions">
            <button data-activate="${esc(s.id)}">Activate</button>
            <button data-edit-scene="${esc(s.id)}">Edit</button>
            <button data-del="${esc(s.id)}">Delete</button>
          </div>
        </div>
      `
        )
        .join("");

      if (!scenesContainer) throw new Error("#scenes container not found");
      scenesContainer.innerHTML = html;

      // wire up actions (delegate to the container so future renders work too)
      scenesContainer.onclick = async (e) => {
        const btn = e.target.closest("button");
        if (!btn) return;

        // Activate
        if (btn.hasAttribute("data-activate")) {
          const id = btn.dataset.activate;
          try {
            await j(`/api/scenes/${encodeURIComponent(id)}/activate`, {
              method: "POST",
              body: JSON.stringify({}),
            });
          } catch (err) {
            alert("Failed to activate scene: " + err.message);
          }
          return;
        }

        // Edit
        if (btn.hasAttribute("data-edit-scene")) {
          const id = btn.dataset.editScene;
          try {
            const sc = await j(`/api/scenes/${encodeURIComponent(id)}`);
            const form = document.getElementById("scene-form");
            form.dataset.editing = id;
            form.querySelector('[name="id"]').value = sc.id;
            form.querySelector('[name="id"]').disabled = true;
            form.querySelector('[name="name"]').value = sc.name || sc.id;
          } catch (err) {
            alert("Failed to load scene: " + err.message);
          }
          return;
        }

        // Delete
        if (btn.hasAttribute("data-del")) {
          const id = btn.dataset.del;
          if (!confirm(`Delete scene ${id}?`)) return;
          try {
            await j(`/api/scenes/${encodeURIComponent(id)}`, {
              method: "DELETE",
            });
            await loadScenes();
          } catch (err) {
            alert("Failed to delete scene: " + err.message);
          }
        }
      };
    } catch (err) {
      console.error("loadScenes failed:", err);
      if (scenesContainer) {
        scenesContainer.innerHTML = `<div class="error">Failed to load scenes: ${esc(
          err.message
        )}</div>`;
      }
    }
  }

  loadScenes();
});

document.getElementById("save-from-active").onclick = async () => {
  const form = document.getElementById("scene-form");
  const fd = new FormData(form);
  const id = fd.get("id");
  const name = fd.get("name");
  if (!id) return alert("Please enter a Scene ID first.");

  // Create/update scene content from active map
  const scene = await j("/api/scenes/save-active", {
    method: "POST",
    body: JSON.stringify({ id, name }),
  });

  // If editing, PUT canonicalized scene back (ensures updates)
  if (form.dataset.editing) {
    await j(`/api/scenes/${id}`, {
      method: "PUT",
      body: JSON.stringify(scene),
    });
    delete form.dataset.editing;
    form.querySelector('[name="id"]').disabled = false;
  }

  form.reset();
  loadScenes();
};

document.getElementById("activate-scene").onclick = async () => {
  const form = document.getElementById("scene-form");
  const fd = new FormData(form);
  const id = fd.get("id");
  if (!id) return alert("Enter the Scene ID to activate");
  await j("/api/scenes/" + id + "/activate", {
    method: "POST",
    body: JSON.stringify({}),
  });
};

// Kick things off
refresh();
