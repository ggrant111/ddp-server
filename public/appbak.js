async function j(url, opts={}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  if (!res.ok) throw new Error(await res.text());
  return res.json();
}

const healthEl = document.getElementById('health');
const devicesEl = document.getElementById('devices');
const virtualsEl = document.getElementById('virtuals');
const solidVirtualSel = document.getElementById('solid-virtual');

async function refresh() {
  try {
    const h = await j('/api/health');
    healthEl.textContent = 'healthy';
    healthEl.className = 'status ok';
  } catch {
    healthEl.textContent = 'unreachable';
    healthEl.className = 'status bad';
  }

  const [devices, virtuals] = await Promise.all([j('/api/devices'), j('/api/virtuals')]);
  // devices
  devicesEl.innerHTML = devices.map(d => `
    <div class="item">
      <div>
        <strong>${d.name}</strong> <span class="badge">(${d.id})</span><br>
        <span class="badge">${d.ip}</span> &middot; <span class="badge">${d.numLeds} LEDs</span>
      </div>
      <div class="actions">
        <button data-del-device="${d.id}">Delete</button>
      </div>
    </div>
  `).join('');

  devicesEl.querySelectorAll('[data-del-device]').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('Delete device ' + btn.dataset.delDevice + '?')) return;
      await j('/api/devices/' + btn.dataset.delDevice, { method: 'DELETE' });
      refresh();
    };
  });

  // virtuals
  virtualsEl.innerHTML = virtuals.map(v => {
    const total = (v.segments||[]).reduce((a,s)=>a+(s.stop-s.start),0);
    const segs = (v.segments||[]).map(s => `${s.deviceId}[${s.start}-${s.stop})`).join(', ');
    return `
      <div class="item">
        <div>
          <strong>${v.name}</strong> <span class="badge">(${v.id})</span><br>
          <span class="badge">${total} LEDs</span> &middot; <span class="badge">${segs}</span>
        </div>
        <div class="actions">
          <button data-del-virtual="${v.id}">Delete</button>
        </div>
      </div>
    `;
  }).join('');

  virtualsEl.querySelectorAll('[data-del-virtual]').forEach(btn => {
    btn.onclick = async () => {
      if (!confirm('Delete virtual ' + btn.dataset.delVirtual + '?')) return;
      await j('/api/virtuals/' + btn.dataset.delVirtual, { method: 'DELETE' });
      refresh();
    };
  });

  // solid virtual select
  solidVirtualSel.innerHTML = virtuals.map(v => `<option value="${v.id}">${v.name} (${v.id})</option>`).join('');
}

// device form
document.getElementById('device-form').onsubmit = async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const body = Object.fromEntries(fd.entries());
  body.numLeds = Number(body.numLeds);
  await j('/api/devices', { method: 'POST', body: JSON.stringify(body) });
  e.target.reset();
  refresh();
};

// segments builder
const segWrap = document.getElementById('segments');
document.getElementById('add-seg').onclick = () => addSegRow();

async function addSegRow(data={ deviceId:'', start:'', stop:'' }) {
  const devices = await j('/api/devices');
  const div = document.createElement('div');
  div.className = 'row';
  div.innerHTML = `
    <label>Segment</label>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
      <select name="deviceId">
        ${devices.map(d => `<option value="${d.id}" ${d.id===data.deviceId?'selected':''}>${d.name} (${d.id})</option>`).join('')}
      </select>
      <input name="start" type="number" min="0" placeholder="start" value="${data.start}">
      <input name="stop" type="number" min="1" placeholder="stop" value="${data.stop}">
    </div>
  `;
  segWrap.appendChild(div);
}

// virtual form
document.getElementById('virtual-form').onsubmit = async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const id = fd.get('id');
  const name = fd.get('name');
  const rows = segWrap.querySelectorAll('.row');
  const segments = [];
  rows.forEach(r => {
    const sel = r.querySelector('select[name="deviceId"]');
    const start = r.querySelector('input[name="start"]');
    const stop = r.querySelector('input[name="stop"]');
    if (sel && start && stop && sel.value) {
      segments.push({ deviceId: sel.value, start: Number(start.value), stop: Number(stop.value) });
    }
  });
  const body = { id, name, segments };
  try {
    await j('/api/virtuals', { method: 'POST', body: JSON.stringify(body) });
    e.target.reset();
    segWrap.innerHTML = '';
    refresh();
  } catch (err) {
    alert('Error: ' + err.message);
  }
};

// solid color test
document.getElementById('solid-form').onsubmit = async (e) => {
  e.preventDefault();
  const fd = new FormData(e.target);
  const virtualId = fd.get('virtualId');
  const color = fd.get('color'); // #rrggbb
  const virtuals = await j('/api/virtuals');
  const v = virtuals.find(x => x.id === virtualId);
  if (!v) return alert('Virtual not found');
  const total = (v.segments||[]).reduce((a,s)=>a+(s.stop-s.start),0);
  const r = parseInt(color.slice(1,3),16);
  const g = parseInt(color.slice(3,5),16);
  const b = parseInt(color.slice(5,7),16);
  const bytes = new Uint8Array(total * 3);
  for (let i=0;i<total;i++){ bytes[i*3]=r; bytes[i*3+1]=g; bytes[i*3+2]=b; }
  const rgbBase64 = btoa(String.fromCharCode(...bytes));
  await j('/api/send/virtual-frame', { method:'POST', body: JSON.stringify({ virtualId, rgbBase64 }) });
};

refresh();

// ---- Effects UI ----
const effectsSection = document.createElement('section');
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
    <div class="row"><label>Brightness</label><input name="brightness" type="number" min="0" max="1" step="0.05" value="1"></div>
    <div class="row"><label>Speed</label><input name="speed" type="number" min="0" max="5" step="0.05" value="0.6"></div>
    <div class="row"><label>Color</label><input name="color" type="color" value="#ff8800"></div>
    <div class="row"><label>Tail</label><input name="tail" type="number" min="0" max="1" step="0.05" value="0.2"></div>
    <div class="row"><label>Spacing</label><input name="spacing" type="number" min="2" max="12" step="1" value="3"></div>
    <div class="row"><label>Reverse</label><input name="reverse" type="checkbox"></div>
    <div class="row"><label>Mirror</label><input name="mirror" type="checkbox"></div>
    <div class="row" style="grid-template-columns:1fr 1fr;">
      <button type="submit">Apply</button>
      <button type="button" id="stop-effect">Stop</button>
    </div>
  </form>
  <p class="hint">Params not used by an effect are ignored. Effects run at ~30 FPS on the server and stream via DDP.</p>
`;
document.querySelector('main').appendChild(effectsSection);

async function populateEffects(){
  const [devices, virtuals, effects] = await Promise.all([j('/api/devices'), j('/api/virtuals'), j('/api/effects')]);
  const tgt = document.getElementById('effect-target');
  const ttSel = document.querySelector('#effects-form select[name="targetType"]');
  function refreshTargets(){
    const isDevice = ttSel.value === 'device';
    const data = isDevice ? devices : virtuals;
    tgt.innerHTML = data.map(x=>`<option value="${x.id}">${x.name} (${x.id})</option>`).join('');
  }
  ttSel.onchange = refreshTargets; refreshTargets();
  const effSel = document.getElementById('effect-id');
  effSel.innerHTML = effects.map(e=>`<option value="${e.id}">${e.name}</option>`).join('');
}
populateEffects();

document.getElementById('effects-form').onsubmit = async (e)=>{
  e.preventDefault();
  const fd = new FormData(e.target);
  const body = {
    targetType: fd.get('targetType'),
    targetId: fd.get('targetId'),
    effectId: fd.get('effectId'),
    params: {
      brightness: Number(fd.get('brightness')),
      speed: Number(fd.get('speed')),
      color: fd.get('color'),
      tail: Number(fd.get('tail')),
      spacing: Number(fd.get('spacing')),
      reverse: e.target.querySelector('input[name="reverse"]').checked,
      mirror: e.target.querySelector('input[name="mirror"]').checked
    }
  };
  await j('/api/effects/apply', { method:'POST', body: JSON.stringify(body) });
};

document.getElementById('stop-effect').onclick = async ()=>{
  const fd = new FormData(document.getElementById('effects-form'));
  const body = { targetType: fd.get('targetType'), targetId: fd.get('targetId') };
  await j('/api/effects/stop', { method:'POST', body: JSON.stringify(body) });
};

// ---- Scheduler UI ----
const schedSection = document.createElement('section');
schedSection.innerHTML = `
  <h2>Scheduler</h2>
  <form id="sched-form" class="card">
    <div class="row"><label>ID</label><input name="id" placeholder="sch-evening"></div>
    <div class="row"><label>Name</label><input name="name" placeholder="Evening Rainbow"></div>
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
document.querySelector('main').appendChild(schedSection);

function toggleModeFields(){
  const mode = document.getElementById('sched-mode').value;
  document.querySelectorAll('.mode-once').forEach(el=>el.style.display = mode==='once'?'grid':'none');
  document.querySelectorAll('.mode-daily').forEach(el=>el.style.display = mode==='daily'?'grid':'none');
  document.querySelectorAll('.mode-interval').forEach(el=>el.style.display = mode==='interval'?'grid':'none');
}
document.getElementById('sched-mode').onchange = toggleModeFields; toggleModeFields();

async function populateSchedulerDeps(){
  const [devices, virtuals, effects] = await Promise.all([j('/api/devices'), j('/api/virtuals'), j('/api/effects')]);
  const tgt = document.getElementById('sched-target');
  // default targets to devices first
  tgt.innerHTML = devices.map(x=>`<option value="${x.id}">${x.name} (${x.id})</option>`).join('') +
                  virtuals.map(x=>`<option value="${x.id}">[V] ${x.name} (${x.id})</option>`).join('');
  const effSel = document.getElementById('sched-effect');
  effSel.innerHTML = effects.map(e=>`<option value="${e.id}">${e.name}</option>`).join('');
}
populateSchedulerDeps();

document.getElementById('sched-form').onsubmit = async (e)=>{
  e.preventDefault();
  const fd = new FormData(e.target);
  const mode = fd.get('mode');
  const payload = {
    id: fd.get('id'),
    name: fd.get('name'),
    enabled: !!fd.get('enabled'),
    targetType: fd.get('targetType'),
    targetId: fd.get('targetId'),
    effectId: fd.get('effectId'),
    params: (()=>{ try{ return JSON.parse(fd.get('params')||'{}'); }catch{return {};}})(),
    mode
  };
  if (mode==='once'){
    const dt = fd.get('onceAt'); // yyyy-mm-ddThh:mm
    payload.onceAt = dt ? new Date(dt).toISOString() : null;
  } else if (mode==='daily'){
    payload.dailyTime = fd.get('dailyTime') || null;
    payload.days = (fd.get('days')||'').split(',').map(x=>x.trim()).filter(Boolean).map(x=>parseInt(x,10));
    if (payload.days.length===0) delete payload.days;
  } else if (mode==='interval'){
    payload.intervalSec = Number(fd.get('intervalSec')||0);
  }
  payload.durationSec = Number(fd.get('durationSec')||0) || undefined;

  await j('/api/schedules', { method:'POST', body: JSON.stringify(payload) });
  e.target.reset();
  toggleModeFields();
  loadSchedules();
};

async function loadSchedules(){
  const list = await j('/api/schedules');
  const html = list.map(s=>`
    <div class="item">
      <div>
        <strong>${s.name||s.id}</strong> <span class="badge">(${s.id})</span><br>
        <span class="badge">${s.enabled?'Enabled':'Disabled'}</span>
        <span class="badge">mode: ${s.mode}</span>
      </div>
      <div class="actions">
        <button data-toggle="${s.id}" data-enabled="${!s.enabled}">${s.enabled?'Disable':'Enable'}</button>
        <button data-del="${s.id}">Delete</button>
      </div>
    </div>
  `).join('');
  document.getElementById('schedules').innerHTML = html;

  document.querySelectorAll('[data-toggle]').forEach(btn=>{
    btn.onclick = async ()=>{
      await j('/api/schedules/'+btn.dataset.toggle+'/toggle', { method:'POST', body: JSON.stringify({ enabled: btn.dataset.enabled === 'true' }) });
      loadSchedules();
    };
  });
  document.querySelectorAll('[data-del]').forEach(btn=>{
    btn.onclick = async ()=>{
      if (!confirm('Delete schedule '+btn.dataset.del+'?')) return;
      await j('/api/schedules/'+btn.dataset.del, { method:'DELETE' });
      loadSchedules();
    };
  });
}
loadSchedules();

// ---- Scenes UI ----
const scenesSection = document.createElement('section');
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
document.querySelector('main').appendChild(scenesSection);

async function loadScenes(){
  const scenes = await j('/api/scenes');
  const html = scenes.map(s=>`
    <div class="item">
      <div>
        <strong>${s.name||s.id}</strong> <span class="badge">(${s.id})</span><br>
        <span class="badge">${(s.entries||[]).length} entries</span>
      </div>
      <div class="actions">
        <button data-activate="${s.id}">Activate</button>
        <button data-del="${s.id}">Delete</button>
      </div>
    </div>
  `).join('');
  document.getElementById('scenes').innerHTML = html;
  document.querySelectorAll('[data-activate]').forEach(btn=>{
    btn.onclick = async ()=>{
      await j('/api/scenes/'+btn.dataset.activate+'/activate', { method:'POST', body: JSON.stringify({}) });
    };
  });
  document.querySelectorAll('[data-del]').forEach(btn=>{
    btn.onclick = async ()=>{
      if (!confirm('Delete scene '+btn.dataset.del+'?')) return;
      await j('/api/scenes/'+btn.dataset.del, { method:'DELETE' });
      loadScenes();
    };
  });
}
loadScenes();

document.getElementById('save-from-active').onclick = async ()=>{
  const form = document.getElementById('scene-form');
  const fd = new FormData(form);
  const id = fd.get('id'); const name = fd.get('name');
  if (!id) return alert('Please enter a Scene ID first.');
  await j('/api/scenes/save-active', { method:'POST', body: JSON.stringify({ id, name }) });
  form.reset();
  loadScenes();
};

document.getElementById('activate-scene').onclick = async ()=>{
  const form = document.getElementById('scene-form');
  const fd = new FormData(form);
  const id = fd.get('id');
  if (!id) return alert('Enter the Scene ID to activate');
  await j('/api/scenes/'+id+'/activate', { method:'POST', body: JSON.stringify({}) });
};

// ---- Scheduler: add sceneId support ----
(function(){
  const form = document.getElementById('sched-form');
  if (!form) return;
  // Inject sceneId field
  const sceneRow = document.createElement('div');
  sceneRow.className = 'row';
  sceneRow.innerHTML = '<label>Scene ID (optional)</label><input name="sceneId" placeholder="scene-relax">';
  form.insertBefore(sceneRow, form.querySelector('.row.mode-once'));
  // Visual toggle: if sceneId filled, disable effect fields
  function toggleEffectRows(){
    const hasScene = !!form.sceneId.value.trim();
    form.effectId.disabled = hasScene;
    form.params.disabled = hasScene;
    form.targetType.disabled = hasScene;
    form.targetId.disabled = hasScene;
  }
  form.sceneId.addEventListener('input', toggleEffectRows);
  toggleEffectRows();
  // Override submit to include sceneId
  const origSubmit = form.onsubmit;
  form.onsubmit = async (e)=>{
    e.preventDefault();
    const fd = new FormData(form);
    const mode = fd.get('mode');
    const payload = {
      id: fd.get('id'),
      name: fd.get('name'),
      enabled: !!fd.get('enabled'),
      sceneId: (fd.get('sceneId')||'').trim() || undefined,
      targetType: fd.get('targetType'),
      targetId: fd.get('targetId'),
      effectId: fd.get('effectId'),
      params: (()=>{ try{ return JSON.parse(fd.get('params')||'{}'); }catch{return {};}})(),
      mode
    };
    if (mode==='once'){
      const dt = fd.get('onceAt');
      payload.onceAt = dt ? new Date(dt).toISOString() : null;
    } else if (mode==='daily'){
      payload.dailyTime = fd.get('dailyTime') || null;
      payload.days = (fd.get('days')||'').split(',').map(x=>x.trim()).filter(Boolean).map(x=>parseInt(x,10));
      if (payload.days.length===0) delete payload.days;
    } else if (mode==='interval'){
      payload.intervalSec = Number(fd.get('intervalSec')||0);
    }
    payload.durationSec = Number(fd.get('durationSec')||0) || undefined;
    await j('/api/schedules', { method:'POST', body: JSON.stringify(payload) });
    form.reset();
    document.getElementById('sched-mode').dispatchEvent(new Event('change'));
    toggleEffectRows();
    loadSchedules();
  };
})();
