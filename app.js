const Q_MARK = String.fromCharCode(63);
const AMP = String.fromCharCode(38);

const DEFAULT_STORES = [
  { id: 'blinkit', name: 'Blinkit', cls: 'st-blinkit', template: 'https://blinkit.com/s/' + Q_MARK + 'q={q}' },
  { id: 'zepto', name: 'Zepto', cls: 'st-zepto', template: 'https://zepto.com/s/' + Q_MARK + 'query={q}' },
  { id: 'bb', name: 'BigBasket', cls: 'st-bb', template: 'https://bigbasket.com/s/' + Q_MARK + 'q={q}' },
  { id: 'instamart', name: 'Instamart', cls: 'st-instamart', template: 'https://swiggy.com/instamart/s/' + Q_MARK + 'query={q}' },
  { id: 'amazon', name: 'Amazon', cls: 'st-amazon', template: 'https://amazon.in/s/' + Q_MARK + 'k={q}' + AMP + 'i=nowstore' }
];


const DEFAULT_STAPLES = ['Amul Milk 1L', 'Brown Bread', 'Eggs 6 pcs', 'Curd 400g', 'Paneer 200g', 'Onions 1kg', 'Tomatoes 1kg', 'Coriander'];

let stores = JSON.parse(localStorage.getItem('qc_stores') || 'null') || JSON.parse(JSON.stringify(DEFAULT_STORES));
let items = JSON.parse(localStorage.getItem('qc_items') || '[]');
let totals = JSON.parse(localStorage.getItem('qc_totals') || '{}');
let history = JSON.parse(localStorage.getItem('qc_history') || '[]');
let pressTimer = null;
let longPressed = false;
let currentWinner = null;

function saveState() {
  localStorage.setItem('qc_stores', JSON.stringify(stores));
  localStorage.setItem('qc_items', JSON.stringify(items));
  localStorage.setItem('qc_totals', JSON.stringify(totals));
  localStorage.setItem('qc_history', JSON.stringify(history));
}

function buildSearchUrl(template, itemName) {
  const q = encodeURIComponent(itemName);
  return template.replace(/\{q\}/gi, q);
}

function renderChips() {
  document.getElementById('stapleChips').innerHTML = DEFAULT_STAPLES.map(s =>
    `<button class="chip" onclick="quickAdd('${s}')">+ ${s}</button>`
  ).join('');
}

function quickAdd(name) {
  items.push({ name, status: {} });
  saveState();
  renderAll();
}

function addItem() {
  const input = document.getElementById('itemInput');
  const val = input.value.trim();
  if (!val) return;
  items.push({ name: val, status: {} });
  input.value = '';
  saveState();
  renderAll();
}

function togglePaste() {
  document.getElementById('pasteModal').classList.toggle('hidden');
}

function processPaste() {
  const raw = document.getElementById('pasteArea').value;
  const lines = raw.split(/\r?\n|,/).map(l => l.replace(/^[-•*\d.)\s]+/, '').trim()).filter(Boolean);
  lines.forEach(name => items.push({ name, status: {} }));
  document.getElementById('pasteArea').value = '';
  togglePaste();
  saveState();
  renderAll();
}

function deleteItem(idx) {
  items.splice(idx, 1);
  saveState();
  renderAll();
}

function clearList() {
  if (!items.length) return;
  if (confirm('Clear current grocery list and cart totals?')) {
    items = [];
    totals = {};
    saveState();
    renderAll();
  }
}

function startPress(idx, storeId) {
  longPressed = false;
  pressTimer = setTimeout(() => {
    longPressed = true;
    const cur = items[idx].status[storeId];
    items[idx].status[storeId] = (cur === 'oos') ? null : 'oos';
    saveState();
    renderAll();
  }, 500);
}

function cancelPress() {
  clearTimeout(pressTimer);
}

function handleStoreClick(e, idx, storeId) {
  if (longPressed) {
    e.preventDefault();
    return;
  }
  items[idx].status[storeId] = 'done';
  saveState();
  setTimeout(renderAll, 150);
}

function updateTotal(storeId, val) {
  const num = parseFloat(val);
  if (!isNaN(num) && num > 0) totals[storeId] = num;
  else delete totals[storeId];
  saveState();
  renderComparator();
}

function renderList() {
  const list = document.getElementById('groceryList');
  if (!items.length) {
    list.innerHTML = '<div class="empty-msg">Your list is empty. Add items or tap a staple chip above!</div>';
    return;
  }
  const cols = `repeat(${Math.min(stores.length, 5)}, 1fr)`;
  list.innerHTML = items.map((item, idx) => {
    const btns = stores.map(s => {
      const st = item.status[s.id];
      const cls = st === 'done' ? 'done' : (st === 'oos' ? 'oos' : '');
      const tag = st === 'done' ? '✓' : (st === 'oos' ? 'OOS' : '');
      const url = buildSearchUrl(s.template, item.name);
      return `<a class="s-btn ${s.cls || 'btn-dark'} ${cls}" href="${url}" target="_blank"
        onmousedown="startPress(${idx},'${s.id}')" onmouseup="cancelPress()" onmouseleave="cancelPress()"
        ontouchstart="startPress(${idx},'${s.id}')" ontouchend="cancelPress()"
        onclick="handleStoreClick(event,${idx},'${s.id}')">
        <span>${s.name}</span>${tag ? `<span class="tag">${tag}</span>` : ''}
      </a>`;
    }).join('');
    return `<div class="item-card">
      <div class="item-top"><span class="item-name">${item.name}</span><button class="del-btn" onclick="deleteItem(${idx})">✕</button></div>
      <div class="store-grid" style="grid-template-columns:${cols};">${btns}</div>
    </div>`;
  }).join('');
}

function renderComparator() {
  const grid = document.getElementById('compGrid');
  grid.style.gridTemplateColumns = `repeat(${Math.min(stores.length, 5)}, 1fr)`;
  const totalItems = items.length;
  let minPrice = Infinity, maxPrice = 0, winnerStore = null, enteredCount = 0;

  stores.forEach(s => {
    const val = totals[s.id];
    if (val && val > 0) {
      enteredCount++;
      if (val < minPrice) { minPrice = val; winnerStore = s; }
      if (val > maxPrice) maxPrice = val;
    }
  });

  grid.innerHTML = stores.map(s => {
    const avail = items.filter(it => it.status[s.id] !== 'oos').length;
    const isWin = winnerStore && winnerStore.id === s.id && enteredCount > 0;
    return `<div class="comp-col ${isWin ? 'winner' : ''}">
      <span class="comp-label">${s.name}</span>
      <span class="comp-count">${avail}/${totalItems} avail</span>
      <input class="comp-input" type="number" inputmode="decimal" placeholder="₹" value="${totals[s.id] || ''}"
        onchange="updateTotal('${s.id}',this.value)" onkeyup="updateTotal('${s.id}',this.value)">
    </div>`;
  }).join('');

  const wText = document.getElementById('winnerText');
  const saveBtn = document.getElementById('saveOrderBtn');
  if (winnerStore && enteredCount >= 1) {
    const saved = enteredCount > 1 ? Math.round(maxPrice - minPrice) : 0;
    currentWinner = { store: winnerStore.name, amount: minPrice, saved };
    wText.innerHTML = enteredCount > 1 ? `🏆 ${winnerStore.name} wins: ₹${minPrice} (Save ₹${saved})` : `Selected: ${winnerStore.name} (₹${minPrice})`;
    saveBtn.classList.remove('hidden');
  } else {
    currentWinner = null;
    wText.innerHTML = 'Enter final checkout bills above to compare';
    saveBtn.classList.add('hidden');
  }
}

function renderAppsEditor() {
  const container = document.getElementById('appsEditorList');
  container.innerHTML = stores.map((s, idx) => `
    <div class="item-card">
      <div style="display:flex; justify-content:space-between; align-items:center; margin-bottom:8px;">
        <input type="text" value="${s.name}" onchange="updateStoreField(${idx}, 'name', this.value)" style="font-weight:700; padding:6px 8px; max-width:160px;">
        <button onclick="deleteStore(${idx})" class="clear-link">Remove</button>
      </div>
      <input type="text" value="${s.template}" onchange="updateStoreField(${idx}, 'template', this.value)" style="width:100%; font-size:12px; padding:8px; color:#374151;">
    </div>
  `).join('');
}

function updateStoreField(idx, field, val) {
  const clean = val.trim();
  if (!clean) return;
  stores[idx][field] = clean;
  saveState();
  renderAll();
}

function addNewApp() {
  const name = document.getElementById('newAppName').value.trim();
  const template = document.getElementById('newAppUrl').value.trim();
  if (!name || !template) return alert('Enter both Store Name and URL with {q}');
  const id = name.toLowerCase().replace(/[^a-z0-9]/g, '') + Date.now();
  stores.push({ id, name, cls: 'btn-dark', template });
  document.getElementById('newAppName').value = '';
  document.getElementById('newAppUrl').value = '';
  saveState();
  renderAll();
}

function deleteStore(idx) {
  if (stores.length <= 1) return alert('Keep at least one store.');
  if (confirm(`Remove ${stores[idx].name}?`)) {
    stores.splice(idx, 1);
    saveState();
    renderAll();
  }
}

function resetDefaultApps() {
  if (confirm('Reset all store names and URLs to defaults?')) {
    stores = JSON.parse(JSON.stringify(DEFAULT_STORES));
    saveState();
    renderAll();
  }
}

function saveWinningOrder() {
  if (!currentWinner) return;
  history.unshift({
    id: Date.now(),
    date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' }),
    store: currentWinner.store,
    amount: currentWinner.amount,
    saved: currentWinner.saved,
    items: items.map(i => i.name).join(', ')
  });
  totals = {};
  saveState();
  alert(`Saved ₹${history[0].amount} order on ${history[0].store} to Expense History!`);
  renderAll();
}

function renderHistory() {
  document.getElementById('totalSpend').textContent = '₹' + history.reduce((a, h) => a + h.amount, 0).toLocaleString('en-IN');
  document.getElementById('totalSaved').textContent = '₹' + history.reduce((a, h) => a + h.saved, 0).toLocaleString('en-IN');
  const list = document.getElementById('historyList');
  if (!history.length) {
    list.innerHTML = '<div class="empty-msg">No saved grocery orders yet.</div>';
    return;
  }
  list.innerHTML = history.map(h => `<div class="hist-item">
    <div>
      <div style="font-weight:700;font-size:15px;">${h.store} <span style="font-weight:400;color:#6b7280;font-size:12px;">• ${h.date}</span></div>
      <div style="font-size:12px;color:#6b7280;margin-top:3px;max-width:220px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${h.items}</div>
    </div>
    <div style="text-align:right;">
      <div style="font-weight:800;font-size:16px;">₹${h.amount}</div>
      ${h.saved > 0 ? `<div style="font-size:11px;color:var(--win);font-weight:700;">Saved ₹${h.saved}</div>` : ''}
    </div>
  </div>`).join('');
}

function exportCSV() {
  if (!history.length) return alert('No orders to export.');
  const rows = [['Date', 'Store', 'Amount Paid (INR)', 'Saved (INR)', 'Items']];
  history.forEach(h => rows.push([`"${h.date}"`, `"${h.store}"`, h.amount, h.saved, `"${h.items}"`]));
  const blob = new Blob([rows.map(r => r.join(',')).join('\n')], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'grocery-expenses-' + new Date().toISOString().slice(0, 10) + '.csv';
  a.click();
}

function switchTab(tab, btn) {
document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
btn.classList.add('active');
document.getElementById('view-shop').classList.toggle('hidden', tab !== 'shop');
document.getElementById('bottomBar').classList.toggle('hidden', tab !== 'shop');
document.getElementById('view-history').classList.toggle('hidden', tab !== 'history');
document.getElementById('view-apps').classList.toggle('hidden', tab !== 'apps');
if (tab === 'history') renderHistory();
if (tab === 'apps') renderAppsEditor();
}
function renderAll() {
renderList();
renderComparator();
renderHistory();
renderAppsEditor();
}
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
renderChips();
renderAll();
