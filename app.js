// ==========================================
// GİZLİ GÜNLÜK - Ana Uygulama Mantığı
// ==========================================

const APP_KEY = 'gizligunluk_v1';
const ENTRIES_KEY = 'gg_entries';
const PIN_KEY = 'gg_pin';

// ── State ──
let state = {
  entries: [],
  currentEntry: null,
  editingId: null,
  selectedDate: null,
  currentMoodFilter: 'tumu',
  pin: null,
  setupPin: '',
  lockPin: '',
  currentTags: [],
  shareTarget: null
};

// ── Audio Engine (Web Audio API) ──
const AudioCtx = window.AudioContext || window.webkitAudioContext;
let ctx = null;
function getCtx() {
  if (!ctx) ctx = new AudioCtx();
  return ctx;
}

function playTone(freq, type = 'sine', duration = 0.12, vol = 0.3, delay = 0) {
  try {
    const ac = getCtx();
    const o = ac.createOscillator();
    const g = ac.createGain();
    o.connect(g); g.connect(ac.destination);
    o.type = type; o.frequency.value = freq;
    const t = ac.currentTime + delay;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + duration);
    o.start(t); o.stop(t + duration + 0.05);
  } catch(e) {}
}

const sounds = {
  tap: () => playTone(800, 'sine', 0.08, 0.2),
  success: () => {
    playTone(523, 'sine', 0.15, 0.3, 0);
    playTone(659, 'sine', 0.15, 0.3, 0.1);
    playTone(784, 'sine', 0.2, 0.3, 0.2);
  },
  error: () => {
    playTone(200, 'sawtooth', 0.3, 0.3, 0);
    playTone(150, 'sawtooth', 0.2, 0.2, 0.15);
  },
  save: () => {
    playTone(440, 'sine', 0.1, 0.2, 0);
    playTone(550, 'sine', 0.1, 0.2, 0.07);
    playTone(660, 'sine', 0.15, 0.25, 0.14);
  },
  delete: () => {
    playTone(300, 'sawtooth', 0.1, 0.2, 0);
    playTone(200, 'sawtooth', 0.15, 0.15, 0.1);
  },
  unlock: () => {
    playTone(400, 'sine', 0.12, 0.2, 0);
    playTone(600, 'sine', 0.12, 0.25, 0.1);
    playTone(800, 'sine', 0.15, 0.3, 0.2);
    playTone(1000, 'sine', 0.12, 0.2, 0.3);
  },
  click: () => playTone(600, 'triangle', 0.06, 0.15),
  newEntry: () => {
    playTone(520, 'sine', 0.12, 0.25, 0);
    playTone(660, 'sine', 0.15, 0.2, 0.12);
  }
};

// ── Encryption (XOR + base64, lightweight for mobile) ──
function encrypt(text, key) {
  if (!text) return '';
  let result = '';
  for (let i = 0; i < text.length; i++) {
    result += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
  }
  return btoa(unescape(encodeURIComponent(result)));
}
function decrypt(enc, key) {
  if (!enc) return '';
  try {
    const text = decodeURIComponent(escape(atob(enc)));
    let result = '';
    for (let i = 0; i < text.length; i++) {
      result += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
    }
    return result;
  } catch(e) { return ''; }
}
function hashPin(pin) {
  let h = 0;
  for (let i = 0; i < pin.length; i++) h = (Math.imul(31, h) + pin.charCodeAt(i)) | 0;
  return Math.abs(h).toString(36);
}

// ── Storage ──
function loadEntries() {
  try {
    const raw = localStorage.getItem(ENTRIES_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    return arr.map(e => ({
      ...e,
      title: decrypt(e.title, state.pin),
      content: decrypt(e.content, state.pin)
    }));
  } catch(e) { return []; }
}
function saveEntries() {
  const arr = state.entries.map(e => ({
    ...e,
    title: encrypt(e.title, state.pin),
    content: encrypt(e.content, state.pin)
  }));
  localStorage.setItem(ENTRIES_KEY, JSON.stringify(arr));
}

// ── Moods ──
const MOODS = {
  harika: { emoji: '🤩', label: 'Harika', color: '#69f0ae' },
  iyi:    { emoji: '😊', label: 'İyi', color: '#40c4ff' },
  normal: { emoji: '😐', label: 'Normal', color: '#ffd740' },
  kotu:   { emoji: '😔', label: 'Kötü', color: '#ff6e40' },
  berbat: { emoji: '😣', label: 'Berbat', color: '#ef5350' }
};

// ── Turkish dates ──
const TR_DAYS = ['Paz','Pzt','Sal','Çar','Per','Cum','Cmt'];
const TR_DAYS_FULL = ['Pazar','Pazartesi','Salı','Çarşamba','Perşembe','Cuma','Cumartesi'];
const TR_MONTHS = ['Ocak','Şubat','Mart','Nisan','Mayıs','Haziran','Temmuz','Ağustos','Eylül','Ekim','Kasım','Aralık'];

function formatDate(dateStr) {
  const d = new Date(dateStr);
  return `${d.getDate()} ${TR_MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}
function formatDateTime(dateStr) {
  const d = new Date(dateStr);
  const pad = n => String(n).padStart(2,'0');
  return `${TR_DAYS_FULL[d.getDay()]}, ${d.getDate()} ${TR_MONTHS[d.getMonth()]} ${d.getFullYear()} · ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function formatTime(dateStr) {
  const d = new Date(dateStr);
  const pad = n => String(n).padStart(2,'0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}
function toDateKey(d) {
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}

// ── Init ──
function init() {
  const storedPin = localStorage.getItem(PIN_KEY);
  if (!storedPin) {
    showScreen('setupScreen');
    buildKeypad('setupKeypad', onSetupKey);
    buildKeypad('setupKeypad2', onSetupKey2);
  } else {
    showScreen('lockScreen');
    buildKeypad('lockKeypad', onLockKey);
  }
}

// ── Screens ──
function showScreen(id) {
  document.querySelectorAll('.screen').forEach(s => s.classList.add('hidden'));
  document.getElementById(id).classList.remove('hidden');
}

// ── Keypad Builder ──
function buildKeypad(containerId, handler) {
  const keys = ['1','2','3','4','5','6','7','8','9','','0','⌫'];
  const subs = ['','ABC','DEF','GHI','JKL','MNO','PQRS','TUV','WXYZ','','',''];
  const el = document.getElementById(containerId);
  el.innerHTML = '';
  keys.forEach((k, i) => {
    const btn = document.createElement('button');
    if (!k) { btn.className = 'key-btn empty'; }
    else if (k === '⌫') { btn.className = 'key-btn del'; btn.textContent = '⌫'; }
    else {
      btn.className = 'key-btn';
      btn.innerHTML = k + (subs[i] ? `<span class="key-sub">${subs[i]}</span>` : '');
    }
    if (k) btn.addEventListener('click', () => {
      addRipple(btn);
      sounds.tap();
      handler(k === '⌫' ? 'del' : k);
    });
    el.appendChild(btn);
  });
}

function addRipple(el) {
  const r = document.createElement('span');
  r.className = 'ripple';
  const s = Math.max(el.offsetWidth, el.offsetHeight);
  r.style.cssText = `width:${s}px;height:${s}px;left:${el.offsetWidth/2 - s/2}px;top:${el.offsetHeight/2 - s/2}px`;
  el.appendChild(r);
  setTimeout(() => r.remove(), 600);
}

// ── Setup Flow ──
let step2PendingPin = '';
function onSetupKey(k) {
  if (k === 'del') state.setupPin = state.setupPin.slice(0,-1);
  else if (state.setupPin.length < 4) state.setupPin += k;
  updatePinDisplay('setupPinDisplay', state.setupPin);
  if (state.setupPin.length === 4) {
    setTimeout(() => {
      step2PendingPin = state.setupPin;
      state.setupPin = '';
      document.getElementById('setupStep1').classList.add('hidden');
      document.getElementById('setupStep2').classList.remove('hidden');
    }, 300);
  }
}
function onSetupKey2(k) {
  if (k === 'del') state.lockPin = state.lockPin.slice(0,-1);
  else if (state.lockPin.length < 4) state.lockPin += k;
  updatePinDisplay('setupPinDisplay2', state.lockPin);
  if (state.lockPin.length === 4) {
    setTimeout(() => {
      if (state.lockPin === step2PendingPin) {
        state.pin = state.lockPin;
        localStorage.setItem(PIN_KEY, hashPin(state.pin));
        sounds.unlock();
        showToast('PIN kaydedildi! 🎉', 'success');
        state.lockPin = '';
        setTimeout(enterApp, 500);
      } else {
        sounds.error();
        showToast('PIN\'ler eşleşmiyor!', 'error');
        shakeDisplay('setupPinDisplay2');
        state.lockPin = '';
        updatePinDisplay('setupPinDisplay2', '');
      }
    }, 300);
  }
}

// ── Lock Flow ──
function onLockKey(k) {
  if (k === 'del') state.lockPin = state.lockPin.slice(0,-1);
  else if (state.lockPin.length < 4) state.lockPin += k;
  updatePinDisplay('lockPinDisplay', state.lockPin);
  if (state.lockPin.length === 4) {
    setTimeout(() => {
      const stored = localStorage.getItem(PIN_KEY);
      if (hashPin(state.lockPin) === stored) {
        state.pin = state.lockPin;
        sounds.unlock();
        enterApp();
      } else {
        sounds.error();
        shakeDisplay('lockPinDisplay');
        showToast('Yanlış PIN!', 'error');
        state.lockPin = '';
        updatePinDisplay('lockPinDisplay', '');
      }
    }, 300);
  }
}

function updatePinDisplay(id, val) {
  const dots = document.getElementById(id).querySelectorAll('.pin-dot');
  dots.forEach((d, i) => {
    d.classList.toggle('filled', i < val.length);
    d.classList.remove('error');
  });
}
function shakeDisplay(id) {
  const dots = document.getElementById(id).querySelectorAll('.pin-dot');
  dots.forEach(d => { d.classList.remove('filled'); d.classList.add('error'); });
  setTimeout(() => dots.forEach(d => d.classList.remove('error')), 600);
}

// ── Enter App ──
function enterApp() {
  state.entries = loadEntries();
  state.selectedDate = toDateKey(new Date());
  showScreen('mainScreen');
  buildDateStrip();
  buildStats();
  renderEntries();
  sounds.success();
  state.lockPin = '';
}

function lockApp() {
  sounds.click();
  state.pin = null;
  state.lockPin = '';
  showScreen('lockScreen');
  updatePinDisplay('lockPinDisplay', '');
  buildKeypad('lockKeypad', onLockKey);
}

function resetApp() {
  if (!confirm('Tüm veriler silinecek. Emin misin?')) return;
  localStorage.clear();
  location.reload();
}

// ── Date Strip ──
function buildDateStrip() {
  const strip = document.getElementById('dateStrip');
  strip.innerHTML = '';
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    const key = toDateKey(d);
    const chip = document.createElement('div');
    chip.className = 'date-chip' + (key === state.selectedDate ? ' active' : '');
    chip.innerHTML = `<span class="day-num">${d.getDate()}</span><span class="day-name">${TR_DAYS[d.getDay()]}</span>`;
    chip.onclick = () => { sounds.click(); selectDate(key, chip); };
    strip.appendChild(chip);
  }
  // Scroll active into view
  const active = strip.querySelector('.active');
  if (active) active.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
}

function selectDate(key, chip) {
  state.selectedDate = key;
  document.querySelectorAll('.date-chip').forEach(c => c.classList.remove('active'));
  chip.classList.add('active');
  state.currentMoodFilter = 'tumu';
  document.querySelectorAll('.mood-btn').forEach(b => b.classList.toggle('selected', b.dataset.mood === 'tumu'));
  renderEntries();
  buildStats();
}

// ── Stats ──
function buildStats() {
  const row = document.getElementById('statsRow');
  const total = state.entries.length;
  const thisMonth = state.entries.filter(e => {
    const d = new Date(e.date);
    const n = new Date();
    return d.getMonth() === n.getMonth() && d.getFullYear() === n.getFullYear();
  }).length;
  const streak = calcStreak();
  row.innerHTML = `
    <div class="stat-card"><div class="stat-num">${total}</div><div class="stat-lbl">Toplam</div></div>
    <div class="stat-card"><div class="stat-num">${thisMonth}</div><div class="stat-lbl">Bu Ay</div></div>
    <div class="stat-card"><div class="stat-num">${streak}</div><div class="stat-lbl">Gün Serisi</div></div>
  `;
}
function calcStreak() {
  const dates = [...new Set(state.entries.map(e => e.date.split('T')[0]))].sort().reverse();
  let streak = 0, cur = new Date();
  for (const d of dates) {
    const diff = Math.round((cur - new Date(d)) / 86400000);
    if (diff <= 1) { streak++; cur = new Date(d); }
    else break;
  }
  return streak;
}

// ── Mood Filter ──
function filterMood(mood) {
  sounds.click();
  state.currentMoodFilter = mood;
  document.querySelectorAll('.mood-btn').forEach(b => b.classList.toggle('selected', b.dataset.mood === mood));
  renderEntries();
}

// ── Render Entries ──
function renderEntries() {
  const area = document.getElementById('entriesArea');
  let filtered = state.entries.filter(e => {
    const dateMatch = state.selectedDate ? e.date.startsWith(state.selectedDate) : true;
    const moodMatch = state.currentMoodFilter === 'tumu' || e.mood === state.currentMoodFilter;
    return dateMatch && moodMatch;
  }).sort((a,b) => new Date(b.date) - new Date(a.date));

  if (filtered.length === 0) {
    const d = new Date(state.selectedDate);
    area.innerHTML = `<div class="no-entries"><span class="big-icon">📖</span>
      <div>${d.getDate()} ${TR_MONTHS[d.getMonth()]} için kayıt yok</div>
      <div style="margin-top:8px;font-size:0.8rem">✏️ düğmesine bas ve yaz!</div></div>`;
    return;
  }

  area.innerHTML = '';
  filtered.forEach(entry => {
    const m = MOODS[entry.mood] || MOODS.normal;
    const card = document.createElement('div');
    card.className = `entry-card mood-${entry.mood}`;
    card.innerHTML = `
      <div class="entry-header">
        <span class="entry-mood-emoji">${m.emoji}</span>
        <div class="entry-meta">
          <div class="entry-date-text">${formatDate(entry.date)}</div>
          <div class="entry-time">${formatTime(entry.date)}</div>
        </div>
      </div>
      ${entry.title ? `<div class="entry-title">${escHtml(entry.title)}</div>` : ''}
      <div class="entry-preview">${escHtml(entry.content)}</div>
      ${entry.tags?.length ? `<div class="entry-tags">${entry.tags.map(t=>`<span class="tag">#${escHtml(t)}</span>`).join('')}</div>` : ''}
    `;
    card.onclick = () => { sounds.click(); openDetail(entry.id); };
    area.appendChild(card);
  });
}

function escHtml(s) {
  return (s || '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
}

// ── New Entry ──
function newEntry() {
  sounds.newEntry();
  state.editingId = null;
  state.currentTags = [];
  state.currentEntry = null;
  const now = new Date();
  document.getElementById('editorDateStr').textContent = formatDate(now.toISOString());
  document.getElementById('editorTimeStr').textContent = formatTime(now.toISOString());
  document.getElementById('titleInput').value = '';
  document.getElementById('contentInput').value = '';
  buildEditorMoods('iyi');
  buildTagRow();
  showScreen('editorScreen');
  setTimeout(() => document.getElementById('titleInput').focus(), 400);
}

function buildEditorMoods(selectedMood) {
  const row = document.getElementById('editorMoodRow');
  row.innerHTML = Object.entries(MOODS).map(([key, m]) =>
    `<button class="editor-mood-btn${selectedMood===key?' selected':''}" data-mood="${key}" onclick="selectEditorMood('${key}')">${m.emoji}</button>`
  ).join('');
}

function selectEditorMood(mood) {
  sounds.click();
  document.querySelectorAll('.editor-mood-btn').forEach(b => b.classList.toggle('selected', b.dataset.mood === mood));
}

function buildTagRow() {
  const row = document.getElementById('tagRow');
  const inp = document.getElementById('tagInput');
  const existing = state.currentTags.map(t =>
    `<span class="tag-active" onclick="removeTag('${t}')">#${escHtml(t)} ×</span>`
  ).join('');
  row.innerHTML = existing;
  const input = document.createElement('input');
  input.className = 'tag-input';
  input.placeholder = state.currentTags.length < 5 ? '# etiket...' : '';
  input.maxLength = 20;
  input.addEventListener('keydown', e => {
    if ((e.key === 'Enter' || e.key === ' ' || e.key === ',') && input.value.trim()) {
      e.preventDefault();
      addTag(input.value.trim().replace(/[^a-zA-Z0-9çğıöşüÇĞİÖŞÜ]/g,''));
    }
    if (e.key === 'Backspace' && !input.value && state.currentTags.length) {
      removeTag(state.currentTags[state.currentTags.length-1]);
    }
  });
  row.appendChild(input);
}
function addTag(t) {
  if (!t || state.currentTags.includes(t) || state.currentTags.length >= 5) return;
  state.currentTags.push(t);
  buildTagRow();
}
function removeTag(t) {
  state.currentTags = state.currentTags.filter(x => x !== t);
  buildTagRow();
}

// ── Save Entry ──
function saveEntry() {
  const title = document.getElementById('titleInput').value.trim();
  const content = document.getElementById('contentInput').value.trim();
  if (!content) { sounds.error(); showToast('Bir şeyler yaz önce!', 'error'); return; }

  const mood = document.querySelector('.editor-mood-btn.selected')?.dataset.mood || 'normal';
  const now = new Date();

  if (state.editingId) {
    const idx = state.entries.findIndex(e => e.id === state.editingId);
    if (idx !== -1) {
      state.entries[idx] = { ...state.entries[idx], title, content, mood, tags: [...state.currentTags], updatedAt: now.toISOString() };
    }
  } else {
    state.entries.unshift({
      id: Date.now().toString(36) + Math.random().toString(36).slice(2),
      date: now.toISOString(),
      title, content, mood,
      tags: [...state.currentTags],
      createdAt: now.toISOString()
    });
  }
  saveEntries();
  sounds.save();
  showToast(state.editingId ? 'Güncellendi ✦' : 'Kaydedildi ✦', 'success');
  state.selectedDate = toDateKey(now);
  buildDateStrip();
  buildStats();
  renderEntries();
  setTimeout(() => showScreen('mainScreen'), 300);
}

function closeEditor() {
  sounds.click();
  showScreen('mainScreen');
}

// ── Detail View ──
function openDetail(id) {
  const entry = state.entries.find(e => e.id === id);
  if (!entry) return;
  state.currentEntry = entry;
  const m = MOODS[entry.mood] || MOODS.normal;
  document.getElementById('detailEmoji').textContent = m.emoji;
  document.getElementById('detailTitle').textContent = entry.title || '(Başlıksız)';
  document.getElementById('detailDatetime').textContent = formatDateTime(entry.date);
  document.getElementById('detailContent').textContent = entry.content;
  const tags = document.getElementById('detailTags');
  tags.innerHTML = (entry.tags||[]).map(t => `<span class="tag">#${escHtml(t)}</span>`).join('');
  const banner = document.getElementById('detailBanner');
  banner.style.borderLeft = `4px solid ${m.color}`;
  showScreen('detailScreen');
}

function closeDetail() {
  sounds.click();
  showScreen('mainScreen');
}

function editCurrentEntry() {
  if (!state.currentEntry) return;
  sounds.click();
  state.editingId = state.currentEntry.id;
  state.currentTags = [...(state.currentEntry.tags || [])];
  const d = new Date(state.currentEntry.date);
  document.getElementById('editorDateStr').textContent = formatDate(d.toISOString());
  document.getElementById('editorTimeStr').textContent = formatTime(d.toISOString());
  document.getElementById('titleInput').value = state.currentEntry.title || '';
  document.getElementById('contentInput').value = state.currentEntry.content || '';
  buildEditorMoods(state.currentEntry.mood || 'normal');
  buildTagRow();
  showScreen('editorScreen');
  setTimeout(() => document.getElementById('contentInput').focus(), 400);
}

function deleteCurrentEntry() {
  const id = state.editingId || state.currentEntry?.id;
  if (!id) return;
  if (!confirm('Bu kayıt silinsin mi?')) return;
  sounds.delete();
  state.entries = state.entries.filter(e => e.id !== id);
  saveEntries();
  buildStats();
  renderEntries();
  showToast('Silindi', 'info');
  showScreen('mainScreen');
  state.editingId = null;
  state.currentEntry = null;
}

// ── Emoji Picker (simple) ──
const EMOJIS = ['😊','😔','🥰','😤','😴','🎉','💡','✨','🌙','🌞','❤️','💙','💜','🔥','🌈','🎵','📚','🏃','🍕','☕'];
let emojiPickerOpen = false;
function insertEmoji() {
  sounds.click();
  if (emojiPickerOpen) { closeEmojiPicker(); return; }
  const picker = document.createElement('div');
  picker.id = 'emojiPicker';
  picker.style.cssText = `
    position:fixed;bottom:80px;left:20px;right:20px;z-index:150;
    background:#231240;border:1px solid rgba(179,157,219,0.2);border-radius:16px;
    padding:12px;display:flex;flex-wrap:wrap;gap:8px;justify-content:center;
    box-shadow:0 -8px 40px rgba(0,0,0,0.5);
  `;
  EMOJIS.forEach(emoji => {
    const btn = document.createElement('button');
    btn.textContent = emoji;
    btn.style.cssText = 'font-size:1.6rem;background:none;border:none;cursor:pointer;padding:4px;';
    btn.onclick = () => {
      sounds.tap();
      const ta = document.getElementById('contentInput');
      const start = ta.selectionStart;
      ta.value = ta.value.slice(0, start) + emoji + ta.value.slice(ta.selectionEnd);
      ta.selectionStart = ta.selectionEnd = start + emoji.length;
      ta.focus();
      closeEmojiPicker();
    };
    picker.appendChild(btn);
  });
  document.body.appendChild(picker);
  emojiPickerOpen = true;
  setTimeout(() => document.addEventListener('click', closeEmojiPickerOutside), 100);
}
function closeEmojiPickerOutside(e) {
  const p = document.getElementById('emojiPicker');
  if (p && !p.contains(e.target)) closeEmojiPicker();
}
function closeEmojiPicker() {
  const p = document.getElementById('emojiPicker');
  if (p) p.remove();
  emojiPickerOpen = false;
  document.removeEventListener('click', closeEmojiPickerOutside);
}

// ── Share ──
function shareEntry() {
  sounds.click();
  const entry = state.currentEntry || (state.editingId ? state.entries.find(e => e.id === state.editingId) : null);
  if (!entry && !document.getElementById('contentInput').value.trim()) {
    showToast('Önce bir şeyler yaz!', 'error');
    return;
  }
  state.shareTarget = entry || {
    title: document.getElementById('titleInput').value.trim(),
    content: document.getElementById('contentInput').value.trim(),
    date: new Date().toISOString(),
    mood: document.querySelector('.editor-mood-btn.selected')?.dataset.mood || 'normal'
  };
  document.getElementById('shareModal').classList.add('open');
}

function closeShareModal(e) {
  if (!e || e.target === document.getElementById('shareModal')) {
    document.getElementById('shareModal').classList.remove('open');
  }
}

async function doShare(type) {
  const e = state.shareTarget;
  if (!e) return;
  sounds.click();
  const m = MOODS[e.mood] || MOODS.normal;
  const text = `${m.emoji} ${e.title || 'Günlük Kaydım'}\n\n${e.content}\n\n📅 ${formatDateTime(e.date)}\n\n✦ Gizli Günlük ile yazıldı`;

  closeShareModal();

  if (type === 'text') {
    try {
      await navigator.clipboard.writeText(text);
      showToast('Panoya kopyalandı! 📋', 'success');
    } catch { showToast('Kopyalanamadı', 'error'); }
  } else if (type === 'native') {
    if (navigator.share) {
      try {
        await navigator.share({ title: e.title || 'Günlük Kaydım', text });
        showToast('Paylaşıldı ✦', 'success');
      } catch {}
    } else {
      await navigator.clipboard.writeText(text);
      showToast('Panoya kopyalandı! 📋', 'success');
    }
  } else if (type === 'image') {
    shareAsImage(e);
  }
}

function shareAsImage(entry) {
  const m = MOODS[entry.mood] || MOODS.normal;
  const canvas = document.createElement('canvas');
  canvas.width = 1080; canvas.height = 1080;
  const cx = canvas.getContext('2d');

  // Background gradient
  const grd = cx.createLinearGradient(0, 0, 1080, 1080);
  grd.addColorStop(0, '#0d0618');
  grd.addColorStop(0.5, '#1a0a2e');
  grd.addColorStop(1, '#0d0618');
  cx.fillStyle = grd;
  cx.fillRect(0, 0, 1080, 1080);

  // Decorative circles
  cx.globalAlpha = 0.1;
  cx.fillStyle = '#e040fb';
  cx.beginPath(); cx.arc(200, 200, 300, 0, Math.PI*2); cx.fill();
  cx.fillStyle = '#40c4ff';
  cx.beginPath(); cx.arc(880, 880, 250, 0, Math.PI*2); cx.fill();
  cx.globalAlpha = 1;

  // App name
  cx.fillStyle = '#b39ddb';
  cx.font = '36px serif';
  cx.textAlign = 'center';
  cx.fillText('✦ Gizli Günlük ✦', 540, 80);

  // Mood emoji
  cx.font = '120px serif';
  cx.fillText(m.emoji, 540, 240);

  // Title
  cx.fillStyle = '#f3e8ff';
  cx.font = 'bold 56px serif';
  const title = entry.title || 'Günlük Kaydım';
  cx.fillText(title.length > 30 ? title.slice(0,27)+'...' : title, 540, 340);

  // Content
  cx.fillStyle = '#b39ddb';
  cx.font = '38px sans-serif';
  const words = entry.content.split(' ');
  let line = '', lines = [], maxW = 900;
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (cx.measureText(test).width > maxW && line) { lines.push(line); line = w; }
    else line = test;
    if (lines.length >= 8) break;
  }
  if (line && lines.length < 8) lines.push(line);
  if (entry.content.split(' ').length > words.slice(0, lines.join(' ').split(' ').length).length) lines[lines.length-1] += '...';
  lines.forEach((l, i) => cx.fillText(l, 540, 440 + i * 56));

  // Date
  cx.fillStyle = '#7c5cbf';
  cx.font = '32px sans-serif';
  cx.fillText(formatDateTime(entry.date), 540, 960);

  // Download
  const link = document.createElement('a');
  link.download = `gunluk-${Date.now()}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
  showToast('Görsel oluşturuldu! 🖼️', 'success');
}

// ── Search ──
function showSearch() {
  sounds.click();
  const q = prompt('Ara:');
  if (!q) return;
  const results = state.entries.filter(e =>
    (e.title+e.content+' '+(e.tags||[]).join(' ')).toLowerCase().includes(q.toLowerCase())
  );
  showToast(`${results.length} sonuç bulundu`, 'info');
  if (results.length) {
    state.selectedDate = null;
    const area = document.getElementById('entriesArea');
    area.innerHTML = `<div class="section-label">🔍 "${q}" için ${results.length} sonuç</div>`;
    results.sort((a,b) => new Date(b.date)-new Date(a.date)).forEach(entry => {
      const m = MOODS[entry.mood] || MOODS.normal;
      const card = document.createElement('div');
      card.className = `entry-card mood-${entry.mood}`;
      card.innerHTML = `
        <div class="entry-header">
          <span class="entry-mood-emoji">${m.emoji}</span>
          <div class="entry-meta">
            <div class="entry-date-text">${formatDateTime(entry.date)}</div>
          </div>
        </div>
        ${entry.title ? `<div class="entry-title">${escHtml(entry.title)}</div>` : ''}
        <div class="entry-preview">${escHtml(entry.content)}</div>
      `;
      card.onclick = () => { sounds.click(); openDetail(entry.id); };
      area.appendChild(card);
    });
  }
}

// ── Toast ──
function showToast(msg, type = 'info') {
  const t = document.getElementById('toast');
  t.textContent = msg;
  t.className = `toast ${type} show`;
  setTimeout(() => t.classList.remove('show'), 2500);
}

// ── SW Registration ──
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js')
      .then(() => console.log('SW registered'))
      .catch(e => console.log('SW failed:', e));
  });
}

// ── Start ──
document.addEventListener('DOMContentLoaded', init);
