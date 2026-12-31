import { parseBatch } from './parser.js';

const SAMPLE_MIX = [
  'L17110MH1973PLC019786',
  'U72900KA2015PTC082345',
  'U74999DL2020OPC365432',
  'L85110KA1981PLC013115',
  'U40100TG2014SGC094123',
  'U99999MH2008GOI180001',
  'AAA-1234',
  'AAB-9087',
].join('\n');

const TRICKY_CASES = [
  'L17110MH1973PLC019786', // valid
  'U72900KA2015PTC082345', // valid
  'AAA-1234',              // valid LLPIN
  'aaa1234',               // valid LLPIN without hyphen (normalized)
  'X17110MH1973PLC019786', // invalid listing char X
  'L17110XX1973PLC019786', // invalid state XX
  'L17110MH1799PLC019786', // invalid year 1799
  'L17110MH1973XYZ019786', // invalid company type XYZ
  'L17110MH1973PLC01978',  // too short (20 chars)
  'AA1-1234',              // invalid LLPIN prefix
  'AAA-12345',             // invalid LLPIN suffix
].join('\n');

const MAX_RENDER_ROWS = 500;

const els = {
  input: document.getElementById('identifier-input'),
  emptyState: document.getElementById('empty-state'),
  activeResults: document.getElementById('active-results'),
  statTotal: document.getElementById('stat-total'),
  statValid: document.getElementById('stat-valid'),
  statInvalid: document.getElementById('stat-invalid'),
  statCompanies: document.getElementById('stat-companies'),
  statLlps: document.getElementById('stat-llps'),
  tbody: document.getElementById('results-tbody'),
  cards: document.getElementById('results-cards'),
  search: document.getElementById('search-filter'),
  notice: document.getElementById('truncation-notice'),
  tabs: document.querySelectorAll('.tab'),
  btnSample: document.getElementById('btn-sample'),
  btnTricky: document.getElementById('btn-tricky'),
  btnClear: document.getElementById('btn-clear'),
  btnExport: document.getElementById('btn-export-csv'),
  themeToggle: document.getElementById('theme-toggle'),
  themeIcon: document.getElementById('theme-icon'),
};

let allResults = [];
let activeFilter = 'all';
let searchQuery = '';
let debounceTimer = null;

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function updateStats(results) {
  const validCount = results.filter((r) => r.valid).length;
  const companyCount = results.filter((r) => r.entityKind === 'Company').length;
  const llpCount = results.filter((r) => r.entityKind === 'LLP').length;

  els.statTotal.textContent = results.length.toLocaleString();
  els.statValid.textContent = validCount.toLocaleString();
  els.statInvalid.textContent = (results.length - validCount).toLocaleString();
  els.statCompanies.textContent = companyCount.toLocaleString();
  els.statLlps.textContent = llpCount.toLocaleString();
}

function getFilteredResults() {
  const q = searchQuery.trim().toLowerCase();
  return allResults.filter((item) => {
    if (activeFilter === 'valid' && !item.valid) return false;
    if (activeFilter === 'invalid' && item.valid) return false;
    if (activeFilter === 'company' && item.entityKind !== 'Company') return false;
    if (activeFilter === 'llp' && item.entityKind !== 'LLP') return false;

    if (!q) return true;
    const haystack = [
      item.raw,
      item.normalized,
      item.entityKind,
      item.listingStatus,
      item.state,
      item.year,
      item.companyType,
      item.nicSector || '',
      item.errors.join(' '),
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

function render() {
  if (allResults.length === 0) {
    els.emptyState.classList.remove('hidden');
    els.activeResults.classList.add('hidden');
    return;
  }

  els.emptyState.classList.add('hidden');
  els.activeResults.classList.remove('hidden');

  const filtered = getFilteredResults();
  const displayList = filtered.slice(0, MAX_RENDER_ROWS);

  if (filtered.length > MAX_RENDER_ROWS) {
    els.notice.classList.remove('hidden');
    els.notice.textContent = `Showing first ${MAX_RENDER_ROWS} of ${filtered.length.toLocaleString()} matching rows for smooth performance. Use Search or Export CSV to access all rows.`;
  } else {
    els.notice.classList.add('hidden');
  }

  if (displayList.length === 0) {
    els.tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:var(--text-muted);padding:1.5rem;">No matching records for the current filter.</td></tr>`;
    els.cards.innerHTML = `<div class="mobile-card" style="text-align:center;color:var(--text-muted);">No matching records for the current filter.</div>`;
    return;
  }

  els.tbody.innerHTML = displayList
    .map((r) => {
      const statusBadge = r.valid
        ? '<span class="badge badge-valid">Valid</span>'
        : '<span class="badge badge-invalid">Invalid</span>';
      const errorHtml =
        r.errors.length > 0
          ? `<ul class="error-list">${r.errors
              .map((e) => `<li>${escapeHtml(e)}</li>`)
              .join('')}</ul>`
          : '';
      const extraDetail = r.nicSector
        ? `<span class="sub-detail">NIC ${escapeHtml(r.nicCode)}: ${escapeHtml(r.nicSector)}</span>`
        : r.rocNumber
        ? `<span class="sub-detail">ROC Reg: ${escapeHtml(r.rocNumber)}</span>`
        : '';

      return `
        <tr>
          <td>${r.lineNumber}</td>
          <td class="mono">${escapeHtml(r.normalized)}</td>
          <td>${statusBadge}</td>
          <td><span class="badge badge-kind">${escapeHtml(r.entityKind)}</span></td>
          <td>${escapeHtml(r.listingStatus)}</td>
          <td>${escapeHtml(r.state)}</td>
          <td>${escapeHtml(r.year)}</td>
          <td>
            <div>${escapeHtml(r.companyType)}</div>
            ${extraDetail}
            ${errorHtml}
          </td>
        </tr>
      `;
    })
    .join('');

  els.cards.innerHTML = displayList
    .map((r) => {
      const statusBadge = r.valid
        ? '<span class="badge badge-valid">Valid</span>'
        : '<span class="badge badge-invalid">Invalid</span>';
      const errorHtml =
        r.errors.length > 0
          ? `<ul class="error-list">${r.errors
              .map((e) => `<li>${escapeHtml(e)}</li>`)
              .join('')}</ul>`
          : '';

      return `
        <article class="mobile-card">
          <div class="mobile-card-top">
            <span class="mono">${escapeHtml(r.normalized)}</span>
            ${statusBadge}
          </div>
          <dl class="mobile-kv">
            <dt>Entity</dt><dd>${escapeHtml(r.entityKind)}</dd>
            <dt>Listing</dt><dd>${escapeHtml(r.listingStatus)}</dd>
            <dt>State / UT</dt><dd>${escapeHtml(r.state)}</dd>
            <dt>Year</dt><dd>${escapeHtml(r.year)}</dd>
            <dt>Type</dt><dd>${escapeHtml(r.companyType)}</dd>
          </dl>
          ${errorHtml}
        </article>
      `;
    })
    .join('');
}

function processInput() {
  allResults = parseBatch(els.input.value);
  updateStats(allResults);
  render();
}

function exportCsv() {
  const rows = getFilteredResults();
  if (rows.length === 0) return;

  const headers = [
    'Line',
    'Input',
    'Normalized',
    'Valid',
    'Entity',
    'Listing Status',
    'State',
    'Year',
    'Company Type',
    'NIC Code',
    'ROC Number',
    'Errors',
  ];

  const csvCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.map(csvCell).join(','),
    ...rows.map((r) =>
      [
        r.lineNumber,
        r.raw,
        r.normalized,
        r.valid ? 'Valid' : 'Invalid',
        r.entityKind,
        r.listingStatus,
        r.state,
        r.year,
        r.companyType,
        r.nicCode || '',
        r.rocNumber || '',
        r.errors.join(' | '),
      ]
        .map(csvCell)
        .join(',')
    ),
  ];

  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'cin-llpin-results.csv';
  a.click();
  URL.revokeObjectURL(url);
}

// Event listeners
els.input.addEventListener('input', () => {
  clearTimeout(debounceTimer);
  debounceTimer = setTimeout(processInput, 120);
});

els.search.addEventListener('input', (e) => {
  searchQuery = e.target.value;
  render();
});

els.tabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    els.tabs.forEach((t) => {
      t.classList.remove('active');
      t.setAttribute('aria-selected', 'false');
    });
    tab.classList.add('active');
    tab.setAttribute('aria-selected', 'true');
    activeFilter = tab.dataset.filter;
    render();
  });
});

els.btnSample.addEventListener('click', () => {
  els.input.value = SAMPLE_MIX;
  processInput();
});

els.btnTricky.addEventListener('click', () => {
  els.input.value = TRICKY_CASES;
  processInput();
});

els.btnClear.addEventListener('click', () => {
  els.input.value = '';
  searchQuery = '';
  els.search.value = '';
  processInput();
});

els.btnExport.addEventListener('click', exportCsv);

// Theme toggle
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  els.themeIcon.textContent = theme === 'dark' ? '☀️' : '🌙';
  localStorage.setItem('filesure-theme', theme);
}

els.themeToggle.addEventListener('click', () => {
  const current = document.documentElement.getAttribute('data-theme') || 'light';
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

const savedTheme =
  localStorage.getItem('filesure-theme') || 'dark';
applyTheme(savedTheme);

// Scroll progress bar
const progressEl = document.getElementById('scroll-progress');
window.addEventListener(
  'scroll',
  () => {
    const docHeight = document.documentElement.scrollHeight - window.innerHeight;
    const pct = docHeight > 0 ? (window.scrollY / docHeight) * 100 : 0;
    if (progressEl) progressEl.style.width = `${Math.min(100, Math.max(0, pct))}%`;
  },
  { passive: true }
);

// Subtle deep-space particle atmosphere canvas
(function initAtmosphere() {
  const canvas = document.getElementById('atmosphere');
  if (!canvas || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const ctx = canvas.getContext('2d');
  let w = (canvas.width = window.innerWidth);
  let h = (canvas.height = window.innerHeight);

  const count = Math.min(55, Math.floor((w * h) / 26000));
  const dots = Array.from({ length: count }, () => ({
    x: Math.random() * w,
    y: Math.random() * h,
    vx: (Math.random() - 0.5) * 0.28,
    vy: (Math.random() - 0.5) * 0.28,
    r: Math.random() * 1.5 + 0.6,
  }));

  window.addEventListener('resize', () => {
    w = canvas.width = window.innerWidth;
    h = canvas.height = window.innerHeight;
  });

  function draw() {
    ctx.clearRect(0, 0, w, h);
    const isLight = document.documentElement.getAttribute('data-theme') === 'light';
    ctx.fillStyle = isLight ? 'rgba(29, 78, 216, 0.18)' : 'rgba(56, 189, 248, 0.35)';

    for (const d of dots) {
      d.x += d.vx;
      d.y += d.vy;
      if (d.x < 0) d.x = w;
      if (d.x > w) d.x = 0;
      if (d.y < 0) d.y = h;
      if (d.y > h) d.y = 0;

      ctx.beginPath();
      ctx.arc(d.x, d.y, d.r, 0, Math.PI * 2);
      ctx.fill();
    }
    requestAnimationFrame(draw);
  }
  draw();
})();
