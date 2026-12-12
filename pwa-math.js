/* ==========================================================================
   Axiom Math PWA — 100% Offline Math Engine, KaTeX Renderer, Graph, Geometry,
   Finance (৳), Interactive Formulas & Step-by-Step Symbolic Solver
   ========================================================================== */
(function () {
  'use strict';

  const BENGALI_DIGITS = {
    '০': '0', '১': '1', '২': '2', '৩': '3', '৪': '4',
    '৫': '5', '৬': '6', '৭': '7', '৮': '8', '৯': '9'
  };

  function normalizeEnglishDigits(str) {
    return String(str || '').replace(/[০-৯]/g, (d) => BENGALI_DIGITS[d] || d);
  }

  function escapeHtml(text) {
    return String(text || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function renderKatex(latex, displayMode = false) {
    const clean = String(latex || '').trim();
    if (!clean) return '';
    if (window.katex && typeof window.katex.renderToString === 'function') {
      try {
        return window.katex.renderToString(clean, {
          displayMode,
          throwOnError: false,
          strict: false
        });
      } catch (_) {
        // fallback below
      }
    }
    return `<span class="font-mono">${escapeHtml(clean)}</span>`;
  }

  function formatNumber(n) {
    if (typeof n !== 'number' || !Number.isFinite(n)) return 'Error';
    if (Math.abs(n) < 1e-12) return '0';
    if (Math.abs(n) >= 1e12 || (Math.abs(n) > 0 && Math.abs(n) < 1e-7)) {
      return n.toExponential(6).replace(/\.?0+e/, 'e');
    }
    const rounded = Number(n.toPrecision(12));
    return String(rounded);
  }

  function formatBdt(n) {
    if (!Number.isFinite(n)) return '৳ 0.00';
    return '৳ ' + n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function gcd(a, b) {
    a = Math.abs(Math.round(a));
    b = Math.abs(Math.round(b));
    while (b !== 0) {
      const t = a % b;
      a = b;
      b = t;
    }
    return a || 1;
  }

  // Exact Fraction conversion for S⇔D toggle (continued fraction approximation)
  function toExactFraction(value, maxDenominator = 10000) {
    if (!Number.isFinite(value)) return null;
    if (Math.abs(value - Math.round(value)) < 1e-10) {
      return `${Math.round(value)}/1`;
    }
    const sign = value < 0 ? -1 : 1;
    let x = Math.abs(value);
    let h1 = 1, h2 = 0, k1 = 0, k2 = 1;
    let b = x;
    for (let i = 0; i < 24; i++) {
      const a = Math.floor(b);
      const h = a * h1 + h2;
      const k = a * k1 + k2;
      if (k > maxDenominator) break;
      h2 = h1; h1 = h;
      k2 = k1; k1 = k;
      if (Math.abs(x - h1 / k1) < 1e-9) break;
      const rem = b - a;
      if (rem < 1e-12) break;
      b = 1 / rem;
    }
    if (k1 <= 1 || Math.abs(x - h1 / k1) > 1e-7) return null;
    const g = gcd(h1, k1);
    return `${sign < 0 ? '-' : ''}${Math.round(h1 / g)}/${Math.round(k1 / g)}`;
  }

  function factorial(n) {
    const k = Math.round(n);
    if (k < 0 || k > 170 || Math.abs(n - k) > 1e-9) throw new Error('Domain error');
    let res = 1;
    for (let i = 2; i <= k; i++) res *= i;
    return res;
  }

  function nCr(n, r) {
    const ni = Math.round(n), ri = Math.round(r);
    if (ni < 0 || ri < 0 || ri > ni) throw new Error('Invalid nCr');
    let k = Math.min(ri, ni - ri);
    let res = 1;
    for (let i = 1; i <= k; i++) res = (res * (ni - k + i)) / i;
    return Math.round(res);
  }

  function nPr(n, r) {
    const ni = Math.round(n), ri = Math.round(r);
    if (ni < 0 || ri < 0 || ri > ni) throw new Error('Invalid nPr');
    let res = 1;
    for (let i = 0; i < ri; i++) res *= (ni - i);
    return Math.round(res);
  }

  // Zero-syntax-error expression cleaner (implicit multiplication, auto-close parens, trailing op cleanup)
  function sanitizeExpression(rawExpr, ans = 0) {
    let s = normalizeEnglishDigits(rawExpr)
      .replace(/×/g, '*')
      .replace(/÷/g, '/')
      .replace(/−/g, '-')
      .replace(/π/g, 'pi')
      .replace(/√\s*\(/g, 'sqrt(')
      .replace(/√\s*([0-9.]+)/g, 'sqrt($1)')
      .replace(/sin⁻¹\(/g, 'asin(')
      .replace(/cos⁻¹\(/g, 'acos(')
      .replace(/tan⁻¹\(/g, 'atan(')
      .replace(/\bAns\b/gi, `(${ans})`)
      .replace(/\s+/g, '');

    if (!s) return '';

    // Trim dangling operators at the end so live evaluation doesn't throw syntax errors
    s = s.replace(/[+\-*/^,(]+$/, '');
    if (!s) return '';

    // Percentage conversion: 50% -> (50/100)
    s = s.replace(/(\d+(?:\.\d+)?)%/g, '($1/100)');

    // Implicit multiplication: 2sin(30), 2pi, 2(3+1), )(, )2, )x, 2x
    s = s
      .replace(/(\d|\))(?=(sin|cos|tan|asin|acos|atan|sqrt|log10|ln|abs|nCr|nPr|pi|e\b|x\b|\())/gi, '$1*')
      .replace(/(pi|\))(?=\d)/gi, '$1*')
      .replace(/(\d)([a-zA-Z])/g, (m, d, ch) => (ch === 'e' || ch === 'E') ? m : `${d}*${ch}`);

    // Auto-close unclosed parentheses
    let open = 0;
    for (const ch of s) {
      if (ch === '(') open++;
      else if (ch === ')') open--;
    }
    if (open > 0) s += ')'.repeat(open);

    return s;
  }

  function toLatexPreview(rawExpr) {
    if (!rawExpr || !rawExpr.trim()) return '';
    let tex = normalizeEnglishDigits(rawExpr)
      .replace(/×/g, ' \\times ')
      .replace(/÷/g, ' \\div ')
      .replace(/pi|π/g, '\\pi ')
      .replace(/sin⁻¹\(/g, '\\sin^{-1}(')
      .replace(/cos⁻¹\(/g, '\\cos^{-1}(')
      .replace(/tan⁻¹\(/g, '\\tan^{-1}(')
      .replace(/sqrt\(([^()]+)\)/g, '\\sqrt{$1}')
      .replace(/\(([^()]+)\)\/\(([^()]+)\)/g, '\\frac{$1}{$2}');
    return tex;
  }

  function buildScope(isDegreeMode, extra = {}) {
    const toRad = (v) => (isDegreeMode ? (v * Math.PI) / 180 : v);
    const fromRad = (v) => (isDegreeMode ? (v * 180) / Math.PI : v);
    return {
      sin: (x) => Math.sin(toRad(x)),
      cos: (x) => Math.cos(toRad(x)),
      tan: (x) => Math.tan(toRad(x)),
      asin: (x) => fromRad(Math.asin(x)),
      acos: (x) => fromRad(Math.acos(x)),
      atan: (x) => fromRad(Math.atan(x)),
      ln: (x) => Math.log(x),
      log10: (x) => Math.log10(x),
      log: (x) => Math.log10(x),
      sqrt: (x) => Math.sqrt(x),
      abs: (x) => Math.abs(x),
      nCr,
      nPr,
      factorial,
      pi: Math.PI,
      e: Math.E,
      ...extra
    };
  }

  function evaluateExpression(rawExpr, { isDegreeMode = true, ans = 0, x = null } = {}) {
    const clean = sanitizeExpression(rawExpr, ans);
    if (!clean) return { ok: true, value: 0, formatted: '0', fraction: null };

    const scope = buildScope(isDegreeMode, x !== null ? { x } : {});
    try {
      let val;
      if (window.math && typeof window.math.evaluate === 'function') {
        const res = window.math.evaluate(clean, scope);
        val = typeof res === 'number' ? res : Number(res);
      } else {
        // Pure-JS safe fallback if mathjs hasn't finished loading yet
        const jsExpr = clean
          .replace(/(\d+(?:\.\d+)?)!/g, 'factorial($1)')
          .replace(/\^/g, '**');
        if (!/^[0-9a-zA-Z_+\-*/%().,\s*]+$/.test(jsExpr)) {
          throw new Error('Syntax error');
        }
        const keys = Object.keys(scope);
        const vals = Object.values(scope);
        val = new Function(...keys, `"use strict"; return (${jsExpr});`)(...vals);
      }

      if (typeof val !== 'number' || !Number.isFinite(val)) {
        return { ok: false, error: 'Undefined' };
      }
      return {
        ok: true,
        value: val,
        formatted: formatNumber(val),
        fraction: toExactFraction(val)
      };
    } catch (_) {
      return { ok: false, error: 'Check expression' };
    }
  }

  // Numerical derivative & Simpson's Rule integral (100% offline)
  function numericalDerivative(expr, x0, isDegreeMode = false) {
    const h = 1e-5;
    const fPlus = evaluateExpression(expr, { isDegreeMode, x: x0 + h });
    const fMinus = evaluateExpression(expr, { isDegreeMode, x: x0 - h });
    if (!fPlus.ok || !fMinus.ok) return null;
    return (fPlus.value - fMinus.value) / (2 * h);
  }

  function numericalIntegral(expr, a, b, isDegreeMode = false, steps = 200) {
    const n = steps % 2 === 0 ? steps : steps + 1;
    const h = (b - a) / n;
    const fa = evaluateExpression(expr, { isDegreeMode, x: a });
    const fb = evaluateExpression(expr, { isDegreeMode, x: b });
    if (!fa.ok || !fb.ok) return null;
    let sum = fa.value + fb.value;
    for (let i = 1; i < n; i++) {
      const fx = evaluateExpression(expr, { isDegreeMode, x: a + i * h });
      if (!fx.ok) return null;
      sum += (i % 2 === 0 ? 2 : 4) * fx.value;
    }
    return (sum * h) / 3;
  }

  // Graph root & intersection finder
  function findGraphHighlights(fxExpr, gxExpr, xMin, xMax, isDegreeMode) {
    const samples = 240;
    const dx = (xMax - xMin) / samples;
    const roots = [];
    const intersections = [];

    const evalF = (x) => {
      const r = evaluateExpression(fxExpr, { isDegreeMode, x });
      return r.ok ? r.value : NaN;
    };
    const hasG = gxExpr && gxExpr.trim().length > 0;
    const evalG = (x) => {
      if (!hasG) return NaN;
      const r = evaluateExpression(gxExpr, { isDegreeMode, x });
      return r.ok ? r.value : NaN;
    };

    let prevX = xMin;
    let prevF = evalF(prevX);
    let prevDiff = hasG ? prevF - evalG(prevX) : NaN;

    for (let i = 1; i <= samples; i++) {
      const x = xMin + i * dx;
      const curF = evalF(x);
      if (Number.isFinite(prevF) && Number.isFinite(curF) && Math.abs(prevF) < 1e4 && Math.abs(curF) < 1e4) {
        if (prevF === 0 || (prevF < 0 && curF > 0) || (prevF > 0 && curF < 0)) {
          let lo = prevX, hi = x, flo = prevF;
          for (let b = 0; b < 14; b++) {
            const mid = (lo + hi) / 2;
            const fm = evalF(mid);
            if (!Number.isFinite(fm)) break;
            if ((flo <= 0 && fm <= 0) || (flo >= 0 && fm >= 0)) {
              lo = mid; flo = fm;
            } else {
              hi = mid;
            }
          }
          const rx = (lo + hi) / 2;
          if (!roots.some((p) => Math.abs(p.x - rx) < dx * 1.5)) {
            roots.push({ x: rx, y: 0 });
          }
        }
      }

      if (hasG) {
        const curG = evalG(x);
        const curDiff = curF - curG;
        if (Number.isFinite(prevDiff) && Number.isFinite(curDiff) && Math.abs(prevDiff) < 1e4 && Math.abs(curDiff) < 1e4) {
          if (prevDiff === 0 || (prevDiff < 0 && curDiff > 0) || (prevDiff > 0 && curDiff < 0)) {
            let lo = prevX, hi = x, dlo = prevDiff;
            for (let b = 0; b < 14; b++) {
              const mid = (lo + hi) / 2;
              const dm = evalF(mid) - evalG(mid);
              if (!Number.isFinite(dm)) break;
              if ((dlo <= 0 && dm <= 0) || (dlo >= 0 && dm >= 0)) {
                lo = mid; dlo = dm;
              } else {
                hi = mid;
              }
            }
            const ix = (lo + hi) / 2;
            const iy = evalF(ix);
            if (Number.isFinite(iy) && !intersections.some((p) => Math.abs(p.x - ix) < dx * 1.5)) {
              intersections.push({ x: ix, y: iy });
            }
          }
        }
        prevDiff = curDiff;
      }

      prevX = x;
      prevF = curF;
    }

    return { roots: roots.slice(0, 6), intersections: intersections.slice(0, 6) };
  }

  // =========================================================================
  // 2D / 3D GEOMETRY CALCULATOR
  // =========================================================================
  const GEOMETRY_SHAPES = [
    {
      id: 'circle',
      name: 'Circle (2D)',
      inputs: [{ id: 'r', label: 'Radius (r)', defaultVal: 7 }],
      solve: ({ r }) => ({
        'Area (πr²)': formatNumber(Math.PI * r * r),
        'Circumference (2πr)': formatNumber(2 * Math.PI * r),
        'Diameter (2r)': formatNumber(2 * r),
        'Sector (90°)': formatNumber((Math.PI * r * r) / 4)
      })
    },
    {
      id: 'triangle',
      name: 'Triangle (2D)',
      inputs: [
        { id: 'b', label: 'Base (b)', defaultVal: 10 },
        { id: 'h', label: 'Height (h)', defaultVal: 6 }
      ],
      solve: ({ b, h }) => {
        const hyp = Math.hypot(b, h);
        return {
          'Area (½bh)': formatNumber(0.5 * b * h),
          'Hypotenuse (Right)': formatNumber(hyp),
          'Perimeter (Right)': formatNumber(b + h + hyp),
          'Slope (h/b)': formatNumber(b !== 0 ? h / b : 0)
        };
      }
    },
    {
      id: 'rectangle',
      name: 'Rectangle (2D)',
      inputs: [
        { id: 'l', label: 'Length (l)', defaultVal: 12 },
        { id: 'w', label: 'Width (w)', defaultVal: 5 }
      ],
      solve: ({ l, w }) => ({
        'Area (l × w)': formatNumber(l * w),
        'Perimeter 2(l+w)': formatNumber(2 * (l + w)),
        'Diagonal √(l²+w²)': formatNumber(Math.hypot(l, w)),
        'Aspect Ratio': formatNumber(w !== 0 ? l / w : 0)
      })
    },
    {
      id: 'cylinder',
      name: 'Cylinder (3D)',
      inputs: [
        { id: 'r', label: 'Radius (r)', defaultVal: 5 },
        { id: 'h', label: 'Height (h)', defaultVal: 10 }
      ],
      solve: ({ r, h }) => ({
        'Volume (πr²h)': formatNumber(Math.PI * r * r * h),
        'Curved Area (2πrh)': formatNumber(2 * Math.PI * r * h),
        'Total Surface Area': formatNumber(2 * Math.PI * r * (r + h)),
        'Base Area (πr²)': formatNumber(Math.PI * r * r)
      })
    },
    {
      id: 'sphere',
      name: 'Sphere (3D)',
      inputs: [{ id: 'r', label: 'Radius (r)', defaultVal: 6 }],
      solve: ({ r }) => ({
        'Volume (4/3 πr³)': formatNumber((4 / 3) * Math.PI * r * r * r),
        'Surface Area (4πr²)': formatNumber(4 * Math.PI * r * r),
        'Diameter (2r)': formatNumber(2 * r),
        'Great Circle': formatNumber(2 * Math.PI * r)
      })
    },
    {
      id: 'cone',
      name: 'Cone (3D)',
      inputs: [
        { id: 'r', label: 'Radius (r)', defaultVal: 4 },
        { id: 'h', label: 'Height (h)', defaultVal: 9 }
      ],
      solve: ({ r, h }) => {
        const l = Math.hypot(r, h);
        return {
          'Volume (⅓πr²h)': formatNumber((Math.PI * r * r * h) / 3),
          'Slant Height (l)': formatNumber(l),
          'Curved Area (πrl)': formatNumber(Math.PI * r * l),
          'Total Surface Area': formatNumber(Math.PI * r * (r + l))
        };
      }
    }
  ];

  // =========================================================================
  // FINANCE & ACCOUNTING (৳ BDT) ENGINE
  // =========================================================================
  const FINANCE_MODES = [
    {
      id: 'vat',
      name: 'VAT & Discount',
      inputs: [
        { id: 'price', label: 'Base Price (৳)', defaultVal: 2500 },
        { id: 'discount', label: 'Discount (%)', defaultVal: 10 },
        { id: 'vat', label: 'VAT / Tax (%)', defaultVal: 15 }
      ],
      solve: ({ price, discount, vat }) => {
        const discAmt = price * (discount / 100);
        const afterDisc = price - discAmt;
        const vatAmt = afterDisc * (vat / 100);
        const net = afterDisc + vatAmt;
        return {
          'Net Payable': formatBdt(net),
          'Discount Saved': formatBdt(discAmt),
          'VAT Amount': formatBdt(vatAmt),
          'Subtotal': formatBdt(afterDisc)
        };
      }
    },
    {
      id: 'profit',
      name: 'Profit & Margin',
      inputs: [
        { id: 'cost', label: 'Cost Price (৳)', defaultVal: 1200 },
        { id: 'sell', label: 'Selling Price (৳)', defaultVal: 1500 }
      ],
      solve: ({ cost, sell }) => {
        const diff = sell - cost;
        const markup = cost !== 0 ? (diff / cost) * 100 : 0;
        const margin = sell !== 0 ? (diff / sell) * 100 : 0;
        return {
          [diff >= 0 ? 'Net Profit' : 'Net Loss']: formatBdt(Math.abs(diff)),
          'Profit / Markup %': `${formatNumber(markup)}%`,
          'Gross Margin %': `${formatNumber(margin)}%`,
          'Revenue Ratio': `${formatNumber(cost !== 0 ? sell / cost : 0)}x`
        };
      }
    },
    {
      id: 'interest',
      name: 'Interest (SI & CI)',
      inputs: [
        { id: 'p', label: 'Principal (৳)', defaultVal: 50000 },
        { id: 'r', label: 'Annual Rate (%)', defaultVal: 9 },
        { id: 't', label: 'Time (Years)', defaultVal: 3 },
        { id: 'n', label: 'Compounds / Year', defaultVal: 1 }
      ],
      solve: ({ p, r, t, n }) => {
        const si = (p * r * t) / 100;
        const compN = Math.max(1, n || 1);
        const ciTotal = p * Math.pow(1 + r / (100 * compN), compN * t);
        const ci = ciTotal - p;
        return {
          'Simple Interest': formatBdt(si),
          'SI Total Amount': formatBdt(p + si),
          'Compound Interest': formatBdt(ci),
          'CI Total Amount': formatBdt(ciTotal)
        };
      }
    },
    {
      id: 'emi',
      name: 'Loan EMI (৳)',
      inputs: [
        { id: 'p', label: 'Loan Principal (৳)', defaultVal: 500000 },
        { id: 'r', label: 'Interest Rate (%/yr)', defaultVal: 10.5 },
        { id: 'm', label: 'Tenure (Months)', defaultVal: 36 }
      ],
      solve: ({ p, r, m }) => {
        const months = Math.max(1, Math.round(m || 1));
        const mr = r / 12 / 100;
        const emi = mr === 0
          ? p / months
          : (p * mr * Math.pow(1 + mr, months)) / (Math.pow(1 + mr, months) - 1);
        const total = emi * months;
        return {
          'Monthly EMI': formatBdt(emi),
          'Total Interest': formatBdt(total - p),
          'Total Payment': formatBdt(total),
          'Installments': `${months} months`
        };
      }
    }
  ];

  // =========================================================================
  // INTERACTIVE FORMULAS CATALOG (40 BANGLADESHI ACCOUNTING + NCTB + VARSITY)
  // =========================================================================
  const INTERACTIVE_FORMULAS = [
    // ---------- BANGLADESHI ACCOUNTING (SSC / HSC / BBA — 16 FORMULAS) ----------
    {
      id: 'acc_equation',
      title: 'Accounting Equation (হিসাব সমীকরণ: A = L + OE)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'accounting equation হিসাব সমীকরণ সম্পদ দায় মালিকানা স্বত্ব assets liabilities equity capital',
      latex: '\\text{Assets } (A) = \\text{Liabilities } (L) + \\text{Owner\'s Equity } (OE)',
      inputs: [
        { id: 'l', label: 'Liabilities L (৳)', defaultVal: 180000 },
        { id: 'c', label: 'Capital C (৳)', defaultVal: 300000 },
        { id: 'r', label: 'Revenue R (৳)', defaultVal: 150000 },
        { id: 'e', label: 'Expenses + Drawings (৳)', defaultVal: 90000 }
      ],
      solve: ({ l, c, r, e }) => {
        const oe = c + r - e;
        const a = l + oe;
        return `Owner's Equity (OE) = ${formatBdt(oe)} | Total Assets (A) = ${formatBdt(a)}`;
      }
    },
    {
      id: 'acc_cogs',
      title: 'Cost of Goods Sold — COGS (বিক্রীত পণ্যের ব্যয়)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'cogs cost of goods sold বিক্রীত পণ্যের ব্যয় প্রারম্ভিক মজুদ ক্রয় সমাপনী মজুদ opening inventory purchase',
      latex: '\\text{COGS} = \\text{Opening Stock} + \\text{Net Purchases} + \\text{Direct Exp} - \\text{Closing Stock}',
      inputs: [
        { id: 'open', label: 'Opening Stock (৳)', defaultVal: 45000 },
        { id: 'purch', label: 'Net Purchases (৳)', defaultVal: 210000 },
        { id: 'direct', label: 'Direct Expenses (৳)', defaultVal: 15000 },
        { id: 'close', label: 'Closing Stock (৳)', defaultVal: 38000 }
      ],
      solve: ({ open, purch, direct, close }) => {
        const avail = open + purch + direct;
        const cogs = avail - close;
        return `Goods Available = ${formatBdt(avail)} | COGS = ${formatBdt(cogs)}`;
      }
    },
    {
      id: 'acc_gross_profit',
      title: 'Gross Profit & Gross Margin (মোট মুনাফা ও হার)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'gross profit margin মোট মুনাফা মোট লাভ বিক্রয় net sales cogs আয় বিবরণী income statement',
      latex: '\\text{Gross Profit} = \\text{Net Sales} - \\text{COGS}, \\; \\text{GP Margin} = \\frac{\\text{GP}}{\\text{Net Sales}} \\times 100',
      inputs: [
        { id: 'sales', label: 'Net Sales (৳)', defaultVal: 350000 },
        { id: 'cogs', label: 'COGS (৳)', defaultVal: 232000 }
      ],
      solve: ({ sales, cogs }) => {
        const gp = sales - cogs;
        const margin = sales !== 0 ? (gp / sales) * 100 : 0;
        return `Gross Profit = ${formatBdt(gp)} | GP Margin = ${formatNumber(margin)}%`;
      }
    },
    {
      id: 'acc_net_profit',
      title: 'Net Profit & Net Margin (নিট মুনাফা ও হার)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'net profit margin নিট মুনাফা নিট লাভ পরিচালন ব্যয় operating expense income statement',
      latex: '\\text{Net Profit} = \\text{Gross Profit} - \\text{Operating Exp} + \\text{Other Income}',
      inputs: [
        { id: 'gp', label: 'Gross Profit (৳)', defaultVal: 118000 },
        { id: 'opex', label: 'Operating Expenses (৳)', defaultVal: 62000 },
        { id: 'other', label: 'Other Income (৳)', defaultVal: 8000 },
        { id: 'sales', label: 'Net Sales (৳)', defaultVal: 350000 }
      ],
      solve: ({ gp, opex, other, sales }) => {
        const np = gp - opex + other;
        const margin = sales !== 0 ? (np / sales) * 100 : 0;
        return `Net Profit = ${formatBdt(np)} | Net Margin = ${formatNumber(margin)}%`;
      }
    },
    {
      id: 'acc_dep_slm',
      title: 'Straight-Line Depreciation (সরলরৈখিক অবচয়)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'depreciation straight line slm অবচয় সরলরৈখিক স্থায়ী সম্পদ ভগ্নাবশেষ salvage useful life',
      latex: '\\text{Annual Dep.} = \\frac{\\text{Cost} - \\text{Salvage Value}}{\\text{Useful Life (Years)}}',
      inputs: [
        { id: 'cost', label: 'Asset Cost (৳)', defaultVal: 500000 },
        { id: 'salvage', label: 'Salvage Value (৳)', defaultVal: 50000 },
        { id: 'life', label: 'Useful Life (Yrs)', defaultVal: 5 }
      ],
      solve: ({ cost, salvage, life }) => {
        if (life <= 0) return 'Useful Life must be > 0';
        const dep = (cost - salvage) / life;
        const rate = cost > 0 ? (dep / cost) * 100 : 0;
        return `Annual Dep = ${formatBdt(dep)}/yr | Monthly = ${formatBdt(dep / 12)} | Rate = ${formatNumber(rate)}%`;
      }
    },
    {
      id: 'acc_dep_rbm',
      title: 'Reducing Balance Depreciation (ক্রমহ্রাসমান জের অবচয়)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'reducing balance declining wdv depreciation ক্রমহ্রাসমান জের অবচয় বহিমূল্য book value',
      latex: '\\text{Dep}_n = \\text{Book Value} \\times r, \\; \\text{WDV}_n = C(1 - r)^n',
      inputs: [
        { id: 'cost', label: 'Initial Cost (৳)', defaultVal: 200000 },
        { id: 'rate', label: 'Dep. Rate (%)', defaultVal: 20 },
        { id: 'yr', label: 'After Years (n)', defaultVal: 3 }
      ],
      solve: ({ cost, rate, yr }) => {
        const r = rate / 100;
        const prevWdv = cost * Math.pow(1 - r, Math.max(0, yr - 1));
        const yrDep = prevWdv * r;
        const endWdv = cost * Math.pow(1 - r, yr);
        return `Year ${yr} Dep = ${formatBdt(yrDep)} | Closing Book Value = ${formatBdt(endWdv)}`;
      }
    },
    {
      id: 'acc_current_ratio',
      title: 'Current Ratio & Working Capital (চলতি অনুপাত)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'current ratio working capital চলতি অনুপাত কার্যকরী মূলধন চলতি সম্পদ চলতি দায় অনুপাত বিশ্লেষণ',
      latex: '\\text{Current Ratio} = \\frac{\\text{Current Assets}}{\\text{Current Liabilities}}, \\; \\text{WC} = CA - CL',
      inputs: [
        { id: 'ca', label: 'Current Assets (৳)', defaultVal: 240000 },
        { id: 'cl', label: 'Current Liabilities (৳)', defaultVal: 120000 }
      ],
      solve: ({ ca, cl }) => {
        if (cl === 0) return 'Current Liabilities cannot be 0';
        const ratio = ca / cl;
        const wc = ca - cl;
        return `Current Ratio = ${formatNumber(ratio)} : 1 (Std 2:1) | Working Capital = ${formatBdt(wc)}`;
      }
    },
    {
      id: 'acc_quick_ratio',
      title: 'Quick / Acid-Test Ratio (তারল্য / অ্যাসিড টেস্ট অনুপাত)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'quick ratio acid test liquid তারল্য অনুপাত ত্বরিৎ অনুপাত মজুদ অগ্রিম ব্যয় inventory prepaid',
      latex: '\\text{Quick Ratio} = \\frac{\\text{Current Assets} - \\text{Inventory} - \\text{Prepaid}}{\\text{Current Liabilities}}',
      inputs: [
        { id: 'ca', label: 'Current Assets (৳)', defaultVal: 240000 },
        { id: 'inv', label: 'Inventory (৳)', defaultVal: 70000 },
        { id: 'pre', label: 'Prepaid Exp (৳)', defaultVal: 10000 },
        { id: 'cl', label: 'Current Liabilities (৳)', defaultVal: 120000 }
      ],
      solve: ({ ca, inv, pre, cl }) => {
        if (cl === 0) return 'Current Liabilities cannot be 0';
        const qa = ca - inv - pre;
        return `Quick Assets = ${formatBdt(qa)} | Quick Ratio = ${formatNumber(qa / cl)} : 1 (Std 1:1)`;
      }
    },
    {
      id: 'acc_bep',
      title: 'Break-Even Point — BEP (সমচ্ছেদ বিন্দু)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'break even point bep সমচ্ছেদ বিন্দু স্থায়ী ব্যয় পরিবর্তনশীল ব্যয় contribution margin management accounting',
      latex: '\\text{BEP (Units)} = \\frac{\\text{Fixed Cost}}{\\text{Price} - \\text{Variable Cost}}',
      inputs: [
        { id: 'fc', label: 'Fixed Cost (৳)', defaultVal: 120000 },
        { id: 'sp', label: 'Selling Price / Unit (৳)', defaultVal: 500 },
        { id: 'vc', label: 'Variable Cost / Unit (৳)', defaultVal: 300 }
      ],
      solve: ({ fc, sp, vc }) => {
        const cm = sp - vc;
        if (cm <= 0) return 'Selling Price must be greater than Variable Cost';
        const units = fc / cm;
        const bepSales = units * sp;
        return `BEP = ${formatNumber(units)} Units | BEP Sales = ${formatBdt(bepSales)} | CM/Unit = ${formatBdt(cm)}`;
      }
    },
    {
      id: 'acc_debt_equity',
      title: 'Debt-to-Equity Ratio (দায়-মালিকানা অনুপাত)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'debt to equity ratio দায় মালিকানা অনুপাত বহির্দায় মোট দায় solvency',
      latex: '\\text{Debt-to-Equity} = \\frac{\\text{Total Liabilities}}{\\text{Shareholders\' Equity}}',
      inputs: [
        { id: 'debt', label: 'Total Liabilities (৳)', defaultVal: 250000 },
        { id: 'eq', label: "Owner's Equity (৳)", defaultVal: 500000 }
      ],
      solve: ({ debt, eq }) => {
        if (eq === 0) return 'Equity cannot be 0';
        return `Debt-to-Equity = ${formatNumber(debt / eq)} : 1 (${formatNumber((debt / eq) * 100)}%)`;
      }
    },
    {
      id: 'acc_inv_turnover',
      title: 'Inventory Turnover Ratio (মজুদ আবর্তন অনুপাত)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'inventory turnover stock মজুদ আবর্তন অনুপাত গড় মজুদ average inventory cogs days',
      latex: '\\text{Inventory Turnover} = \\frac{\\text{COGS}}{\\text{Average Inventory}}',
      inputs: [
        { id: 'cogs', label: 'COGS (৳)', defaultVal: 240000 },
        { id: 'open', label: 'Opening Inventory (৳)', defaultVal: 35000 },
        { id: 'close', label: 'Closing Inventory (৳)', defaultVal: 45000 }
      ],
      solve: ({ cogs, open, close }) => {
        const avg = (open + close) / 2;
        if (avg === 0) return 'Average Inventory cannot be 0';
        const turn = cogs / avg;
        return `Turnover = ${formatNumber(turn)} times/yr | Holding Period ≈ ${formatNumber(365 / turn)} days`;
      }
    },
    {
      id: 'acc_roe_roi',
      title: 'ROE & ROI (বিনিয়োজিত মূলধনের ওপর আয়)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'roe roi return on equity investment বিনিয়োজিত মূলধন আয় মুনাফার হার profitability',
      latex: '\\text{ROE \\%} = \\frac{\\text{Net Profit}}{\\text{Equity / Investment}} \\times 100',
      inputs: [
        { id: 'np', label: 'Net Profit (৳)', defaultVal: 85000 },
        { id: 'inv', label: 'Equity / Investment (৳)', defaultVal: 500000 }
      ],
      solve: ({ np, inv }) => {
        if (inv === 0) return 'Investment cannot be 0';
        return `ROE / ROI = ${formatNumber((np / inv) * 100)}%`;
      }
    },
    {
      id: 'acc_vat_discount',
      title: 'VAT & Trade Discount (ভ্যাট ও কারবারি বাট্টা ৳)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'vat tax discount trade বাট্টা ভ্যাট চালান invoice bill bdt ৳',
      latex: '\\text{Net Payable} = P(1 - d)(1 + v)',
      inputs: [
        { id: 'price', label: 'Base Price (৳)', defaultVal: 2500 },
        { id: 'disc', label: 'Trade Discount (%)', defaultVal: 10 },
        { id: 'vat', label: 'VAT / Tax (%)', defaultVal: 15 }
      ],
      solve: ({ price, disc, vat }) => {
        const sub = price * (1 - disc / 100);
        const vatAmt = sub * (vat / 100);
        return `After Disc = ${formatBdt(sub)} | VAT = ${formatBdt(vatAmt)} | Net = ${formatBdt(sub + vatAmt)}`;
      }
    },
    {
      id: 'acc_profit_margin',
      title: 'Profit, Loss & Markup % (লাভ-ক্ষতি ও মার্কআপ %)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'profit loss markup margin লাভ ক্ষতি ক্রয়মূল্য বিক্রয়মূল্য cost selling price',
      latex: '\\text{Markup \\%} = \\frac{S - C}{C} \\times 100, \\; \\text{Margin \\%} = \\frac{S - C}{S} \\times 100',
      inputs: [
        { id: 'cost', label: 'Cost Price C (৳)', defaultVal: 1200 },
        { id: 'sell', label: 'Selling Price S (৳)', defaultVal: 1500 }
      ],
      solve: ({ cost, sell }) => {
        const diff = sell - cost;
        const markup = cost !== 0 ? (diff / cost) * 100 : 0;
        const margin = sell !== 0 ? (diff / sell) * 100 : 0;
        return `${diff >= 0 ? 'Profit' : 'Loss'} = ${formatBdt(Math.abs(diff))} | Markup = ${formatNumber(markup)}% | Margin = ${formatNumber(margin)}%`;
      }
    },
    {
      id: 'acc_compound_bdt',
      title: 'Simple & Compound Interest (সরল ও চক্রবৃদ্ধি মুনাফা)',
      category: 'Accounting',
      levels: ['general', 'school', 'university'],
      keywords: 'simple compound interest সরল মুনাফা চক্রবৃদ্ধি সুদ আসল principal rate bank fdr dps',
      latex: 'I = \\frac{Pnr}{100}, \\quad C = P\\left(1 + \\frac{r}{100}\\right)^n',
      inputs: [
        { id: 'p', label: 'Principal P (৳)', defaultVal: 50000 },
        { id: 'r', label: 'Annual Rate r (%)', defaultVal: 9 },
        { id: 'n', label: 'Years n', defaultVal: 3 }
      ],
      solve: ({ p, r, n }) => {
        const si = (p * r * n) / 100;
        const ciTotal = p * Math.pow(1 + r / 100, n);
        return `SI = ${formatBdt(si)} | CI Profit = ${formatBdt(ciTotal - p)} | CI Total = ${formatBdt(ciTotal)}`;
      }
    },
    {
      id: 'acc_loan_emi',
      title: 'Bank Loan Monthly EMI (মাসিক ঋণের কিস্তি ৳)',
      category: 'Accounting',
      levels: ['general', 'university'],
      keywords: 'loan emi installment bank কিস্তি ঋণ সুদ finance',
      latex: '\\text{EMI} = \\frac{P \\cdot i (1+i)^n}{(1+i)^n - 1}',
      inputs: [
        { id: 'p', label: 'Loan Amount (৳)', defaultVal: 500000 },
        { id: 'r', label: 'Annual Rate (%)', defaultVal: 10.5 },
        { id: 'm', label: 'Months (n)', defaultVal: 36 }
      ],
      solve: ({ p, r, m }) => {
        const months = Math.max(1, Math.round(m || 1));
        const i = r / 12 / 100;
        const emi = i === 0 ? p / months : (p * i * Math.pow(1 + i, months)) / (Math.pow(1 + i, months) - 1);
        return `Monthly EMI = ${formatBdt(emi)} | Total Interest = ${formatBdt(emi * months - p)}`;
      }
    },

    // ---------- NCTB ALGEBRA ----------
    {
      id: 'quad',
      title: 'Quadratic Formula (দ্বিঘাত সমীকরণ)',
      category: 'Algebra',
      levels: ['school', 'university'],
      keywords: 'quadratic equation দ্বিঘাত সমীকরণ মূল discriminant algebra বীজগণিত nctb',
      latex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
      inputs: [
        { id: 'a', label: 'a', defaultVal: 1 },
        { id: 'b', label: 'b', defaultVal: -5 },
        { id: 'c', label: 'c', defaultVal: 6 }
      ],
      solve: ({ a, b, c }) => {
        if (a === 0) return 'a cannot be 0';
        const d = b * b - 4 * a * c;
        if (d > 0) {
          const x1 = (-b + Math.sqrt(d)) / (2 * a);
          const x2 = (-b - Math.sqrt(d)) / (2 * a);
          return `D = ${formatNumber(d)} → x₁ = ${formatNumber(x1)}, x₂ = ${formatNumber(x2)}`;
        }
        if (d === 0) return `D = 0 → Repeated root x = ${formatNumber(-b / (2 * a))}`;
        return `D = ${formatNumber(d)} → x = ${formatNumber(-b / (2 * a))} ± ${formatNumber(Math.sqrt(-d) / (2 * a))}i`;
      }
    },
    {
      id: 'alg_square',
      title: 'Algebraic Square Identities (বর্গের সূত্র)',
      category: 'Algebra',
      levels: ['school', 'university'],
      keywords: 'square identity বর্গ সূত্র (a+b)^2 (a-b)^2 a^2-b^2 মান নির্ণয় বীজগণিত nctb',
      latex: '(a \\pm b)^2 = a^2 \\pm 2ab + b^2, \\quad a^2 - b^2 = (a+b)(a-b)',
      inputs: [
        { id: 'a', label: 'a', defaultVal: 7 },
        { id: 'b', label: 'b', defaultVal: 3 }
      ],
      solve: ({ a, b }) => `(a+b)² = ${formatNumber((a + b) ** 2)} | (a−b)² = ${formatNumber((a - b) ** 2)} | a²−b² = ${formatNumber(a * a - b * b)}`
    },
    {
      id: 'alg_cube',
      title: 'Algebraic Cube Identities (ঘনের সূত্র)',
      category: 'Algebra',
      levels: ['school', 'university'],
      keywords: 'cube identity ঘন সূত্র (a+b)^3 a^3+b^3 a^3-b^3 বীজগণিত nctb',
      latex: '(a+b)^3 = a^3 + 3a^2b + 3ab^2 + b^3, \\quad a^3 + b^3 = (a+b)^3 - 3ab(a+b)',
      inputs: [
        { id: 'a', label: 'a', defaultVal: 5 },
        { id: 'b', label: 'b', defaultVal: 2 }
      ],
      solve: ({ a, b }) => `(a+b)³ = ${formatNumber((a + b) ** 3)} | a³+b³ = ${formatNumber(a ** 3 + b ** 3)} | a³−b³ = ${formatNumber(a ** 3 - b ** 3)}`
    },
    {
      id: 'ap_sum',
      title: 'Arithmetic Series Sum (সমান্তর ধারা)',
      category: 'Algebra',
      levels: ['school', 'university'],
      keywords: 'arithmetic progression series সমান্তর ধারা সমষ্টি n-th term nctb',
      latex: 'S_n = \\frac{n}{2}\\bigl(2a + (n-1)d\\bigr)',
      inputs: [
        { id: 'a', label: 'First term (a)', defaultVal: 2 },
        { id: 'd', label: 'Diff (d)', defaultVal: 3 },
        { id: 'n', label: 'Terms (n)', defaultVal: 10 }
      ],
      solve: ({ a, d, n }) => `n-th Term = ${formatNumber(a + (n - 1) * d)} | Sum Sₙ = ${formatNumber((n / 2) * (2 * a + (n - 1) * d))}`
    },
    {
      id: 'gp_sum',
      title: 'Geometric Series Sum (গুণোত্তর ধারা)',
      category: 'Algebra',
      levels: ['school', 'university'],
      keywords: 'geometric progression series গুণোত্তর ধারা অনুপাত সমষ্টি nctb',
      latex: 'S_n = a\\frac{r^n - 1}{r - 1}',
      inputs: [
        { id: 'a', label: 'First term (a)', defaultVal: 3 },
        { id: 'r', label: 'Ratio (r)', defaultVal: 2 },
        { id: 'n', label: 'Terms (n)', defaultVal: 6 }
      ],
      solve: ({ a, r, n }) => {
        const sn = r === 1 ? a * n : (a * (Math.pow(r, n) - 1)) / (r - 1);
        return `Sum Sₙ = ${formatNumber(sn)} | n-th Term = ${formatNumber(a * Math.pow(r, n - 1))}`;
      }
    },
    {
      id: 'alg_log',
      title: 'Logarithm Base Change (লগারিদম)',
      category: 'Algebra',
      levels: ['school', 'university'],
      keywords: 'logarithm log সূচক ও লগারিদম base change nctb',
      latex: '\\log_b(x) = \\frac{\\ln(x)}{\\ln(b)}',
      inputs: [
        { id: 'b', label: 'Base b', defaultVal: 2 },
        { id: 'x', label: 'Number x', defaultVal: 64 }
      ],
      solve: ({ b, x }) => {
        if (b <= 0 || b === 1 || x <= 0) return 'Requires b > 0, b ≠ 1, x > 0';
        return `log_${b}(${x}) = ${formatNumber(Math.log(x) / Math.log(b))}`;
      }
    },
    {
      id: 'alg_ncr_npr',
      title: 'Permutation & Combination (বিন্যাস ও সমাবেশ)',
      category: 'Algebra',
      levels: ['school', 'university'],
      keywords: 'permutation combination ncr npr বিন্যাস সমাবেশ hsc higher math',
      latex: '^nP_r = \\frac{n!}{(n-r)!}, \\quad ^nC_r = \\frac{n!}{r!(n-r)!}',
      inputs: [
        { id: 'n', label: 'Total n', defaultVal: 10 },
        { id: 'r', label: 'Choose r', defaultVal: 3 }
      ],
      solve: ({ n, r }) => {
        try {
          return `nCr = ${nCr(n, r)} | nPr = ${nPr(n, r)}`;
        } catch (_) {
          return 'Requires 0 ≤ r ≤ n';
        }
      }
    },

    // ---------- NCTB TRIGONOMETRY (sin θ, cos θ, tan θ & ALL 6 RATIOS) ----------
    {
      id: 'trig_all_six',
      title: 'All 6 Trig Ratios (sin θ, cos θ, tan θ, cosec, sec, cot)',
      category: 'Trigonometry',
      levels: ['school', 'university', 'general'],
      keywords: 'sin cos tan cosec sec cot theta ত্রিকোণমিতি কোণ সাইন কস ট্যান degree radian nctb',
      latex: '\\sin^2\\theta + \\cos^2\\theta = 1, \\; \\tan\\theta = \\frac{\\sin\\theta}{\\cos\\theta}',
      inputs: [
        { id: 'deg', label: 'Angle θ (Degree)', defaultVal: 30 }
      ],
      solve: ({ deg }) => {
        const rad = (deg * Math.PI) / 180;
        const s = Math.sin(rad), c = Math.cos(rad);
        const t = Math.abs(c) < 1e-10 ? '∞' : formatNumber(s / c);
        const csc = Math.abs(s) < 1e-10 ? '∞' : formatNumber(1 / s);
        const sec = Math.abs(c) < 1e-10 ? '∞' : formatNumber(1 / c);
        const cot = Math.abs(s) < 1e-10 ? '∞' : formatNumber(c / s);
        return `sin=${formatNumber(s)}, cos=${formatNumber(c)}, tan=${t} | cosec=${csc}, sec=${sec}, cot=${cot}`;
      }
    },
    {
      id: 'sine_rule',
      title: 'Height & Distance — Right Triangle (উচ্চতা ও দূরত্ব)',
      category: 'Trigonometry',
      levels: ['school', 'university'],
      keywords: 'height distance sin cos tan লম্ব ভূমি অতিভুজ উচ্চতা ও দূরত্ব ত্রিকোণমিতি nctb',
      latex: '\\sin\\theta = \\frac{\\text{লম্ব}}{\\text{অতিভুজ}}, \\; \\cos\\theta = \\frac{\\text{ভূমি}}{\\text{অতিভুজ}}',
      inputs: [
        { id: 'hyp', label: 'Hypotenuse (অতিভুজ)', defaultVal: 20 },
        { id: 'angle', label: 'Angle θ (deg)', defaultVal: 30 }
      ],
      solve: ({ hyp, angle }) => {
        const rad = (angle * Math.PI) / 180;
        return `Height (লম্ব) = ${formatNumber(hyp * Math.sin(rad))} | Base (ভূমি) = ${formatNumber(hyp * Math.cos(rad))}`;
      }
    },
    {
      id: 'law_of_sines',
      title: 'Law of Sines (ত্রিভুজের সাইন সূত্র)',
      category: 'Trigonometry',
      levels: ['school', 'university'],
      keywords: 'law of sines সাইন সূত্র ত্রিভুজ sin A sin B hsc trigonometry',
      latex: '\\frac{a}{\\sin A} = \\frac{b}{\\sin B} = \\frac{c}{\\sin C} = 2R',
      inputs: [
        { id: 'a', label: 'Side a', defaultVal: 12 },
        { id: 'A', label: 'Angle A (deg)', defaultVal: 30 },
        { id: 'B', label: 'Angle B (deg)', defaultVal: 45 }
      ],
      solve: ({ a, A, B }) => {
        const sinA = Math.sin((A * Math.PI) / 180);
        if (Math.abs(sinA) < 1e-10) return 'sin(A) cannot be 0';
        const b = (a * Math.sin((B * Math.PI) / 180)) / sinA;
        return `Side b = ${formatNumber(b)} | Circumradius R = ${formatNumber(a / (2 * sinA))}`;
      }
    },
    {
      id: 'law_of_cosines',
      title: 'Law of Cosines (কোসাইন সূত্র)',
      category: 'Trigonometry',
      levels: ['school', 'university'],
      keywords: 'law of cosines কোসাইন সূত্র cos C ত্রিভুজ বাহু trigonometry',
      latex: 'c = \\sqrt{a^2 + b^2 - 2ab\\cos C}',
      inputs: [
        { id: 'a', label: 'Side a', defaultVal: 8 },
        { id: 'b', label: 'Side b', defaultVal: 6 },
        { id: 'C', label: 'Angle C (deg)', defaultVal: 60 }
      ],
      solve: ({ a, b, C }) => {
        const c2 = a * a + b * b - 2 * a * b * Math.cos((C * Math.PI) / 180);
        return c2 < 0 ? 'Invalid inputs' : `Side c = ${formatNumber(Math.sqrt(c2))}`;
      }
    },
    {
      id: 'deg_rad_conv',
      title: 'Degree ↔ Radian Converter (ডিগ্রি ↔ রেডিয়ান)',
      category: 'Trigonometry',
      levels: ['school', 'university', 'general'],
      keywords: 'degree radian deg rad ডিগ্রি রেডিয়ান কোণ রূপান্তর pi',
      latex: '\\text{rad} = \\text{deg} \\times \\frac{\\pi}{180}, \\quad \\text{deg} = \\text{rad} \\times \\frac{180}{\\pi}',
      inputs: [
        { id: 'deg', label: 'Degrees (°)', defaultVal: 60 }
      ],
      solve: ({ deg }) => {
        const rad = (deg * Math.PI) / 180;
        return `${deg}° = ${formatNumber(rad)} rad (${formatNumber(deg / 180)} π rad)`;
      }
    },

    // ---------- NCTB GEOMETRY & MENSURATION ----------
    {
      id: 'pythagoras',
      title: 'Pythagorean Theorem (পিথাগোরাসের উপপাদ্য)',
      category: 'Geometry',
      levels: ['school', 'university', 'general'],
      keywords: 'pythagoras পিথাগোরাস সমকোণী ত্রিভুজ অতিভুজ জ্যামিতি geometry',
      latex: 'c = \\sqrt{a^2 + b^2}',
      inputs: [
        { id: 'a', label: 'Base a (ভূমি)', defaultVal: 3 },
        { id: 'b', label: 'Height b (লম্ব)', defaultVal: 4 }
      ],
      solve: ({ a, b }) => `Hypotenuse c = ${formatNumber(Math.hypot(a, b))} | Area = ${formatNumber(0.5 * a * b)}`
    },
    {
      id: 'heron',
      title: "Heron's Triangle Area (হেরনের সূত্র)",
      category: 'Geometry',
      levels: ['school', 'university'],
      keywords: 'heron triangle area হেরনের সূত্র ত্রিভুজের ক্ষেত্রফল পরিমিতি mensuration',
      latex: 'A = \\sqrt{s(s-a)(s-b)(s-c)}, \\; s = \\frac{a+b+c}{2}',
      inputs: [
        { id: 'a', label: 'Side a', defaultVal: 5 },
        { id: 'b', label: 'Side b', defaultVal: 6 },
        { id: 'c', label: 'Side c', defaultVal: 7 }
      ],
      solve: ({ a, b, c }) => {
        const s = (a + b + c) / 2;
        const val = s * (s - a) * (s - b) * (s - c);
        if (val < 0) return 'Invalid triangle sides';
        return `Semi-perimeter s = ${formatNumber(s)} | Area = ${formatNumber(Math.sqrt(val))}`;
      }
    },
    {
      id: 'trapezium',
      title: 'Trapezium Area (ট্রাপিজিয়ামের ক্ষেত্রফল)',
      category: 'Geometry',
      levels: ['school', 'university'],
      keywords: 'trapezium area ট্রাপিজিয়াম ক্ষেত্রফল পরিমিতি জ্যামিতি nctb',
      latex: 'A = \\frac{1}{2}(a + b) \\times h',
      inputs: [
        { id: 'a', label: 'Parallel Side a', defaultVal: 10 },
        { id: 'b', label: 'Parallel Side b', defaultVal: 14 },
        { id: 'h', label: 'Height h', defaultVal: 6 }
      ],
      solve: ({ a, b, h }) => `Trapezium Area = ${formatNumber(0.5 * (a + b) * h)}`
    },
    {
      id: 'cylinder_vol',
      title: 'Cylinder Volume & Surface Area (বেলন / সিলিন্ডার)',
      category: 'Geometry',
      levels: ['school', 'university'],
      keywords: 'cylinder বেলন সিলিন্ডার আয়তন ক্ষেত্রফল পরিমিতি volume surface area',
      latex: 'V = \\pi r^2 h, \\quad \\text{TSA} = 2\\pi r(r + h)',
      inputs: [
        { id: 'r', label: 'Radius r', defaultVal: 5 },
        { id: 'h', label: 'Height h', defaultVal: 10 }
      ],
      solve: ({ r, h }) => `Volume = ${formatNumber(Math.PI * r * r * h)} | TSA = ${formatNumber(2 * Math.PI * r * (r + h))}`
    },
    {
      id: 'cone_vol',
      title: 'Cone Volume & Slant Height (কোণক)',
      category: 'Geometry',
      levels: ['school', 'university'],
      keywords: 'cone কোণক হেলানো উচ্চতা আয়তন পরিমিতি volume slant height',
      latex: 'V = \\frac{1}{3}\\pi r^2 h, \\quad l = \\sqrt{r^2 + h^2}',
      inputs: [
        { id: 'r', label: 'Radius r', defaultVal: 4 },
        { id: 'h', label: 'Height h', defaultVal: 9 }
      ],
      solve: ({ r, h }) => {
        const l = Math.hypot(r, h);
        return `Volume = ${formatNumber((Math.PI * r * r * h) / 3)} | Slant l = ${formatNumber(l)} | TSA = ${formatNumber(Math.PI * r * (r + l))}`;
      }
    },
    {
      id: 'coord_dist',
      title: 'Coordinate Distance, Midpoint & Slope (স্থানাঙ্ক জ্যামিতি)',
      category: 'Geometry',
      levels: ['school', 'university'],
      keywords: 'coordinate geometry distance midpoint slope স্থানাঙ্ক জ্যামিতি দূরত্ব মধ্যবিন্দু ঢাল hsc',
      latex: 'd = \\sqrt{(x_2-x_1)^2 + (y_2-y_1)^2}, \\quad m = \\frac{y_2-y_1}{x_2-x_1}',
      inputs: [
        { id: 'x1', label: 'x₁', defaultVal: 1 },
        { id: 'y1', label: 'y₁', defaultVal: 2 },
        { id: 'x2', label: 'x₂', defaultVal: 5 },
        { id: 'y2', label: 'y₂', defaultVal: 6 }
      ],
      solve: ({ x1, y1, x2, y2 }) => {
        const d = Math.hypot(x2 - x1, y2 - y1);
        const slope = x2 === x1 ? '∞' : formatNumber((y2 - y1) / (x2 - x1));
        return `d = ${formatNumber(d)} | Mid = (${formatNumber((x1 + x2) / 2)}, ${formatNumber((y1 + y2) / 2)}) | Slope m = ${slope}`;
      }
    },

    // ---------- STATISTICS & PROBABILITY ----------
    {
      id: 'probability_basic',
      title: 'Probability & Complement (সম্ভাবনা)',
      category: 'Statistics',
      levels: ['school', 'university', 'general'],
      keywords: 'probability সম্ভাবনা পরিসংখ্যান statistics favorable total',
      latex: 'P(E) = \\frac{n(E)}{n(S)}, \\quad P(E\') = 1 - P(E)',
      inputs: [
        { id: 'fav', label: 'Favorable n(E)', defaultVal: 3 },
        { id: 'tot', label: 'Total Sample n(S)', defaultVal: 10 }
      ],
      solve: ({ fav, tot }) => {
        if (tot <= 0) return 'Total sample must be > 0';
        const p = fav / tot;
        return `P(E) = ${formatNumber(p)} (${formatNumber(p * 100)}%) | P(not E) = ${formatNumber(1 - p)}`;
      }
    },
    {
      id: 'z_score',
      title: 'Standard Normal Z-Score (পরিসংখ্যান Z-Score)',
      category: 'Statistics',
      levels: ['school', 'university', 'general'],
      keywords: 'z score statistics mean standard deviation গড় পরিমিত ব্যবধান পরিসংখ্যান',
      latex: 'z = \\frac{x - \\mu}{\\sigma}',
      inputs: [
        { id: 'x', label: 'Value x', defaultVal: 82 },
        { id: 'mu', label: 'Mean μ', defaultVal: 70 },
        { id: 'sd', label: 'Std Dev σ', defaultVal: 6 }
      ],
      solve: ({ x, mu, sd }) => (sd === 0 ? 'σ cannot be 0' : `Z-Score = ${formatNumber((x - mu) / sd)}`)
    },

    // ---------- UNIVERSITY CALCULUS, MATRIX & VECTOR ----------
    {
      id: 'derivative_calc',
      title: 'Numerical Derivative f′(x₀) (অন্তরীকরণ)',
      category: 'Calculus',
      levels: ['university'],
      keywords: 'derivative অন্তরীকরণ calculus d/dx ক্যালকুলাস varsity',
      latex: "f'(x_0) = \\lim_{h\\to 0}\\frac{f(x_0+h)-f(x_0-h)}{2h}",
      inputs: [
        { id: 'expr', label: 'f(x)', type: 'text', defaultVal: 'x^3 + 2*x' },
        { id: 'x0', label: 'At x₀', defaultVal: 2 }
      ],
      solve: ({ expr, x0 }, isDegreeMode) => {
        const d = numericalDerivative(expr, x0, isDegreeMode);
        return d === null ? 'Check f(x)' : `f′(${formatNumber(x0)}) ≈ ${formatNumber(d)}`;
      }
    },
    {
      id: 'integral_calc',
      title: 'Definite Integral ∫ f(x) dx (যোগজীকরণ)',
      category: 'Calculus',
      levels: ['university'],
      keywords: 'integral যোগজীকরণ calculus integration ক্যালকুলাস varsity',
      latex: '\\int_{a}^{b} f(x)\\,dx',
      inputs: [
        { id: 'expr', label: 'f(x)', type: 'text', defaultVal: 'x^2' },
        { id: 'a', label: 'Lower a', defaultVal: 0 },
        { id: 'b', label: 'Upper b', defaultVal: 3 }
      ],
      solve: ({ expr, a, b }, isDegreeMode) => {
        const res = numericalIntegral(expr, a, b, isDegreeMode);
        return res === null ? 'Check f(x)' : `∫[${a}, ${b}] = ${formatNumber(res)}`;
      }
    },
    {
      id: 'matrix_det',
      title: '2×2 Matrix Determinant (নির্ণায়ক)',
      category: 'Matrix & Vector',
      levels: ['university'],
      keywords: 'matrix determinant নির্ণায়ক ম্যাট্রিক্স hsc varsity linear algebra',
      latex: '\\det\\begin{pmatrix}a & b \\\\ c & d\\end{pmatrix} = ad - bc',
      inputs: [
        { id: 'a', label: 'a (1,1)', defaultVal: 4 },
        { id: 'b', label: 'b (1,2)', defaultVal: 2 },
        { id: 'c', label: 'c (2,1)', defaultVal: 1 },
        { id: 'd', label: 'd (2,2)', defaultVal: 3 }
      ],
      solve: ({ a, b, c, d }) => {
        const det = a * d - b * c;
        return `det(A) = ${formatNumber(det)} (${det === 0 ? 'Singular' : 'Invertible'})`;
      }
    },
    {
      id: 'vector_dot',
      title: 'Vector Dot Product & Angle (ভেক্টর ডট গুণন)',
      category: 'Matrix & Vector',
      levels: ['university'],
      keywords: 'vector dot product angle ভেক্টর ডট গুণন কোণ physics varsity',
      latex: '\\vec{A}\\cdot\\vec{B} = A_xB_x + A_yB_y',
      inputs: [
        { id: 'ax', label: 'Ax', defaultVal: 3 },
        { id: 'ay', label: 'Ay', defaultVal: 4 },
        { id: 'bx', label: 'Bx', defaultVal: 1 },
        { id: 'by', label: 'By', defaultVal: 2 }
      ],
      solve: ({ ax, ay, bx, by }) => {
        const dot = ax * bx + ay * by;
        const mag = Math.hypot(ax, ay) * Math.hypot(bx, by);
        const angle = mag > 0 ? (Math.acos(Math.max(-1, Math.min(1, dot / mag))) * 180) / Math.PI : 0;
        return `A·B = ${formatNumber(dot)} | Angle θ = ${formatNumber(angle)}°`;
      }
    }
  ];

  // =========================================================================
  // OFFLINE SYMBOLIC & STEP-BY-STEP SOLVER (BN + EN WITH ENGLISH MATH TERMS)
  // =========================================================================
  function solveMathOffline(problemText, lang = 'bn', isDegreeMode = true) {
    const raw = normalizeEnglishDigits(problemText).trim();
    const isBn = lang === 'bn';

    // 1. Quadratic equation detector: e.g. x^2 - 5x + 6 = 0 or 2x^2 + 3x - 2 = 0
    const quadMatch = raw.replace(/\s+/g, '').match(/^([+-]?\d*\.?\d*)x\^2([+-]\d*\.?\d*x)?([+-]\d+\.?\d*)?=0$/i);
    if (quadMatch) {
      const parseCoeff = (s, isVar = false) => {
        if (!s) return 0;
        const cleaned = isVar ? s.replace(/x$/i, '') : s;
        if (cleaned === '' || cleaned === '+') return 1;
        if (cleaned === '-') return -1;
        return parseFloat(cleaned);
      };
      const a = parseCoeff(quadMatch[1] || '1');
      const b = quadMatch[2] ? parseCoeff(quadMatch[2], true) : 0;
      const c = quadMatch[3] ? parseFloat(quadMatch[3]) : 0;
      const d = b * b - 4 * a * c;

      let answer;
      if (d >= 0) {
        const x1 = formatNumber((-b + Math.sqrt(d)) / (2 * a));
        const x2 = formatNumber((-b - Math.sqrt(d)) / (2 * a));
        answer = d === 0 ? `x = ${x1}` : `x = ${x1}, ${x2}`;
      } else {
        const re = formatNumber(-b / (2 * a));
        const im = formatNumber(Math.sqrt(-d) / (2 * a));
        answer = `x = ${re} ± ${im}i`;
      }

      return {
        source: 'Offline Symbolic Engine',
        branch: 'Quadratic Equation',
        oneSentenceSolution: isBn
          ? `Quadratic Formula ব্যবহার করে a = ${a}, b = ${b}, c = ${c} বসালে সমীকরণটির সমাধান পাওয়া যায় ${answer}।`
          : `Applying the Quadratic Formula with a = ${a}, b = ${b}, c = ${c} gives ${answer}.`,
        givenInfo: isBn
          ? `সমীকরণ: ${raw} | সহগসমূহ: a = ${a}, b = ${b}, c = ${c}`
          : `Equation: ${raw} | Coefficients: a = ${a}, b = ${b}, c = ${c}`,
        keyFormulaLatex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
        steps: isBn ? [
          `প্রদত্ত Quadratic Equation-কে আদর্শ রূপ ax² + bx + c = 0-এর সাথে তুলনা করে পাই: a = ${a}, b = ${b}, c = ${c}।`,
          `Discriminant নির্ণয় করি: D = b² - 4ac = (${b})² - 4(${a})(${c}) = ${formatNumber(d)}।`,
          `Quadratic Formula-তে মান বসিয়ে সরলীকরণ করলে চূড়ান্ত মূল পাওয়া যায়: ${answer}।`
        ] : [
          `Compare with ax² + bx + c = 0 to identify a = ${a}, b = ${b}, c = ${c}.`,
          `Compute the Discriminant: D = b² - 4ac = (${b})² - 4(${a})(${c}) = ${formatNumber(d)}.`,
          `Substitute into the Quadratic Formula and simplify to obtain ${answer}.`
        ],
        examTip: isBn
          ? 'D > 0 হলে দুটি বাস্তব মূল, D = 0 হলে একটি সমান মূল, আর D < 0 হলে কাল্পনিক (Complex) মূল হয়।'
          : 'Check D = b² - 4ac first: D > 0 gives two real roots, D = 0 gives one repeated root, D < 0 gives complex roots.',
        finalAnswer: answer
      };
    }

    // 2. Linear equation detector: ax + b = c
    const linMatch = raw.replace(/\s+/g, '').match(/^([+-]?\d*\.?\d*)x([+-]\d+\.?\d*)?=([+-]?\d+\.?\d*)$/i);
    if (linMatch) {
      const aStr = linMatch[1];
      const a = aStr === '' || aStr === '+' ? 1 : aStr === '-' ? -1 : parseFloat(aStr);
      const b = linMatch[2] ? parseFloat(linMatch[2]) : 0;
      const c = parseFloat(linMatch[3]);
      if (a !== 0) {
        const xVal = formatNumber((c - b) / a);
        return {
          source: 'Offline Symbolic Engine',
          branch: 'Linear Equation',
          oneSentenceSolution: isBn
            ? `পক্ষান্তর করে ${a} দিয়ে ভাগ করলে Linear Equation-টির সমাধান হয় x = ${xVal}।`
            : `Isolating x and dividing by ${a} yields x = ${xVal}.`,
          givenInfo: isBn
            ? `প্রদত্ত একঘাত সমীকরণ: ${raw} (a = ${a}, b = ${b}, c = ${c})`
            : `Given linear equation: ${raw} (a = ${a}, b = ${b}, c = ${c})`,
          keyFormulaLatex: 'ax + b = c \\implies x = \\frac{c - b}{a}',
          steps: isBn ? [
            `সমীকরণটি লিখি: ${a}x ${b >= 0 ? '+' : '-'} ${Math.abs(b)} = ${c}।`,
            `ধ্রুবক পদ ডান পাশে পক্ষান্তর করি: ${a}x = ${c} - (${b}) = ${formatNumber(c - b)}।`,
            `উভয় পক্ষকে ${a} দিয়ে ভাগ করি: x = ${formatNumber(c - b)} / ${a} = ${xVal}।`
          ] : [
            `Start with ${a}x ${b >= 0 ? '+' : '-'} ${Math.abs(b)} = ${c}.`,
            `Move the constant term to the right side: ${a}x = ${formatNumber(c - b)}.`,
            `Divide both sides by ${a}: x = ${xVal}.`
          ],
          examTip: isBn
            ? 'পক্ষান্তর (transposition) করলে + চিহ্ন − হয় এবং − চিহ্ন + হয়। শেষে x-এর মান বসিয়ে বামপক্ষ = ডানপক্ষ যাচাই করুন।'
            : 'Verify your solution by substituting x back into the original left-hand side.',
          finalAnswer: `x = ${xVal}`
        };
      }
    }

    // 3. Derivative detector: d/dx (expr) or differentiate expr
    const derivMatch = raw.match(/(?:d\/dx|derivative\s+of|differentiate)\s*\(?([^)]+)\)?/i);
    if (derivMatch && window.math && typeof window.math.derivative === 'function') {
      const expr = sanitizeExpression(derivMatch[1]);
      try {
        const derivNode = window.math.derivative(expr, 'x');
        const derivStr = derivNode.toString();
        const derivTex = derivNode.toTex ? derivNode.toTex() : derivStr;
        return {
          source: 'Offline Symbolic Engine (mathjs)',
          branch: 'Calculus • Derivative',
          oneSentenceSolution: isBn
            ? `x-এর সাপেক্ষে Differentiation rules প্রয়োগ করলে ${expr}-এর Derivative হয় ${derivStr}।`
            : `Differentiating ${expr} with respect to x yields ${derivStr}.`,
          givenInfo: isBn ? `ফাংশন: f(x) = ${expr} | চলক: x` : `Function: f(x) = ${expr} | Variable: x`,
          keyFormulaLatex: `\\frac{d}{dx}\\left(${toLatexPreview(expr)}\\right) = ${derivTex}`,
          steps: isBn ? [
            `প্রদত্ত ফাংশন: f(x) = ${expr}।`,
            `Power Rule (d/dx xⁿ = n·xⁿ⁻¹), Sum Rule ও Chain Rule প্রয়োগ করে প্রতিটি পদ অন্তরীকরণ করি।`,
            `সরলীকৃত Derivative ফলাফল: f′(x) = ${derivStr}।`
          ] : [
            `Given function: f(x) = ${expr}.`,
            `Apply the Power Rule (d/dx xⁿ = n·xⁿ⁻¹), Sum Rule, and Chain Rule term by term.`,
            `Simplified derivative: f′(x) = ${derivStr}.`
          ],
          examTip: isBn
            ? 'ধ্রুবক পদের Derivative সর্বদা 0 এবং ক্যালকুলাসে sin x, cos x-এর জন্য RAD মোড ব্যবহৃত হয়।'
            : 'The derivative of any constant is 0, and trigonometric derivatives assume Radian (RAD) mode.',
          finalAnswer: derivStr
        };
      } catch (_) {
        // continue
      }
    }

    // 4. Definite integral detector: integrate expr from a to b
    const intMatch = raw.match(/(?:integrate|integral|∫)\s+(.+?)\s+from\s+([+-]?\d*\.?\d+)\s+to\s+([+-]?\d*\.?\d+)/i);
    if (intMatch) {
      const expr = intMatch[1].replace(/\bdx\b/gi, '').trim();
      const a = parseFloat(intMatch[2]);
      const b = parseFloat(intMatch[3]);
      const res = numericalIntegral(expr, a, b, false);
      if (res !== null) {
        const ans = formatNumber(res);
        return {
          source: 'Offline Numeric Calculus',
          branch: 'Calculus • Definite Integral',
          oneSentenceSolution: isBn
            ? `a = ${a} থেকে b = ${b} সীমায় ${expr}-এর Definite Integral-এর মান প্রায় ${ans}।`
            : `The Definite Integral of ${expr} from ${a} to ${b} evaluates to approximately ${ans}.`,
          givenInfo: isBn
            ? `Integrand: f(x) = ${expr} | Lower Limit a = ${a}, Upper Limit b = ${b}`
            : `Integrand: f(x) = ${expr} | Limits: a = ${a} to b = ${b}`,
          keyFormulaLatex: `\\int_{${a}}^{${b}} (${toLatexPreview(expr)})\\,dx \\approx ${ans}`,
          steps: isBn ? [
            `Integrand ফাংশন f(x) = ${expr} এবং সমাকলন সীমা [${a}, ${b}] চিহ্নিত করি।`,
            `Composite Simpson's Rule (200 sub-intervals) দিয়ে বক্ররেখার নিচের ক্ষেত্রফল গণনা করি।`,
            `চূড়ান্ত ফলাফল: ${ans}।`
          ] : [
            `Identify integrand f(x) = ${expr} over interval [${a}, ${b}].`,
            `Evaluate the signed area using composite Simpson's Rule (200 sub-intervals).`,
            `Final Result: ${ans}.`
          ],
          examTip: isBn
            ? 'হাতে করার সময় Antiderivative F(x) বের করে Fundamental Theorem অনুযায়ী F(b) - F(a) বসান।'
            : 'Analytically, find the antiderivative F(x) and compute F(b) - F(a).',
          finalAnswer: ans
        };
      }
    }

    // 5. Direct arithmetic/scientific expression evaluation
    const evalRes = evaluateExpression(raw, { isDegreeMode });
    if (evalRes.ok) {
      const fracNote = evalRes.fraction && !evalRes.fraction.endsWith('/1')
        ? ` (Exact Fraction: ${evalRes.fraction})`
        : '';
      return {
        source: 'Offline Scientific Engine',
        branch: /sin|cos|tan/i.test(raw) ? 'Trigonometry' : 'Arithmetic & Scientific',
        oneSentenceSolution: isBn
          ? `প্রদত্ত Expression (${raw}) হিসাব করলে সঠিক মান পাওয়া যায় ${evalRes.formatted}${fracNote}।`
          : `Evaluating ${raw} gives ${evalRes.formatted}${fracNote}.`,
        givenInfo: isBn
          ? `রাশি: ${raw} | কোণ মোড: ${isDegreeMode ? 'Degree (DEG)' : 'Radian (RAD)'}`
          : `Expression: ${raw} | Angle Mode: ${isDegreeMode ? 'Degree (DEG)' : 'Radian (RAD)'}`,
        keyFormulaLatex: `${toLatexPreview(raw)} = ${evalRes.formatted}`,
        steps: isBn ? [
          `Input Expression: ${raw} (${isDegreeMode ? 'DEG' : 'RAD'} মোডে)।`,
          `BODMAS / Order of Operations (বন্ধনী → ঘাত → গুণ/ভাগ → যোগ/বিয়োগ) অনুসরণ করে মান নির্ণয় করি।`,
          `চূড়ান্ত ফলাফল: ${evalRes.formatted}${fracNote}।`
        ] : [
          `Input expression: ${raw} (${isDegreeMode ? 'DEG' : 'RAD'} mode).`,
          `Evaluate step-by-step using standard Order of Operations (BODMAS / PEMDAS).`,
          `Final Result: ${evalRes.formatted}${fracNote}.`
        ],
        examTip: isBn
          ? 'sin θ, cos θ, tan θ হিসাবের আগে উপরের হেডার থেকে DEG (ডিগ্রি) নাকি RAD (রেডিয়ান) মোড চালু আছে তা দেখে নিন।'
          : 'Always verify DEG vs RAD mode in the top bar before evaluating trigonometric functions.',
        finalAnswer: evalRes.formatted
      };
    }

    // 6. Algebraic simplification via mathjs if expression contains variables
    if (window.math && typeof window.math.simplify === 'function') {
      try {
        const simplified = window.math.simplify(sanitizeExpression(raw));
        const str = simplified.toString();
        return {
          source: 'Offline Symbolic Engine',
          branch: 'Algebra Simplification',
          oneSentenceSolution: isBn
            ? `Algebraic Simplification করলে রাশিটির সরল রূপ পাওয়া যায় ${str}।`
            : `Simplifying the algebraic expression yields ${str}.`,
          givenInfo: isBn ? `বীজগাণিতিক রাশি: ${raw}` : `Algebraic expression: ${raw}`,
          keyFormulaLatex: simplified.toTex ? simplified.toTex() : str,
          steps: isBn ? [
            `প্রদত্ত বীজগাণিতিক রাশি: ${raw}।`,
            `সদৃশ পদ (like terms) একত্রিত করে ও বীজগাণিতিক সূত্র প্রয়োগ করে সরলীকরণ করি।`,
            `সরল রূপ: ${str}।`
          ] : [
            `Original expression: ${raw}.`,
            `Combine like terms and apply standard algebraic identities.`,
            `Simplified form: ${str}.`
          ],
          examTip: isBn
            ? 'একই চলক ও একই ঘাতযুক্ত পদগুলোকে একসাথে যোগ বা বিয়োগ করলে ভুল হওয়ার সম্ভাবনা কমে।'
            : 'Group terms with identical variables and exponents before combining coefficients.',
          finalAnswer: str
        };
      } catch (_) {
        // fall through
      }
    }

    return {
      source: 'Offline Core Notice',
      branch: 'Word Problem / Accounting AI',
      oneSentenceSolution: isBn
        ? 'এই বাংলা Word Problem বা হিসাববিজ্ঞান (Accounting) প্রশ্নটির পূর্ণাঙ্গ ধাপে ধাপে সমাধান পেতে ইন্টারনেট চালু করে উপরে "Gemini Key" বাটনে আপনার ফ্রি Gemini API Key দিন — অথবা নিচের Formulas ট্যাবে ১৬টি Accounting সূত্র সরাসরি অফলাইনে হিসাব করুন।'
        : 'For complex word problems or accounting case studies, connect online and add your free Gemini API key via "Gemini Key" above, or use the 16 offline Accounting calculators in the Formulas tab.',
      givenInfo: isBn
        ? `প্রশ্ন: ${raw}`
        : `Problem: ${raw}`,
      keyFormulaLatex: '',
      steps: isBn ? [
        'সমীকরণ (যেমন x^2 - 5x + 6 = 0), ত্রিকোণমিতি (2sin(30) + cos(60)), Derivative (d/dx x^3) ও Integral (integrate x^2 from 0 to 3) ১০০% অফলাইনে চলে।',
        'হিসাববিজ্ঞানের COGS, অবচয়, চলতি অনুপাত, BEP, ভ্যাট ও EMI সরাসরি অফলাইনে হিসাব করতে নিচের Formulas ট্যাবে যান।',
        'যেকোনো বাংলা/ইংরেজি সৃজনশীল Word Problem বা ছবির অংক সমাধান করতে উপরে "Gemini Key" যুক্ত করুন।'
      ] : [
        'Equations (x^2 - 5x + 6 = 0), trig (2sin(30) + cos(60)), derivatives (d/dx x^3), and integrals run 100% offline.',
        'Open the Formulas tab to calculate 16 Bangladeshi Accounting formulas (COGS, Depreciation, BEP, Current Ratio, VAT) offline.',
        'Add your Gemini API key above for full cloud AI word-problem and photo solving.'
      ],
      examTip: isBn
        ? 'Formulas ট্যাবে গিয়ে "Accounting (হিসাববিজ্ঞান)" চিপে ট্যাপ করলে সব ১৬টি হিসাববিজ্ঞান সূত্র একসাথে পাবেন!'
        : 'Tap "Accounting" inside the Formulas tab to access all 16 interactive offline accounting calculators.',
      finalAnswer: 'Offline Core Ready'
    };
  }

  window.AxiomMath = {
    normalizeEnglishDigits,
    escapeHtml,
    renderKatex,
    toLatexPreview,
    formatNumber,
    formatBdt,
    toExactFraction,
    evaluateExpression,
    numericalDerivative,
    numericalIntegral,
    findGraphHighlights,
    solveMathOffline,
    GEOMETRY_SHAPES,
    FINANCE_MODES,
    INTERACTIVE_FORMULAS
  };
})();
