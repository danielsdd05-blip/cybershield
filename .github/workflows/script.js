const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const icon = name => `<svg class="i" aria-hidden="true"><use href="#i-${name}"/></svg>`;

/* Menu */
const toggle = $('#menu-toggle');
const nav = $('#nav-links');
function setMenu(open) {
  nav.classList.toggle('open', open);
  toggle.setAttribute('aria-expanded', open);
  toggle.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
}
toggle.addEventListener('click', () => setMenu(!nav.classList.contains('open')));
nav.addEventListener('click', e => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') setMenu(false); });
document.addEventListener('click', e => { if (!e.target.closest('.nav')) setMenu(false); });

/* Scroll progress and active tab */
const sections = $$('main section[id]');
function onScroll() {
  const max = document.documentElement.scrollHeight - innerHeight;
  $('#scroll-line').style.transform = `scaleX(${max > 0 ? scrollY / max : 0})`;
  const current = sections.filter(s => s.getBoundingClientRect().top < innerHeight * 0.35).pop();
  $$('.pill-link').forEach(a => a.classList.toggle('active', a.hash === `#${current?.id}`));
}
addEventListener('scroll', onScroll, { passive: true });
onScroll();

/* Reveal on scroll */
if ('IntersectionObserver' in window) {
  document.documentElement.classList.add('js');
  const observer = new IntersectionObserver(entries => entries.forEach(entry => {
    if (!entry.isIntersecting) return;
    entry.target.classList.add('visible');
    observer.unobserve(entry.target);
  }), { rootMargin: '0px 0px -40px 0px' });
  $$('.reveal').forEach(el => observer.observe(el));
}

/* 1. Link and message scanner */
const scanInput = $('#scan-input');
const scanOutput = $('#scan-output');
const SHORTENERS = ['bit.ly', 'tinyurl.com', 'cutt.ly', 't.co', 'rb.gy', 'is.gd'];

function findLinks(text) {
  const matches = text.match(/(?<![@\w.-])(https?:\/\/[^\s<>"']+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?![\w@-])(?:\/[^\s<>"']*)?)/gi) || [];
  return matches.map(raw => {
    try {
      const url = new URL(/^https?:/i.test(raw) ? raw : `https://${raw}`);
      return { raw, host: url.hostname.replace(/^www\./, ''), user: url.username };
    } catch { return null; }
  }).filter(Boolean);
}

function analyze(text) {
  const links = findLinks(text);
  const domains = links.map(l => l.host).concat((text.match(/@([a-z0-9.-]+\.[a-z]{2,})/gi) || []).map(d => d.slice(1).toLowerCase()));
  const rules = [
    [/\b(urgent(ly)?|immediately|blocked|suspended|disconnected|last warning|tonight|within \d+ hours?|verify now|act now)\b/i.test(text), 'Urgent or threatening language meant to rush you.'],
    [links.some(l => /^http:/i.test(l.raw)), 'Uses HTTP, which is not encrypted, instead of HTTPS.'],
    [domains.some(d => /\.(xyz|top|click|buzz|tk|ml|ga|cf|vip)$/i.test(d)), 'Uses a web address ending often abused by scam sites.'],
    [links.some(l => SHORTENERS.includes(l.host)), 'A shortened link hides the real destination.'],
    [domains.some(d => /paypa1|g00gle|amaz0n|micr0soft|faceb00k|rnicrosoft|xn--/i.test(d)), 'The domain imitates a well-known name.'],
    [links.some(l => l.user), 'The link uses “@” to disguise where it really goes.'],
    [links.some(l => /^\d{1,3}(\.\d{1,3}){3}$/.test(l.host)), 'Uses a number (IP address) instead of a website name.'],
    [/\b(otp|pin|password|cvv|kyc|upi|processing fee|claim|lottery|prize)\b/i.test(text), 'Mentions passwords, codes, payments or prizes, common bait in scams.']
  ];
  return rules.filter(([hit]) => hit).map(([, message]) => message);
}

function runScan() {
  const text = scanInput.value.trim();
  scanOutput.hidden = false;
  if (!text) {
    scanOutput.className = 'note';
    scanOutput.textContent = 'Paste a message or link first, then tap Analyze.';
    return;
  }
  const flags = analyze(text);
  scanOutput.className = `note ${flags.length ? 'warn' : 'ok'}`;
  scanOutput.innerHTML = flags.length
    ? `<strong>${flags.length > 1 ? 'High' : 'Moderate'} risk: ${flags.length} warning sign${flags.length > 1 ? 's' : ''}</strong><ul>${flags.map(f => `<li>${f}</li>`).join('')}</ul>`
    : '<strong>No common warning signs found.</strong> This does not prove it is safe. Confirm the sender another way before you click or share anything.';
}
$('#scan-btn').addEventListener('click', runScan);
$('#scan-clear').addEventListener('click', () => { scanInput.value = ''; scanOutput.hidden = true; scanInput.focus(); });
$$('[data-sample]').forEach(b => b.addEventListener('click', () => { scanInput.value = b.dataset.sample; runScan(); }));

/* 2. Spot the scam */
const MESSAGES = [
  { channel: 'SMS', sender: '+91-98XXX-11209', isPhishing: true,
    content: 'URGENT: Your electricity power will be disconnected tonight at 9:30 PM due to unpaid bill. Call officer immediately or pay here: http://pay-ebill-update.xyz',
    reason: 'Artificial urgency, a personal mobile number, HTTP and an unofficial .xyz address.' },
  { channel: 'Email', sender: 'security@github.com', isPhishing: false,
    content: 'A new SSH key was added to your account. If this was you, you can safely ignore this email. If not, visit your GitHub Security Settings directly.',
    reason: 'Calm tone, no links, and it asks you to go to your settings yourself.' },
  { channel: 'WhatsApp', sender: 'Unknown number', isPhishing: true,
    content: 'Congrats! You won ₹50,000 in the College Lucky Draw! Send a ₹299 processing fee via UPI to claim@fastprize to release your prize now.',
    reason: 'Advance-fee scam. Real prizes do not ask you to pay first.' },
  { channel: 'Email', sender: 'support@paypa1-secure.net', isPhishing: true,
    content: 'Dear Customer, unusual login detected. Download Invoice_Verify.zip and enter your card PIN to restore access.',
    reason: 'Look-alike domain (“paypa1” with the number 1), a ZIP attachment and a request for your PIN.' }
];
const solved = new Set();
const list = $('#message-list');
function updateScore() { $('#lab-score').textContent = `${solved.size} of ${MESSAGES.length} spotted`; }
function renderMessages() {
  solved.clear();
  updateScore();
  list.innerHTML = MESSAGES.map((m, i) => `
    <article class="card msg" data-i="${i}">
      <div class="msg-meta"><span class="chip">${m.channel}</span><span class="sender">${m.sender}</span></div>
      <p class="msg-content">${m.content}</p>
      <div class="actions">
        <button type="button" class="btn btn-sm" data-guess="false" aria-pressed="false">${icon('check')} Looks safe</button>
        <button type="button" class="btn btn-sm btn-red" data-guess="true" aria-pressed="false">${icon('alert')} Phishing</button>
      </div>
      <p class="note" role="status" hidden></p>
    </article>`).join('');
}
list.addEventListener('click', e => {
  const btn = e.target.closest('[data-guess]');
  if (!btn || btn.disabled) return;
  const card = btn.closest('.msg');
  const i = Number(card.dataset.i);
  const msg = MESSAGES[i];
  const correct = (btn.dataset.guess === 'true') === msg.isPhishing;
  // One answer per message, so the score reflects first instincts
  $$('[data-guess]', card).forEach(b => { b.disabled = true; b.setAttribute('aria-pressed', b === btn); });
  const note = $('.note', card);
  note.hidden = false;
  note.className = `note ${correct ? 'ok' : 'warn'}`;
  note.textContent = `${correct ? 'Correct.' : 'Not quite.'} ${msg.reason}`;
  if (correct) solved.add(i);
  updateScore();
});
$('#lab-reset').addEventListener('click', renderMessages);
renderMessages();

/* 3. Password checker and generator */
const pwd = $('#pwd-input');
const bar = $('#strength-bar');
const strength = $('#strength-label');
const togglePwd = $('#toggle-pwd');

function updatePassword() {
  const v = pwd.value;
  const checks = { length: v.length >= 12, upper: /[A-Z]/.test(v), lower: /[a-z]/.test(v), number: /\d/.test(v), symbol: /[^A-Za-z0-9]/.test(v) };
  Object.entries(checks).forEach(([k, ok]) => $(`[data-check="${k}"]`).classList.toggle('passed', ok));
  const score = Object.values(checks).filter(Boolean).length;
  const common = /password|passw0rd|qwerty|12345|admin|welcome|iloveyou|(.)\1{3}/i.test(v);
  let [text, color, width] = ['Enter a password to check it', 'transparent', 0];
  if (v && common) [text, color, width] = ['Weak: contains a common word or pattern', '#ef4444', 25];
  else if (v && (score <= 2 || v.length < 8)) [text, color, width] = ['Weak password', '#ef4444', 30];
  else if (v && (score < 5)) [text, color, width] = ['Moderate password', '#f59e0b', 65];
  else if (v) [text, color, width] = ['Strong password', '#10b981', 100];
  strength.textContent = text;
  bar.style.width = `${width}%`;
  bar.style.backgroundColor = color;
}
function showPassword(show) {
  pwd.type = show ? 'text' : 'password';
  togglePwd.setAttribute('aria-pressed', show);
  $('span', togglePwd).textContent = show ? 'Hide' : 'Show';
}
function randomIndex(n) {
  const a = new Uint32Array(1);
  const limit = Math.floor(2 ** 32 / n) * n;
  do crypto.getRandomValues(a); while (a[0] >= limit);
  return a[0] % n;
}
pwd.addEventListener('input', updatePassword);
togglePwd.addEventListener('click', () => showPassword(pwd.type === 'password'));
$('#gen-pwd').addEventListener('click', () => {
  const sets = ['ABCDEFGHJKLMNPQRSTUVWXYZ', 'abcdefghijkmnpqrstuvwxyz', '23456789', '!@#$%^&*()-_=+'];
  const all = sets.join('');
  const chars = sets.map(s => s[randomIndex(s.length)]);
  while (chars.length < 16) chars.push(all[randomIndex(all.length)]);
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomIndex(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  pwd.value = chars.join('');
  showPassword(true);
  updatePassword();
});
$('#copy-pwd').addEventListener('click', async () => {
  if (!pwd.value) return;
  const label = $('#copy-text');
  try { await navigator.clipboard.writeText(pwd.value); label.textContent = 'Copied'; }
  catch { label.textContent = 'Copy failed'; }
  setTimeout(() => (label.textContent = 'Copy'), 1600);
});

/* 4. Habit checklist */
const boxes = $$('#habit-list input');
try {
  const saved = JSON.parse(localStorage.getItem('cybershield_habits') || '{}');
  boxes.forEach(b => (b.checked = Boolean(saved[b.dataset.habit])));
} catch {}
function updateHabits() {
  const pct = Math.round(boxes.filter(b => b.checked).length / boxes.length * 100);
  $('#check-text').textContent = `${pct}%`;
  $('#check-bar').style.width = `${pct}%`;
  $('#check-bar').style.backgroundColor = pct === 100 ? '#10b981' : '#ef4444';
  try { localStorage.setItem('cybershield_habits', JSON.stringify(Object.fromEntries(boxes.map(b => [b.dataset.habit, b.checked])))); } catch {}
}
boxes.forEach(b => b.addEventListener('change', updateHabits));
updateHabits();

/* 5. Quiz */
const QUIZ = [
  { q: 'An email says your bank account will be locked in 2 hours unless you click a link and verify your password. What should you do?',
    options: ['Click the link immediately and log in', 'Ignore the link and contact your bank through its official app or website', 'Reply to the email asking if it is real', 'Forward it to friends for their opinion'],
    answer: 1, why: 'Urgent threats with login links are classic phishing. Go to the official source yourself.' },
  { q: 'Which of these is the strongest password?',
    options: ['Password123!', 'rahul2004', 'T9#mK!2vQ$xL8pR', 'qwertyuiop'],
    answer: 2, why: 'Long, random passwords that mix letters, numbers and symbols are hardest to crack.' },
  { q: 'What does the padlock (HTTPS) in your browser’s address bar mean?',
    options: ['The website is completely safe and cannot be a scam', 'Your connection to the website is encrypted', 'The website will not collect your data', 'Your device is immune to malware'],
    answer: 1, why: 'HTTPS only encrypts the connection. Scam sites can use it too, so always check the domain.' },
  { q: 'Which extra layer of security should you turn on for your accounts?',
    options: ['Using the same password everywhere', 'Writing passwords in a shared notes app', 'Two-factor authentication (2FA)', 'Changing your username every month'],
    answer: 2, why: '2FA adds a second step, so a stolen password alone is not enough.' },
  { q: 'You are on free café Wi-Fi. Which activity should you avoid?',
    options: ['Reading the news', 'Checking the weather', 'Using net banking or entering card details', 'Listening to music'],
    answer: 2, why: 'Public Wi-Fi can be risky for sensitive data. Use mobile data for banking.' }
];
const form = $('#quiz-form');
const result = $('#quiz-result');
function renderQuiz() {
  result.hidden = true;
  form.innerHTML = QUIZ.map((item, n) => `
    <fieldset class="card question">
      <legend>${n + 1}. ${item.q}</legend>
      <div class="options">${item.options.map((o, i) => `<label class="option"><input type="radio" name="q${n}" value="${i}"><span>${o}</span></label>`).join('')}</div>
      <p class="note" hidden></p>
    </fieldset>`).join('');
}
form.addEventListener('change', e => e.target.closest('.question').classList.remove('missing'));
$('#submit-quiz').addEventListener('click', () => {
  const cards = $$('.question', form);
  const answers = QUIZ.map((_, n) => $(`input[name="q${n}"]:checked`, form));
  const missing = cards.filter((c, n) => !answers[n]);
  if (missing.length) {
    missing.forEach(c => c.classList.add('missing'));
    result.hidden = false;
    result.textContent = `Answer ${missing.length} more question${missing.length > 1 ? 's' : ''} to see your score.`;
    missing[0].scrollIntoView({ behavior: 'smooth', block: 'center' });
    return;
  }
  let score = 0;
  QUIZ.forEach((item, n) => {
    const correct = Number(answers[n].value) === item.answer;
    if (correct) score++;
    const note = $('.note', cards[n]);
    note.hidden = false;
    note.className = `note ${correct ? 'ok' : 'warn'}`;
    note.textContent = `${correct ? 'Correct.' : `Incorrect. Answer: ${item.options[item.answer]}.`} ${item.why}`;
    $$('input', cards[n]).forEach(i => (i.disabled = true));
  });
  result.hidden = false;
  result.innerHTML = `<strong>${score} / ${QUIZ.length}</strong><p>${score === QUIZ.length ? 'Excellent. You caught every threat.' : 'Read the explanations above, then reset and try again.'}</p>`;
  result.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});
$('#reset-quiz').addEventListener('click', renderQuiz);
renderQuiz();
