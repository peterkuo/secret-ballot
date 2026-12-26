'use strict';

(() => {
  const el = id => document.getElementById(id);
  const LANG_KEY = 'secret-ballot.language';
  const STATE_KEY = 'secret-ballot.state';
  const PREF_KEY = 'secret-ballot.prefs';
  const SCHEMA_VERSION = 1;
  const MAX_OPTIONS = 20;

  const language = el('language');
  const helpDialog = el('helpDialog');
  const confirmDialog = el('confirmDialog');

  let choice = matchLanguage(new URLSearchParams(location.search).get('lang'));
  try { choice ||= matchLanguage(localStorage.getItem(LANG_KEY)); } catch {}

  let currentLang = 'en';
  let toastTimer = null;
  let pendingConfirm = null;

  // Preferences (persisted separately from poll state)
  let prefs = { shuffle: false, haptics: true };
  try {
    const raw = localStorage.getItem(PREF_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        prefs.shuffle = Boolean(parsed.shuffle);
        prefs.haptics = parsed.haptics !== false;
      }
    }
  } catch {}

  function savePrefs() {
    try { localStorage.setItem(PREF_KEY, JSON.stringify(prefs)); } catch {}
  }

  // Core state: strictly anonymous — stores ONLY option counts and totalBallots,
  // never voter order, timestamps, or individual ballot records.
  function defaultState() {
    return {
      schemaVersion: SCHEMA_VERSION,
      phase: 'setup', // 'setup' | 'vote' | 'handoff' | 'results'
      title: '',
      mode: 'single', // 'single' | 'multi' | 'yn'
      maxSelect: 0,   // 0 = unlimited (for multi)
      expected: 0,    // 0 = unlimited
      options: ['', ''],
      counts: [],
      totalBallots: 0,
      revealedAt: ''
    };
  }

  let state = loadState();
  // Ephemeral in-memory selection, display order & backup for custom options when toggling Yes/No/Abstain
  let currentSelection = new Set();
  let currentOrder = [];
  let customOptionsBackup = null;

  function loadState() {
    try {
      const raw = localStorage.getItem(STATE_KEY);
      if (!raw) return defaultState();
      const s = JSON.parse(raw);
      if (!s || typeof s !== 'object' || s.schemaVersion !== SCHEMA_VERSION) return defaultState();
      const phase = ['setup', 'vote', 'handoff', 'results'].includes(s.phase) ? s.phase : 'setup';
      const mode = ['single', 'multi', 'yn'].includes(s.mode) ? s.mode : 'single';
      const options = Array.isArray(s.options) && s.options.length >= 2
        ? s.options.slice(0, MAX_OPTIONS).map(x => String(x || '').slice(0, 80))
        : ['', ''];
      const counts = Array.isArray(s.counts) && s.counts.length === options.length
        ? s.counts.map(n => (Number.isInteger(n) && n >= 0 ? n : 0))
        : options.map(() => 0);
      const totalBallots = Number.isInteger(s.totalBallots) && s.totalBallots >= 0 ? s.totalBallots : 0;
      const expected = Number.isInteger(s.expected) && s.expected >= 0 && s.expected <= 500 ? s.expected : 0;
      const maxSelect = Number.isInteger(s.maxSelect) && s.maxSelect >= 0 ? s.maxSelect : 0;
      return {
        schemaVersion: SCHEMA_VERSION,
        phase,
        title: typeof s.title === 'string' ? s.title.slice(0, 120) : '',
        mode,
        maxSelect,
        expected,
        options,
        counts,
        totalBallots,
        revealedAt: typeof s.revealedAt === 'string' ? s.revealedAt : ''
      };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    try { localStorage.setItem(STATE_KEY, JSON.stringify(state)); } catch {}
  }

  // Expose idle guard for site.js manual update check
  window.isBallotIdle = () => state.phase === 'setup' && state.totalBallots === 0;

  // Global error escape hatch
  function showErrorBanner() {
    const banner = el('errorBanner');
    if (banner) banner.hidden = false;
  }
  window.addEventListener('error', showErrorBanner);
  window.addEventListener('unhandledrejection', showErrorBanner);
  el('errorReset').onclick = () => {
    try { localStorage.removeItem(STATE_KEY); } catch {}
    state = defaultState();
    currentSelection.clear();
    el('errorBanner').hidden = true;
    renderAll();
  };

  // Localization helpers
  function t(key, vars) {
    const dict = messages[currentLang] || messages.en;
    let str = dict[key] ?? messages.en[key] ?? key;
    if (vars) {
      for (const [k, v] of Object.entries(vars)) {
        str = str.replaceAll('{' + k + '}', String(v));
      }
    }
    return str;
  }

  function showToast(text) {
    const node = el('toast');
    if (!node) return;
    clearTimeout(toastTimer);
    node.textContent = text;
    node.hidden = false;
    try {
      if (typeof node.showPopover === 'function') {
        if (node.matches(':popover-open')) node.hidePopover();
        node.showPopover();
      }
    } catch {}
    toastTimer = setTimeout(() => {
      try {
        if (typeof node.hidePopover === 'function' && node.matches(':popover-open')) {
          node.hidePopover();
        }
      } catch {}
      node.hidden = true;
    }, 1800);
  }

  function renderVersion() {
    const verEl = el('version');
    if (!verEl) return;
    verEl.textContent = '';
    const vSpan = document.createElement('span');
    vSpan.textContent = RELEASE + ' · Beta ';
    const bySpan = document.createElement('span');
    bySpan.className = 'byline';
    bySpan.textContent = 'by TaiOne';
    verEl.append(vSpan, bySpan);
  }

  function renderGuideParagraph(id, boldKey, textKey) {
    const node = el(id);
    if (!node) return;
    node.textContent = '';
    const strong = document.createElement('strong');
    strong.textContent = t(boldKey);
    node.append(strong, document.createTextNode(' — ' + t(textKey)));
  }

  function translate() {
    currentLang = choice || detectLanguage(navigator.languages, navigator.language);
    const dict = messages[currentLang] || messages.en;
    document.documentElement.lang = currentLang;
    document.documentElement.dir = currentLang === 'ar' ? 'rtl' : 'ltr';
    document.title = dict.appTitle || 'Secret Ballot';
    language.options[0].textContent = dict.auto;
    language.value = choice || 'auto';
    for (const id of ['language', 'help', 'close']) {
      if (el(id)) el(id).setAttribute('aria-label', dict[id]);
    }
    for (const node of document.querySelectorAll('[data-text]')) {
      const val = dict[node.dataset.text];
      if (val !== undefined) node.textContent = val;
    }
    el('pollTitle').placeholder = t('topicPlaceholder');
    renderGuideParagraph('guideStep1', 'guideStep1Bold', 'guideStep1Text');
    renderGuideParagraph('guideStep2', 'guideStep2Bold', 'guideStep2Text');
    renderGuideParagraph('guideStep3', 'guideStep3Bold', 'guideStep3Text');
    renderGuideParagraph('guidePrivacy', 'guidePrivacyBold', 'guidePrivacyText');

    const fb = el('feedback');
    if (fb) {
      const ver = typeof RELEASE === 'string' ? RELEASE : '';
      const params = new URLSearchParams({ app: 'secret-ballot', v: ver, lang: currentLang });
      fb.setAttribute('href', 'https://peterkuo.github.io/webApps/feedback/?' + params.toString());
    }
    if (state.phase === 'setup' && state.mode === 'yn') {
      state.options = [t('ynYes'), t('ynNo'), t('ynAbstain')];
    }
    renderAll();
  }

  // Optional URL hash prefill (topic & options only, never votes or existing drafts)
  function applyHashPrefill() {
    if (!location.hash || location.hash.length < 2) return;
    try {
      const params = new URLSearchParams(location.hash.slice(1));
      const title = params.get('title');
      const mode = params.get('mode');
      const optsRaw = params.get('opts');
      if (!title && !optsRaw && !mode) return;
      const hasDraft = state.title.trim() !== '' || state.options.some(o => o.trim() !== '');
      if (state.phase !== 'setup' || state.totalBallots > 0 || hasDraft) return;
      const next = defaultState();
      if (title) next.title = title.slice(0, 120);
      if (['single', 'multi', 'yn'].includes(mode)) next.mode = mode;
      if (next.mode === 'yn') {
        next.options = [t('ynYes'), t('ynNo'), t('ynAbstain')];
      } else if (optsRaw) {
        const list = optsRaw.split('|').map(s => s.trim().slice(0, 80)).filter(Boolean).slice(0, MAX_OPTIONS);
        if (list.length >= 2) next.options = list;
      }
      state = next;
      saveState();
      if (location.protocol !== 'file:') {
        history.replaceState(null, '', location.pathname + location.search);
      }
    } catch {}
  }

  // Fisher-Yates shuffle for optional option-order randomization
  function buildVoterOrder() {
    const arr = state.options.map((_, i) => i);
    if (prefs.shuffle && state.mode !== 'yn') {
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
    }
    currentOrder = arr;
  }

  // Render Setup
  function renderSetup() {
    const titleInput = el('pollTitle');
    if (document.activeElement !== titleInput) titleInput.value = state.title;

    const modes = [
      ['modeSingle', 'single'],
      ['modeMulti', 'multi'],
      ['modeYn', 'yn']
    ];
    for (const [btnId, m] of modes) {
      const btn = el(btnId);
      const active = state.mode === m;
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-checked', String(active));
    }

    const maxRow = el('maxSelectRow');
    maxRow.hidden = state.mode !== 'multi';
    el('maxSelectUnlimited').classList.toggle('is-active', state.maxSelect === 0);
    el('maxSelectValue').textContent = state.maxSelect === 0 ? '—' : String(state.maxSelect);

    el('expectedUnlimited').classList.toggle('is-active', state.expected === 0);
    el('expectedValue').textContent = state.expected === 0 ? '—' : String(state.expected);
    const expectedSummary = el('expectedSummaryValue');
    if (expectedSummary) {
      expectedSummary.textContent = state.expected === 0 ? t('unlimited') : String(state.expected);
    }

    const isYn = state.mode === 'yn';
    const listEl = el('optionsList');
    const activeIndex = listEl.contains(document.activeElement)
      ? Number(document.activeElement.dataset.optIndex)
      : -1;
    listEl.classList.toggle('is-readonly', isYn);
    listEl.textContent = '';

    state.options.forEach((optText, idx) => {
      const row = document.createElement('div');
      row.className = 'option-row';

      const input = document.createElement('input');
      input.type = 'text';
      input.maxLength = 80;
      input.autocomplete = 'off';
      input.value = optText;
      input.readOnly = isYn;
      input.dataset.optIndex = String(idx);
      input.placeholder = t('optionPlaceholder', { n: idx + 1 });
      input.setAttribute('aria-label', t('optionPlaceholder', { n: idx + 1 }));
      input.oninput = e => {
        if (state.mode === 'yn') return;
        state.options[idx] = e.target.value;
        el('setupError').hidden = true;
        saveState();
      };

      row.append(input);

      if (!isYn) {
        const rm = document.createElement('button');
        rm.type = 'button';
        rm.className = 'remove-opt-btn';
        rm.textContent = '×';
        rm.disabled = state.options.length <= 2;
        rm.setAttribute('aria-label', t('removeOption'));
        rm.onclick = () => {
          if (state.options.length <= 2) return;
          state.options.splice(idx, 1);
          if (state.maxSelect > state.options.length) state.maxSelect = state.options.length;
          saveState();
          renderSetup();
        };
        row.append(rm);
      }

      listEl.append(row);
      if (!isYn && idx === activeIndex) input.focus();
    });

    const addBtn = el('addOption');
    addBtn.hidden = isYn;
    addBtn.disabled = isYn || state.options.length >= MAX_OPTIONS;
  }

  // Create crisp minimalist SVG check/radio indicator
  function createIndicatorSvg(isMulti, selected) {
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('class', 'ballot-check');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('aria-hidden', 'true');

    if (isMulti) {
      const rect = document.createElementNS(ns, 'rect');
      rect.setAttribute('x', '3.5');
      rect.setAttribute('y', '3.5');
      rect.setAttribute('width', '17');
      rect.setAttribute('height', '17');
      rect.setAttribute('rx', '4');
      if (selected) {
        rect.setAttribute('fill', 'currentColor');
        svg.append(rect);
        const path = document.createElementNS(ns, 'path');
        path.setAttribute('d', 'M7.5 12.2l3 3 6-6.2');
        path.setAttribute('stroke', '#ffffff');
        path.setAttribute('stroke-width', '2.4');
        path.setAttribute('stroke-linecap', 'round');
        path.setAttribute('stroke-linejoin', 'round');
        svg.append(path);
      } else {
        svg.append(rect);
      }
    } else {
      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('cx', '12');
      circle.setAttribute('cy', '12');
      circle.setAttribute('r', '8.5');
      svg.append(circle);
      if (selected) {
        const dot = document.createElementNS(ns, 'circle');
        dot.setAttribute('cx', '12');
        dot.setAttribute('cy', '12');
        dot.setAttribute('r', '4.6');
        dot.setAttribute('fill', 'currentColor');
        dot.setAttribute('stroke', 'none');
        svg.append(dot);
      }
    }
    return svg;
  }

  // Render Voting Screen (strictly blind: no live counts!)
  function renderVote() {
    el('voteProgress').textContent = state.expected > 0
      ? t('progressTarget', { n: state.totalBallots, m: state.expected })
      : t('progressCount', { n: state.totalBallots });

    el('editBeforeVote').hidden = state.totalBallots > 0;
    el('endFromVote').hidden = state.totalBallots === 0;

    el('voteTopic').textContent = state.title.trim() || t('appTitle');
    const isMulti = state.mode === 'multi';
    if (!isMulti) {
      el('voteRuleHint').textContent = t('ruleSingle');
    } else if (state.maxSelect > 0) {
      el('voteRuleHint').textContent = t('ruleMultiMax', { max: state.maxSelect });
    } else {
      el('voteRuleHint').textContent = t('ruleMultiUnlimited');
    }

    if (currentOrder.length !== state.options.length) buildVoterOrder();

    const container = el('ballotOptions');
    const orderKey = (isMulti ? 'm|' : 's|') + currentOrder.map(i => i + ':' + state.options[i]).join('\u0000');

    if (container.dataset.orderKey === orderKey && container.children.length === currentOrder.length) {
      for (let i = 0; i < currentOrder.length; i++) {
        const origIdx = currentOrder[i];
        const selected = currentSelection.has(origIdx);
        const btn = container.children[i];
        btn.classList.toggle('is-selected', selected);
        btn.setAttribute('aria-pressed', String(selected));
        const oldSvg = btn.querySelector('svg.ballot-check');
        if (oldSvg) oldSvg.replaceWith(createIndicatorSvg(isMulti, selected));
      }
    } else {
      container.dataset.orderKey = orderKey;
      container.textContent = '';
      for (const origIdx of currentOrder) {
        const selected = currentSelection.has(origIdx);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'ballot-option' + (selected ? ' is-selected' : '');
        btn.setAttribute('aria-pressed', String(selected));
        btn.append(createIndicatorSvg(isMulti, selected));
        const label = document.createElement('span');
        label.textContent = state.options[origIdx];
        btn.append(label);
        btn.onclick = () => {
          if (!isMulti) {
            currentSelection.clear();
            currentSelection.add(origIdx);
          } else if (currentSelection.has(origIdx)) {
            currentSelection.delete(origIdx);
          } else {
            if (state.maxSelect > 0 && currentSelection.size >= state.maxSelect) {
              showToast(t('ruleMultiMax', { max: state.maxSelect }));
              return;
            }
            currentSelection.add(origIdx);
          }
          renderVote();
        };
        container.append(btn);
      }
    }

    el('castBallot').disabled = currentSelection.size === 0;
  }

  // Render Privacy Handoff Screen
  function renderHandoff() {
    const reachedTarget = state.expected > 0 && state.totalBallots >= state.expected;
    el('handoffCount').textContent = state.expected > 0
      ? t('handoffReceivedTarget', { n: state.totalBallots, m: state.expected })
      : t('handoffReceived', { n: state.totalBallots });
    el('handoffHint').textContent = reachedTarget ? t('allReceivedHint') : t('passDeviceHint');

    const nextBtn = el('nextVoter');
    const revealBtn = el('revealNow');
    if (reachedTarget) {
      nextBtn.className = 'ghost-btn';
      nextBtn.textContent = t('addOneMore');
      revealBtn.className = 'primary-btn';
      revealBtn.textContent = t('revealResults');
    } else {
      nextBtn.className = 'primary-btn';
      nextBtn.textContent = t('nextVoter');
      revealBtn.className = 'secondary-btn';
      revealBtn.textContent = t('revealResults');
    }
  }

  // Sorted results helper (descending by votes, stable tie order)
  function getSortedResults() {
    const total = state.totalBallots;
    const rows = state.options.map((label, idx) => {
      const count = state.counts[idx] || 0;
      const pct = total > 0 ? Math.round((count / total) * 100) : 0;
      return { label, count, pct, idx };
    });
    rows.sort((a, b) => b.count - a.count || a.idx - b.idx);
    const maxCount = rows.length ? rows[0].count : 0;
    return { rows, maxCount, total };
  }

  // Render Results
  function renderResults() {
    const { rows, maxCount, total } = getSortedResults();
    el('resultsTopic').textContent = state.title.trim() || t('appTitle');
    el('resultsTotal').textContent = t('totalBallots', { n: total });
    if (total === 0) {
      el('resultsMeta').textContent = t('resultsMetaEmpty');
    } else {
      el('resultsMeta').textContent = state.mode === 'multi' ? t('resultsMetaMulti') : t('resultsMetaSingle');
    }

    const list = el('resultsList');
    list.textContent = '';
    for (const row of rows) {
      const isLeader = maxCount > 0 && row.count === maxCount;
      const item = document.createElement('div');
      item.className = 'result-item' + (isLeader ? ' is-leader' : '');

      const top = document.createElement('div');
      top.className = 'result-row-top';
      const label = document.createElement('span');
      label.className = 'result-label';
      label.textContent = row.label;
      const stats = document.createElement('span');
      stats.className = 'result-stats';
      stats.dir = 'ltr';
      stats.textContent = t('votesCount', { n: row.count }) + ' · ' + row.pct + '%';
      top.append(label, stats);

      const track = document.createElement('div');
      track.className = 'result-bar-track';
      const fill = document.createElement('div');
      fill.className = 'result-bar-fill';
      fill.style.width = row.pct + '%';
      track.append(fill);

      item.append(top, track);
      list.append(item);
    }
  }

  function renderAll() {
    el('viewSetup').hidden = state.phase !== 'setup';
    el('viewVote').hidden = state.phase !== 'vote';
    el('viewHandoff').hidden = state.phase !== 'handoff';
    el('viewResults').hidden = state.phase !== 'results';
    if (state.phase === 'setup') renderSetup();
    else if (state.phase === 'vote') renderVote();
    else if (state.phase === 'handoff') renderHandoff();
    else if (state.phase === 'results') renderResults();
  }

  // Confirmation modal helper
  function askConfirm(title, body, onConfirm) {
    el('confirmTitle').textContent = title;
    el('confirmBody').textContent = body;
    pendingConfirm = onConfirm;
    confirmDialog.showModal();
  }

  el('confirmCancel').onclick = () => {
    pendingConfirm = null;
    confirmDialog.close();
  };
  el('confirmOk').onclick = () => {
    const fn = pendingConfirm;
    pendingConfirm = null;
    confirmDialog.close();
    if (fn) fn();
  };

  // Setup interactions
  el('pollTitle').oninput = e => {
    state.title = e.target.value;
    saveState();
  };

  function setMode(mode) {
    const prevMode = state.mode;
    if (prevMode === mode) return;
    if (prevMode !== 'yn' && mode === 'yn') {
      customOptionsBackup = [...state.options];
      state.options = [t('ynYes'), t('ynNo'), t('ynAbstain')];
      state.maxSelect = 0;
    } else if (prevMode === 'yn' && mode !== 'yn') {
      state.options = Array.isArray(customOptionsBackup) && customOptionsBackup.length >= 2
        ? [...customOptionsBackup]
        : ['', ''];
    }
    state.mode = mode;
    if (mode === 'single') {
      state.maxSelect = 0;
    } else if (mode === 'multi' && state.maxSelect > state.options.length) {
      state.maxSelect = 0;
    }
    el('setupError').hidden = true;
    saveState();
    renderSetup();
  }

  el('modeSingle').onclick = () => setMode('single');
  el('modeMulti').onclick = () => setMode('multi');
  el('modeYn').onclick = () => setMode('yn');

  el('maxSelectUnlimited').onclick = () => {
    state.maxSelect = 0;
    saveState();
    renderSetup();
  };
  el('maxSelectMinus').onclick = () => {
    if (state.maxSelect <= 2) state.maxSelect = 0;
    else state.maxSelect -= 1;
    saveState();
    renderSetup();
  };
  el('maxSelectPlus').onclick = () => {
    const cap = Math.max(2, state.options.length);
    if (state.maxSelect === 0) state.maxSelect = 2;
    else if (state.maxSelect < cap) state.maxSelect += 1;
    saveState();
    renderSetup();
  };

  el('expectedUnlimited').onclick = () => {
    state.expected = 0;
    saveState();
    renderSetup();
  };
  el('expectedMinus').onclick = () => {
    if (state.expected <= 2) state.expected = 0;
    else state.expected -= 1;
    saveState();
    renderSetup();
  };
  el('expectedPlus').onclick = () => {
    if (state.expected === 0) state.expected = 2;
    else if (state.expected < 500) state.expected += 1;
    saveState();
    renderSetup();
  };

  el('addOption').onclick = () => {
    if (state.mode === 'yn' || state.options.length >= MAX_OPTIONS) return;
    state.options.push('');
    saveState();
    renderSetup();
    const inputs = el('optionsList').querySelectorAll('input');
    if (inputs.length) inputs[inputs.length - 1].focus();
  };

  el('loadExample').onclick = () => {
    state.title = t('exampleTopic');
    state.mode = 'single';
    state.maxSelect = 0;
    state.options = [t('exampleOpt1'), t('exampleOpt2'), t('exampleOpt3')];
    customOptionsBackup = [...state.options];
    el('setupError').hidden = true;
    saveState();
    renderSetup();
    showToast(t('toastExampleLoaded'));
  };

  el('copySetupLink').onclick = async () => {
    const cleaned = state.options.map(s => s.trim()).filter(Boolean);
    const params = new URLSearchParams();
    if (state.title.trim()) params.set('title', state.title.trim());
    if (state.mode !== 'single') params.set('mode', state.mode);
    if (cleaned.length >= 2) params.set('opts', cleaned.join('|'));
    const base = location.protocol === 'file:'
      ? 'https://peterkuo.github.io/secret-ballot/'
      : location.origin + location.pathname;
    const url = params.toString() ? base + '#' + params.toString() : base;
    await copyText(url, t('toastLinkCopied'));
  };

  el('startVote').onclick = () => {
    const cleaned = state.options.map(s => s.trim()).filter(Boolean);
    if (cleaned.length < 2) {
      const err = el('setupError');
      err.textContent = t('errNeedTwoOptions');
      err.hidden = false;
      return;
    }
    el('setupError').hidden = true;
    state.options = cleaned;
    if (state.mode !== 'multi' || state.maxSelect > cleaned.length) {
      state.maxSelect = 0;
    }
    state.counts = cleaned.map(() => 0);
    state.totalBallots = 0;
    state.revealedAt = '';
    state.phase = 'vote';
    currentSelection.clear();
    buildVoterOrder();
    saveState();
    renderAll();
  };

  el('editBeforeVote').onclick = () => {
    if (state.totalBallots > 0) return;
    currentSelection.clear();
    state.phase = 'setup';
    saveState();
    renderAll();
  };

  // Voting & Handoff interactions
  el('castBallot').onclick = () => {
    if (currentSelection.size === 0) return;
    // Record ONLY aggregate counts — never order or voter identity
    for (const idx of currentSelection) {
      if (idx >= 0 && idx < state.counts.length) state.counts[idx] += 1;
    }
    state.totalBallots += 1;
    currentSelection.clear();
    if (prefs.haptics && typeof navigator.vibrate === 'function') {
      try { navigator.vibrate(18); } catch {}
    }
    state.phase = 'handoff';
    saveState();
    renderAll();
  };

  el('nextVoter').onclick = () => {
    currentSelection.clear();
    buildVoterOrder();
    state.phase = 'vote';
    saveState();
    renderAll();
  };

  function revealResults() {
    currentSelection.clear();
    state.phase = 'results';
    state.revealedAt = new Date().toISOString().slice(0, 10);
    saveState();
    renderAll();
  }

  el('endFromVote').onclick = () => {
    askConfirm(t('confirmRevealTitle'), t('confirmRevealBody'), revealResults);
  };

  el('revealNow').onclick = () => {
    askConfirm(t('confirmRevealTitle'), t('confirmRevealBody'), revealResults);
  };

  // Clipboard helper
  async function copyText(text, successMsg) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        showToast(successMsg);
        return;
      }
    } catch {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      showToast(ok ? successMsg : t('toastCopyFailed'));
    } catch {
      showToast(t('toastCopyFailed'));
    }
  }

  function buildTextSummary() {
    const { rows, total } = getSortedResults();
    const topic = state.title.trim() || t('appTitle');
    const lines = [
      topic,
      t('totalBallots', { n: total }),
      '---'
    ];
    for (const r of rows) {
      lines.push(r.label + ': ' + t('votesCount', { n: r.count }) + ' (' + r.pct + '%)');
    }
    return lines.join('\n');
  }

  el('copySummary').onclick = () => copyText(buildTextSummary(), t('toastCopied'));

  // Wrap canvas text by measured width without horizontal squishing
  function wrapCanvasText(ctx, text, maxWidth, maxLines) {
    const clean = String(text || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [''];
    if (ctx.measureText(clean).width <= maxWidth) return [clean];

    const lines = [];
    let current = '';
    const chars = Array.from(clean);

    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const test = current + ch;
      if (ctx.measureText(test).width <= maxWidth || current === '') {
        current = test;
      } else {
        // Prefer breaking at last space for Latin/spaced scripts when available
        const lastSpace = current.lastIndexOf(' ');
        if (lastSpace > 0 && ch !== ' ') {
          lines.push(current.slice(0, lastSpace).trimEnd());
          current = current.slice(lastSpace + 1) + ch;
        } else {
          lines.push(current.trimEnd());
          current = ch === ' ' ? '' : ch;
        }
        if (lines.length === maxLines - 1) {
          // Remaining text goes into the last line with ellipsis if needed
          let rest = (current + chars.slice(i + 1).join('')).trimStart();
          if (ctx.measureText(rest).width > maxWidth) {
            const restChars = Array.from(rest);
            let fit = '';
            for (const rc of restChars) {
              if (ctx.measureText(fit + rc + '…').width <= maxWidth) fit += rc;
              else break;
            }
            rest = fit.trimEnd() + '…';
          }
          lines.push(rest);
          return lines;
        }
      }
    }
    if (current.trim()) lines.push(current.trimEnd());
    return lines.length ? lines : [''];
  }

  // Generate clean ballot-paper PNG result card on Canvas (zero external deps, zero fetch)
  function buildResultCardBlob() {
    return new Promise(resolve => {
      const { rows, maxCount, total } = getSortedResults();
      const width = 960;
      const pad = 64;
      const barW = width - pad * 2;
      const isRtl = document.documentElement.dir === 'rtl';

      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = 600;
      const ctx = canvas.getContext('2d');
      if (!ctx) return resolve(null);

      // Measure topic lines & row layouts before setting final canvas height
      ctx.font = '700 34px system-ui, sans-serif';
      const topicRaw = state.title.trim() || t('appTitle');
      const topicLines = wrapCanvasText(ctx, topicRaw, barW, 2);
      const topicLineHeight = 44;

      const rowLayouts = rows.map(r => {
        const isLeader = maxCount > 0 && r.count === maxCount;
        const statText = t('votesCount', { n: r.count }) + ' · ' + r.pct + '%';
        ctx.font = '700 24px system-ui, sans-serif';
        const sw = Math.ceil(ctx.measureText(statText).width);
        const labelMaxW = Math.max(180, barW - sw - 28);
        ctx.font = (isLeader ? '700' : '600') + ' 26px system-ui, sans-serif';
        const labelLines = wrapCanvasText(ctx, r.label, labelMaxW, 2);
        const labelLineH = 34;
        const blockH = labelLines.length * labelLineH + 14 + 18 + 26;
        return { r, isLeader, statText, sw, labelLines, labelLineH, blockH };
      });

      const topY = 92;
      const topicStartY = 144;
      const dividerY = topicStartY + (topicLines.length - 1) * topicLineHeight + 28;
      const rowsStartY = dividerY + 46;
      const rowsTotalH = rowLayouts.reduce((sum, item) => sum + item.blockH, 0);
      const footerSpace = 86;
      const height = Math.max(460, rowsStartY + rowsTotalH + footerSpace);

      canvas.height = height;
      ctx.direction = isRtl ? 'rtl' : 'ltr';
      const startX = isRtl ? width - pad : pad;
      const endX = isRtl ? pad : width - pad;
      const alignStart = isRtl ? 'right' : 'left';
      const alignEnd = isRtl ? 'left' : 'right';

      // Warm paper background
      ctx.fillStyle = '#f5f3ee';
      ctx.fillRect(0, 0, width, height);

      // Crisp inner ballot card
      const cardX = 32, cardY = 32, cardW = width - 64, cardH = height - 64;
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = '#dcd8ce';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect ? ctx.roundRect(cardX, cardY, cardW, cardH, 24) : ctx.rect(cardX, cardY, cardW, cardH);
      ctx.fill();
      ctx.stroke();

      // Eyebrow & total
      ctx.fillStyle = '#2e4a6b';
      ctx.font = '700 22px system-ui, sans-serif';
      ctx.textAlign = alignStart;
      ctx.fillText(t('resultsHeading').toUpperCase(), startX, topY);

      const totalStr = t('totalBallots', { n: total });
      ctx.fillStyle = '#5f5d57';
      ctx.font = '600 22px system-ui, sans-serif';
      ctx.textAlign = alignEnd;
      ctx.fillText(totalStr, endX, topY);

      // Topic title (wrapped, never squished)
      ctx.fillStyle = '#232321';
      ctx.font = '700 34px system-ui, sans-serif';
      ctx.textAlign = alignStart;
      topicLines.forEach((line, idx) => {
        ctx.fillText(line, startX, topicStartY + idx * topicLineHeight);
      });

      // Divider
      ctx.strokeStyle = '#e8e4dc';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(pad, dividerY);
      ctx.lineTo(width - pad, dividerY);
      ctx.stroke();

      // Result bars
      let y = rowsStartY;
      for (const item of rowLayouts) {
        const { r, isLeader, statText, labelLines, labelLineH, blockH } = item;
        ctx.fillStyle = isLeader ? '#2e4a6b' : '#232321';
        ctx.font = (isLeader ? '700' : '600') + ' 26px system-ui, sans-serif';
        ctx.textAlign = alignStart;
        labelLines.forEach((line, idx) => {
          ctx.fillText(line, startX, y + idx * labelLineH);
        });

        ctx.fillStyle = isLeader ? '#2e4a6b' : '#5f5d57';
        ctx.font = '700 24px system-ui, sans-serif';
        ctx.textAlign = alignEnd;
        ctx.fillText(statText, endX, y);

        // Bar track
        const barY = y + (labelLines.length - 1) * labelLineH + 16;
        ctx.fillStyle = '#f0ede6';
        ctx.beginPath();
        ctx.roundRect ? ctx.roundRect(pad, barY, barW, 18, 9) : ctx.rect(pad, barY, barW, 18);
        ctx.fill();

        // Bar fill
        const fillW = Math.max(r.pct > 0 ? 18 : 0, Math.round((barW * r.pct) / 100));
        if (fillW > 0) {
          const fillX = isRtl ? pad + barW - fillW : pad;
          ctx.fillStyle = isLeader ? '#2e4a6b' : '#9aa7b4';
          ctx.beginPath();
          ctx.roundRect ? ctx.roundRect(fillX, barY, fillW, 18, 9) : ctx.rect(fillX, barY, fillW, 18);
          ctx.fill();
        }
        y += blockH;
      }

      // Footer (left: tally footer + date, right: subtle product signature)
      const footerY = height - 56;
      ctx.fillStyle = '#827f77';
      ctx.font = '500 20px system-ui, sans-serif';
      ctx.textAlign = alignStart;
      const datePart = state.revealedAt ? ' · ' + state.revealedAt : '';
      ctx.fillText(t('cardFooter') + datePart, startX, footerY);

      ctx.fillStyle = '#a39f95';
      ctx.font = '500 18px system-ui, sans-serif';
      ctx.textAlign = alignEnd;
      ctx.fillText('Secret Ballot · Pass & Vote', endX, footerY);

      canvas.toBlob(blob => resolve(blob), 'image/png');
    });
  }

  el('shareCard').onclick = async () => {
    const blob = await buildResultCardBlob();
    if (!blob) return;
    const filename = 'secret-ballot-' + (state.revealedAt || 'results') + '.png';
    try {
      if (navigator.share && navigator.canShare) {
        const file = new File([blob], filename, { type: 'image/png' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title: state.title.trim() || t('appTitle') });
          return;
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.setAttribute('href', url);
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    showToast(t('toastCardSaved'));
  };

  el('revoteSame').onclick = () => {
    state.counts = state.options.map(() => 0);
    state.totalBallots = 0;
    state.revealedAt = '';
    state.phase = 'vote';
    currentSelection.clear();
    buildVoterOrder();
    saveState();
    renderAll();
  };

  el('editAndRevote').onclick = () => {
    state.counts = state.options.map(() => 0);
    state.totalBallots = 0;
    state.revealedAt = '';
    state.phase = 'setup';
    currentSelection.clear();
    saveState();
    renderAll();
  };

  el('newPoll').onclick = () => {
    askConfirm(t('confirmNewTitle'), t('confirmNewBody'), () => {
      state = defaultState();
      customOptionsBackup = null;
      currentSelection.clear();
      saveState();
      renderAll();
    });
  };

  // Preferences in Help
  const prefShuffle = el('prefShuffle');
  const prefHaptics = el('prefHaptics');
  prefShuffle.checked = prefs.shuffle;
  prefHaptics.checked = prefs.haptics;
  prefShuffle.onchange = () => {
    prefs.shuffle = prefShuffle.checked;
    savePrefs();
  };
  prefHaptics.onchange = () => {
    prefs.haptics = prefHaptics.checked;
    savePrefs();
  };

  // Language & Help controls
  renderVersion();
  language.add(new Option('', 'auto'));
  for (const [code, text] of Object.entries(messages)) language.add(new Option(text.name, code));

  language.onchange = () => {
    choice = matchLanguage(language.value);
    try {
      if (choice) localStorage.setItem(LANG_KEY, choice);
      else localStorage.removeItem(LANG_KEY);
    } catch {}
    if (location.protocol !== 'file:') {
      const url = new URL(location.href);
      url.searchParams.delete('lang');
      history.replaceState(null, '', url);
    }
    translate();
  };
  window.addEventListener('languagechange', () => { if (!choice) translate(); });

  el('help').onclick = () => helpDialog.showModal();

  // Keyboard shortcuts (? opens help when not typing in an input)
  document.addEventListener('keydown', e => {
    if (e.key === '?' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = document.activeElement?.tagName;
      if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT' && !helpDialog.open) {
        e.preventDefault();
        helpDialog.showModal();
      }
    }
  });

  currentLang = choice || detectLanguage(navigator.languages, navigator.language);
  applyHashPrefill();
  translate();
})();
