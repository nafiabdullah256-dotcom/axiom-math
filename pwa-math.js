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
  // INTERACTIVE FORMULAS CATALOG (TAP ANY FORMULA TO CALCULATE INLINE)
  // =========================================================================
  const INTERACTIVE_FORMULAS = [
    {
      id: 'quad',
      title: 'Quadratic Formula (দ্বিঘাত সমীকরণ)',
      category: 'Algebra',
      levels: ['school', 'university'],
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
        if (d === 0) {
          return `D = 0 → Repeated root x = ${formatNumber(-b / (2 * a))}`;
        }
        const re = formatNumber(-b / (2 * a));
        const im = formatNumber(Math.sqrt(-d) / (2 * a));
        return `D = ${formatNumber(d)} → x = ${re} ± ${im}i`;
      }
    },
    {
      id: 'pythagoras',
      title: 'Pythagorean Theorem (পিথাগোরাস)',
      category: 'Geometry',
      levels: ['school', 'university', 'general'],
      latex: 'c = \\sqrt{a^2 + b^2}',
      inputs: [
        { id: 'a', label: 'Side a', defaultVal: 3 },
        { id: 'b', label: 'Side b', defaultVal: 4 }
      ],
      solve: ({ a, b }) => `Hypotenuse c = ${formatNumber(Math.hypot(a, b))}`
    },
    {
      id: 'heron',
      title: "Heron's Triangle Area (হেরনের সূত্র)",
      category: 'Geometry',
      levels: ['school', 'university'],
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
        return `s = ${formatNumber(s)}, Area = ${formatNumber(Math.sqrt(val))}`;
      }
    },
    {
      id: 'sine_rule',
      title: 'Trigonometry Right Triangle (sin / cos / tan)',
      category: 'Trigonometry',
      levels: ['school', 'university'],
      latex: '\\sin\\theta = \\frac{\\text{Opp}}{\\text{Hyp}}, \\; \\cos\\theta = \\frac{\\text{Adj}}{\\text{Hyp}}',
      inputs: [
        { id: 'hyp', label: 'Hypotenuse', defaultVal: 10 },
        { id: 'angle', label: 'Angle θ (deg)', defaultVal: 30 }
      ],
      solve: ({ hyp, angle }) => {
        const rad = (angle * Math.PI) / 180;
        return `Opp = ${formatNumber(hyp * Math.sin(rad))}, Adj = ${formatNumber(hyp * Math.cos(rad))}`;
      }
    },
    {
      id: 'ap_sum',
      title: 'Arithmetic Series Sum (সমান্তর ধারা)',
      category: 'Algebra',
      levels: ['school', 'university'],
      latex: 'S_n = \\frac{n}{2}\\bigl(2a + (n-1)d\\bigr)',
      inputs: [
        { id: 'a', label: 'First term (a)', defaultVal: 2 },
        { id: 'd', label: 'Diff (d)', defaultVal: 3 },
        { id: 'n', label: 'Terms (n)', defaultVal: 10 }
      ],
      solve: ({ a, d, n }) => {
        const nth = a + (n - 1) * d;
        const sn = (n / 2) * (2 * a + (n - 1) * d);
        return `n-th Term = ${formatNumber(nth)}, Sum Sₙ = ${formatNumber(sn)}`;
      }
    },
    {
      id: 'gp_sum',
      title: 'Geometric Series Sum (গুণোত্তর ধারা)',
      category: 'Algebra',
      levels: ['school', 'university'],
      latex: 'S_n = a\\frac{r^n - 1}{r - 1}',
      inputs: [
        { id: 'a', label: 'First term (a)', defaultVal: 3 },
        { id: 'r', label: 'Ratio (r)', defaultVal: 2 },
        { id: 'n', label: 'Terms (n)', defaultVal: 6 }
      ],
      solve: ({ a, r, n }) => {
        const sn = r === 1 ? a * n : (a * (Math.pow(r, n) - 1)) / (r - 1);
        return `Sum Sₙ = ${formatNumber(sn)}, n-th Term = ${formatNumber(a * Math.pow(r, n - 1))}`;
      }
    },
    {
      id: 'derivative_calc',
      title: 'Numerical Derivative f′(x₀) (অন্তরীকরণ)',
      category: 'Calculus',
      levels: ['university'],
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
      title: '3D Vector Dot Product & Angle',
      category: 'Matrix & Vector',
      levels: ['university'],
      latex: '\\vec{A}\\cdot\\vec{B} = A_xB_x + A_yB_y + A_zB_z',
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
        return `A·B = ${formatNumber(dot)}, Angle θ = ${formatNumber(angle)}°`;
      }
    },
    {
      id: 'compound_formula',
      title: 'Compound Interest (চক্রবৃদ্ধি মুনাফা)',
      category: 'Finance ৳',
      levels: ['school', 'general', 'university'],
      latex: 'A = P\\left(1 + \\frac{r}{100}\\right)^n',
      inputs: [
        { id: 'p', label: 'Principal P (৳)', defaultVal: 10000 },
        { id: 'r', label: 'Rate r (%)', defaultVal: 8 },
        { id: 'n', label: 'Years n', defaultVal: 3 }
      ],
      solve: ({ p, r, n }) => {
        const a = p * Math.pow(1 + r / 100, n);
        return `Total A = ${formatBdt(a)}, Profit = ${formatBdt(a - p)}`;
      }
    },
    {
      id: 'gross_margin',
      title: 'Gross Profit Margin (মুনাফার হার)',
      category: 'Finance ৳',
      levels: ['general'],
      latex: '\\text{Margin \\%} = \\frac{\\text{Revenue} - \\text{Cost}}{\\text{Revenue}} \\times 100',
      inputs: [
        { id: 'rev', label: 'Revenue (৳)', defaultVal: 5000 },
        { id: 'cost', label: 'Cost (৳)', defaultVal: 3500 }
      ],
      solve: ({ rev, cost }) => {
        if (rev === 0) return 'Revenue cannot be 0';
        const profit = rev - cost;
        return `Profit = ${formatBdt(profit)}, Margin = ${formatNumber((profit / rev) * 100)}%`;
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
        keyFormulaLatex: 'x = \\frac{-b \\pm \\sqrt{b^2 - 4ac}}{2a}',
        steps: isBn ? [
          `প্রদত্ত Quadratic Equation থেকে সহগ নিই: a = ${a}, b = ${b}, c = ${c}।`,
          `Discriminant নির্ণয় করি: D = b² - 4ac = (${b})² - 4(${a})(${c}) = ${formatNumber(d)}।`,
          `Quadratic Formula-তে মান বসিয়ে সরলীকরণ করলে চূড়ান্ত মূল পাওয়া যায়: ${answer}।`
        ] : [
          `Identify coefficients from ax² + bx + c = 0: a = ${a}, b = ${b}, c = ${c}.`,
          `Compute the Discriminant: D = b² - 4ac = (${b})² - 4(${a})(${c}) = ${formatNumber(d)}.`,
          `Substitute into the Quadratic Formula to obtain ${answer}.`
        ],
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
          keyFormulaLatex: 'ax + b = c \\implies x = \\frac{c - b}{a}',
          steps: isBn ? [
            `সমীকরণটি লিখি: ${a}x ${b >= 0 ? '+' : '-'} ${Math.abs(b)} = ${c}।`,
            `ধ্রুবক পদ ডান পাশে নিই: ${a}x = ${c} - (${b}) = ${formatNumber(c - b)}।`,
            `উভয় পক্ষকে ${a} দিয়ে ভাগ করি: x = ${formatNumber(c - b)} / ${a} = ${xVal}।`
          ] : [
            `Start with ${a}x ${b >= 0 ? '+' : '-'} ${Math.abs(b)} = ${c}.`,
            `Subtract ${b} from both sides: ${a}x = ${formatNumber(c - b)}.`,
            `Divide both sides by ${a}: x = ${xVal}.`
          ],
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
          keyFormulaLatex: `\\frac{d}{dx}\\left(${toLatexPreview(expr)}\\right) = ${derivTex}`,
          steps: isBn ? [
            `প্রদত্ত ফাংশন: f(x) = ${expr}।`,
            `Power Rule ও Chain Rule প্রয়োগ করে x-এর সাপেক্ষে অন্তরীকরণ করি।`,
            `সরলীকৃত Derivative ফলাফল: f′(x) = ${derivStr}।`
          ] : [
            `Given function: f(x) = ${expr}.`,
            `Apply symbolic differentiation rules with respect to x.`,
            `Simplified derivative: f′(x) = ${derivStr}.`
          ],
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
          keyFormulaLatex: `\\int_{${a}}^{${b}} (${toLatexPreview(expr)})\\,dx \\approx ${ans}`,
          steps: isBn ? [
            `Integrand ফাংশন: f(x) = ${expr}, সীমা [${a}, ${b}]।`,
            `Simpson's Rule (200 sub-intervals) ব্যবহার করে ক্ষেত্রফল নির্ণয় করি।`,
            `চূড়ান্ত ফলাফল: ${ans}।`
          ] : [
            `Integrand: f(x) = ${expr} over interval [${a}, ${b}].`,
            `Evaluate numerically using composite Simpson's Rule (200 sub-intervals).`,
            `Final Result: ${ans}.`
          ],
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
        branch: 'Arithmetic & Scientific',
        oneSentenceSolution: isBn
          ? `প্রদত্ত Expression (${raw}) হিসাব করলে সঠিক মান পাওয়া যায় ${evalRes.formatted}${fracNote}।`
          : `Evaluating ${raw} gives ${evalRes.formatted}${fracNote}.`,
        keyFormulaLatex: `${toLatexPreview(raw)} = ${evalRes.formatted}`,
        steps: isBn ? [
          `Input Expression: ${raw} (${isDegreeMode ? 'DEG' : 'RAD'} mode)।`,
          `BODMAS / Order of Operations অনুসরণ করে ধাপে ধাপে মান নির্ণয় করি।`,
          `চূড়ান্ত ফলাফল: ${evalRes.formatted}${fracNote}।`
        ] : [
          `Input expression: ${raw} (${isDegreeMode ? 'DEG' : 'RAD'} mode).`,
          `Evaluate using standard Order of Operations (BODMAS / PEMDAS).`,
          `Final Result: ${evalRes.formatted}${fracNote}.`
        ],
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
          keyFormulaLatex: simplified.toTex ? simplified.toTex() : str,
          steps: isBn ? [
            `প্রদত্ত বীজগাণিতিক রাশি: ${raw}।`,
            `সদৃশ পদ (like terms) একত্রিত করে সরলীকরণ করি।`,
            `সরল রূপ: ${str}।`
          ] : [
            `Original expression: ${raw}.`,
            `Combine like terms and apply algebraic identities.`,
            `Simplified form: ${str}.`
          ],
          finalAnswer: str
        };
      } catch (_) {
        // fall through
      }
    }

    return {
      source: 'Offline Core Notice',
      branch: 'Word Problem / Advanced AI',
      oneSentenceSolution: isBn
        ? 'এই জটিল বা Word Problem-টির পূর্ণাঙ্গ বাংলা সমাধান পেতে অনলাইনে থাকুন এবং উপরে "Gemini Key" বাটনে আপনার ফ্রি Gemini API Key যোগ করুন।'
        : 'For complex word problems, connect to the internet and add your Gemini API key via the "Gemini Key" button above.',
      keyFormulaLatex: '',
      steps: isBn ? [
        'সমীকরণ (যেমন x^2 - 5x + 6 = 0), Derivative (d/dx x^3), Integral (integrate x^2 from 0 to 3) ও Scientific হিসাব ১০০% অফলাইনে চলে।',
        'বড় Word Problem ও Photo Math-এর জন্য Gemini Key সেট করলে সরাসরি ক্লাউড AI সমাধান দেবে।'
      ] : [
        'Equations (e.g. x^2 - 5x + 6 = 0), derivatives (d/dx x^3), integrals (integrate x^2 from 0 to 3), and scientific math work 100% offline.',
        'Add your Gemini API key above for multi-step word problems and photo solving.'
      ],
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
