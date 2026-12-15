/* ==========================================================================
   E-CashBai! Wallet - verification.js
   Account verification, age rules, unverified-account limits, address
   cascade (PSGC), modal dialogs.

   Loaded BEFORE app.js. It only defines functions/constants; everything it
   needs from app.js ($, user(), toast(), money(), ...) is looked up when a
   function is called, not when this file loads.

   Sections:
     1. Modal dialogs
     2. Unverified-account rules (90 days, limits)
     3. Reusable form pieces (names, ID, image upload)
     4. Philippine address cascade (province > city > barangay)
     5. Verify account page
     6. Parent / guardian consent (ages 16-17)
     7. Identity check (simulated) and saving the result
     8. Terms and Conditions
   ========================================================================== */


/* ==========================================================================
   1. MODAL DIALOGS
   ========================================================================== */
let modalCleanup = null;

function openModal(html, opts = {}) {
  const m = $('#modal'), c = $('#modalCard');
  c.innerHTML = html;
  paintIcons(c);
  m.classList.remove('hidden');
  document.body.classList.add('modal-open');
  modalCleanup = opts.onClose || null;
  return c;
}

function closeModal() {
  const m = $('#modal');
  if (!m || m.classList.contains('hidden')) return;
  m.classList.add('hidden');
  $('#modalCard').innerHTML = '';
  document.body.classList.remove('modal-open');
  const fn = modalCleanup;
  modalCleanup = null;
  if (fn) fn();
}

document.addEventListener('keydown', e => { if (e.key === 'Escape') closeModal(); });
document.addEventListener('click', e => { if (e.target && e.target.id === 'modal') closeModal(); });


/* ==========================================================================
   2. UNVERIFIED-ACCOUNT RULES
   ========================================================================== */
const UNVERIFIED_DAYS = 90;

// Amounts are in centavos (same as the rest of the app).
const UNVERIFIED_LIMITS = {
  perDay: 5,                 // transactions per day
  perMonth: 25,              // transactions per month
  monthlyAmount: 1000000     // PHP 10,000 total sent + received + cash in + cash out per month
};

function isVerified(u) {
  return !!u && u.verification && u.verification.status === 'verified';
}

function daysLeft(u) {
  const end = new Date(u.created).getTime() + UNVERIFIED_DAYS * 864e5;
  return Math.max(0, Math.ceil((end - Date.now()) / 864e5));
}

function accountExpired(u) {
  return !isVerified(u) && daysLeft(u) <= 0;
}

const sameDay = (a, b) => a.toDateString() === b.toDateString();
const sameMonth = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth();

/* What the account has used so far.
   day / month = transactions the user started (send, cash in, cash out).
   volume      = every peso that moved this month (sent + received + cash in + cash out). */
function usage(u) {
  const now = new Date();
  let day = 0, month = 0, volume = 0;
  (u.transactions || []).forEach(t => {
    if (t.status !== 'Completed') return;
    const d = new Date(t.time);
    if (!sameMonth(d, now)) return;
    volume += t.amount || 0;
    if (t.type !== 'receive') {
      month++;
      if (sameDay(d, now)) day++;
    }
  });
  return { day, month, volume };
}

/* Returns '' when allowed, otherwise the message to show.
   type: 'send' | 'cashin' | 'cashout' | 'receive' */
function limitError(u, type, amount) {
  if (isVerified(u)) return '';
  if (accountExpired(u)) return 'Your unverified account has expired. Verify your account to continue.';
  const L = UNVERIFIED_LIMITS, us = usage(u);
  if (type !== 'receive') {
    if (us.day >= L.perDay) return `Daily limit reached: unverified accounts can make ${L.perDay} transactions per day.`;
    if (us.month >= L.perMonth) return `Monthly limit reached: unverified accounts can make ${L.perMonth} transactions per month.`;
  }
  if (us.volume + amount > L.monthlyAmount) {
    const left = Math.max(0, L.monthlyAmount - us.volume);
    return `This would pass the ${money(L.monthlyAmount)} monthly limit for unverified accounts. Remaining this month: ${money(left)}.`;
  }
  return '';
}

function limitNote() {
  const u = user();
  if (!u || isVerified(u)) return '';
  const us = usage(u), L = UNVERIFIED_LIMITS;
  return `<div class="callout warn"><b>Unverified account limits</b><br>Today: ${us.day}/${L.perDay} transactions · This month: ${us.month}/${L.perMonth} transactions · Money moved this month: ${money(us.volume)} of ${money(L.monthlyAmount)}. <button type="button" class="text-button inline" data-page="verify">Verify account</button></div>`;
}

function meter(label, value, max, text) {
  const pct = Math.min(100, Math.round((value / max) * 100));
  return `<div class="meter"><div class="meter-top"><span>${label}</span><b>${text}</b></div><div class="meter-bar"><i class="${pct >= 100 ? 'full' : ''}" style="width:${pct}%"></i></div></div>`;
}

function limitsCard(u) {
  if (isVerified(u)) return '';
  const us = usage(u), L = UNVERIFIED_LIMITS, left = daysLeft(u);
  const expired = left <= 0;
  return `<div class="panel limits-card"><div class="section-head"><h3>Account limits</h3><span class="status ${expired ? 'failed' : 'pending'}">${expired ? 'Expired' : 'Unverified · ' + left + ' day' + (left === 1 ? '' : 's') + ' left'}</span></div>
${expired ? '<div class="callout warn">Your 90-day unverified period has ended. Verify your account to keep using your wallet.</div>' : ''}
${meter('Transactions today', us.day, L.perDay, us.day + ' / ' + L.perDay)}
${meter('Transactions this month', us.month, L.perMonth, us.month + ' / ' + L.perMonth)}
${meter('Money moved this month', us.volume, L.monthlyAmount, money(us.volume) + ' / ' + money(L.monthlyAmount))}
<button type="button" class="btn primary verify-cta" data-page="verify">Verify account to remove limits</button></div>`;
}

/* Pop-up shown once each time an unverified account is opened. */
function showUnverifiedPopup() {
  const u = user();
  if (!u) return;
  const left = daysLeft(u);
  const sub = left > 0
    ? `${left} day${left === 1 ? '' : 's'} left on your unverified account.`
    : 'Your 90 days have ended. Verify your account to keep using your wallet.';
  openModal(`<div class="modal-icon warn"><svg data-icon="shield"></svg></div>
<h3>Unverified account</h3>
<p>Unverified account will only be valid for use for 90 days. Verify your account to access all features.</p>
<p class="modal-sub">${sub}</p>
<div class="modal-actions"><button type="button" class="btn primary" id="popupVerify">Verify account</button><button type="button" class="btn outline" id="popupLater">Maybe later</button></div>`);
  $('#popupVerify').onclick = () => { closeModal(); go('verify'); };
  $('#popupLater').onclick = closeModal;
}

function maybeShowUnverifiedPopup() {
  const u = user();
  if (!u || isVerified(u) || unverifiedPopupShown) return;
  unverifiedPopupShown = true;
  showUnverifiedPopup();
}


/* ==========================================================================
   3. REUSABLE FORM PIECES
   ========================================================================== */
const NAME_EXTS = ['', 'Jr.', 'Sr.', 'II', 'III', 'IV', 'V'];

const ID_TYPES = [
  'PhilSys National ID', 'Passport', "Driver's License", 'UMID', 'SSS ID',
  'PRC ID', 'Postal ID', "Voter's ID", 'PhilHealth ID', 'TIN ID'
];

// For college students who have no other valid ID. Not offered to a parent / guardian.
const STUDENT_ID = 'Student ID (school-issued)';

const wait = ms => new Promise(r => setTimeout(r, ms));

function nameFields(p, v = {}) {
  return `<div class="form-grid">
<div class="field"><label>First name</label><input name="${p}first" required autocomplete="off" value="${escapeAttr(v.first || '')}" placeholder="First name"></div>
<div class="field"><label>Last name</label><input name="${p}last" required autocomplete="off" value="${escapeAttr(v.last || '')}" placeholder="Last name"></div>
<div class="field"><label>Middle name</label><input name="${p}middle" autocomplete="off" value="${escapeAttr(v.middle || '')}" placeholder="Middle name (optional)"></div>
<div class="field"><label>Name extension</label><select name="${p}ext">${NAME_EXTS.map(x => `<option value="${escapeAttr(x)}" ${x === (v.ext || '') ? 'selected' : ''}>${x || 'None (Sr., Jr., etc.)'}</option>`).join('')}</select></div>
</div>`;
}

function readName(form, p) {
  const g = n => $(`[name="${p}${n}"]`, form)?.value || '';
  return { first: cleanName(g('first')), last: cleanName(g('last')), middle: cleanName(g('middle')), ext: g('ext') };
}

function nameError(n) {
  if (!NAME_RE.test(n.first) || !NAME_RE.test(n.last)) return 'Enter a valid first and last name (letters only).';
  if (n.middle && !NAME_RE.test(n.middle)) return 'Middle name can only contain letters.';
  return '';
}

/* Name parts for accounts, including accounts created before the name was split. */
function nameParts(u) {
  if (u.firstName || u.lastName) return { first: u.firstName || '', last: u.lastName || '', middle: u.middleName || '', ext: u.nameExt || '' };
  const w = String(u.name || '').trim().split(/\s+/);
  return { first: w[0] || '', last: w.length > 1 ? w[w.length - 1] : '', middle: '', ext: '' };
}

function idFields(p, allowStudent = true) {
  const types = allowStudent ? [...ID_TYPES, STUDENT_ID] : ID_TYPES;
  return `<div class="form-section"><h4>Valid ID</h4><div class="form-grid">
<div class="field"><label>ID type</label><select name="${p}idType" required><option value="">Select ID type</option>${types.map(t => `<option>${escapeHtml(t)}</option>`).join('')}</select>${allowStudent ? '<small class="field-hint">No other ID? College students can choose Student ID. It must be a current, school-issued ID with your photo and name.</small>' : ''}</div>
<div class="field"><label>ID number</label><input name="${p}idNumber" required minlength="5" maxlength="30" autocomplete="off" placeholder="Enter ID number"></div>
<div class="field wide"><label>Upload a clear photo of the ID (front)</label><input type="file" name="${p}idFile" accept="image/*" required><div class="id-preview hidden" data-preview="${p}"></div><small class="field-hint">Photo or scan. Make sure all details are readable.</small></div>
</div></div>`;
}

function bindIdPreview(form, p) {
  const input = $(`[name="${p}idFile"]`, form), box = $(`[data-preview="${p}"]`, form);
  let url = null;
  input.addEventListener('change', () => {
    if (url) URL.revokeObjectURL(url);
    const file = input.files[0];
    if (!file || !/^image\//.test(file.type)) { box.classList.add('hidden'); box.innerHTML = ''; return; }
    url = URL.createObjectURL(file);
    box.innerHTML = `<img src="${url}" alt="ID preview">`;
    box.classList.remove('hidden');
  });
}

/* Shrinks the ID photo so it fits in browser storage. */
function readImage(file, max = 900) {
  return new Promise((resolve, reject) => {
    if (!file) return reject(new Error('Upload a photo of your valid ID.'));
    if (!/^image\//.test(file.type)) return reject(new Error('The ID must be an image file.'));
    if (file.size > 10 * 1024 * 1024) return reject(new Error('The image is too large (maximum 10 MB).'));
    const url = URL.createObjectURL(file), img = new Image();
    img.onload = () => {
      const s = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
      c.width = Math.round(img.width * s);
      c.height = Math.round(img.height * s);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.7));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('That image could not be read.')); };
    img.src = url;
  });
}

function maskId(n) {
  const s = String(n).trim();
  return '•'.repeat(Math.max(0, s.length - 4)) + s.slice(-4);
}

function setFormError(id, msg) {
  const el = $('#' + id);
  if (!el) return false;
  el.textContent = msg || '';
  el.classList.toggle('hidden', !msg);
  return false;
}


/* ==========================================================================
   4. PHILIPPINE ADDRESS CASCADE
   Country (Philippines) > Province > City/Municipality > Barangay
   Data comes from the public PSGC API. If it cannot be reached, the three
   dropdowns turn into plain text boxes so the form still works.
   ========================================================================== */
const PSGC_BASE = 'https://psgc.gitlab.io/api';
const NCR_REGION = '130000000';
const psgcCache = {};

async function psgcGet(path) {
  if (psgcCache[path]) return psgcCache[path];
  const r = await fetch(PSGC_BASE + path);
  if (!r.ok) throw new Error('PSGC ' + r.status);
  const data = await r.json();
  if (!Array.isArray(data)) throw new Error('PSGC bad response');
  psgcCache[path] = data;
  return data;
}

const byName = (a, b) => a.name.localeCompare(b.name);
const toItems = list => {
  const seen = new Set();
  return list.filter(x => x && x.code && x.name && !seen.has(x.code) && seen.add(x.code)).map(x => ({ code: x.code, name: x.name })).sort(byName);
};

async function loadProvinces() {
  const list = toItems(await psgcGet('/provinces.json'));
  return [{ code: 'NCR', name: 'Metro Manila (NCR)' }, ...list];
}
async function loadCities(province) {
  return toItems(await psgcGet(province === 'NCR' ? `/regions/${NCR_REGION}/cities-municipalities.json` : `/provinces/${province}/cities-municipalities.json`));
}
async function loadBarangays(city) {
  return toItems(await psgcGet(`/cities-municipalities/${city}/barangays.json`));
}

function addressFields(p) {
  return `<div class="form-section"><h4>Address</h4><div class="form-grid">
<div class="field"><label>Country</label><select name="${p}country" disabled><option>Philippines</option></select></div>
<div class="field" data-addr="province"><label>Province</label><select name="${p}province" required disabled><option value="">Loading provinces…</option></select></div>
<div class="field" data-addr="city"><label>City / municipality</label><select name="${p}city" required disabled><option value="">Select province first</option></select></div>
<div class="field" data-addr="barangay"><label>Barangay</label><select name="${p}barangay" required disabled><option value="">Select city / municipality first</option></select></div>
<div class="field wide"><label>House number and street name</label><input name="${p}street" required minlength="3" autocomplete="off" placeholder="e.g. 123 Rizal Street"></div>
</div><div class="callout warn hidden" data-addr-note>The Philippine address list could not be loaded (check your internet connection). Please type your province, city / municipality and barangay instead.</div></div>`;
}

function addressManual(root, p) {
  [['province', 'Province'], ['city', 'City / municipality'], ['barangay', 'Barangay']].forEach(([k, label]) => {
    const w = $(`[data-addr="${k}"]`, root);
    if (w) w.innerHTML = `<label>${label}</label><input name="${p}${k}" required autocomplete="off" placeholder="${label}">`;
  });
  $('[data-addr-note]', root)?.classList.remove('hidden');
}

async function bindAddress(root, p) {
  const sel = n => $(`[name="${p}${n}"]`, root);
  const prov = sel('province'), city = sel('city'), brgy = sel('barangay');
  const fill = (el, items, placeholder) => {
    el.innerHTML = `<option value="">${placeholder}</option>` + items.map(i => `<option value="${escapeAttr(i.code)}">${escapeHtml(i.name)}</option>`).join('');
    el.disabled = !items.length;
  };
  const reset = (el, placeholder) => { el.innerHTML = `<option value="">${placeholder}</option>`; el.disabled = true; };

  try {
    fill(prov, await loadProvinces(), 'Select province');
  } catch {
    return addressManual(root, p);
  }

  prov.onchange = async () => {
    reset(city, 'Select city / municipality');
    reset(brgy, 'Select city / municipality first');
    if (!prov.value) return;
    city.innerHTML = '<option value="">Loading…</option>';
    try { fill(city, await loadCities(prov.value), 'Select city / municipality'); }
    catch { addressManual(root, p); }
  };

  city.onchange = async () => {
    reset(brgy, 'Select barangay');
    if (!city.value) return;
    brgy.innerHTML = '<option value="">Loading…</option>';
    try { fill(brgy, await loadBarangays(city.value), 'Select barangay'); }
    catch { addressManual(root, p); }
  };
}

function readAddress(form, p) {
  const get = n => {
    const el = $(`[name="${p}${n}"]`, form);
    if (!el) return { name: '', code: '' };
    if (el.tagName === 'SELECT') return { name: el.value ? el.selectedOptions[0].textContent.trim() : '', code: el.value };
    return { name: el.value.trim(), code: '' };
  };
  const pr = get('province'), ci = get('city'), ba = get('barangay');
  return {
    country: 'Philippines',
    province: pr.name, provinceCode: pr.code,
    city: ci.name, cityCode: ci.code,
    barangay: ba.name, barangayCode: ba.code,
    street: ($(`[name="${p}street"]`, form)?.value || '').trim()
  };
}

function addressError(a) {
  if (!a.province) return 'Select a province.';
  if (!a.city) return 'Select a city or municipality.';
  if (!a.barangay) return 'Select a barangay.';
  if (a.street.length < 3) return 'Enter your house number and street name.';
  return '';
}

function addressText(a) {
  return [a.street, a.barangay, a.city, a.province, a.country].filter(Boolean).join(', ');
}


/* ==========================================================================
   5. VERIFY ACCOUNT PAGE
   ========================================================================== */
let verifyState = { step: 'form', draft: null };

function resetVerifyState() {
  verifyState = { step: 'form', draft: null };
}

function verifyPage() {
  const u = user();
  const head = pageHead('Verify account', 'Confirm your identity to remove the limits on your wallet.');
  if (isVerified(u)) return head + verifiedPanel(u);
  if (verifyState.step === 'processing') return head + processingPanel();
  if (verifyState.step === 'parent') return head + parentPanel();
  return head + verifyFormPanel(u);
}

function verifyInfoPanel() {
  return `<div class="form-panel"><h3>How verification works</h3><p>What happens depends on your age.</p>
<div class="callout"><b>18 and above</b><br>Your ID is checked automatically right after you submit.</div>
<div class="callout"><b>16 to 17</b><br>A parent or guardian must fill out a consent form with their own details and valid ID.</div>
<div class="callout"><b>15 and below</b><br>Not allowed to use E-CashBai! The minimum age is 16.</div>
<div class="callout warn">Demo mode: the ID check is simulated. Connect an identity verification (eKYC) service before using this with real customers.</div></div>`;
}

function verifyFormPanel(u) {
  const n = nameParts(u);
  return `<div class="content-grid"><form id="verifyForm" class="form-panel"><h3>Your details</h3><p>Enter your details exactly as they appear on your valid ID.</p>
${nameFields('v_', n)}
<div class="field"><label>Birthdate</label><input type="date" name="v_birth" required min="1900-01-01" max="${localISO()}" value="${escapeAttr(u.birthDate || '')}"><small class="form-error hidden" id="verifyBirthError"></small></div>
${addressFields('v_')}
${idFields('v_')}
<p class="form-error hidden" id="verifyError"></p>
<button class="btn primary full" type="submit">Submit for verification <span>→</span></button></form>${verifyInfoPanel()}</div>`;
}

function bindVerify() {
  const u = user();
  if (isVerified(u) || verifyState.step === 'processing') return;
  if (verifyState.step === 'parent') return bindParent();

  const form = $('#verifyForm');
  bindAddress(form, 'v_');
  bindIdPreview(form, 'v_');

  $('[name=v_birth]', form).addEventListener('input', e => {
    setFormError('verifyBirthError', e.target.value ? birthDateError(e.target.value, 'verify an account') : '');
  });

  form.onsubmit = async e => {
    e.preventDefault();
    setFormError('verifyError', '');
    const name = readName(form, 'v_'),
          birth = $('[name=v_birth]', form).value,
          address = readAddress(form, 'v_'),
          idType = $('[name=v_idType]', form).value,
          idNumber = $('[name=v_idNumber]', form).value.trim(),
          file = $('[name=v_idFile]', form).files[0];

    const nErr = nameError(name);
    if (nErr) return setFormError('verifyError', nErr);

    const bErr = birthDateError(birth, 'verify an account');
    setFormError('verifyBirthError', bErr);
    if (bErr) return toast(bErr);

    const me = user();
    if (me.birthDate && me.birthDate !== birth) return setFormError('verifyError', 'The birthdate must match the one you used to create your account.');

    const aErr = addressError(address);
    if (aErr) return setFormError('verifyError', aErr);
    if (!idType) return setFormError('verifyError', 'Select the type of ID you are uploading.');
    if (idNumber.length < 5) return setFormError('verifyError', 'Enter your ID number.');

    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    let idImage;
    try { idImage = await readImage(file); }
    catch (ex) { btn.disabled = false; return setFormError('verifyError', ex.message); }

    const draft = { name, birth, address, idType, idNumber, idImage, age: calcAge(birth) };
    verifyState.draft = draft;

    if (draft.age < 18) {            // 16-17: needs a parent / guardian
      verifyState.step = 'parent';
      render();
      window.scrollTo(0, 0);
    } else {                          // 18+: straight to the identity check
      startIdentityCheck(draft, null);
    }
  };
}

function verifiedPanel(u) {
  const v = u.verification, n = v.legalName || nameParts(u);
  const nm = [n.first, n.middle, n.last, n.ext].filter(Boolean).join(' ');
  const addr = v.address ? addressText(v.address) : u.address || '—';
  return `<div class="content-grid"><div class="form-panel verified-panel"><div class="modal-icon ok"><svg data-icon="shield"></svg></div><h3>Your account is verified</h3><p>All limits have been removed and every feature is available.</p>
<div class="data-grid"><div class="data-item"><small>Name</small><b>${escapeHtml(nm)}</b></div><div class="data-item"><small>Birthdate</small><b>${escapeHtml(u.birthDate || '—')}</b></div><div class="data-item"><small>ID</small><b>${escapeHtml(v.idType || '—')} · ${escapeHtml(v.idMasked || '')}</b></div><div class="data-item"><small>Verified on</small><b>${new Date(v.verifiedAt).toLocaleDateString('en-PH')}</b></div><div class="data-item wide"><small>Address</small><b>${escapeHtml(addr)}</b></div></div>
${v.isMinor ? '<div class="callout">This account was verified with parent / guardian consent.</div>' : ''}
<button type="button" class="btn primary" data-page="dashboard">Back to overview</button></div></div>`;
}


/* ==========================================================================
   6. PARENT / GUARDIAN CONSENT (ages 16-17)
   ========================================================================== */
function parentPanel() {
  const d = verifyState.draft;
  return `<div class="content-grid"><form id="parentForm" class="form-panel"><h3>Parent / guardian consent</h3><p>You are ${d.age}, so a parent or legal guardian must fill out this form with their own details and valid ID.</p>
<div class="callout">Please hand this device to your parent or guardian before continuing.</div>
${nameFields('p_')}
<div class="form-grid"><div class="field"><label>Relationship to the account holder</label><select name="p_relation" required><option value="">Select relationship</option><option>Mother</option><option>Father</option><option>Legal guardian</option><option>Other</option></select></div>
<div class="field"><label>Birthdate</label><input type="date" name="p_birth" required min="1900-01-01" max="${localISO()}"></div></div>
${addressFields('p_')}
${idFields('p_', false)}
<div class="check-row"><input type="checkbox" id="p_consent" name="p_consent" required><label for="p_consent">I consent to the account holder using E-CashBai! and I agree to the <button type="button" class="text-button inline" id="openTerms">Terms and Conditions</button>.</label></div>
<p class="form-error hidden" id="parentError"></p>
<div class="receipt-actions"><button type="button" class="btn outline" id="parentBack">Back</button><button class="btn primary" type="submit">Submit consent form</button></div></form>${verifyInfoPanel()}</div>`;
}

function bindParent() {
  const form = $('#parentForm');
  bindAddress(form, 'p_');
  bindIdPreview(form, 'p_');
  $('#openTerms').onclick = openTerms;
  $('#parentBack').onclick = () => { verifyState.step = 'form'; render(); };

  form.onsubmit = async e => {
    e.preventDefault();
    setFormError('parentError', '');
    const name = readName(form, 'p_'),
          birth = $('[name=p_birth]', form).value,
          relation = $('[name=p_relation]', form).value,
          address = readAddress(form, 'p_'),
          idType = $('[name=p_idType]', form).value,
          idNumber = $('[name=p_idNumber]', form).value.trim(),
          file = $('[name=p_idFile]', form).files[0];

    const nErr = nameError(name);
    if (nErr) return setFormError('parentError', nErr);
    if (!relation) return setFormError('parentError', 'Select your relationship to the account holder.');
    const age = calcAge(birth);
    if (!Number.isFinite(age) || age < 0) return setFormError('parentError', 'Enter a valid birthdate.');
    if (age < 18) return setFormError('parentError', 'A parent or guardian must be 18 or older.');
    const aErr = addressError(address);
    if (aErr) return setFormError('parentError', aErr);
    if (!idType) return setFormError('parentError', 'Select the type of ID you are uploading.');
    if (idNumber.length < 5) return setFormError('parentError', 'Enter the ID number.');
    if (!$('[name=p_consent]', form).checked) return setFormError('parentError', 'Tick the consent and Terms and Conditions box to continue.');

    const btn = $('button[type=submit]', form);
    btn.disabled = true;
    let idImage;
    try { idImage = await readImage(file); }
    catch (ex) { btn.disabled = false; return setFormError('parentError', ex.message); }

    const parent = { name, birth, relation, address, idType, idNumber, idImage, consentAt: new Date().toISOString() };
    startIdentityCheck(verifyState.draft, parent);
  };
}


/* ==========================================================================
   7. IDENTITY CHECK (SIMULATED) AND SAVING THE RESULT
   ========================================================================== */
const CHECK_STEPS = [
  'Reading the ID details',
  'Matching your details with the ID',
  'Confirming age requirements',
  'Securing your verified status'
];

function processingPanel() {
  return `<div class="form-panel processing-panel"><div class="spinner"></div><h3>Verifying your identity</h3><p>Please keep this page open.</p>
<ul class="step-list">${CHECK_STEPS.map((s, i) => `<li data-step="${i}"><span class="dot"></span>${s}</li>`).join('')}</ul>
<div class="callout warn">Demo mode: this check is simulated and does not read the ID. Connect an eKYC provider for real verification.</div></div>`;
}

async function startIdentityCheck(draft, parent) {
  verifyState.step = 'processing';
  render();
  window.scrollTo(0, 0);

  const items = $$('.step-list li');
  for (let i = 0; i < items.length; i++) {
    items[i].classList.add('active');
    await wait(850);
    items[i].classList.remove('active');
    items[i].classList.add('done');
  }
  await wait(300);

  const iso = new Date().toISOString(), n = draft.name;
  const ok = updateUser(u => {
    u.firstName = n.first;
    u.lastName = n.last;
    u.middleName = n.middle;
    u.middleInitial = n.middle ? n.middle[0].toUpperCase() : (u.middleInitial || '');
    u.nameExt = n.ext;
    u.name = fullName(u);
    u.birthDate = draft.birth;
    u.address = addressText(draft.address);
    u.verification = {
      status: 'verified',
      verifiedAt: iso,
      isMinor: !!parent,
      legalName: n,
      address: draft.address,
      idType: draft.idType,
      idMasked: maskId(draft.idNumber),
      idImage: draft.idImage,
      parent: parent ? {
        name: parent.name, relation: parent.relation, birthDate: parent.birth, address: parent.address,
        idType: parent.idType, idMasked: maskId(parent.idNumber), idImage: parent.idImage, consentAt: parent.consentAt
      } : null
    };
    addNotification(u, 'Account verified', 'Your identity has been verified. All limits have been removed.');
  });

  if (!ok) {
    verifyState = { step: 'form', draft: null };
    if (page === 'verify') render();
    return toast('Could not save your verification. Browser storage may be full.');
  }

  resetVerifyState();
  refreshChrome();
  if (page === 'verify') render();
  toast('Your account is now verified!');
}


/* ==========================================================================
   8. TERMS AND CONDITIONS
   ========================================================================== */
function openTerms() {
  openModal(`<h3>Terms and Conditions</h3>
<div class="terms-body">
<p class="muted">Sample text for this demo. Replace it with your own legal terms before launch.</p>
<h4>1. Who can use E-CashBai!</h4><p>You must be at least 16 years old. Users aged 16 to 17 need the consent of a parent or legal guardian, who must be 18 or older and provide a valid ID.</p>
<h4>2. Unverified accounts</h4><p>An unverified account is valid for 90 days. It is limited to 5 transactions per day, 25 transactions per month, and a total of ₱10,000 per month in money sent, received, cashed in and cashed out.</p>
<h4>3. Verification</h4><p>To remove these limits you must submit accurate personal details and a valid government ID. Giving false information may lead to the account being suspended.</p>
<h4>4. Consent of a parent or guardian</h4><p>By ticking the consent box, the parent or guardian confirms they allow the minor to use the wallet and accepts responsibility for the minor's activity on it.</p>
<h4>5. Security</h4><p>Keep your password and transaction PIN private. E-CashBai! will never ask for them by phone, text or email.</p>
</div>
<div class="modal-actions"><button type="button" class="btn primary" id="termsClose">Close</button></div>`);
  $('#termsClose').onclick = closeModal;
}
