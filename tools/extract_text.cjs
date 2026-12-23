// W1588: every piece of on-screen text in app.js and index.html, as the text node it becomes. A joined string keeps its moving
// parts as {0}, {1}. usage: node tools/extract_text.cjs > strings.json
const fs = require('fs'), path = require('path');
const ts = require(process.env.TS || 'C:/dev/awakened-battle-feel/backend/node_modules/typescript');
const out = new Map();
const src = fs.readFileSync('app.js', 'utf8');
const sf = ts.createSourceFile('app.js', src, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
const K = ts.SyntaxKind;
const ent = (s) => s.replace(/&nbsp;/g, ' ').replace(/&middot;/g, '·').replace(/&rsquo;|&#39;/g, "'").replace(/&amp;/g, '&').replace(/&times;/g, '×').replace(/&rarr;/g, '→').replace(/&mdash;/g, '—').replace(/&ldquo;|&rdquo;|&quot;/g, '"');
function flat(n) {   // → [string | null] : null = a moving part
  if (ts.isParenthesizedExpression(n)) return flat(n.expression);
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) return [n.text];
  if (ts.isTemplateExpression(n)) { const r = [n.head.text]; n.templateSpans.forEach((s) => { r.push(null, s.literal.text); }); return r; }
  if (ts.isBinaryExpression(n) && n.operatorToken.kind === K.PlusToken) return flat(n.left).concat(flat(n.right));
  return [null];
}
function add(t, pos, why) {
  t = ent(t).replace(/\s+/g, ' ').trim();
  let i = 0; t = t.replace(/\u0001/g, () => '{' + (i++) + '}');
  const words = t.replace(/\{\d\}/g, ' ');
  if (!/[A-Za-z]{2,}/.test(words)) return;
  if (!out.has(t)) out.set(t, { line: sf.getLineAndCharacterOfPosition(pos).line + 1, why });
}
const looksCode = (t) => /^[a-z0-9_\-.:#/[\]="'(),> *@%+~]+$/.test(t) || /[{};]|=>|https?:|assets\/|^\s*[.#][a-z]|rgba?\(|var\(--|px\b|SELECT |\bcubic-bezier|\.(js|png|webp|m4a)/.test(t);
function text(parts, pos) {
  const s = parts.map((p) => p === null ? '\u0001' : p).join('');
  if (/<[a-z!/][^>]*>?/i.test(s) || /^[^<]*>/.test(s)) {
    // attributes a reader hears or sees
    for (const m of s.matchAll(/(?:aria-label|title|placeholder|alt)="([^"]+)"/g)) if (!looksCode(m[1])) add(m[1], pos, 'attr');
    const body = s.replace(/^[^<>]*"[^<>]*>/, '\u0002').replace(/<(style|script|svg)[\s\S]*?<\/\1>/gi, '\u0002').replace(/<[^>]*>/g, '\u0002').replace(/<[^>]*$/, '\u0002');
    body.split('\u0002').forEach((t) => { if (!/[{};]|=>|="/.test(t)) add(t, pos, 'html'); });
  } else if (!looksCode(s.replace(/\u0001/g, ' ').trim())) add(s, pos, 'str');
}
const skipCall = /^(console\.|_logSwallow|_wmLog|document\.(getElement|querySelector)|localStorage\.|.*\.(getItem|setItem|querySelector|querySelectorAll|getAttribute|setAttribute|addEventListener|removeEventListener|matches|closest|getPropertyValue|setProperty|indexOf|startsWith|getContext)$)/;
// text no player of the live app reaches: the old habit features (HABITS_ON is off), QA tools, release notes before 4.0.11
const DEAD = new Set((process.env.DEAD || 'HABIT_DESCRIPTIONS HABIT_NOTIF_COPY _arenaSelfTest openTestHunterSheet DEFAULT_HABITS OLD_JUMP_TRAINING_NAMES HABIT_ICON_OPTIONS systemManagedHtmlFor _jumpGuideText offerPackReminders openPackConfirmModal PACKS getCompoundMotivation HR_QUOTE_POOL setupFridayBanner renderWeekendWarriorBody PERFECT_STREAK_MILESTONES CREDITS_LOTTIE openCredits').split(' '));
function walk(n, top) {
  if ((ts.isFunctionDeclaration(n) || ts.isVariableDeclaration(n)) && n.name && DEAD.has(n.name.text)) return;
  if (ts.isVariableDeclaration(n) && n.name.text === 'WHATS_NEW') { const v = n.initializer.properties.find((q) => q.name && q.name.text === '4.0.11'); if (v) walk(v.initializer); return; }
  if (ts.isConditionalExpression(n)) { const c = n.condition.getText(sf); if (c === 'HABITS_ON') return walk(n.whenFalse); if (c === '!HABITS_ON') return walk(n.whenTrue); }
  if (ts.isIfStatement(n)) { const c = n.expression.getText(sf); if (c === 'HABITS_ON') { if (n.elseStatement) walk(n.elseStatement); return; } if (c === '!HABITS_ON') return walk(n.thenStatement); }
  if (ts.isBlock(n)) { for (const x of n.statements) { walk(x); if (ts.isIfStatement(x) && x.expression.getText(sf) === '!HABITS_ON' && /^(\{\s*)?[^;{}]*;?\s*return\b[^;]*;|^return\b/.test(x.thenStatement.getText(sf))) return; } return; }
  if (ts.isCallExpression(n)) {
    const c = n.expression.getText(sf);
    if (skipCall.test(c)) { if (/setAttribute$/.test(c) && /aria-label|title|placeholder/.test(n.arguments[0]?.getText(sf) || '') && n.arguments[1]) walk(n.arguments[1]); if (!/addEventListener$/.test(c)) return; }
  }
  if (ts.isThrowStatement(n)) return;
  if ((ts.isPropertyAssignment(n) || ts.isElementAccessExpression(n)) && n.name && ts.isStringLiteral(n.name)) { walk(n.initializer); return; }
  if (ts.isCaseClause(n)) { n.statements.forEach((x) => walk(x)); return; }
  if (ts.isBinaryExpression(n) && [K.EqualsEqualsEqualsToken, K.ExclamationEqualsEqualsToken, K.EqualsEqualsToken, K.ExclamationEqualsToken].includes(n.operatorToken.kind)) { [n.left, n.right].forEach((x) => { if (!ts.isStringLiteral(x)) walk(x); }); return; }
  if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n) || ts.isTemplateExpression(n) || (ts.isBinaryExpression(n) && n.operatorToken.kind === K.PlusToken)) {
    const p = flat(n); if (p.some((x) => x !== null)) text(p, n.getStart(sf));
    const inner = (m) => { if (ts.isBinaryExpression(m) && m.operatorToken.kind === K.PlusToken) { inner(m.left); inner(m.right); } else if (ts.isParenthesizedExpression(m)) inner(m.expression); else if (ts.isTemplateExpression(m)) m.templateSpans.forEach((s) => walk(s.expression)); else if (!ts.isStringLiteral(m) && !ts.isNoSubstitutionTemplateLiteral(m)) walk(m); };
    inner(n); return;
  }
  ts.forEachChild(n, (c) => walk(c));
}
walk(sf);
const html = fs.readFileSync('index.html', 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/<(script|style)[\s\S]*?<\/\1>/gi, '');
for (const m of html.matchAll(/(?:aria-label|title|placeholder|alt)="([^"]+)"/g)) add(m[1], 0, 'attr');
html.replace(/<[^>]+>/g, '\u0002').split('\u0002').forEach((t) => add(t, 0, 'index'));
console.log(JSON.stringify([...out].map(([t, o]) => ({ t, ...o })), null, 0));
