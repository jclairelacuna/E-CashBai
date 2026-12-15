/* ==========================================================================
   E-CashBai! Wallet
   Other files (loaded before this one):
     verification.js  account verification, limits, address cascade, modals
     qr.js            QR generator and camera scanner

   Sections:
     1. Constants & DOM helpers
     2. Icons
     3. Formatting & utility helpers
     4. Storage & app state
     5. Notifications & toast
     6. Authentication (register / login / logout / profile menu)
     7. Navigation & rendering
     8. Page templates
     9. Page bindings (event handlers per page)
    10. Transaction helpers
    11. Init
   ========================================================================== */


/* ==========================================================================
   1. CONSTANTS & DOM HELPERS
   ========================================================================== */
const DB_KEY = 'ecashbai_users_v1',
      SESSION_KEY = 'ecashbai_session_v1';

const $  = (s, r = document) => r.querySelector(s),
      $$ = (s, r = document) => [...r.querySelectorAll(s)];


/* ==========================================================================
   2. ICONS
   ========================================================================== */
const iconPaths = {
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  send: '<path d="M22 2 11 13"/><path d="m22 2-7 20-4-9-9-4Z"/>',
  receive: '<path d="M7 7h10v10"/><path d="M17 7 7 17"/>',
  'plus-circle': '<circle cx="12" cy="12" r="9"/><path d="M12 8v8M8 12h8"/>',
  'minus-circle': '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  history: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5M12 7v5l3 2"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>',
  bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.7 1l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.7-1l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-2l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.7-1l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.7 1l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 2Z"/>',
  logout: '<path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/>',
  chevron: '<path d="m6 9 6 6 6-6"/>',
  menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
  shield: '<path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z"/><path d="m9 12 2 2 4-4"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v3M14 20h3M20 20h1"/>'
};

function paintIcons(root = document) {
  $$('svg[data-icon]', root).forEach(el => {
    const key = el.dataset.icon;
    if (iconPaths[key]) {
      el.setAttribute('viewBox', '0 0 24 24');
      el.setAttribute('fill', 'none');
      el.setAttribute('stroke', 'currentColor');
      el.setAttribute('stroke-width', '1.8');
      el.setAttribute('stroke-linecap', 'round');
      el.setAttribute('stroke-linejoin', 'round');
      el.innerHTML = iconPaths[key];
    }
  });
}
paintIcons();


/* ==========================================================================
   3. FORMATTING & UTILITY HELPERS
   ========================================================================== */
const money = c => new Intl.NumberFormat('en-PH', { style: 'currency', currency: 'PHP' }).format((c || 0) / 100);

const uid = (prefix = 'EC') => prefix + '-' + Date.now().toString(36).toUpperCase() + '-' + Math.random().toString(36).slice(2, 6).toUpperCase();

const initials = n => (n || 'EC').trim().split(/\s+/).slice(0, 2).map(x => x[0]).join('').toUpperCase();

const MIN_AGE = 16;
const NAME_RE = /^[A-Za-zÀ-ÿ][A-Za-zÀ-ÿ .'-]*$/;

const cleanName = s => String(s || '').trim().replace(/\s+/g, ' ');

/* "Juan", "D", "Cruz", "Jr." -> "Juan D. Cruz Jr." */
function fullName(u) {
  const mi = String(u.middleInitial || '').replace(/[^A-Za-z]/g, '').toUpperCase().split('').map(c => c + '.').join('');
  return [u.firstName, mi, u.lastName, u.nameExt].filter(Boolean).join(' ');
}

const userInitials = u => ((u.firstName || '')[0] && (u.lastName || '')[0]) ? (u.firstName[0] + u.lastName[0]).toUpperCase() : initials(u.name);
const firstNameOf = u => u.firstName || String(u.name || '').split(' ')[0];

function localISO(d = new Date()) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}

/* Age in whole years from 'YYYY-MM-DD'. NaN if the date is invalid. */
function calcAge(iso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return NaN;
  const [y, m, d] = iso.split('-').map(Number), dt = new Date(y, m - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== m - 1 || dt.getDate() !== d) return NaN;
  const t = new Date();
  let age = t.getFullYear() - y;
  if (t.getMonth() < m - 1 || (t.getMonth() === m - 1 && t.getDate() < d)) age--;
  return age;
}

/* '' when the birthdate is fine, otherwise the message to show (shown in red). */
function birthDateError(iso, action = 'create an account') {
  if (!iso) return 'Enter your birthdate.';
  const age = calcAge(iso);
  if (!Number.isFinite(age) || age < 0 || age > 120) return 'Enter a valid birthdate.';
  if (age < MIN_AGE) return `User has to be ${MIN_AGE}+ to ${action}.`;
  return '';
}

/* Philippine mobile numbers: 09XXXXXXXXX, +639XXXXXXXXX, 639XXXXXXXXX -> 09XXXXXXXXX ('' if invalid). */
function normalizeMobile(m) {
  let s = String(m || '').replace(/[\s-]/g, '');
  if (/^\+639\d{9}$/.test(s)) s = '0' + s.slice(3);
  else if (/^639\d{9}$/.test(s)) s = '0' + s.slice(2);
  return /^09\d{9}$/.test(s) ? s : '';
}

const maskMobile = m => m.slice(0, 4) + '•••' + m.slice(-4);

function toCents(v) {
  if (v === null || v === undefined || String(v).trim() === '') return 0;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round((n + Number.EPSILON) * 100) : 0;
}

function escapeHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function escapeAttr(s) {
  return escapeHtml(s);
}

function copyText(s) {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(s)
      .then(() => toast('Copied to clipboard!'))
      .catch(() => toast('Copy unavailable in this browser.'));
  } else {
    toast('Clipboard unavailable in this browser.');
  }
}


/* ==========================================================================
   4. STORAGE & APP STATE
   ========================================================================== */
const readUsers = () => {
  try {
    const data = JSON.parse(localStorage.getItem(DB_KEY));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
};

/* Returns false when the browser could not store the data (for example, storage is full). */
const saveUsers = u => {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(u));
    return true;
  } catch {
    return false;
  }
};

let current = null,
    currentReceipt = null,
    balanceHidden = false,
    toastTimer;

let page = 'dashboard';

let pendingReg = null,            // sign-up in progress (not saved until the PIN step is done)
    resendTimer = null,
    unverifiedPopupShown = false; // the unverified-account pop-up shows once per time the account is opened

function user() {
  return readUsers().find(u => u.id === current);
}

function updateUser(mutator) {
  const users = readUsers(),
        i = users.findIndex(u => u.id === current);
  if (i < 0) return false;
  mutator(users[i]);
  return saveUsers(users);
}


/* ==========================================================================
   5. NOTIFICATIONS & TOAST
   ========================================================================== */
function toast(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 2800);
}

function addNotification(u, title, message) {
  if (u.settings?.notifications === false) return;
  u.notifications = u.notifications || [];
  u.notifications.unshift({ id: uid('NTF'), title, message, date: new Date().toISOString(), read: false });
}


/* ==========================================================================
   6. AUTHENTICATION
   ========================================================================== */

/* ---- Auth tabs / form toggles ---- */
function authMode(mode) {
  clearInterval(resendTimer);
  const isTab = mode === 'login' || mode === 'register';
  $$('.tab').forEach(b => b.classList.toggle('active', b.dataset.auth === mode));
  $('.auth-tabs').classList.toggle('hidden', !isTab);
  $('#loginForm').classList.toggle('hidden', mode !== 'login');
  $('#registerForm').classList.toggle('hidden', mode !== 'register');
  $('#otpForm').classList.toggle('hidden', mode !== 'otp');
  $('#pinForm').classList.toggle('hidden', mode !== 'pin');
}

$$('[data-auth]').forEach(b => b.addEventListener('click', () => authMode(b.dataset.auth)));
$$('[data-switch]').forEach(b => b.addEventListener('click', () => authMode(b.dataset.switch)));

$$('.show-pass').forEach(b => b.addEventListener('click', () => {
  const i = b.parentElement.querySelector('input');
  i.type = i.type === 'password' ? 'text' : 'password';
  b.textContent = i.type === 'password' ? 'Show' : 'Hide';
}));

/* ---- Register: step 1 of 3 (your details) ---- */
const OTP_TTL = 5 * 60 * 1000,      // a code is valid for 5 minutes
      OTP_MAX_ATTEMPTS = 5,
      OTP_RESEND_SECONDS = 30,
      SMS_DEMO_MODE = true;         // no SMS service is connected: the code is shown on screen.
                                    // Set to false once a real service texts the code.

const registerForm = $('#registerForm');
$('[name=birth]', registerForm).max = localISO();

function setBirthError(msg) {
  const el = $('#regBirthError');
  el.textContent = msg || '';
  el.classList.toggle('hidden', !msg);
}

$('[name=birth]', registerForm).addEventListener('input', e => {
  setBirthError(e.target.value ? birthDateError(e.target.value) : '');
});

registerForm.addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget),
        firstName = cleanName(f.get('first')),
        lastName = cleanName(f.get('last')),
        middleInitial = String(f.get('middle') || '').replace(/[^A-Za-z]/g, '').toUpperCase(),
        nameExt = f.get('ext') || '',
        birthDate = f.get('birth'),
        username = f.get('username').trim(),
        email = f.get('email').trim().toLowerCase(),
        mobile = normalizeMobile(f.get('mobile')),
        address = f.get('address').trim(),
        password = f.get('password'),
        confirm = f.get('confirm'),
        users = readUsers();

  if (!NAME_RE.test(firstName) || !NAME_RE.test(lastName)) return toast('Enter a valid first and last name (letters only).');

  const bErr = birthDateError(birthDate);
  setBirthError(bErr);
  if (bErr) return toast(bErr);

  if (!mobile) return toast('Enter a valid mobile number, for example 09XXXXXXXXX.');
  if (password !== confirm) return toast('Passwords do not match.');
  if (!address) return toast('Please enter your complete address.');
  if (password.length < 8) return toast('Password must contain at least 8 characters.');
  if (users.some(u => u.username.toLowerCase() === username.toLowerCase() || u.email === email)) return toast('Username or email is already registered.');
  if (users.some(u => u.mobile && normalizeMobile(u.mobile) === mobile)) return toast('That mobile number is already registered.');

  const data = { firstName, lastName, middleInitial, nameExt, birthDate, username, email, mobile, address, password };
  data.name = fullName(data);

  pendingReg = { data, code: '', expires: 0, attempts: 0, resendAt: 0, otpVerified: false };
  sendOtp();
  showOtpStep();
});

/* ---- Register: step 2 of 3 (6-digit code sent to the mobile number) ---- */
function genOtp() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return String(a[0] % 1000000).padStart(6, '0');
}

function sendOtp() {
  pendingReg.code = genOtp();
  pendingReg.expires = Date.now() + OTP_TTL;
  pendingReg.attempts = 0;
  pendingReg.resendAt = Date.now() + OTP_RESEND_SECONDS * 1000;
  // BACKEND: text pendingReg.code to pendingReg.data.mobile through an SMS service here,
  // and check the code on the server instead of in the browser.
}

function setOtpError(msg) {
  const el = $('#otpError');
  el.textContent = msg || '';
  el.classList.toggle('hidden', !msg);
}

const readOtp = () => $$('#otpBoxes input').map(i => i.value).join('');

function bindOtpBoxes() {
  const boxes = $$('#otpBoxes input');
  boxes.forEach((b, i) => {
    b.addEventListener('focus', () => b.select());
    b.addEventListener('input', () => {
      b.value = b.value.replace(/\D/g, '').slice(-1);
      if (b.value && boxes[i + 1]) boxes[i + 1].focus();
    });
    b.addEventListener('keydown', e => {
      if (e.key === 'Backspace' && !b.value && boxes[i - 1]) { boxes[i - 1].value = ''; boxes[i - 1].focus(); }
      if (e.key === 'ArrowLeft' && boxes[i - 1]) boxes[i - 1].focus();
      if (e.key === 'ArrowRight' && boxes[i + 1]) boxes[i + 1].focus();
    });
    b.addEventListener('paste', e => {
      e.preventDefault();
      const t = ((e.clipboardData || window.clipboardData).getData('text') || '').replace(/\D/g, '').slice(0, 6);
      t.split('').forEach((ch, k) => { boxes[k].value = ch; });
      boxes[Math.min(t.length, 5)].focus();
    });
  });
}
bindOtpBoxes();

function startResendTimer() {
  clearInterval(resendTimer);
  const tick = () => {
    if (!pendingReg) { clearInterval(resendTimer); return; }
    const s = Math.max(0, Math.ceil((pendingReg.resendAt - Date.now()) / 1000));
    $('#otpResend').disabled = s > 0;
    $('#otpTimer').textContent = s > 0 ? `You can request a new code in ${s}s.` : 'Did not get a code?';
    if (s <= 0) clearInterval(resendTimer);
  };
  tick();
  resendTimer = setInterval(tick, 1000);
}

function showOtpStep() {
  authMode('otp');
  $('#otpTarget').textContent = `We sent a 6-digit code to ${maskMobile(pendingReg.data.mobile)}. Enter it below to continue.`;
  const demo = $('#otpDemo');
  demo.classList.toggle('hidden', !SMS_DEMO_MODE);
  demo.innerHTML = `Demo mode: no SMS service is connected yet, so your code is shown here: <b>${pendingReg.code}</b>`;
  $$('#otpBoxes input').forEach(i => { i.value = ''; });
  setOtpError('');
  $('#otpBoxes input').focus();
  startResendTimer();
}

$('#otpForm').addEventListener('submit', e => {
  e.preventDefault();
  if (!pendingReg) return authMode('register');
  const code = readOtp();
  if (!/^[0-9]{6}$/.test(code)) return setOtpError('Enter all 6 digits of the code.');
  if (Date.now() > pendingReg.expires) return setOtpError('This code has expired. Request a new code.');
  if (pendingReg.attempts >= OTP_MAX_ATTEMPTS) return setOtpError('Too many incorrect attempts. Request a new code.');
  if (code !== pendingReg.code) {
    pendingReg.attempts++;
    const left = OTP_MAX_ATTEMPTS - pendingReg.attempts;
    return setOtpError(left > 0 ? `Incorrect code. ${left} attempt${left === 1 ? '' : 's'} left.` : 'Too many incorrect attempts. Request a new code.');
  }
  pendingReg.otpVerified = true;
  setOtpError('');
  authMode('pin');
  $('#pinForm').reset();
  $('#pinForm input').focus();
  toast('Mobile number verified.');
});

$('#otpResend').addEventListener('click', () => {
  if (!pendingReg || Date.now() < pendingReg.resendAt) return;
  sendOtp();
  showOtpStep();
  toast('A new code has been sent.');
});

$('#otpBack').addEventListener('click', () => {
  pendingReg = null;
  authMode('register');
});

/* ---- Register: step 3 of 3 (create and confirm the transaction PIN) ---- */
const weakPin = p => /^(\d)\1{5}$/.test(p) || '0123456789'.includes(p) || '9876543210'.includes(p);

$('#pinForm').addEventListener('submit', e => {
  e.preventDefault();
  if (!pendingReg || !pendingReg.otpVerified) return authMode('register');

  const f = new FormData(e.currentTarget), pin = f.get('pin'), pin2 = f.get('pin2');
  if (!/^[0-9]{6}$/.test(pin)) return toast('Transaction PIN must contain exactly 6 digits.');
  if (weakPin(pin)) return toast('Choose a PIN that is not one repeated digit or a simple sequence.');
  if (pin !== pin2) return toast('The PINs do not match.');

  const users = readUsers(), d = pendingReg.data;
  if (users.some(u => u.username.toLowerCase() === d.username.toLowerCase() || u.email === d.email)) {
    pendingReg = null;
    authMode('register');
    return toast('Username or email is already registered.');
  }

  const u = {
    id: uid('USR'),
    ...d,
    pin,
    walletId: uid('ECB'),
    balance: 0,
    transactions: [],
    notifications: [],
    settings: { hideBalance: false, notifications: true },
    verification: { status: 'unverified' },
    created: new Date().toISOString()
  };

  addNotification(u, 'Welcome to E-CashBai!', 'Your wallet has been created.');
  addNotification(u, 'Verify your account', 'Unverified accounts are valid for 90 days and have limits. Verify your account to access all features.');
  users.push(u);
  if (!saveUsers(users)) return toast('Could not save your account. Browser storage may be full or blocked.');

  pendingReg = null;
  current = u.id;
  localStorage.setItem(SESSION_KEY, current);
  registerForm.reset();
  setBirthError('');
  e.currentTarget.reset();
  showWallet();
  toast('Your E-CashBai! wallet is ready!');
});

$('#pinCancel').addEventListener('click', () => {
  pendingReg = null;
  authMode('register');
});

/* ---- Login ---- */
$('#loginForm').addEventListener('submit', e => {
  e.preventDefault();
  const f = new FormData(e.currentTarget),
        identity = f.get('identity').trim().toLowerCase(),
        password = f.get('password'),
        u = readUsers().find(x => (x.username.toLowerCase() === identity || x.email === identity) && x.password === password);

  if (!u) return toast('Incorrect username/email or password.');
  current = u.id;
  localStorage.setItem(SESSION_KEY, current);
  e.currentTarget.reset();
  showWallet();
  toast('Welcome back, ' + firstNameOf(u) + '!');
});

/* ---- Switch between auth view and wallet view ---- */
function showWallet() {
  const u = user();
  if (!u) { showAuth(); return; }

  u.notifications = u.notifications || [];
  u.settings = { hideBalance: false, notifications: true, ...(u.settings || {}) };

  $('#authView').classList.add('hidden');
  $('#walletView').classList.remove('hidden');
  $('#dateLabel').textContent = new Date().toLocaleDateString('en-PH', { weekday: 'long', month: 'long', day: 'numeric' });
  refreshChrome();

  go('dashboard');
  paintIcons();
  maybeShowUnverifiedPopup();
}

/* Updates the avatar and the unread-notification dots. */
function refreshChrome() {
  const u = user();
  if (!u) return;
  $('#topAvatar').textContent = userInitials(u);
  $('#navUnread').style.display = $('#dropdownUnread').style.display = (u.notifications || []).some(n => !n.read) ? 'block' : 'none';
}

function showAuth() {
  unverifiedPopupShown = false;
  resetVerifyState();
  closeModal();
  $('#walletView').classList.add('hidden');
  $('#authView').classList.remove('hidden');
  authMode('login');
}

/* ---- Logout & profile dropdown ---- */
$('#dropdownLogout')?.addEventListener('click', logout);

$('#profileMenuBtn')?.addEventListener('click', () => {
  const menu = $('#profileDropdown'),
        open = menu.classList.toggle('hidden') === false;
  $('#profileMenuBtn').setAttribute('aria-expanded', String(open));
});

document.addEventListener('click', e => {
  if (!e.target.closest('.profile-menu-wrap')) {
    $('#profileDropdown')?.classList.add('hidden');
    $('#profileMenuBtn')?.setAttribute('aria-expanded', 'false');
  }
});

function logout() {
  current = null;
  localStorage.removeItem(SESSION_KEY);
  showAuth();
  toast('You have logged out.');
}


/* ==========================================================================
   7. NAVIGATION & RENDERING
   ========================================================================== */
function go(p) {
  const me = user();
  if (!me) return showAuth();
  if (accountExpired(me) && ['send', 'receive', 'cashin', 'cashout'].includes(p)) {
    toast('Your unverified account has expired. Verify your account to continue.');
    p = 'verify';
  }
  page = p;
  $('#walletView')?.classList.remove('nav-open');

  const names = {
    dashboard: 'Overview',
    send: 'Send money',
    receive: 'Receive money',
    cashin: 'Cash in',
    cashout: 'Cash out',
    history: 'Transactions',
    profile: 'My profile',
    settings: 'Settings',
    notifications: 'Notifications',
    receipt: 'Transaction receipt',
    verify: 'Verify account'
  };

  $('#pageTitle').textContent = names[p] || 'Overview';
  $$('[data-page]').forEach(b => b.classList.toggle('active', b.dataset.page === p));
  render();
}

document.addEventListener('click', e => {
  const b = e.target.closest('[data-page]');
  if (b) {
    e.preventDefault();
    go(b.dataset.page);
  }
});

$('#mobileMenu').addEventListener('click', () => {
  $('#walletView').classList.toggle('nav-open');
});

function render() {
  const pages = {
    dashboard: dashboardPage,
    send: sendPage,
    receive: receivePage,
    cashin: cashinPage,
    cashout: cashoutPage,
    history: historyPage,
    profile: profilePage,
    settings: settingsPage,
    notifications: notificationsPage,
    receipt: receiptPage,
    verify: verifyPage
  };

  $('#pageContent').innerHTML = (pages[page] || dashboardPage)();
  paintIcons($('#pageContent'));
  $('#profileDropdown')?.classList.add('hidden');
  bindPage();
}


/* ==========================================================================
   8. PAGE TEMPLATES
   ========================================================================== */

/* ---- Shared template helpers ---- */
function pageHead(title, desc) {
  return `<div class="page-heading"><h3>${title}</h3><p>${desc}</p></div>`;
}

function field(label, name, placeholder, type = 'text', extra = '') {
  return `<div class="field"><label>${label}</label><input name="${name}" type="${type}" placeholder="${placeholder}" ${extra} required></div>`;
}

function dashStats(u, type) {
  return u.transactions.filter(t => t.type === type && t.status === 'Completed').reduce((s, t) => s + (t.amount || 0), 0);
}

function txRow(t) {
  const incoming = ['receive', 'cashin'].includes(t.type),
        label = {
          send: 'Sent to ' + (t.counterparty || 'wallet'),
          receive: 'Received from ' + (t.counterparty || 'wallet'),
          cashin: 'Cash in · ' + (t.method || 'Wallet'),
          cashout: 'Cash out · ' + (t.method || 'Wallet')
        }[t.type] || t.type;

  return `<div class="transaction-row"><div class="tx-icon ${incoming ? '' : 'out'}">${incoming ? '<svg data-icon="receive"></svg>' : '<svg data-icon="send"></svg>'}</div><div class="tx-info"><b>${escapeHtml(label)}</b><small>${new Date(t.time).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })} · ${t.ref}</small></div><div class="tx-amount ${incoming ? 'positive' : 'negative'}">${incoming ? '+' : '−'}${money(t.amount)}</div></div>`;
}

/* ---- Dashboard ---- */
function dashboardPage() {
  const u = user(),
        recent = u.transactions.slice().sort((a, b) => b.time.localeCompare(a.time)).slice(0, 5);

  return `<div class="welcome-row"><div><h3>Hey, ${escapeHtml(firstNameOf(u))}! 👋</h3><p>Here's what's happening with your wallet today.</p></div><span class="status-pill">● Account overview</span></div>

<div class="balance-card"><div class="balance-top"><span>AVAILABLE BALANCE</span><button type="button" class="balance-toggle" id="toggleBalance">${balanceHidden ? 'Show balance' : 'Hide balance'} ◉</button></div><div class="balance-amount">${balanceHidden ? '₱ ••••••' : money(u.balance)}</div><div class="balance-bottom"><div class="wallet-id">WALLET ID<b>${u.walletId}</b></div><span class="status-pill">${isVerified(u) ? '● Verified' : '● Unverified'}</span></div></div>
<div class="quick-actions"><button type="button" class="action-card" data-page="send"><span class="action-icon"><svg data-icon="send"></svg></span><span><b>Send money</b><small>Transfer to a friend</small></span></button><button type="button" class="action-card" data-page="cashin"><span class="action-icon"><svg data-icon="plus-circle"></svg></span><span><b>Cash in</b><small>Add funds</small></span></button><button type="button" class="action-card" data-page="cashout"><span class="action-icon"><svg data-icon="minus-circle"></svg></span><span><b>Cash out</b><small>Withdraw funds</small></span></button><button type="button" class="action-card" data-page="receive"><span class="action-icon"><svg data-icon="receive"></svg></span><span><b>Receive money</b><small>Share wallet details</small></span></button></div>
${limitsCard(u)}<div class="stats-grid"><div class="stat-card"><span class="stat-symbol"><svg data-icon="receive"></svg></span><small>Total received</small><strong>${money(dashStats(u, 'receive') + dashStats(u, 'send_received'))}</strong></div><div class="stat-card"><span class="stat-symbol"><svg data-icon="send"></svg></span><small>Total sent</small><strong>${money(dashStats(u, 'send'))}</strong></div><div class="stat-card"><span class="stat-symbol"><svg data-icon="plus-circle"></svg></span><small>Total cash in</small><strong>${money(dashStats(u, 'cashin'))}</strong></div><div class="stat-card"><span class="stat-symbol"><svg data-icon="minus-circle"></svg></span><small>Total cash out</small><strong>${money(dashStats(u, 'cashout'))}</strong></div></div>
<div class="panel"><div class="section-head"><h3>Recent transactions</h3><button type="button" data-page="history">View all →</button></div>${recent.length ? `<div class="transaction-list">${recent.map(txRow).join('')}</div>` : `<div class="empty"><strong>No transactions yet</strong>Your wallet activity will appear here.</div>`}</div>`;
}

/* ---- Send money ---- */
function sendPage() {
  return `${pageHead('Send money', 'Send funds to another E-CashBai account.') }<div class="content-grid"><form id="sendForm" class="form-panel"><h3>Transfer details</h3><p>Find a recipient and enter the amount to send.</p>${field('Recipient wallet ID, username, email or mobile', 'recipient', 'Search recipient details')}<button type="button" class="btn secondary scan-btn" id="scanQr"><svg data-icon="qr"></svg> Scan QR code</button><div id="recipientResult" class="callout">Recipient details will appear here after you enter an account.</div>${field('Amount (₱)', 'amount', '0.00', 'number', 'min="0.01" step="0.01"')}<div class="summary-box"><div class="summary-line"><span>Available balance</span><b>${money(user().balance)}</b></div><div class="summary-line"><span>Transfer fee</span><b>₱0.00</b></div><div class="summary-line total"><span>Total deduction</span><b id="sendTotal">₱0.00</b></div></div>${field('Transaction PIN', 'pin', 'Enter your 6-digit PIN', 'password', 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6"')}<button class="btn primary full" type="submit">Confirm and send <span>→</span></button></form><div class="form-panel"><h3>Before you send</h3><p>Keep these reminders in mind.</p><div class="callout">✦ Make sure the recipient details are correct before confirming.</div>${limitNote()}<div class="callout warn">This interface currently uses locally stored account data; connect a secure backend before handling real funds.</div></div></div>`;
}

/* ---- Cash in ---- */
function cashinPage() {
  return `${pageHead('Cash in', 'Add funds to your E-CashBai wallet.')}<div class="content-grid"><form id="cashinForm" class="form-panel"><h3>Add funds</h3><p>Choose a payment method and amount.</p>${field('Amount (₱)', 'amount', '0.00', 'number', 'min="0.01" step="0.01"')}<div class="field"><label>Payment method</label><select name="method"><option>Bank transfer</option><option>Debit / credit card</option><option>Over-the-counter</option></select></div><div class="summary-box"><div class="summary-line"><span>Transaction fee</span><b>₱0.00</b></div><div class="summary-line total"><span>Wallet will receive</span><b id="cashinTotal">₱0.00</b></div></div><button class="btn primary full">Add funds <span>→</span></button></form><div class="form-panel"><h3>Cash in, made simple</h3><p>Try the wallet's top-up flow.</p><div class="callout">Your wallet balance will update immediately after confirmation.</div>${limitNote()}<div class="callout warn">Payment-provider integration must be configured before real payments can be accepted.</div></div></div>`;
}

/* ---- Cash out ---- */
function cashoutPage() {
  return `${pageHead('Cash out', 'Withdraw funds from your wallet.')}<div class="content-grid"><form id="cashoutForm" class="form-panel"><h3>Withdraw funds</h3><p>Enter a destination label and withdrawal amount.</p>${field('Amount (₱)', 'amount', '0.00', 'number', 'min="0.01" step="0.01"')}${field('Destination account label', 'destination', 'e.g. Demo bank account / Cash pickup') }<div class="field"><label>Withdrawal method</label><select name="method"><option>Bank transfer</option><option>Over-the-counter</option></select></div><div class="summary-box"><div class="summary-line"><span>Available balance</span><b>${money(user().balance)}</b></div><div class="summary-line"><span>Transaction fee</span><b>₱0.00</b></div><div class="summary-line total"><span>Total deduction</span><b id="cashoutTotal">₱0.00</b></div></div>${field('Transaction PIN', 'pin', 'Enter your PIN', 'password', 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6"')}<button class="btn primary full">Confirm cash out <span>→</span></button></form><div class="form-panel"><h3>Withdrawal information</h3>${limitNote()}<div class="callout">Withdrawal completion requires a verified payment-provider integration.</div><div class="callout warn">Connect an authorized withdrawal provider before processing real payouts.</div></div></div>`;
}

/* ---- Receive money ---- */
function receivePage() {
  const u = user();
  return `${pageHead('Receive money', 'Share your wallet details so another user can find you.')}<div class="content-grid"><div class="form-panel receive-card"><h3>Your wallet details</h3><p>Use your wallet ID to receive wallet transfers.</p><div class="qr-box" id="qrBox">${qrBoxHtml(u, 0)}</div><p class="qr-caption" id="qrCaption">Anyone can scan this with E-CashBai! to send you money.</p><h3>${escapeHtml(u.name)}</h3><div class="wallet-code">${u.walletId}</div><p>@${escapeHtml(u.username)}</p><button type="button" id="copyWallet" class="btn primary">Copy wallet ID</button><button type="button" id="shareWallet" class="btn secondary">Share payment details</button><button type="button" id="downloadQr" class="btn outline">Save QR image</button></div><form id="requestForm" class="form-panel"><h3>Create a payment request</h3><p>Generate a simple request reference you can share.</p>${field('Optional amount (₱)', 'amount', 'Leave blank for any amount', 'number', 'min="0.01" step="0.01"')}<button class="btn primary full">Create request <span>→</span></button><div id="requestResult"></div><div class="callout">Add an amount to put it inside the QR code. The sender can then scan it from Send money.</div></form></div>`;
}

/* ---- Transaction history ---- */
function historyPage() {
  return `${pageHead('Transaction history', 'Review and filter your wallet activity.')}<div class="panel"><div class="toolbar"><input id="txSearch" placeholder="Search reference or counterparty..."><select id="txType"><option value="">All types</option><option value="send">Send</option><option value="receive">Receive</option><option value="cashin">Cash in</option><option value="cashout">Cash out</option></select><select id="txStatus"><option value="">All statuses</option><option>Completed</option><option>Pending</option><option>Failed</option></select><select id="txSort"><option value="new">Newest first</option><option value="old">Oldest first</option></select><input id="txDate" type="date" aria-label="Filter date"></div><div id="historyResults"></div></div>`;
}

function historyRows() {
  const u = user();
  let list = u.transactions.slice(),
      q = ($('#txSearch')?.value || '').toLowerCase(),
      type = $('#txType')?.value || '',
      status = $('#txStatus')?.value || '',
      date = $('#txDate')?.value || '';

  list = list.filter(t =>
    (!q || [t.ref, t.counterparty, t.method].join(' ').toLowerCase().includes(q)) &&
    (!type || t.type === type) &&
    (!status || t.status === status) &&
    (!date || t.time.slice(0, 10) === date)
  );

  list.sort((a, b) => $('#txSort')?.value === 'old' ? a.time.localeCompare(b.time) : b.time.localeCompare(a.time));

  $('#historyResults').innerHTML = list.length
    ? `<div class="table-wrap"><table class="tx-table"><thead><tr><th>TYPE / REF</th><th>COUNTERPARTY</th><th>DATE</th><th>AMOUNT</th><th>STATUS</th><th></th></tr></thead><tbody>${list.map(t => `<tr><td><b>${t.type.toUpperCase()}</b><br><small>${t.ref}</small></td><td>${escapeHtml(t.counterparty || t.method || '—')}</td><td>${new Date(t.time).toLocaleDateString('en-PH')}</td><td class="${['receive', 'cashin'].includes(t.type) ? 'positive' : 'negative'}">${money(t.amount)}</td><td><span class="status ${t.status.toLowerCase()}">${t.status}</span></td><td><button type="button" class="text-button" data-receipt="${t.id}">Receipt</button></td></tr>`).join('')}</tbody></table></div>`
    : `<div class="empty"><strong>No matching transactions</strong>Try changing your filters.</div>`;
}

/* ---- Profile ---- */
function profilePage() {
  const u = user(), np = nameParts(u), lock = isVerified(u) ? 'disabled' : '';
  return `${pageHead('My profile', 'View and update your basic account information.')}<div class="form-panel"><div class="profile-head"><div class="profile-head-main"><div class="avatar">${userInitials(u)}</div><div class="profile-identity"><h3>${escapeHtml(u.name)}</h3><p>@${escapeHtml(u.username)} · ${isVerified(u) ? 'Verified account' : 'Unverified account'}</p></div></div><div class="member-since"><small>Member since</small><b>${new Date(u.created).toLocaleDateString('en-PH')}</b></div></div><form id="profileForm"><div class="data-grid"><div class="field"><label>First name</label><input name="first" value="${escapeAttr(np.first)}" required ${lock}></div><div class="field"><label>Last name</label><input name="last" value="${escapeAttr(np.last)}" required ${lock}></div><div class="field"><label>Middle initial(s)</label><input name="middle" maxlength="3" value="${escapeAttr(u.middleInitial || '')}" ${lock}></div><div class="field"><label>Name extension</label><select name="ext" ${lock}>${NAME_EXTS.map(x => `<option value="${escapeAttr(x)}" ${x === (u.nameExt || '') ? 'selected' : ''}>${x || 'None'}</option>`).join('')}</select></div><div class="field"><label>Username</label><input value="${escapeAttr(u.username)}" disabled></div><div class="field"><label>Email</label><input name="email" type="email" value="${escapeAttr(u.email)}" required></div><div class="field"><label>Mobile number</label><input name="mobile" value="${escapeAttr(u.mobile)}" required></div><div class="field"><label>Complete address</label><input name="address" value="${escapeAttr(u.address || '')}" required></div><div class="field"><label>Birthdate</label><input value="${escapeAttr(u.birthDate || 'Not provided')}" disabled></div><div class="data-item wallet-id-profile"><small>Wallet ID</small><b>${escapeHtml(u.walletId)}</b></div></div>${isVerified(u) ? '<div class="callout">Name details are locked because your account is verified.</div>' : ''}<button class="btn primary profile-save">Save changes</button></form></div>`;
}

/* ---- Settings ---- */
function settingsPage() {
  const u = user();
  return `${pageHead('Settings', 'Manage your E-CashBai! account preferences.')}<div class="form-panel"><h3>Account preferences</h3><div class="switch-row"><div><b>Hide wallet balance</b><small>Mask your balance on the overview page.</small></div><input id="settingHide" class="switch" type="checkbox" ${u.settings.hideBalance ? 'checked' : ''}></div><div class="switch-row"><div><b>Notifications</b><small>Receive in-app activity notifications.</small></div><input id="settingNotify" class="switch" type="checkbox" ${u.settings.notifications ? 'checked' : ''}></div><div class="callout warn">Security reminder: account information is currently stored in this browser. A secure backend is required before production use.</div><button type="button" id="settingsLogout" class="btn danger">Log out</button></div>
<div class="content-grid" style="margin-top:20px">
<form id="passwordForm" class="form-panel" autocomplete="off"><h3>Change password</h3><p>Use at least 8 characters. You will stay logged in on this device.</p>
${field('Current password', 'current', 'Enter current password', 'password', 'autocomplete="current-password"')}
${field('New password', 'next', 'At least 8 characters', 'password', 'minlength="8" autocomplete="new-password"')}
${field('Confirm new password', 'confirm', 'Re-enter new password', 'password', 'minlength="8" autocomplete="new-password"')}
<button class="btn primary full" type="submit">Update password</button></form>
<form id="pinChangeForm" class="form-panel" autocomplete="off"><h3>Change transaction PIN</h3><p>Your 6-digit PIN confirms sending money and cash outs.</p>
${field('Current PIN', 'current', 'Enter current 6-digit PIN', 'password', 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off"')}
${field('New PIN', 'next', 'Enter new 6-digit PIN', 'password', 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off"')}
${field('Confirm new PIN', 'confirm', 'Re-enter new PIN', 'password', 'inputmode="numeric" pattern="[0-9]{6}" maxlength="6" autocomplete="off"')}
<button class="btn primary full" type="submit">Update PIN</button></form></div>`;
}

/* ---- Notifications ---- */
function notificationsPage() {
  const u = user();
  return `${pageHead('Notifications', 'Updates and activity from your wallet.')}<div class="panel"><div class="section-head"><h3>All notifications</h3><button type="button" id="markRead">Mark all as read</button></div>${u.notifications.length ? u.notifications.map(n => `<div class="notification-item ${n.read ? '' : 'unread'}"><div class="tx-icon">♧</div><div><b>${escapeHtml(n.title)}</b><p>${escapeHtml(n.message)}</p><small>${new Date(n.date).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}</small></div></div>`).join('') : `<div class="empty"><strong>You're all caught up</strong>No notifications yet.</div>`}</div>`;
}

/* ---- Receipt ---- */
function receiptPage() {
  const t = currentReceipt || user().transactions[0];
  if (!t) return `${pageHead('Receipt', 'No transaction selected.')}<div class="empty">Complete a transaction to view a receipt.</div>`;

  return `${pageHead('Transaction receipt', 'A record of your wallet activity.')}<div class="receipt"><div class="receipt-brand"><div class="brand-mark" style="margin:auto">₱</div><h2>E-CashBai!</h2><p>WALAY CASH? DON'T BE SHY, E-CASHBAI!</p></div><div class="receipt-amount"><small>${t.status.toUpperCase()}</small><strong>${money(t.amount)}</strong><small>${t.type.toUpperCase()} · ${new Date(t.time).toLocaleString('en-PH')}</small></div><div class="receipt-line"><span>Reference ID</span><b>${t.ref}</b></div><div class="receipt-line"><span>Transaction type</span><b>${t.type}</b></div><div class="receipt-line"><span>Account / Counterparty</span><b>${escapeHtml(t.counterparty || t.method || '—')}</b></div><div class="receipt-line"><span>Amount</span><b>${money(t.amount)}</b></div><div class="receipt-line"><span>Fee</span><b>${money(t.fee || 0)}</b></div><div class="receipt-line"><span>Status</span><b>${t.status}</b></div><p style="text-align:center;color:#8996a8;font-size:9px;margin:20px 0 0">ACCOUNT ACTIVITY RECORD · NOT A PAYMENT PROVIDER RECEIPT</p></div><div class="receipt-actions"><button type="button" id="printReceipt" class="btn primary">Print receipt</button><button type="button" id="backHistory" class="btn outline">Back to history</button></div>`;
}


/* ==========================================================================
   9. PAGE BINDINGS
   ========================================================================== */
function bindPage() {

  /* ---- Dashboard ---- */
  if (page === 'dashboard') $('#toggleBalance').onclick = () => { balanceHidden = !balanceHidden; render(); };

  /* ---- Verify account ---- */
  if (page === 'verify') bindVerify();

  /* ---- Send ---- */
  if (page === 'send') {
    const form = $('#sendForm'),
          rec = $('[name=recipient]', form),
          amt = $('[name=amount]', form);
    let found = null;

    function lookup() {
      const q = rec.value.trim().toLowerCase();
      found = readUsers().find(x => x.id !== current && [x.walletId, x.username, x.email, x.mobile].some(v => String(v || '').toLowerCase() === q));
      $('#recipientResult').textContent = found ? `Recipient found: ${found.name} · ${found.walletId}` : 'Enter an exact wallet ID, username, email, or mobile number for a registered user.';
      $('#recipientResult').className = 'callout' + (found ? '' : ' warn');
    }

    rec.addEventListener('input', lookup);
    amt.addEventListener('input', () => $('#sendTotal').textContent = money(toCents(amt.value) || 0));

    $('#scanQr').onclick = () => openQrScanner(text => {
      const q = parseQrPayload(text);
      if (!q) return toast('That is not an E-CashBai! wallet QR code.');
      if (q.wallet === user().walletId) return toast('You cannot send money to yourself.');
      rec.value = q.wallet;
      lookup();
      if (!found) return toast('No registered account matches that QR code.');
      if (q.amount) {
        amt.value = (q.amount / 100).toFixed(2);
        amt.dispatchEvent(new Event('input'));
      }
      toast('QR code scanned: ' + found.name);
    });

    form.onsubmit = e => {
      e.preventDefault();
      lookup();
      const cents = toCents(amt.value),
            pin = $('[name=pin]', form).value;

      if (!found) return toast('Please enter a valid recipient.');
      if (!cents || cents <= 0) return toast('Enter a valid amount.');
      if (cents > 100000000) return toast('The maximum transfer is ₱1,000,000.');
      if (cents > user().balance) return toast('Insufficient wallet balance.');
      if (pin !== user().pin) return toast('Incorrect transaction PIN.');

      const sendErr = limitError(user(), 'send', cents);
      if (sendErr) return toast(sendErr);
      if (limitError(found, 'receive', cents)) return toast('This recipient cannot receive that amount right now. Try a smaller amount.');

      const sender = user(),
            recipient = readUsers().find(x => x.id === found.id),
            time = new Date().toISOString(),
            ref = uid('TXN'),
            amount = cents;

      if (!recipient) return toast('Recipient account could not be found.');

      updateUser(u => {
        u.balance -= amount;
        u.transactions.unshift({ id: uid(), ref, type: 'send', counterparty: recipient.name, amount, fee: 0, status: 'Completed', time });
        addNotification(u, 'Money sent', `You sent ${money(amount)} to ${recipient.name}.`);
      });

      const users = readUsers(),
            ri = users.findIndex(x => x.id === recipient.id);
      users[ri].balance += amount;
      users[ri].transactions.unshift({ id: uid(), ref, type: 'receive', counterparty: sender.name, amount, fee: 0, status: 'Completed', time });
      addNotification(users[ri], 'Money received', `You received ${money(amount)} from ${sender.name}.`);
      saveUsers(users);

      currentReceipt = user().transactions[0];
      go('receipt');
      toast('Transfer completed successfully!');
    };
  }

  /* ---- Cash in ---- */
  if (page === 'cashin') {
    const f = $('#cashinForm'),
          a = $('[name=amount]', f);

    a.oninput = () => $('#cashinTotal').textContent = money(toCents(a.value) || 0);

    f.onsubmit = e => {
      e.preventDefault();
      const amount = toCents(a.value);
      if (!amount || amount <= 0 || amount > 100000000) return toast('Enter a valid amount (maximum ₱1,000,000).');
      const limitErr = limitError(user(), 'cashin', amount);
      if (limitErr) return toast(limitErr);
      const method = $('[name=method]', f).value;
      completeOwnTx('cashin', amount, method);
      toast('Cash in completed!');
      go('receipt');
    };
  }

  /* ---- Cash out ---- */
  if (page === 'cashout') {
    const f = $('#cashoutForm'),
          a = $('[name=amount]', f);

    a.oninput = () => $('#cashoutTotal').textContent = money(toCents(a.value) || 0);

    f.onsubmit = e => {
      e.preventDefault();
      const amount = toCents(a.value),
            pin = $('[name=pin]', f).value;

      if (!amount || amount <= 0) return toast('Enter a valid amount.');
      if (amount > 100000000) return toast('The maximum cash out is ₱1,000,000.');
      if (amount > user().balance) return toast('Insufficient wallet balance.');
      if (pin !== user().pin) return toast('Incorrect transaction PIN.');

      const limitErr = limitError(user(), 'cashout', amount);
      if (limitErr) return toast(limitErr);

      const dest = $('[name=destination]', f).value.trim();
      if (dest.length < 3) return toast('Enter a valid destination label.');

      completeOwnTx('cashout', amount, $('[name=method]', f).value + ' · ' + dest);
      toast('Cash out completed!');
      go('receipt');
    };
  }

  /* ---- Receive ---- */
  if (page === 'receive') {
    const u = user();

    $('#copyWallet').onclick = () => copyText(u.walletId);
    $('#shareWallet').onclick = () => copyText(`E-CashBai! payment details\\nName: ${u.name}\\nUsername: @${u.username}\\nWallet ID: ${u.walletId}`);
    $('#downloadQr').onclick = () => downloadQr('ecashbai-' + u.walletId + '.png');

    $('#requestForm').onsubmit = e => {
      e.preventDefault();
      const amount = toCents($('[name=amount]', e.currentTarget).value);
      $('#qrBox').innerHTML = qrBoxHtml(u, amount);
      $('#qrCaption').textContent = amount ? `This QR code asks for ${money(amount)}.` : 'Anyone can scan this with E-CashBai! to send you money.';
      $('#requestResult').innerHTML = `<div class="callout">Request reference: <b>${uid('REQ')}</b><br>${amount ? `Requested amount: <b>${money(amount)}</b>` : 'Amount: Any amount'}<br>Let the sender scan the QR code above, or share your wallet ID.</div>`;
    };
  }

  /* ---- History ---- */
  if (page === 'history') {
    ['txSearch', 'txType', 'txStatus', 'txSort', 'txDate'].forEach(id => $('#' + id).addEventListener('input', historyRows));
    historyRows();
    $$('[data-receipt]').forEach(b => b.onclick = () => openReceipt(b.dataset.receipt));
  }

  /* ---- Profile ---- */
  if (page === 'profile') $('#profileForm').onsubmit = e => {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
          email = f.get('email').trim().toLowerCase(),
          locked = isVerified(user());

    if (readUsers().some(x => x.id !== current && x.email === email)) return toast('That email is already in use.');

    let first, last, middle, ext;
    if (locked) {
      const n = nameParts(user());
      first = n.first; last = n.last; middle = user().middleInitial || ''; ext = user().nameExt || '';
    } else {
      first = cleanName(f.get('first'));
      last = cleanName(f.get('last'));
      middle = String(f.get('middle') || '').replace(/[^A-Za-z]/g, '').toUpperCase();
      ext = f.get('ext') || '';
      if (!NAME_RE.test(first) || !NAME_RE.test(last)) return toast('Enter a valid first and last name (letters only).');
    }

    const mobile = normalizeMobile(f.get('mobile'));
    if (!mobile) return toast('Enter a valid mobile number, for example 09XXXXXXXXX.');
    if (readUsers().some(x => x.id !== current && x.mobile && normalizeMobile(x.mobile) === mobile)) return toast('That mobile number is already in use.');

    updateUser(u => {
      u.firstName = first;
      u.lastName = last;
      u.middleInitial = middle;
      u.nameExt = ext;
      u.name = fullName(u);
      u.email = email;
      u.mobile = mobile;
      u.address = f.get('address').trim();
      addNotification(u, 'Profile updated', 'Your profile information was updated.');
    });

    showWallet();
    go('profile');
    toast('Profile updated successfully.');
  };

  /* ---- Settings ---- */
  if (page === 'settings') {
    $('#settingHide').onchange = e => {
      updateUser(u => u.settings.hideBalance = e.target.checked);
      balanceHidden = e.target.checked;
      toast('Preference saved.');
    };
    $('#settingNotify').onchange = e => {
      updateUser(u => u.settings.notifications = e.target.checked);
      toast('Preference saved.');
    };
    $('#settingsLogout').onclick = logout;

    /* Change password */
    $('#passwordForm').onsubmit = e => {
      e.preventDefault();
      const f = e.currentTarget,
            cur = $('[name=current]', f).value,
            next = $('[name=next]', f).value,
            conf = $('[name=confirm]', f).value;
      if (cur !== user().password) return toast('Current password is incorrect.');
      if (next.length < 8) return toast('New password must contain at least 8 characters.');
      if (next === cur) return toast('New password must be different from your current password.');
      if (next !== conf) return toast('New passwords do not match.');
      const ok = updateUser(u => {
        u.password = next;
        addNotification(u, 'Password changed', 'Your account password was changed.');
      });
      if (!ok) return toast('Could not save your new password. Browser storage may be full.');
      f.reset();
      refreshChrome();
      toast('Password updated successfully.');
    };

    /* Change transaction PIN */
    $('#pinChangeForm').onsubmit = e => {
      e.preventDefault();
      const f = e.currentTarget,
            cur = $('[name=current]', f).value,
            next = $('[name=next]', f).value,
            conf = $('[name=confirm]', f).value;
      if (cur !== user().pin) return toast('Current PIN is incorrect.');
      if (!/^[0-9]{6}$/.test(next)) return toast('New PIN must contain exactly 6 digits.');
      if (weakPin(next)) return toast('Choose a PIN that is not one repeated digit or a simple sequence.');
      if (next === cur) return toast('New PIN must be different from your current PIN.');
      if (next !== conf) return toast('New PINs do not match.');
      const ok = updateUser(u => {
        u.pin = next;
        addNotification(u, 'Transaction PIN changed', 'Your transaction PIN was changed.');
      });
      if (!ok) return toast('Could not save your new PIN. Browser storage may be full.');
      f.reset();
      refreshChrome();
      toast('Transaction PIN updated successfully.');
    };
  }

  /* ---- Notifications ---- */
  if (page === 'notifications') $('#markRead').onclick = () => {
    updateUser(u => u.notifications.forEach(n => n.read = true));
    showWallet();
    go('notifications');
  };

  /* ---- Receipt ---- */
  if (page === 'receipt') {
    $('#printReceipt').onclick = () => window.print();
    $('#backHistory').onclick = () => go('history');
  }
}


/* ==========================================================================
   10. TRANSACTION HELPERS
   ========================================================================== */
function completeOwnTx(type, amount, method) {
  const t = {
    id: uid(),
    ref: uid('TXN'),
    type,
    counterparty: method,
    method,
    amount,
    fee: 0,
    status: 'Completed',
    time: new Date().toISOString()
  };

  updateUser(u => {
    u.balance += type === 'cashin' ? amount : -amount;
    u.transactions.unshift(t);
    addNotification(
      u,
      type === 'cashin' ? 'Cash in completed' : 'Cash out completed',
      `${money(amount)} ${type === 'cashin' ? 'was added to' : 'was withdrawn from'} your wallet.`
    );
  });

  currentReceipt = t;
}

function openReceipt(id) {
  currentReceipt = user().transactions.find(t => t.id === id);
  go('receipt');
}


/* ==========================================================================
   11. INIT
   ========================================================================== */
const saved = localStorage.getItem(SESSION_KEY);
if (saved && readUsers().some(u => u.id === saved)) {
  current = saved;
  showWallet();
} else {
  showAuth();
}