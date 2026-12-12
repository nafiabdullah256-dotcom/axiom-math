/* ==========================================================================
   Axiom Math PWA — Interactive Controller (60fps Mobile-First Studio)
   ========================================================================== */
(function () {
  'use strict';

  const STORAGE_KEYS = {
    level: 'axiom_level',
    onboarded: 'axiom_onboarded',
    theme: 'axiom_theme',
    degree: 'axiom_degree',
    haptics: 'axiom_haptics',
    lang: 'axiom_solver_lang',
    history: 'axiom_history_v1',
    graphs: 'axiom_saved_graphs_v1',
    apiKey: 'axiom_gemini_api_key'
  };

  const THEME_META = {
    soft_light: { label: 'Soft', icon: '☀', color: '#EBEAE4' },
    studio_dark: { label: 'Dark', icon: '☾', color: '#131720' },
    midnight_night: { label: 'Night', icon: '★', color: '#080A0F' }
  };

  const LEVEL_META = {
    school: { pill: 'School', defaultDeg: true },
    university: { pill: 'Varsity', defaultDeg: false },
    general: { pill: 'Accounting', defaultDeg: true }
  };

  const state = {
    tab: 'calculator',
    subTab: 'formulas',
    level: localStorage.getItem(STORAGE_KEYS.level) || 'school',
    theme: localStorage.getItem(STORAGE_KEYS.theme) || 'soft_light',
    isDegreeMode: localStorage.getItem(STORAGE_KEYS.degree) !== 'false',
    haptics: localStorage.getItem(STORAGE_KEYS.haptics) !== 'false',
    solverLang: localStorage.getItem(STORAGE_KEYS.lang) || 'bn',
    isOnline: navigator.onLine,

    // Calculator
    expr: '',
    cursor: 0,
    ans: 0,
    memory: 0,
    showFraction: false,
    sciOpen: true,
    is2nd: false,
    lastResult: { ok: true, value: 0, formatted: '0', fraction: null },

    // Solver
    solverBranch: 'All',
    attachedPhotoBase64: null,
    attachedPhotoMime: null,
    lastProblem: '',
    lastSolution: null,
    stepsExpanded: false,

    // Formulas / Tools
    formulaFilter: 'All',
    expandedFormulaId: 'acc_equation',
    geoShapeId: 'circle',
    financeModeId: 'vat',

    // 2D Graph viewport
    graph: {
      xMin: -8,
      xMax: 8,
      yMin: -6,
      yMax: 6,
      dragging: false,
      lastX: 0,
      lastY: 0,
      pinchDist: 0
    },

    // Persisted lists
    history: loadJson(STORAGE_KEYS.history, []),
    savedGraphs: loadJson(STORAGE_KEYS.graphs, []),
    deferredInstallPrompt: null
  };

  function loadJson(key, fallback) {
    try {
      const raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (_) {
      return fallback;
    }
  }

  function saveJson(key, val) {
    try {
      localStorage.setItem(key, JSON.stringify(val));
    } catch (_) {}
  }

  const $ = (id) => document.getElementById(id);

  function haptic() {
    if (state.haptics && navigator.vibrate) {
      try { navigator.vibrate(10); } catch (_) {}
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  // =========================================================================
  // THEME, ONLINE STATUS & ACADEMIC LEVEL
  // =========================================================================
  function applyTheme(themeKey) {
    state.theme = THEME_META[themeKey] ? themeKey : 'soft_light';
    document.documentElement.setAttribute('data-theme', state.theme);
    localStorage.setItem(STORAGE_KEYS.theme, state.theme);

    const meta = THEME_META[state.theme];
    $('headerThemeIcon').textContent = meta.icon;
    $('headerThemeText').textContent = meta.label;
    const metaTag = $('metaThemeColor');
    if (metaTag) metaTag.setAttribute('content', meta.color);

    document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.themeChoice === state.theme);
    });

    if (state.tab === 'formulas' && state.subTab === 'graph') drawGraph();
    if (state.tab === 'formulas' && state.subTab === 'geometry') drawGeometry();
  }

  function applyAcademicLevel(levelKey, autoAngle = true) {
    state.level = LEVEL_META[levelKey] ? levelKey : 'school';
    localStorage.setItem(STORAGE_KEYS.level, state.level);
    localStorage.setItem(STORAGE_KEYS.onboarded, 'true');

    if (autoAngle) {
      state.isDegreeMode = LEVEL_META[state.level].defaultDeg;
      localStorage.setItem(STORAGE_KEYS.degree, String(state.isDegreeMode));
    }

    // Keep sin θ, cos θ, tan θ keypad visible by default for all levels (still collapsible via Sci pill)
    state.sciOpen = true;
    state.expandedFormulaId = state.level === 'general' ? 'acc_equation' : 'quad';

    updateLevelUi();
    renderCalcUtilityStrip();
    renderSolverBranches();
    renderSolverSamples();
    renderFormulaFilters();
    renderFormulasList();
    evaluateCalcLive();
  }

  function updateLevelUi() {
    const pill = LEVEL_META[state.level].pill;
    const angle = state.isDegreeMode ? 'DEG' : 'RAD';
    $('headerLevelText').textContent = `${pill} • ${angle}`;
    $('calcAngleBtn').textContent = angle;
    $('modalDegBtn').classList.toggle('active', state.isDegreeMode);
    $('modalRadBtn').classList.toggle('active', !state.isDegreeMode);

    document.querySelectorAll('[data-level]').forEach((btn) => {
      btn.classList.toggle('selected', btn.dataset.level === state.level);
    });

    $('sciGrid').classList.toggle('hidden-panel', !state.sciOpen);
    $('calcSciToggleBtn').classList.toggle('active-chip', state.sciOpen);
  }

  function updateOnlineBadge() {
    state.isOnline = navigator.onLine;
    $('offlineStrip').classList.toggle('visible', !state.isOnline);
  }

  // =========================================================================
  // 3-TAB NAVIGATION & FORMULAS SUB-TABS
  // =========================================================================
  function switchTab(tabName) {
    state.tab = tabName;
    document.querySelectorAll('.tab-panel').forEach((p) => {
      p.classList.toggle('active', p.id === `tab-${tabName}`);
    });
    document.querySelectorAll('.nav-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.tab === tabName);
    });

    if (tabName === 'formulas') {
      if (state.subTab === 'graph') requestAnimationFrame(drawGraph);
      if (state.subTab === 'geometry') requestAnimationFrame(drawGeometry);
      if (state.subTab === 'history') renderHistoryLists();
    }
  }

  function switchSubTab(sub) {
    state.subTab = sub;
    document.querySelectorAll('#formulasSubTabs .tab-chip').forEach((c) => {
      c.classList.toggle('active', c.dataset.subtab === sub);
    });
    document.querySelectorAll('.subtab-pane').forEach((pane) => {
      pane.style.display = pane.id === `subtab-${sub}` ? 'flex' : 'none';
    });

    if (sub === 'graph') requestAnimationFrame(drawGraph);
    if (sub === 'geometry') requestAnimationFrame(drawGeometry);
    if (sub === 'history') renderHistoryLists();
  }

  // =========================================================================
  // TAB 1: ZERO-SYNTAX-ERROR CALCULATOR + TAP-ANYWHERE CURSOR EDITING
  // =========================================================================
  function renderCalcUtilityStrip() {
    const strip = $('calcUtilityStrip');
    const items = [];

    // Memory keys
    items.push(
      { label: 'MC', act: 'mc' },
      { label: 'MR', act: 'mr' },
      { label: 'M+', act: 'mplus' },
      { label: 'M−', act: 'mminus' }
    );

    // Level-aware quick tools (hide Calculus for School; unlock Calculus/Matrix for Varsity; prioritize Finance for General)
    if (state.level === 'university') {
      items.push(
        { label: '∫ Integral', act: 'calc_int', accent: true },
        { label: 'd/dx Deriv', act: 'calc_deriv', accent: true },
        { label: 'lim Limit', act: 'calc_lim', accent: true },
        { label: 'Matrix', act: 'open_matrix' },
        { label: '2D Graph', act: 'open_graph' }
      );
    } else if (state.level === 'general') {
      items.push(
        { label: 'হিসাববিজ্ঞান সূত্র (16)', act: 'open_accounting_formulas', accent: true },
        { label: '৳ VAT / Tax', act: 'open_finance', accent: true },
        { label: '৳ Profit %', act: 'open_finance_profit' },
        { label: '৳ Loan EMI', act: 'open_finance_emi' },
        { label: '2D Graph', act: 'open_graph' }
      );
    } else {
      items.push(
        { label: 'NCTB সূত্র (40)', act: 'open_formulas', accent: true },
        { label: 'হিসাববিজ্ঞান', act: 'open_accounting_formulas', accent: true },
        { label: '2D Graph', act: 'open_graph' },
        { label: 'Geometry', act: 'open_geometry' }
      );
    }

    strip.innerHTML = items
      .map((it) => `<button type="button" class="util-pill ${it.accent ? 'accent' : ''}" data-util="${it.act}">${it.label}</button>`)
      .join('');
  }

  function renderExpressionWithCursor() {
    const container = $('exprTokens');
    const expr = state.expr;
    const pos = Math.max(0, Math.min(state.cursor, expr.length));
    state.cursor = pos;

    if (!expr) {
      container.innerHTML = `<span class="expr-caret"></span><span class="expr-placeholder">0</span>`;
      $('katexPreviewLine').innerHTML = '';
      return;
    }

    let html = '';
    for (let i = 0; i < expr.length; i++) {
      if (i === pos) html += '<span class="expr-caret"></span>';
      html += `<span class="expr-char" data-idx="${i}">${window.AxiomMath.escapeHtml(expr[i])}</span>`;
    }
    if (pos === expr.length) html += '<span class="expr-caret"></span>';
    container.innerHTML = html;

    // Live KaTeX math preview for fractions, roots, trig, powers
    const previewEl = $('katexPreviewLine');
    if (/[√^/()]|sin|cos|tan|pi|sqrt/i.test(expr)) {
      previewEl.innerHTML = window.AxiomMath.renderKatex(window.AxiomMath.toLatexPreview(expr), false);
    } else {
      previewEl.innerHTML = '';
    }
  }

  function insertAtCursor(token, cursorOffsetFromEnd = 0) {
    haptic();
    const before = state.expr.slice(0, state.cursor);
    const after = state.expr.slice(state.cursor);
    state.expr = before + token + after;
    state.cursor = before.length + token.length + cursorOffsetFromEnd;
    state.showFraction = false;
    renderExpressionWithCursor();
    evaluateCalcLive();
  }

  function backspaceAtCursor() {
    haptic();
    if (state.cursor <= 0) return;
    const before = state.expr.slice(0, state.cursor);
    const after = state.expr.slice(state.cursor);
    // Delete multi-char function tokens cleanly
    const fnMatch = before.match(/(sin⁻¹\(|cos⁻¹\(|tan⁻¹\(|sqrt\(|log10\(|sin\(|cos\(|tan\(|ln\(|nCr\(|nPr\(|Ans|pi)$/);
    const delLen = fnMatch ? fnMatch[1].length : 1;
    state.expr = before.slice(0, before.length - delLen) + after;
    state.cursor = before.length - delLen;
    renderExpressionWithCursor();
    evaluateCalcLive();
  }

  function smartParenthesis() {
    const before = state.expr.slice(0, state.cursor);
    let open = 0;
    for (const ch of before) {
      if (ch === '(') open++;
      else if (ch === ')') open--;
    }
    const lastChar = before.slice(-1);
    if (open > 0 && lastChar && !/[+\-×÷^(,]/.test(lastChar)) {
      insertAtCursor(')');
    } else {
      insertAtCursor('() ', -2); // auto-closing pair with cursor inside
      // clean trailing space cleanly
      state.expr = state.expr.replace(/\(\)\s/, '()');
      renderExpressionWithCursor();
    }
  }

  function toggleSign() {
    haptic();
    if (!state.expr) {
      insertAtCursor('-');
      return;
    }
    if (state.expr.startsWith('-')) {
      state.expr = state.expr.slice(1);
      state.cursor = Math.max(0, state.cursor - 1);
    } else {
      state.expr = '-' + state.expr;
      state.cursor += 1;
    }
    renderExpressionWithCursor();
    evaluateCalcLive();
  }

  function evaluateCalcLive() {
    const resEl = $('calcResultValue');
    if (!state.expr.trim()) {
      state.lastResult = { ok: true, value: 0, formatted: '0', fraction: null };
      resEl.classList.remove('error-text');
      resEl.textContent = '0';
      return;
    }
    const res = window.AxiomMath.evaluateExpression(state.expr, {
      isDegreeMode: state.isDegreeMode,
      ans: state.ans
    });
    state.lastResult = res;
    if (res.ok) {
      resEl.classList.remove('error-text');
      resEl.textContent = (state.showFraction && res.fraction) ? res.fraction : res.formatted;
    } else {
      resEl.classList.add('error-text');
      resEl.textContent = res.error || '…';
    }
    $('calcSdBtn').classList.toggle('active-chip', state.showFraction);
  }

  function commitCalculation() {
    haptic();
    evaluateCalcLive();
    if (!state.expr.trim() || !state.lastResult.ok) return;
    const out = (state.showFraction && state.lastResult.fraction)
      ? state.lastResult.fraction
      : state.lastResult.formatted;

    addHistoryItem('calc', state.expr, out);
    state.ans = state.lastResult.value;
    $('calcAnsLabel').textContent = `Ans: ${window.AxiomMath.formatNumber(state.ans)}`;
    state.expr = state.lastResult.formatted;
    state.cursor = state.expr.length;
    renderExpressionWithCursor();
    evaluateCalcLive();
  }

  function updateMemoryBadge() {
    const badge = $('calcMemBadge');
    if (Math.abs(state.memory) > 1e-12) {
      badge.style.display = 'inline-flex';
      badge.textContent = `M: ${window.AxiomMath.formatNumber(state.memory)}`;
    } else {
      badge.style.display = 'none';
    }
  }

  // =========================================================================
  // TAB 2: BANGLADESHI STUDENT-FIRST AI SOLVER (BN | EN + 4-PART STEP-BY-STEP)
  // =========================================================================
  const SOLVER_BRANCH_SAMPLES = {
    Accounting: [
      'একটি মেশিনের ক্রয়মূল্য 500000 টাকা, ভগ্নাবশেষ মূল্য 50000 টাকা এবং আয়ুষ্কাল 5 বছর হলে সরলরৈখিক অবচয় কত?',
      'Opening Stock 45000, Net Purchases 210000, Direct Expense 15000, Closing Stock 38000 হলে COGS কত?',
      'Fixed Cost 120000, Selling Price 500, Variable Cost 300 হলে Break-Even Point (BEP) কত ইউনিট?',
      'Current Assets 240000, Inventory 70000, Current Liabilities 120000 হলে Current Ratio ও Quick Ratio কত?'
    ],
    Algebra: [
      'x^2 - 5x + 6 = 0',
      '3x + 7 = 22',
      'x + 1/x = 5 হলে x^2 + 1/x^2 এর মান কত?',
      'সমান্তর ধারার প্রথম পদ a = 2, সাধারণ অন্তর d = 3 হলে প্রথম 10 পদের সমষ্টি কত?'
    ],
    Trigonometry: [
      '2sin(30) + cos(60)',
      'sin θ = 3/5 হলে cos θ এবং tan θ এর মান নির্ণয় করো',
      'একটি গাছের ছায়া 20m এবং উন্নতি কোণ 30° হলে গাছটির উচ্চতা কত?'
    ],
    Geometry: [
      'একটি সমকোণী ত্রিভুজের ভূমি 6cm এবং লম্ব 8cm হলে অতিভুজ ও ক্ষেত্রফল কত?',
      'একটি বৃত্তের ব্যাসার্ধ r = 7cm হলে ক্ষেত্রফল ও পরিধি নির্ণয় করো',
      'A(1, 2) এবং B(5, 6) বিন্দুদ্বয়ের দূরত্ব ও ঢাল (Slope) কত?'
    ],
    Statistics: [
      'nCr(10, 3)',
      'একটি ছক্কা নিক্ষেপ করলে জোড় সংখ্যা আসার সম্ভাবনা P(E) কত?',
      '10, 14, 18, 22, 26 সংখ্যাগুলোর গাণিতিক গড় (Mean) ও মধ্যক (Median) নির্ণয় করো'
    ],
    Calculus: [
      'd/dx (x^3 + 4x^2 - 5x)',
      'integrate x^2 + 2x from 0 to 3',
      'lim (x->0) sin(x)/x'
    ]
  };

  function renderSolverBranches() {
    const branches = ['All', 'Accounting', 'Algebra', 'Trigonometry', 'Geometry', 'Statistics', 'Calculus'];
    const labels = {
      All: 'সব বিষয় (All)',
      Accounting: 'Accounting (হিসাববিজ্ঞান)',
      Algebra: 'Algebra',
      Trigonometry: 'Trigonometry',
      Geometry: 'Geometry',
      Statistics: 'Statistics',
      Calculus: 'Calculus'
    };
    const visible = state.level === 'school'
      ? branches.filter((b) => b !== 'Calculus')
      : branches;
    if (!visible.includes(state.solverBranch)) state.solverBranch = 'All';

    const row = $('solverBranchRow');
    if (!row) return;
    row.innerHTML = visible
      .map((b) => `<button type="button" class="mini-chip ${state.solverBranch === b ? 'active-chip' : ''}" data-sbranch="${b}">${labels[b]}</button>`)
      .join('');
  }

  function renderSolverSamples() {
    let list;
    if (state.solverBranch !== 'All' && SOLVER_BRANCH_SAMPLES[state.solverBranch]) {
      list = SOLVER_BRANCH_SAMPLES[state.solverBranch];
    } else if (state.level === 'general') {
      list = [
        ...SOLVER_BRANCH_SAMPLES.Accounting.slice(0, 3),
        '2500 * 0.90 * 1.15'
      ];
    } else if (state.level === 'university') {
      list = [
        SOLVER_BRANCH_SAMPLES.Calculus[0],
        SOLVER_BRANCH_SAMPLES.Calculus[1],
        SOLVER_BRANCH_SAMPLES.Accounting[0],
        SOLVER_BRANCH_SAMPLES.Trigonometry[0]
      ];
    } else {
      list = [
        'x^2 - 5x + 6 = 0',
        '2sin(30) + cos(60)',
        SOLVER_BRANCH_SAMPLES.Accounting[0],
        SOLVER_BRANCH_SAMPLES.Geometry[0]
      ];
    }

    $('solverSamplesRow').innerHTML = list
      .map((s) => `<button type="button" class="mini-chip" data-sample="${window.AxiomMath.escapeHtml(s)}">${window.AxiomMath.escapeHtml(s.length > 52 ? s.slice(0, 50) + '…' : s)}</button>`)
      .join('');
  }

  async function callGeminiSolver(problem, lang, photoBase64, photoMime) {
    const apiKey = (localStorage.getItem(STORAGE_KEYS.apiKey) || '').trim();
    if (!apiKey || !navigator.onLine) return null;

    const isBn = lang === 'bn';
    const levelLabel = state.level === 'university'
      ? 'University / Higher Math (RAD)'
      : state.level === 'general'
        ? 'Bangladeshi Accounting & Finance (SSC/HSC/BBA, BDT ৳)'
        : 'Bangladeshi School / College Class 6-12 (NCTB Math & Accounting, DEG)';

    const promptText = `You are Axiom Math, an expert Bangladeshi math & accounting tutor (NCTB Class 6-12, HSC, BBA, University).
Academic Level: ${levelLabel}.
Angle Mode: ${state.isDegreeMode ? 'DEG' : 'RAD'}.
Language rule: ${isBn
      ? 'Write natural, super-easy-to-understand Bengali (বাংলা) explanations while keeping ALL mathematical & accounting terms, formulas, symbols, and digits in English (e.g., Quadratic Equation, COGS, Depreciation, Current Ratio, sin θ, cos θ, Radius, BDT ৳, 0-9).'
      : 'Write crisp, clear English explanations with English math & accounting terms and 0-9 numerals.'}
Return STRICT JSON ONLY (no markdown fences) with these exact keys:
{
  "branch": "short topic in English (e.g. Accounting • Depreciation, Trigonometry, Algebra)",
  "oneSentenceSolution": "complete accurate solution in ONE clear sentence",
  "givenInfo": "concise list of given values/data from the problem",
  "keyFormulaLatex": "main formula in clean LaTeX without $ signs",
  "steps": ["Step 1 clear calculation...", "Step 2...", "Step 3..."],
  "examTip": "one short helpful Bangladeshi exam or quick-check tip",
  "finalAnswer": "concise final numeric or symbolic answer using English 0-9 digits"
}
Problem: ${problem || 'Solve the math or accounting problem in the attached image.'}`;

    const parts = [{ text: promptText }];
    if (photoBase64 && photoMime) {
      parts.push({ inline_data: { mime_type: photoMime, data: photoBase64 } });
    }

    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.2 }
      })
    });

    if (!res.ok) throw new Error(`Gemini API returned ${res.status}`);
    const data = await res.json();
    const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
    return {
      source: 'Gemini AI Cloud',
      branch: parsed.branch || 'Mathematics',
      oneSentenceSolution: parsed.oneSentenceSolution || '',
      givenInfo: parsed.givenInfo || '',
      keyFormulaLatex: parsed.keyFormulaLatex || '',
      steps: Array.isArray(parsed.steps) ? parsed.steps : [],
      examTip: parsed.examTip || '',
      finalAnswer: parsed.finalAnswer || ''
    };
  }

  async function runSolver(problemOverride = null) {
    const inputEl = $('solverInput');
    const problem = (problemOverride !== null ? problemOverride : inputEl.value).trim();
    if (!problem && !state.attachedPhotoBase64) {
      showToast('প্রথমে একটি গণিত বা হিসাববিজ্ঞান প্রশ্ন লিখুন');
      return;
    }
    if (problemOverride !== null) inputEl.value = problem;
    state.lastProblem = problem;
    state.stepsExpanded = false;

    const btn = $('solverSubmitBtn');
    btn.disabled = true;
    btn.innerHTML = '<span>সমাধান হচ্ছে…</span>';

    try {
      let solution = null;
      const hasKey = Boolean((localStorage.getItem(STORAGE_KEYS.apiKey) || '').trim());
      if (navigator.onLine && hasKey) {
        try {
          solution = await callGeminiSolver(
            problem,
            state.solverLang,
            state.attachedPhotoBase64,
            state.attachedPhotoMime
          );
        } catch (err) {
          showToast('Gemini offline/key issue — using offline engine');
        }
      }
      if (!solution) {
        solution = window.AxiomMath.solveMathOffline(problem, state.solverLang, state.isDegreeMode);
      }

      state.lastSolution = solution;
      renderSolutionCard();
      if (problem && solution.finalAnswer && solution.finalAnswer !== 'Offline Core Ready') {
        addHistoryItem('solver', problem, solution.finalAnswer);
      }
    } finally {
      btn.disabled = false;
      btn.innerHTML = '<span>✦ সমাধান করুন (Solve in 1 Sentence)</span>';
    }
  }

  function renderSolutionCard() {
    const wrap = $('solverResultContainer');
    const sol = state.lastSolution;
    if (!sol) {
      wrap.innerHTML = '';
      return;
    }
    const esc = window.AxiomMath.escapeHtml;
    const isBn = state.solverLang === 'bn';
    const stepList = sol.steps || [];

    const givenHtml = (sol.givenInfo || sol.keyFormulaLatex) ? `
      <div class="step-section-box">
        <div class="step-section-title">${isBn ? '1 · প্রদত্ত তথ্য ও মূল সূত্র (Given & Formula)' : '1 · Given Data & Key Formula'}</div>
        ${sol.givenInfo ? `<div style="font-size:13px;line-height:1.5;color:var(--ink);">${esc(sol.givenInfo)}</div>` : ''}
        ${sol.keyFormulaLatex ? `<div class="formula-banner" style="margin-top:6px;">${window.AxiomMath.renderKatex(sol.keyFormulaLatex, true)}</div>` : ''}
      </div>
    ` : '';

    const stepsHtml = stepList.length ? `
      <div class="step-section-box">
        <div class="step-section-title">${isBn ? '2 · ধাপে ধাপে হিসাব (Step-by-Step Calculation)' : '2 · Step-by-Step Calculation'}</div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:4px;">
          ${stepList.map((st, idx) => `
            <div class="step-item">
              <div class="step-num">${idx + 1}</div>
              <div style="font-size:13.5px;line-height:1.55;">${esc(st)}</div>
            </div>
          `).join('')}
        </div>
      </div>
    ` : '';

    const finalBoxHtml = `
      <div class="step-section-box" style="background:var(--emerald-bg);border-color:transparent;">
        <div class="step-section-title" style="color:var(--emerald-ink);">${isBn ? '3 · চূড়ান্ত উত্তর (Final Answer)' : '3 · Final Answer'}</div>
        <div class="font-mono" style="font-size:16px;font-weight:700;color:var(--emerald-ink);">${esc(sol.finalAnswer)}</div>
      </div>
    `;

    const tipHtml = sol.examTip ? `
      <div class="step-tip-box">
        <div class="step-section-title" style="color:var(--amber);">${isBn ? '4 · মনে রাখার টিপস (Exam Tip)' : '4 · Quick Exam Tip'}</div>
        <div style="font-size:12.5px;line-height:1.5;color:var(--ink);">${esc(sol.examTip)}</div>
      </div>
    ` : '';

    wrap.innerHTML = `
      <div class="solution-card">
        <div class="solution-header">
          <span class="branch-badge">${esc(sol.branch)} • ${esc(sol.source)}</span>
          <div class="lang-toggle-pill" role="group" aria-label="Explanation language">
            <button type="button" class="lang-seg ${isBn ? 'active' : ''}" data-card-lang="bn">BN</button>
            <button type="button" class="lang-seg ${!isBn ? 'active' : ''}" data-card-lang="en">EN</button>
          </div>
        </div>

        <div>
          <div class="field-label">ONE-SENTENCE SOLUTION (এক বাক্যে সমাধান)</div>
          <div class="one-sentence-box">${esc(sol.oneSentenceSolution)}</div>
        </div>

        <div class="answer-highlight">
          <div>
            <div style="font-size:10.5px;font-weight:700;opacity:0.8;">FINAL ANSWER</div>
            <div class="font-mono" style="font-size:18px;font-weight:700;">${esc(sol.finalAnswer)}</div>
          </div>
          <button type="button" class="mini-chip" id="copySolutionBtn">Copy</button>
        </div>

        <button type="button" class="step-dropdown-btn" id="toggleStepsBtn">
          <div style="text-align:left;">
            <div>${isBn ? `বিস্তারিত / Step-by-Step (${stepList.length} ধাপ)` : `Detailed Step-by-Step (${stepList.length} Steps)`}</div>
            <div style="font-size:11px;font-weight:500;opacity:0.82;margin-top:2px;">${isBn ? 'ট্যাপ করে সূত্র, ধাপে ধাপে হিসাব ও পরীক্ষার টিপস দেখুন' : 'Tap to view Given & Formula → Calculation → Final Answer → Tip'}</div>
          </div>
          <span style="font-size:14px;">${state.stepsExpanded ? '▲' : '▼'}</span>
        </button>

        <div class="steps-panel ${state.stepsExpanded ? 'open' : ''}" id="stepsPanel">
          ${givenHtml}
          ${stepsHtml}
          ${finalBoxHtml}
          ${tipHtml}
        </div>
      </div>
    `;
  }

  // =========================================================================
  // TAB 3A: INTERACTIVE FORMULAS (40 FORMULAS — EVERY FORMULA CALCULATES INLINE)
  // =========================================================================
  function renderFormulaFilters() {
    const allCats = [
      { id: 'All', label: 'সব (All)' },
      { id: 'Accounting', label: 'Accounting (হিসাববিজ্ঞান)' },
      { id: 'Algebra', label: 'Algebra' },
      { id: 'Trigonometry', label: 'Trigonometry' },
      { id: 'Geometry', label: 'Geometry' },
      { id: 'Statistics', label: 'Statistics' },
      { id: 'Calculus', label: 'Calculus' },
      { id: 'Matrix & Vector', label: 'Matrix & Vector' }
    ];
    // Hide Calculus & Matrix clutter for School/College by default
    const visibleCats = state.level === 'school'
      ? allCats.filter((c) => c.id !== 'Calculus' && c.id !== 'Matrix & Vector')
      : allCats;

    if (!visibleCats.some((c) => c.id === state.formulaFilter)) state.formulaFilter = 'All';

    $('formulaFilterRow').innerHTML = visibleCats
      .map((cat) => `<button type="button" class="mini-chip ${state.formulaFilter === cat.id ? 'active-chip' : ''}" data-fcat="${cat.id}">${cat.label}</button>`)
      .join('');
  }

  function renderFormulasList() {
    const query = ($('formulaSearchInput').value || '').trim().toLowerCase();
    const list = window.AxiomMath.INTERACTIVE_FORMULAS.filter((f) => {
      if (state.level === 'school' && !query && (f.category === 'Calculus' || f.category === 'Matrix & Vector')) {
        return false;
      }
      if (state.formulaFilter !== 'All' && f.category !== state.formulaFilter) return false;
      if (query) {
        const hay = `${f.title} ${f.category} ${f.keywords || ''}`.toLowerCase();
        return hay.includes(query);
      }
      return true;
    });

    // Prioritize Accounting first for Accounting/General users, else match current level
    list.sort((a, b) => {
      if (state.level === 'general') {
        const aAcc = a.category === 'Accounting' ? 0 : 1;
        const bAcc = b.category === 'Accounting' ? 0 : 1;
        if (aAcc !== bAcc) return aAcc - bAcc;
      }
      const aMatch = a.levels.includes(state.level) ? 0 : 1;
      const bMatch = b.levels.includes(state.level) ? 0 : 1;
      return aMatch - bMatch;
    });

    const countEl = $('formulaCountLabel');
    if (countEl) {
      countEl.textContent = `${list.length} টি সূত্র পাওয়া গেছে • যেকোনো কার্ডে ট্যাপ করে সরাসরি অফলাইনে হিসাব করুন`;
    }

    const container = $('formulasList');
    if (!list.length) {
      container.innerHTML = `<div class="card" style="text-align:center;color:var(--ink-secondary);">কোনো সূত্র পাওয়া যায়নি। অন্য বাংলা বা ইংরেজি শব্দ দিয়ে খুঁজুন।</div>`;
      return;
    }

    container.innerHTML = list.map((f) => {
      const expanded = state.expandedFormulaId === f.id;
      const initialVals = {};
      f.inputs.forEach((inp) => { initialVals[inp.id] = inp.defaultVal; });
      const initialResult = f.solve(initialVals, state.isDegreeMode);

      const inputsHtml = f.inputs.map((inp) => `
        <div>
          <label class="field-label">${window.AxiomMath.escapeHtml(inp.label)}</label>
          <input class="input-field font-mono formula-var-input"
                 data-formula-id="${f.id}"
                 data-var-id="${inp.id}"
                 type="${inp.type === 'text' ? 'text' : 'number'}"
                 step="any"
                 value="${window.AxiomMath.escapeHtml(inp.defaultVal)}" />
        </div>
      `).join('');

      return `
        <div class="formula-card ${expanded ? 'expanded' : ''}" data-formula-card="${f.id}">
          <button type="button" class="formula-card-head" data-toggle-formula="${f.id}">
            <div>
              <div style="font-weight:700;font-size:14px;">${window.AxiomMath.escapeHtml(f.title)}</div>
              <div style="font-size:11px;color:var(--ink-secondary);margin-top:2px;">${window.AxiomMath.escapeHtml(f.category)} • Tap to calculate offline</div>
            </div>
            <span style="font-size:12px;color:var(--primary);font-weight:700;">${expanded ? '▲' : '▼'}</span>
          </button>
          <div class="formula-katex-box">${window.AxiomMath.renderKatex(f.latex, false)}</div>
          <div class="formula-inline-calc">
            <div class="input-grid-2">${inputsHtml}</div>
            <div class="answer-highlight" style="padding:9px 12px;">
              <div class="font-mono" style="font-size:14px;font-weight:700;" id="formula-out-${f.id}">${window.AxiomMath.escapeHtml(initialResult)}</div>
            </div>
          </div>
        </div>
      `;
    }).join('');
  }

  function recomputeFormulaCard(formulaId) {
    const formula = window.AxiomMath.INTERACTIVE_FORMULAS.find((f) => f.id === formulaId);
    if (!formula) return;
    const vals = {};
    formula.inputs.forEach((inp) => {
      const el = document.querySelector(`.formula-var-input[data-formula-id="${formulaId}"][data-var-id="${inp.id}"]`);
      vals[inp.id] = inp.type === 'text' ? (el ? el.value : inp.defaultVal) : parseFloat(el ? el.value : inp.defaultVal) || 0;
    });
    const outEl = $(`formula-out-${formulaId}`);
    if (outEl) outEl.textContent = formula.solve(vals, state.isDegreeMode);
  }

  // =========================================================================
  // TAB 3B: 60FPS INTERACTIVE 2D GRAPH PLOTTER (PAN, ZOOM, ROOTS, INTERSECTIONS)
  // =========================================================================
  function getCssVar(name) {
    return getComputedStyle(document.documentElement).getPropertyValue(name).trim() || '#234B9E';
  }

  function drawGraph() {
    const canvas = $('graphCanvas');
    if (!canvas || canvas.offsetWidth === 0) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.offsetWidth;
    const h = canvas.offsetHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);

    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const bg = getCssVar('--bg');
    const border = getCssVar('--border');
    const ink = getCssVar('--ink');
    const secondary = getCssVar('--ink-secondary');
    const primary = getCssVar('--primary');
    const emerald = getCssVar('--emerald');
    const amber = getCssVar('--amber');

    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);

    const { xMin, xMax, yMin, yMax } = state.graph;
    const toPxX = (x) => ((x - xMin) / (xMax - xMin)) * w;
    const toPxY = (y) => h - ((y - yMin) / (yMax - yMin)) * h;

    // Adaptive grid step
    const spanX = xMax - xMin;
    const rawStep = spanX / 8;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const step = rawStep / mag < 2 ? mag : rawStep / mag < 5 ? 2 * mag : 5 * mag;

    ctx.strokeStyle = border;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.ceil(xMin / step) * step; x <= xMax; x += step) {
      const px = toPxX(x);
      ctx.moveTo(px, 0); ctx.lineTo(px, h);
    }
    for (let y = Math.ceil(yMin / step) * step; y <= yMax; y += step) {
      const py = toPxY(y);
      ctx.moveTo(0, py); ctx.lineTo(w, py);
    }
    ctx.stroke();

    // Axes
    ctx.strokeStyle = secondary;
    ctx.lineWidth = 1.6;
    const zeroX = toPxX(0);
    const zeroY = toPxY(0);
    ctx.beginPath();
    if (zeroY >= 0 && zeroY <= h) { ctx.moveTo(0, zeroY); ctx.lineTo(w, zeroY); }
    if (zeroX >= 0 && zeroX <= w) { ctx.moveTo(zeroX, 0); ctx.lineTo(zeroX, h); }
    ctx.stroke();

    // Axis tick labels
    ctx.fillStyle = secondary;
    ctx.font = '10px JetBrains Mono, monospace';
    for (let x = Math.ceil(xMin / step) * step; x <= xMax; x += step) {
      if (Math.abs(x) < 1e-6) continue;
      ctx.fillText(window.AxiomMath.formatNumber(x), toPxX(x) + 3, Math.min(h - 6, Math.max(12, zeroY + 12)));
    }

    const fxExpr = $('graphFxInput').value.trim();
    const gxExpr = $('graphGxInput').value.trim();

    function plotCurve(expr, color) {
      if (!expr) return;
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      let started = false;
      const samples = Math.min(480, Math.max(200, Math.round(w)));
      for (let i = 0; i <= samples; i++) {
        const px = (i / samples) * w;
        const x = xMin + (i / samples) * (xMax - xMin);
        const res = window.AxiomMath.evaluateExpression(expr, { isDegreeMode: state.isDegreeMode, x });
        if (!res.ok || Math.abs(res.value) > 1e5) {
          started = false;
          continue;
        }
        const py = toPxY(res.value);
        if (py < -h * 2 || py > h * 3) {
          started = false;
          continue;
        }
        if (!started) { ctx.moveTo(px, py); started = true; }
        else ctx.lineTo(px, py);
      }
      ctx.stroke();
    }

    plotCurve(fxExpr, primary);
    plotCurve(gxExpr, emerald);

    // Highlight Roots & Intersections
    const { roots, intersections } = window.AxiomMath.findGraphHighlights(
      fxExpr, gxExpr, xMin, xMax, state.isDegreeMode
    );

    const drawMarker = (pt, fill, label) => {
      const px = toPxX(pt.x);
      const py = toPxY(pt.y);
      if (px < 0 || px > w || py < 0 || py > h) return;
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(px, py, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = bg;
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.fillStyle = ink;
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.fillText(label, px + 7, py - 6);
    };

    const badges = [];
    roots.forEach((pt) => {
      const lbl = `(${window.AxiomMath.formatNumber(Number(pt.x.toFixed(2)))}, 0)`;
      drawMarker(pt, amber, lbl);
      badges.push(`<span class="mini-chip" style="background:var(--amber-bg);color:var(--amber);">Root ${lbl}</span>`);
    });
    intersections.forEach((pt) => {
      const lbl = `(${window.AxiomMath.formatNumber(Number(pt.x.toFixed(2)))}, ${window.AxiomMath.formatNumber(Number(pt.y.toFixed(2)))})`;
      drawMarker(pt, emerald, lbl);
      badges.push(`<span class="mini-chip emerald-chip">Intersect ${lbl}</span>`);
    });

    $('graphHighlights').innerHTML = badges.length
      ? badges.join('')
      : '<span style="font-size:11.5px;color:var(--ink-secondary);">No roots or intersections visible in current range — pan or zoom out.</span>';
  }

  function zoomGraph(factor) {
    const g = state.graph;
    const cx = (g.xMin + g.xMax) / 2;
    const cy = (g.yMin + g.yMax) / 2;
    const hw = ((g.xMax - g.xMin) / 2) * factor;
    const hh = ((g.yMax - g.yMin) / 2) * factor;
    g.xMin = cx - hw; g.xMax = cx + hw;
    g.yMin = cy - hh; g.yMax = cy + hh;
    drawGraph();
  }

  function renderSavedGraphs() {
    const card = $('savedGraphsCard');
    const list = $('savedGraphsList');
    if (!state.savedGraphs.length) {
      card.style.display = 'none';
      return;
    }
    card.style.display = 'block';
    list.innerHTML = state.savedGraphs.map((g, idx) => `
      <div style="display:flex;align-items:center;justify-content:space-between;background:var(--bg);padding:9px 12px;border-radius:12px;border:1px solid var(--border);gap:8px;">
        <button type="button" style="text-align:left;flex:1;" data-load-graph="${idx}">
          <div class="font-mono" style="font-size:13px;font-weight:700;">f(x) = ${window.AxiomMath.escapeHtml(g.fx)}</div>
          ${g.gx ? `<div class="font-mono" style="font-size:11.5px;color:var(--ink-secondary);">g(x) = ${window.AxiomMath.escapeHtml(g.gx)}</div>` : ''}
        </button>
        <button type="button" class="mini-chip" data-del-graph="${idx}">✕</button>
      </div>
    `).join('');
  }

  // =========================================================================
  // TAB 3C: VISUAL 2D / 3D GEOMETRY CALCULATOR + CANVAS DIAGRAMS
  // =========================================================================
  function renderGeometryUi() {
    $('geoShapeChips').innerHTML = window.AxiomMath.GEOMETRY_SHAPES.map((s) =>
      `<button type="button" class="mini-chip ${s.id === state.geoShapeId ? 'active-chip' : ''}" data-geo-shape="${s.id}">${s.name}</button>`
    ).join('');

    const shape = window.AxiomMath.GEOMETRY_SHAPES.find((s) => s.id === state.geoShapeId);
    $('geoInputsGrid').innerHTML = shape.inputs.map((inp) => `
      <div>
        <label class="field-label">${inp.label}</label>
        <input type="number" step="any" class="input-field font-mono geo-input" data-geo-var="${inp.id}" value="${inp.defaultVal}" />
      </div>
    `).join('');

    computeGeometry();
    drawGeometry();
  }

  function computeGeometry() {
    const shape = window.AxiomMath.GEOMETRY_SHAPES.find((s) => s.id === state.geoShapeId);
    const vals = {};
    shape.inputs.forEach((inp) => {
      const el = document.querySelector(`.geo-input[data-geo-var="${inp.id}"]`);
      vals[inp.id] = Math.max(0, parseFloat(el ? el.value : inp.defaultVal) || 0);
    });
    const res = shape.solve(vals);
    $('geoResultsGrid').innerHTML = Object.entries(res).map(([k, v]) => `
      <div class="stat-tile">
        <div class="stat-label">${k}</div>
        <div class="stat-value">${v}</div>
      </div>
    `).join('');
  }

  function drawGeometry() {
    const canvas = $('geoCanvas');
    if (!canvas || canvas.offsetWidth === 0) return;
    const dpr = window.devicePixelRatio || 1;
    const w = canvas.offsetWidth;
    const h = canvas.offsetHeight;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const primary = getCssVar('--primary');
    const fill = getCssVar('--primary-container');
    const ink = getCssVar('--ink');
    const emerald = getCssVar('--emerald');

    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = primary;
    ctx.fillStyle = fill;
    ctx.lineWidth = 2.4;
    ctx.font = 'bold 12px JetBrains Mono, monospace';

    const cx = w / 2, cy = h / 2;
    switch (state.geoShapeId) {
      case 'circle': {
        const r = Math.min(w, h) * 0.34;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.strokeStyle = emerald;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + r, cy); ctx.stroke();
        ctx.fillStyle = ink; ctx.fillText('r', cx + r / 2 - 4, cy - 8);
        break;
      }
      case 'triangle': {
        const bw = 150, th = 110;
        const x0 = cx - bw / 2, y0 = cy + th / 2;
        ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x0 + bw, y0); ctx.lineTo(x0, y0 - th); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = ink;
        ctx.fillText('b', cx - 6, y0 + 16);
        ctx.fillText('h', x0 - 18, cy + 4);
        break;
      }
      case 'rectangle': {
        const rw = 160, rh = 96;
        ctx.fillRect(cx - rw / 2, cy - rh / 2, rw, rh);
        ctx.strokeRect(cx - rw / 2, cy - rh / 2, rw, rh);
        ctx.fillStyle = ink;
        ctx.fillText('l', cx - 4, cy + rh / 2 + 16);
        ctx.fillText('w', cx + rw / 2 + 8, cy + 4);
        break;
      }
      case 'cylinder': {
        const rx = 56, ry = 18, ch = 96;
        ctx.beginPath();
        ctx.ellipse(cx, cy - ch / 2, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - rx, cy - ch / 2); ctx.lineTo(cx - rx, cy + ch / 2);
        ctx.ellipse(cx, cy + ch / 2, rx, ry, 0, Math.PI, 0, true);
        ctx.lineTo(cx + rx, cy - ch / 2);
        ctx.stroke();
        ctx.fillStyle = ink;
        ctx.fillText('r', cx + rx / 2 - 4, cy - ch / 2 - 4);
        ctx.fillText('h', cx + rx + 10, cy + 4);
        break;
      }
      case 'sphere': {
        const r = 64;
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.ellipse(cx, cy, r, r * 0.34, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = emerald;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + r, cy); ctx.stroke();
        ctx.fillStyle = ink; ctx.fillText('r', cx + r / 2, cy - 8);
        break;
      }
      case 'cone': {
        const rx = 58, ry = 18, ch = 112;
        const apexY = cy - ch / 2, baseY = cy + ch / 2 - 8;
        ctx.beginPath();
        ctx.moveTo(cx, apexY); ctx.lineTo(cx - rx, baseY); ctx.lineTo(cx + rx, baseY); ctx.closePath();
        ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(cx, baseY, rx, ry, 0, 0, Math.PI * 2); ctx.stroke();
        ctx.setLineDash([4, 4]); ctx.strokeStyle = emerald;
        ctx.beginPath(); ctx.moveTo(cx, apexY); ctx.lineTo(cx, baseY); ctx.lineTo(cx + rx, baseY); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = ink;
        ctx.fillText('h', cx - 14, cy);
        ctx.fillText('r', cx + rx / 2 - 4, baseY + 14);
        break;
      }
    }
  }

  // =========================================================================
  // TAB 3D: FINANCE & ACCOUNTING (৳ BDT)
  // =========================================================================
  function renderFinanceUi() {
    $('financeModeChips').innerHTML = window.AxiomMath.FINANCE_MODES.map((m) =>
      `<button type="button" class="mini-chip ${m.id === state.financeModeId ? 'active-chip' : ''}" data-fin-mode="${m.id}">${m.name}</button>`
    ).join('');

    const mode = window.AxiomMath.FINANCE_MODES.find((m) => m.id === state.financeModeId);
    $('financeInputsGrid').innerHTML = mode.inputs.map((inp) => `
      <div>
        <label class="field-label">${inp.label}</label>
        <input type="number" step="any" class="input-field font-mono fin-input" data-fin-var="${inp.id}" value="${inp.defaultVal}" />
      </div>
    `).join('');

    computeFinance();
  }

  function computeFinance() {
    const mode = window.AxiomMath.FINANCE_MODES.find((m) => m.id === state.financeModeId);
    const vals = {};
    mode.inputs.forEach((inp) => {
      const el = document.querySelector(`.fin-input[data-fin-var="${inp.id}"]`);
      vals[inp.id] = parseFloat(el ? el.value : inp.defaultVal) || 0;
    });
    const res = mode.solve(vals);
    $('financeResultsGrid').innerHTML = Object.entries(res).map(([k, v]) => `
      <div class="stat-tile">
        <div class="stat-label">${k}</div>
        <div class="stat-value">${v}</div>
      </div>
    `).join('');
  }

  // =========================================================================
  // HISTORY (LOCALSTORAGE)
  // =========================================================================
  function addHistoryItem(type, input, output) {
    state.history.unshift({
      id: Date.now(),
      type,
      input,
      output,
      ts: new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })
    });
    state.history = state.history.slice(0, 60);
    saveJson(STORAGE_KEYS.history, state.history);
    renderHistoryLists();
  }

  function renderHistoryLists() {
    const html = state.history.length
      ? state.history.map((item, idx) => `
          <button type="button" class="option-card" style="padding:10px 12px;" data-reuse-history="${idx}">
            <div style="flex:1;min-width:0;">
              <div class="font-mono" style="font-size:13px;color:var(--ink-secondary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${window.AxiomMath.escapeHtml(item.input)}</div>
              <div class="font-mono" style="font-size:15px;font-weight:700;color:var(--primary);margin-top:2px;">= ${window.AxiomMath.escapeHtml(item.output)}</div>
            </div>
            <span class="mini-chip">${item.type === 'solver' ? 'AI' : 'Calc'} • ${item.ts}</span>
          </button>
        `).join('')
      : `<div style="text-align:center;padding:24px 8px;color:var(--ink-secondary);font-size:13px;">No calculations yet — everything is stored offline automatically.</div>`;

    $('historySheetList').innerHTML = html;
    $('historyPageList').innerHTML = html;
  }

  // =========================================================================
  // MODALS HELPERS
  // =========================================================================
  function openModal(id) { $(id).classList.add('open'); }
  function closeModal(id) { $(id).classList.remove('open'); }

  // =========================================================================
  // WIRE UP EVENTS & INIT
  // =========================================================================
  function init() {
    // Register Service Worker for 100% offline KaTeX, mathjs, and PWA installability
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }

    window.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      state.deferredInstallPrompt = e;
      $('pwaInstallBtn').style.display = 'inline-flex';
    });

    window.addEventListener('online', updateOnlineBadge);
    window.addEventListener('offline', updateOnlineBadge);
    updateOnlineBadge();

    // Header actions
    $('headerLevelPill').addEventListener('click', () => openModal('levelModal'));
    $('headerThemeBtn').addEventListener('click', () => openModal('themeSheet'));
    $('headerShareBtn').addEventListener('click', () => openModal('shareSheet'));

    // 3-Tab Navigation (Bottom Bar + Side Rail)
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.dataset.tab));
    });

    // Formulas Sub-Tabs
    document.querySelectorAll('#formulasSubTabs .tab-chip').forEach((btn) => {
      btn.addEventListener('click', () => switchSubTab(btn.dataset.subtab));
    });

    // Onboarding & Level Switcher
    document.querySelectorAll('[data-level]').forEach((btn) => {
      btn.addEventListener('click', () => {
        applyAcademicLevel(btn.dataset.level, true);
        closeModal('levelModal');
        showToast(`Level: ${LEVEL_META[btn.dataset.level].pill} (${state.isDegreeMode ? 'DEG' : 'RAD'})`);
      });
    });
    $('modalDegBtn').addEventListener('click', () => {
      state.isDegreeMode = true;
      localStorage.setItem(STORAGE_KEYS.degree, 'true');
      updateLevelUi();
      evaluateCalcLive();
    });
    $('modalRadBtn').addEventListener('click', () => {
      state.isDegreeMode = false;
      localStorage.setItem(STORAGE_KEYS.degree, 'false');
      updateLevelUi();
      evaluateCalcLive();
    });
    $('closeLevelModalBtn').addEventListener('click', () => {
      localStorage.setItem(STORAGE_KEYS.onboarded, 'true');
      closeModal('levelModal');
    });

    // Theme & Comfort Sheet
    document.querySelectorAll('[data-theme-choice]').forEach((btn) => {
      btn.addEventListener('click', () => applyTheme(btn.dataset.themeChoice));
    });
    $('hapticsToggle').checked = state.haptics;
    $('hapticsToggle').addEventListener('change', (e) => {
      state.haptics = e.target.checked;
      localStorage.setItem(STORAGE_KEYS.haptics, String(state.haptics));
    });
    $('closeThemeSheetBtn').addEventListener('click', () => closeModal('themeSheet'));

    // Share & Install PWA Sheet
    $('pwaInstallBtn').addEventListener('click', async () => {
      if (!state.deferredInstallPrompt) return;
      state.deferredInstallPrompt.prompt();
      await state.deferredInstallPrompt.userChoice;
      state.deferredInstallPrompt = null;
      $('pwaInstallBtn').style.display = 'none';
    });
    $('webShareBtn').addEventListener('click', async () => {
      const shareData = {
        title: 'Axiom Math — Offline Hybrid Math Studio',
        text: 'Axiom Math: 100% Offline Scientific Calculator, 2D Graph, Geometry, Finance (৳) & Bangladeshi Student AI Solver!',
        url: window.location.href
      };
      if (navigator.share) {
        try { await navigator.share(shareData); } catch (_) {}
      } else {
        navigator.clipboard?.writeText(window.location.href);
        showToast('App link copied to clipboard!');
      }
    });
    $('copyLinkBtn').addEventListener('click', () => {
      navigator.clipboard?.writeText(window.location.href);
      showToast('App link copied!');
    });
    $('closeShareSheetBtn').addEventListener('click', () => closeModal('shareSheet'));

    // Optional Gemini API Key Modal
    $('openApiKeyBtn').addEventListener('click', () => {
      $('geminiKeyInput').value = localStorage.getItem(STORAGE_KEYS.apiKey) || '';
      openModal('apiKeyModal');
    });
    $('saveApiKeyBtn').addEventListener('click', () => {
      const k = $('geminiKeyInput').value.trim();
      if (k) {
        localStorage.setItem(STORAGE_KEYS.apiKey, k);
        showToast('Gemini API Key saved locally');
      }
      closeModal('apiKeyModal');
    });
    $('clearApiKeyBtn').addEventListener('click', () => {
      localStorage.removeItem(STORAGE_KEYS.apiKey);
      $('geminiKeyInput').value = '';
      showToast('API Key removed (Offline solver active)');
      closeModal('apiKeyModal');
    });
    $('closeApiKeyModalBtn').addEventListener('click', () => closeModal('apiKeyModal'));

    // Close modals when clicking backdrop
    document.querySelectorAll('.modal-backdrop').forEach((bg) => {
      bg.addEventListener('click', (e) => {
        if (e.target === bg) {
          if (bg.id === 'levelModal') localStorage.setItem(STORAGE_KEYS.onboarded, 'true');
          bg.classList.remove('open');
        }
      });
    });

    // Calculator Display Tap-Anywhere Cursor Placement
    $('exprEditableWrap').addEventListener('click', (e) => {
      const charEl = e.target.closest('.expr-char');
      if (charEl) {
        const idx = parseInt(charEl.dataset.idx, 10);
        const rect = charEl.getBoundingClientRect();
        state.cursor = (e.clientX - rect.left) > rect.width / 2 ? idx + 1 : idx;
      } else {
        state.cursor = state.expr.length;
      }
      renderExpressionWithCursor();
    });

    // Calculator Top Badges
    $('calcAngleBtn').addEventListener('click', () => {
      haptic();
      state.isDegreeMode = !state.isDegreeMode;
      localStorage.setItem(STORAGE_KEYS.degree, String(state.isDegreeMode));
      updateLevelUi();
      evaluateCalcLive();
    });
    $('calcSciToggleBtn').addEventListener('click', () => {
      haptic();
      state.sciOpen = !state.sciOpen;
      updateLevelUi();
    });
    $('calcSdBtn').addEventListener('click', () => {
      haptic();
      state.showFraction = !state.showFraction;
      evaluateCalcLive();
    });
    $('calcHistoryBtn').addEventListener('click', () => {
      renderHistoryLists();
      openModal('historySheet');
    });
    $('closeHistorySheetBtn').addEventListener('click', () => closeModal('historySheet'));
    $('clearHistorySheetBtn').addEventListener('click', () => {
      state.history = [];
      saveJson(STORAGE_KEYS.history, []);
      renderHistoryLists();
    });
    $('clearHistoryPageBtn').addEventListener('click', () => {
      state.history = [];
      saveJson(STORAGE_KEYS.history, []);
      renderHistoryLists();
    });
    $('calcExplainBtn').addEventListener('click', () => {
      const expr = state.expr.trim() || String(state.ans);
      switchTab('solver');
      runSolver(expr);
    });

    // Calculator Utility Strip (Memory + Level Shortcuts)
    $('calcUtilityStrip').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-util]');
      if (!btn) return;
      haptic();
      const val = state.lastResult.ok ? state.lastResult.value : state.ans;
      switch (btn.dataset.util) {
        case 'mc': state.memory = 0; updateMemoryBadge(); showToast('Memory cleared'); break;
        case 'mr': insertAtCursor(window.AxiomMath.formatNumber(state.memory)); break;
        case 'mplus': state.memory += val; updateMemoryBadge(); showToast('Added to M'); break;
        case 'mminus': state.memory -= val; updateMemoryBadge(); showToast('Subtracted from M'); break;
        case 'open_graph': switchTab('formulas'); switchSubTab('graph'); break;
        case 'open_geometry': switchTab('formulas'); switchSubTab('geometry'); break;
        case 'open_formulas': switchTab('formulas'); switchSubTab('formulas'); break;
        case 'open_accounting_formulas': switchTab('formulas'); switchSubTab('formulas'); state.formulaFilter = 'Accounting'; state.expandedFormulaId = 'acc_equation'; renderFormulaFilters(); renderFormulasList(); break;
        case 'open_matrix': switchTab('formulas'); switchSubTab('formulas'); state.formulaFilter = 'Matrix & Vector'; renderFormulaFilters(); renderFormulasList(); break;
        case 'open_finance': switchTab('formulas'); switchSubTab('finance'); state.financeModeId = 'vat'; renderFinanceUi(); break;
        case 'open_finance_profit': switchTab('formulas'); switchSubTab('finance'); state.financeModeId = 'profit'; renderFinanceUi(); break;
        case 'open_finance_emi': switchTab('formulas'); switchSubTab('finance'); state.financeModeId = 'emi'; renderFinanceUi(); break;
        case 'calc_int': switchTab('solver'); runSolver('integrate x^2 from 0 to 3'); break;
        case 'calc_deriv': switchTab('solver'); runSolver('d/dx (x^3 + 2x)'); break;
        case 'calc_lim': switchTab('solver'); $('solverInput').value = 'lim (x->0) sin(x)/x'; break;
      }
    });

    // Scientific & Core Keypads
    document.querySelectorAll('#tab-calculator .key-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const { token, action, sci } = btn.dataset;
        if (token) return insertAtCursor(token);
        if (sci) {
          const fn = state.is2nd ? `${sci}⁻¹(` : `${sci}(`;
          return insertAtCursor(fn);
        }
        switch (action) {
          case '2nd':
            haptic();
            state.is2nd = !state.is2nd;
            $('key2ndBtn').classList.toggle('active-toggle', state.is2nd);
            $('keySinBtn').textContent = state.is2nd ? 'sin⁻¹' : 'sin θ';
            $('keyCosBtn').textContent = state.is2nd ? 'cos⁻¹' : 'cos θ';
            $('keyTanBtn').textContent = state.is2nd ? 'tan⁻¹' : 'tan θ';
            break;
          case 'fraction':
            insertAtCursor('()/()', -4); // places cursor cleanly inside numerator (|)/()
            break;
          case 'ans':
            insertAtCursor('Ans');
            break;
          case 'clear':
            haptic();
            state.expr = '';
            state.cursor = 0;
            state.showFraction = false;
            renderExpressionWithCursor();
            evaluateCalcLive();
            break;
          case 'paren':
            smartParenthesis();
            break;
          case 'sign':
            toggleSign();
            break;
          case 'backspace':
            backspaceAtCursor();
            break;
          case 'equals':
            commitCalculation();
            break;
        }
      });
    });

    // Physical keyboard support for Calculator tab
    window.addEventListener('keydown', (e) => {
      if (state.tab !== 'calculator') return;
      if (document.activeElement && ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      if (/^[0-9.+\-*/^()%]$/.test(e.key)) {
        e.preventDefault();
        insertAtCursor(e.key === '*' ? '×' : e.key === '/' ? '÷' : e.key);
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        backspaceAtCursor();
      } else if (e.key === 'Enter' || e.key === '=') {
        e.preventDefault();
        commitCalculation();
      } else if (e.key === 'ArrowLeft') {
        state.cursor = Math.max(0, state.cursor - 1);
        renderExpressionWithCursor();
      } else if (e.key === 'ArrowRight') {
        state.cursor = Math.min(state.expr.length, state.cursor + 1);
        renderExpressionWithCursor();
      }
    });

    // AI Solver Events
    $('solverSubmitBtn').addEventListener('click', () => runSolver());
    $('solverClearBtn').addEventListener('click', () => {
      $('solverInput').value = '';
      state.lastSolution = null;
      renderSolutionCard();
    });
    $('solverBranchRow').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-sbranch]');
      if (!chip) return;
      state.solverBranch = chip.dataset.sbranch;
      renderSolverBranches();
      renderSolverSamples();
    });
    $('solverSamplesRow').addEventListener('click', (e) => {
      const chip = e.target.closest('[data-sample]');
      if (chip) runSolver(chip.dataset.sample);
    });
    $('solverPhotoInput').addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        const result = String(reader.result || '');
        const parts = result.split(',');
        state.attachedPhotoBase64 = parts[1] || null;
        state.attachedPhotoMime = file.type || 'image/jpeg';
        $('solverPhotoImg').src = result;
        $('solverPhotoPreviewWrap').style.display = 'flex';
      };
      reader.readAsDataURL(file);
    });
    $('removePhotoBtn').addEventListener('click', () => {
      state.attachedPhotoBase64 = null;
      state.attachedPhotoMime = null;
      $('solverPhotoInput').value = '';
      $('solverPhotoPreviewWrap').style.display = 'none';
    });

    // Solution Card delegated events (BN | EN toggle + Step-by-Step dropdown + Copy)
    $('solverResultContainer').addEventListener('click', (e) => {
      const langBtn = e.target.closest('[data-card-lang]');
      if (langBtn) {
        const nextLang = langBtn.dataset.cardLang;
        if (nextLang !== state.solverLang) {
          state.solverLang = nextLang;
          localStorage.setItem(STORAGE_KEYS.lang, nextLang);
          if (state.lastProblem || state.attachedPhotoBase64) {
            runSolver(state.lastProblem);
          }
        }
        return;
      }
      if (e.target.closest('#toggleStepsBtn')) {
        state.stepsExpanded = !state.stepsExpanded;
        renderSolutionCard();
        return;
      }
      if (e.target.closest('#copySolutionBtn') && state.lastSolution) {
        navigator.clipboard?.writeText(
          `${state.lastSolution.oneSentenceSolution}\nAnswer: ${state.lastSolution.finalAnswer}`
        );
        showToast('Solution copied!');
      }
    });

    // Interactive Formulas Events
    $('formulaSearchInput').addEventListener('input', renderFormulasList);
    $('formulaFilterRow').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-fcat]');
      if (!btn) return;
      state.formulaFilter = btn.dataset.fcat;
      renderFormulaFilters();
      renderFormulasList();
    });
    $('formulasList').addEventListener('click', (e) => {
      const head = e.target.closest('[data-toggle-formula]');
      if (!head) return;
      const fid = head.dataset.toggleFormula;
      state.expandedFormulaId = state.expandedFormulaId === fid ? null : fid;
      renderFormulasList();
    });
    $('formulasList').addEventListener('input', (e) => {
      const inp = e.target.closest('.formula-var-input');
      if (inp) recomputeFormulaCard(inp.dataset.formulaId);
    });

    // 2D Graph Events (Pan, Zoom, Pinch, Presets, Save)
    $('graphFxInput').addEventListener('input', drawGraph);
    $('graphGxInput').addEventListener('input', drawGraph);
    $('graphZoomIn').addEventListener('click', () => zoomGraph(0.75));
    $('graphZoomOut').addEventListener('click', () => zoomGraph(1.33));
    $('graphReset').addEventListener('click', () => {
      state.graph.xMin = -8; state.graph.xMax = 8;
      state.graph.yMin = -6; state.graph.yMax = 6;
      drawGraph();
    });
    document.querySelectorAll('[data-graph-preset]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const [fx, gx] = btn.dataset.graphPreset.split('|');
        $('graphFxInput').value = fx;
        $('graphGxInput').value = gx === '0' ? '' : gx;
        drawGraph();
      });
    });
    $('saveGraphBtn').addEventListener('click', () => {
      const fx = $('graphFxInput').value.trim();
      const gx = $('graphGxInput').value.trim();
      if (!fx) return;
      state.savedGraphs.unshift({ fx, gx });
      state.savedGraphs = state.savedGraphs.slice(0, 15);
      saveJson(STORAGE_KEYS.graphs, state.savedGraphs);
      renderSavedGraphs();
      showToast('Graph saved offline');
    });
    $('savedGraphsList').addEventListener('click', (e) => {
      const del = e.target.closest('[data-del-graph]');
      if (del) {
        state.savedGraphs.splice(Number(del.dataset.delGraph), 1);
        saveJson(STORAGE_KEYS.graphs, state.savedGraphs);
        renderSavedGraphs();
        return;
      }
      const load = e.target.closest('[data-load-graph]');
      if (load) {
        const g = state.savedGraphs[Number(load.dataset.loadGraph)];
        if (g) {
          $('graphFxInput').value = g.fx;
          $('graphGxInput').value = g.gx || '';
          drawGraph();
        }
      }
    });

    const gCanvas = $('graphCanvas');
    gCanvas.addEventListener('pointerdown', (e) => {
      state.graph.dragging = true;
      state.graph.lastX = e.clientX;
      state.graph.lastY = e.clientY;
      gCanvas.setPointerCapture(e.pointerId);
    });
    gCanvas.addEventListener('pointermove', (e) => {
      if (!state.graph.dragging) return;
      const dxPx = e.clientX - state.graph.lastX;
      const dyPx = e.clientY - state.graph.lastY;
      state.graph.lastX = e.clientX;
      state.graph.lastY = e.clientY;
      const w = gCanvas.offsetWidth || 300;
      const h = gCanvas.offsetHeight || 300;
      const dxMath = (dxPx / w) * (state.graph.xMax - state.graph.xMin);
      const dyMath = (dyPx / h) * (state.graph.yMax - state.graph.yMin);
      state.graph.xMin -= dxMath; state.graph.xMax -= dxMath;
      state.graph.yMin += dyMath; state.graph.yMax += dyMath;
      drawGraph();
    });
    gCanvas.addEventListener('pointerup', () => { state.graph.dragging = false; });
    gCanvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      zoomGraph(e.deltaY > 0 ? 1.12 : 0.89);
    }, { passive: false });

    // Geometry Events
    $('geoShapeChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-geo-shape]');
      if (!btn) return;
      state.geoShapeId = btn.dataset.geoShape;
      renderGeometryUi();
    });
    $('geoInputsGrid').addEventListener('input', computeGeometry);

    // Finance Events
    $('financeModeChips').addEventListener('click', (e) => {
      const btn = e.target.closest('[data-fin-mode]');
      if (!btn) return;
      state.financeModeId = btn.dataset.finMode;
      renderFinanceUi();
    });
    $('financeInputsGrid').addEventListener('input', computeFinance);

    // History Reuse Events
    const onHistoryClick = (e) => {
      const btn = e.target.closest('[data-reuse-history]');
      if (!btn) return;
      const item = state.history[Number(btn.dataset.reuseHistory)];
      if (!item) return;
      closeModal('historySheet');
      if (item.type === 'solver') {
        switchTab('solver');
        runSolver(item.input);
      } else {
        switchTab('calculator');
        state.expr = item.input;
        state.cursor = state.expr.length;
        renderExpressionWithCursor();
        evaluateCalcLive();
      }
    };
    $('historySheetList').addEventListener('click', onHistoryClick);
    $('historyPageList').addEventListener('click', onHistoryClick);

    // Initial Renders
    applyTheme(state.theme);
    updateLevelUi();
    renderCalcUtilityStrip();
    renderExpressionWithCursor();
    evaluateCalcLive();
    renderSolverBranches();
    renderSolverSamples();
    renderFormulaFilters();
    renderFormulasList();
    renderGeometryUi();
    renderFinanceUi();
    renderSavedGraphs();
    renderHistoryLists();

    // First-launch onboarding modal
    if (!localStorage.getItem(STORAGE_KEYS.onboarded)) {
      openModal('levelModal');
    }

    // Re-render KaTeX once CDN script loads
    window.addEventListener('load', () => {
      renderExpressionWithCursor();
      renderFormulasList();
    });
  }

  document.addEventListener('DOMContentLoaded', init);
})();
