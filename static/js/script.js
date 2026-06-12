let selected = [];
const MAX = 10;
let userData = {};

// ── PAGE NAVIGATION ───────────────────────────────
function setPage(n) {
  document.querySelectorAll('.page').forEach((p,i) => {
    p.classList.toggle('active', i === n-1);
  });
  ['tab1','tab2','tab3'].forEach((id,i) => {
    const t = document.getElementById(id);
    t.classList.remove('active','done');
    if (i+1 === n) t.classList.add('active');
    if (i+1 < n)  t.classList.add('done');
  });
  window.scrollTo({top:0, behavior:'smooth'});
}

function goToPage2() {
  const name = document.getElementById('user-name').value.trim();
  const age  = document.getElementById('user-age').value.trim();
  if (!name || !age) { alert('Please enter your name and age!'); return; }
  userData = {
    name, age,
    gender:   document.getElementById('user-gender').value || 'Not specified',
    duration: document.getElementById('user-duration').value || 'Not specified'
  };
  setPage(2);
}

// ── SYMPTOM SEARCH ────────────────────────────────
const searchInput = document.getElementById('search');
const suggestions = document.getElementById('suggestions');
const selectedDiv = document.getElementById('selected-symptoms');

searchInput.addEventListener('input', function() {
  const q = searchInput.value.toLowerCase().trim();
  suggestions.innerHTML = '';
  if (!q) { suggestions.style.display = 'none'; return; }

  const matches = allSymptoms.filter(function(s) {
    return s.toLowerCase().replace(/_/g,' ').includes(q) && !selected.includes(s);
  }).slice(0, 8);

  if (!matches.length) { suggestions.style.display = 'none'; return; }

  for (let i = 0; i < matches.length; i++) {
    const div = document.createElement('div');
    div.className = 'sug-item';
    div.innerHTML = '<div class="sug-dot"></div>' + matches[i].replace(/_/g,' ');
    (function(sym){ div.onclick = function(){ addSymptom(sym); }; })(matches[i]);
    suggestions.appendChild(div);
  }
  suggestions.style.display = 'block';
});

function addSymptom(sym) {
  if (selected.includes(sym)) return;
  if (selected.length >= MAX) {
    alert('Maximum 10 symptoms allowed!'); return;
  }
  selected.push(sym);
  searchInput.value = '';
  suggestions.style.display = 'none';
  renderTags();
  updateCount();
}

function removeSymptom(sym) {
  selected = selected.filter(function(s){ return s !== sym; });
  renderTags();
  updateCount();
}

function renderTags() {
  selectedDiv.innerHTML = '';
  for (let i = 0; i < selected.length; i++) {
    const tag = document.createElement('div');
    tag.className = 'tag';
    const sym = selected[i];
    tag.innerHTML = sym.replace(/_/g,' ') +
      '<span class="tag-remove" onclick="removeSymptom(\'' + sym + '\')">✕</span>';
    selectedDiv.appendChild(tag);
  }
}

function updateCount() {
  const el = document.getElementById('count-display');
  el.textContent = selected.length + ' / ' + MAX;
  el.classList.toggle('warn', selected.length >= MAX);
}

document.addEventListener('click', function(e) {
  if (!e.target.closest('#search') && !e.target.closest('#suggestions'))
    suggestions.style.display = 'none';
});

// ── PREDICT ───────────────────────────────────────
function predict() {
  if (selected.length === 0) { alert('Please select at least one symptom!'); return; }

  const btn = document.getElementById('predict-btn');
  btn.textContent = '⏳ Analysing...';
  btn.disabled = true;

  fetch('/predict', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ symptoms: selected })
  })
  .then(function(r){ return r.json(); })
  .then(function(data) {
    btn.textContent = '🧠 Analyse & Predict Disease';
    btn.disabled = false;
    renderResults(data);
    setPage(3);
  });
}

// ── RENDER RESULTS ────────────────────────────────
function renderResults(data) {
  // User info bar
  document.getElementById('user-info-bar').innerHTML =
    '<div class="user-chip">👤 <strong>' + userData.name + '</strong></div>' +
    '<div class="user-chip">🎂 Age: <strong>' + userData.age + '</strong></div>' +
    '<div class="user-chip">⚧ ' + userData.gender + '</div>' +
    '<div class="user-chip">⏱ Symptoms for: <strong>' + userData.duration + '</strong></div>';

  // Final result
  document.getElementById('result-greeting').textContent = 'Hello, ' + userData.name + '! Based on your symptoms:';
  document.getElementById('result-disease').textContent = data.top_disease;

  // Top 5 diseases with progress bars
  const colors = ['#1a56a0', '#00d4aa', '#f6ad55', '#ff6b6b', '#9f7aea'];
  let grid = '';
  for (let i = 0; i < data.top5.length; i++) {
      const d = data.top5[i];
      const color = colors[i];
      const rank = i + 1;
      grid +=
        '<div class="result-row">' +
          '<div class="result-row-left">' +
            '<div class="result-rank" style="background:' + color + '">' + rank + '</div>' +
            '<div class="result-disease-name">' + d.disease + '</div>' +
          '</div>' +
          '<div class="result-row-right">' +
            '<div class="result-bar-wrap">' +
              '<div class="result-bar" style="width:' + d.match + '%;background:' + color + '"></div>' +
            '</div>' +
            '<div class="result-pct" style="color:' + color + '">' + d.match + '%</div>' +
          '</div>' +
        '</div>';
  }
  document.getElementById('models-grid').innerHTML = grid;

  // Description
  document.getElementById('desc-text').textContent = data.description || 'No description available.';

  // Precautions
  let precHTML = '';
  for (let i = 0; i < data.precautions.length; i++) {
      precHTML += '<li><div class="prec-icon">✓</div>' + data.precautions[i] + '</li>';
  }
  document.getElementById('prec-list').innerHTML = precHTML || '<li>No precautions available.</li>';
}

// ── EXPORT TO PDF ─────────────────────────────────
function printReport() {
  window.print();
}