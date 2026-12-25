(() => {
  'use strict';

  const { t, request } = window.JobsUI;
  const byId = id => document.getElementById(id);
  const brands = { gmail: 'Gmail', brevo: 'Brevo', resend: 'Resend' };
  const ids = Object.keys(brands);
  const route = byId('routing');
  const login = byId('login');
  const recovery = byId('recovery');
  const forgot = byId('forgot');
  const resetPassword = byId('resetPassword');
  const email = byId('recoveryEmail');
  const recoveryHint = byId('recoveryHint');
  const code = byId('recoveryCode');
  const newPassword = byId('newPassword');
  const confirmation = byId('confirmPassword');
  const minPasswordLength = 16;
  const passwordFields = [newPassword, confirmation].map(setupPasswordField);
  const controls = new Map();
  const summary = byId('console');
  const empty = '—';
  let snapshot;
  let revision;
  let dirty = false;
  let busy = false;
  let stale = false;
  let conflict = false;
  let notice = '';
  let loginError = '';
  let feedback = '';
  let requestId = '';
  let resendAt = 0;
  let expiresAt = 0;
  let wrongCodes = 0;
  let recoveryTimer;
  let recoveryAction = '';
  let recoveryError = '';
  let hintGeneration = 0;

  const node = (tag, value, className) => {
    const el = document.createElement(tag);
    if (value != null) el.textContent = value;
    if (className) el.className = className;
    return el;
  };

  function date(value, withDate = false) {
    const format = { timeStyle: 'medium' };
    if (withDate) format.dateStyle = 'short';
    return new Intl.DateTimeFormat(document.documentElement.lang, format).format(new Date(value));
  }

  function number(value) {
    return value.toLocaleString(document.documentElement.lang);
  }

  function status(c) {
    if (!c.configured) return 'missing';
    if (!c.enabled) return 'disabled';
    if (c.blockedUntil) return 'blocked';
    if (c.used >= c.limit) return 'quota';
    return 'ready';
  }

  function tone(code) {
    if (['sent', 'consumed', 'verified', 'ready', 'updated'].includes(code)) return 'good';
    if (['quota', 'blocked', 'unknown', 'fallback'].includes(code)) return 'warn';
    if (['unavailable', 'rejected', 'failed', 'locked'].includes(code)) return 'bad';
    return 'sub';
  }

  function result(code) {
    const text = code ? t(code) : empty;
    return node('span', text, tone(code));
  }

  function labelled(key, input, style = '') {
    const label = node('label', '', style);
    const text = node('span');
    text.dataset.text = key;
    text.textContent = t(key);
    label.append(text, input);
    return label;
  }

  function addChannel(id) {
    const row = node('div', '', 'channel');
    const primary = node('input');
    primary.type = 'radio';
    primary.name = 'primary';
    primary.value = id;
    const name = node('label', '', 'name');
    name.append(primary, brands[id]);
    const enabled = node('input');
    enabled.type = 'checkbox';
    enabled.name = id + '-enabled';
    enabled.setAttribute('role', 'switch');
    const limit = node('input');
    Object.assign(limit, { type: 'number', name: id + '-limit', inputMode: 'numeric',
      min: '1', max: '100000', step: '1', required: true });
    const health = node('div');
    const usage = node('div', '', 'usage');
    const meter = node('progress');
    const used = node('span');
    const description = node('span', t('usage'), 'sub');
    description.dataset.text = 'usage';
    usage.append(description, used, meter);
    const last = node('div', '', 'last');
    const caption = node('span', '', 'sub');
    caption.dataset.text = 'lastResult';
    caption.textContent = t('lastResult');
    const value = node('span');
    last.append(caption, value);
    row.append(name, labelled('enabled', enabled, 'switch'), health, usage, labelled('limit', limit), last);
    byId('channels').append(row);
    controls.set(id, { row, primary, enabled, limit, health, meter, used, value });
  }

  function editOrder() {
    const first = route.elements.primary.value;
    const order = [first];
    if (byId('auto').checked) order.push(...ids.filter(id => id !== first));
    const active = order.filter(id => controls.get(id).enabled.checked &&
      snapshot.channels.find(c => c.id === id).configured);
    byId('order').textContent = t('order') + '  ' + (active.map(id => brands[id]).join(' → ') || t('offline'));
    for (const c of controls.values()) c.row.classList.toggle('chosen', c.primary.checked);
  }

  function drawChannels() {
    if (!dirty) {
      revision = snapshot.revision;
      byId('auto').checked = snapshot.auto;
    }
    for (const c of snapshot.channels) {
      const ui = controls.get(c.id);
      if (!dirty) {
        ui.enabled.checked = c.enabled;
        ui.primary.checked = c.id === snapshot.primary;
        if (ui.limit.valueAsNumber !== c.limit) ui.limit.value = c.limit;
      }
      for (const key of ['primary', 'enabled', 'limit']) {
        ui[key].setAttribute('aria-label', brands[c.id] + ' ' + t(key));
      }
      ui.primary.disabled = !c.configured;
      ui.enabled.disabled = !c.configured;
      ui.meter.setAttribute('aria-label', brands[c.id] + ' ' + t('usage'));
      ui.meter.max = c.limit;
      ui.meter.value = c.used;
      ui.used.textContent = number(c.used) + ' / ' + number(c.limit);
      ui.meter.className = c.used >= c.limit ? 'warn' : '';
      const health = stale ? 'unknown' : status(c);
      ui.health.replaceChildren(node('span', t(health), 'status ' + tone(health)));
      if (health === 'blocked') ui.health.append(node('small', date(c.blockedUntil, true)));
      ui.value.replaceChildren(result(c.lastResult));
    }
    editOrder();
  }

  function table(containerId, heading, records, fill, filtered = false) {
    const container = byId(containerId);
    if (!records.length) {
      const action = node('button', t(filtered ? 'clear' : 'refresh'));
      action.type = 'button';
      action.onclick = () => {
        if (filtered) {
          byId('search').value = '';
          byId('search').focus();
          drawEvents();
        } else refresh();
      };
      const blank = node('div', '', 'empty');
      blank.append(node('span', t('empty')), action);
      container.replaceChildren(blank);
      return;
    }

    const rows = node('table');
    rows.setAttribute('aria-label', t(containerId));
    const header = rows.createTHead().insertRow();
    for (const key of heading) {
      const cell = node('th', t(key));
      cell.scope = 'col';
      header.append(cell);
    }
    const body = rows.createTBody();
    records.forEach(item => {
      const row = body.insertRow();
      const cells = fill(item);
      cells.forEach((value, index) => {
        const cell = row.insertCell();
        cell.dataset.label = t(heading[index]);
        cell.append(value);
      });
    });
    container.replaceChildren(rows);
  }

  function drawEvents() {
    const opened = new Set(Array.from(byId('events').querySelectorAll('details[open]'), el => el.dataset.key));
    const focused = document.activeElement.closest('details')?.dataset.key;
    const term = byId('search').value.trim().toLowerCase();
    const events = snapshot.events.filter(e => [e.app, e.channel, e.type, e.result, e.requestId,
      t(e.type), t(e.result)].some(field => field?.toLowerCase().includes(term)));
    table('events', ['time', 'app', 'channel', 'type', 'result'], events, e => {
      const stamp = node('time', date(e.at, true));
      stamp.dateTime = e.at;
      const subject = node('div', e.app || empty);
      if (e.requestId) {
        const detail = node('details');
        detail.dataset.key = [e.requestId, e.at, e.type, e.result, e.channel].join('/');
        detail.open = opened.has(detail.dataset.key);
        detail.append(node('summary', e.requestId.slice(0, 8) + '…'), node('code', e.requestId));
        subject.append(detail);
      }
      return [stamp, subject, brands[e.channel] || empty, t(e.type), result(e.result)];
    }, Boolean(term));
    if (focused) {
      const restored = Array.from(byId('events').querySelectorAll('details')).find(d => d.dataset.key === focused);
      restored?.querySelector('summary').focus({ preventScroll: true });
    }
  }

  function draw() {
    const title = recovery.hidden ? 'console' : resetPassword.hidden ? 'recoverAccess' : 'resetPassword';
    byId('gateTitle').textContent = t(title);
    document.title = t(title) + ' · JobsEmailVerification';
    if (!recovery.hidden) drawRecovery();
    byId('search').placeholder = t('search');
    byId('search').setAttribute('aria-label', t('search'));
    login.elements.password.setAttribute('aria-invalid', String(loginError === 'denied'));
    byId('loginError').textContent = loginError && t(loginError);
    if (!snapshot) return;
    byId('asOf').textContent = date(snapshot.now) + '  ·  ' + t('poll');
    const order = [snapshot.primary];
    if (snapshot.auto) order.push(...ids.filter(id => id !== snapshot.primary));
    const next = order.find(id => status(snapshot.channels.find(c => c.id === id)) === 'ready');
    const latest = snapshot.events.find(e => e.type === 'send' && e.result === 'sent');
    byId('preferred').textContent = brands[snapshot.primary];
    byId('next').textContent = stale ? t('unknown') : brands[next] || t('offline');
    byId('next').className = stale || next !== snapshot.primary ? 'warn' : 'good';
    byId('latest').textContent = latest ? brands[latest.channel] + ' · ' + date(latest.at, true) : empty;
    drawChannels();
    table('apps', ['app', 'requests', 'verified'], snapshot.apps,
      a => [a.id, number(a.requests), number(a.verified)]);
    drawEvents();
    updateFeedback();
  }

  function updateFeedback() {
    const message = conflict ? 'conflict' : feedback || (dirty ? 'unsaved' : '');
    byId('feedback').textContent = message && t(message);
    byId('feedback').className = message === 'updated' ? 'good' : message === 'unsaved' ? 'sub' : 'bad';
    byId('warning').textContent = [notice, stale ? 'stale' : ''].filter(Boolean).map(t).join(' ');
    byId('save').disabled = busy || !dirty || stale || conflict;
    byId('reset').disabled = busy || !dirty;
    byId('refresh').disabled = busy;
    byId('refresh').setAttribute('aria-busy', String(busy));
    byId('logout').disabled = busy;
  }

  function showLogin(error = '') {
    closeRecovery();
    snapshot = null;
    loginError = error;
    notice = feedback = '';
    conflict = stale = dirty = false;
    controls.clear();
    summary.hidden = byId('logout').hidden = byId('checking').hidden = true;
    for (const key of ['channels', 'apps', 'events', 'order', 'asOf', 'preferred', 'next', 'latest', 'warning', 'feedback']) {
      byId(key).replaceChildren();
    }
    byId('search').value = '';
    byId('auto').checked = false;
    byId('gate').hidden = false;
    login.elements.password.value = '';
    draw();
  }

  function clearRecoveryHint() {
    hintGeneration++;
    recoveryHint.textContent = '';
  }

  async function loadRecoveryHint() {
    const generation = ++hintGeneration;
    try {
      const { hint } = await request('/admin/api/recovery-hint');
      if (generation !== hintGeneration || typeof hint !== 'string' || hint.length > 254) return;
      if (/^[\w.!#$%&'*+/=?^{}|~-]{0,3}\*+@[\w.-]+\.[a-z0-9-]+$/i.test(hint)) {
        recoveryHint.textContent = hint;
      }
    } catch {
      // 提示不可用时仍可手动输入邮箱。
    }
  }

  function setupPasswordField(input) {
    const actions = byId('passwordActions').content.cloneNode(true);
    const clear = actions.querySelector('.clear-password');
    const toggle = actions.querySelector('.toggle-password');
    for (const button of [clear, toggle]) button.setAttribute('aria-controls', input.id);
    input.after(actions);
    function update() {
      const visible = input.type === 'text';
      clear.disabled = input.readOnly || !input.value;
      toggle.disabled = input.readOnly;
      toggle.setAttribute('aria-pressed', String(visible));
      clear.title = t('clearField') + ' · ' + t(input.id);
      toggle.title = t(visible ? 'hideField' : 'showField') + ' · ' + t(input.id);
      clear.setAttribute('aria-label', clear.title);
      toggle.setAttribute('aria-label', toggle.title);
    }
    toggle.onclick = () => {
      input.type = input.type === 'password' ? 'text' : 'password';
      update();
    };
    input.oninput = () => {
      if (!input.value) input.type = 'password';
      if (recoveryError === 'passwordMismatch' || (input === newPassword &&
          ['passwordRules', 'passwordShort'].includes(recoveryError))) recoveryError = '';
      drawRecovery();
    };
    clear.onclick = () => {
      input.value = '';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.focus();
    };
    return { input, update };
  }

  function resetFields() {
    resetPassword.reset();
    for (const { input, update } of passwordFields) {
      input.type = 'password';
      update();
    }
    byId('passwordLength').textContent = '';
  }

  function closeRecovery(success = false) {
    window.clearTimeout(recoveryTimer);
    recovery.hidden = true;
    clearRecoveryHint();
    forgot.reset();
    resetFields();
    requestId = recoveryError = recoveryAction = '';
    byId('recoveryError').textContent = '';
    login.hidden = byId('forgotPassword').hidden = false;
    byId('resetSuccess').hidden = !success;
    if (success) login.reset();
    login.elements.password.value = '';
  }

  function drawRecovery() {
    window.clearTimeout(recoveryTimer);
    const now = Date.now();
    const wait = Math.ceil((resendAt - now) / 1000);
    const countdown = wait > 0 ? ' · ' + t('seconds').replace('{n}', number(wait)) : '';
    const pending = Boolean(recoveryAction);
    if (requestId && !pending && (now >= expiresAt || wrongCodes >= 5)) {
      requestId = '';
      resetFields();
      recoveryError = 'invalidCode';
    }
    for (const id of ['sendCode', 'resendCode', 'submitPassword']) {
      const button = byId(id);
      const sending = id !== 'submitPassword';
      button.textContent = recoveryAction === id ? t('pendingHint') :
        sending ? t(id) + countdown : t('resetPassword');
      button.disabled = pending || (sending ? wait > 0 : !requestId);
      button.setAttribute('aria-busy', String(recoveryAction === id));
    }
    byId('backToLogin').disabled = pending;
    email.readOnly = pending;
    code.readOnly = pending || !requestId;
    for (const { input, update } of passwordFields) {
      input.readOnly = code.readOnly;
      if (input.readOnly) input.type = 'password';
      update();
    }
    const remaining = minPasswordLength - newPassword.value.length;
    const short = remaining > 0 ? t('passwordShort').replace('{n}', number(remaining)) : '';
    const length = byId('passwordLength');
    const hint = newPassword.value && recoveryError !== 'passwordShort' ? short : '';
    if (length.textContent !== hint) length.textContent = hint;
    const error = byId('recoveryError');
    const message = recoveryError === 'passwordShort' ? short : recoveryError && t(recoveryError);
    if (error.textContent !== message) error.textContent = message;
    byId('passwordRules').hidden = recoveryError === 'passwordRules';
    email.setAttribute('aria-invalid', String(recoveryError === 'invalidEmail'));
    code.setAttribute('aria-invalid', String(recoveryError === 'invalidCode'));
    newPassword.setAttribute('aria-invalid', String(['passwordRules', 'passwordShort'].includes(recoveryError)));
    confirmation.setAttribute('aria-invalid', String(recoveryError === 'passwordMismatch'));
    if (!pending && (wait > 0 || requestId)) {
      recoveryTimer = window.setTimeout(drawRecovery, wait > 0 ? 1000 : expiresAt - now);
    }
  }

  byId('forgotPassword').onclick = () => {
    if (busy) return;
    loginError = '';
    login.elements.password.value = '';
    login.hidden = byId('forgotPassword').hidden = resetPassword.hidden = true;
    recovery.hidden = forgot.hidden = false;
    draw();
    email.focus();
    loadRecoveryHint();
  };
  byId('backToLogin').onclick = () => {
    if (recoveryAction) return;
    closeRecovery();
    draw();
    byId('forgotPassword').focus();
  };

  function recoveryFailure(key, input) {
    recoveryError = key;
    drawRecovery();
    input?.focus();
  }

  async function submitRecovery(action) {
    if (recovery.hidden || recoveryAction) return;
    const resetting = action === 'submitPassword';
    if (resetting) {
      if (!requestId || Date.now() >= expiresAt || !code.validity.valid) {
        return recoveryFailure('invalidCode', code);
      }
      const value = newPassword.value;
      if (value.length < minPasswordLength) return recoveryFailure('passwordShort', newPassword);
      if (!value.trim() || value.length > 128) {
        return recoveryFailure('passwordRules', newPassword);
      }
      if (value !== confirmation.value) return recoveryFailure('passwordMismatch', confirmation);
    } else {
      if (Date.now() < resendAt) return;
      if (!email.validity.valid) return recoveryFailure('invalidEmail', email);
    }
    recoveryAction = action;
    recoveryError = '';
    drawRecovery();
    try {
      if (resetting) {
        const result = await request('/admin/api/reset-password', 'POST', {
          requestId, code: code.value, password: newPassword.value
        }, 200);
        if (!result.ok) throw new Error();
        if (recovery.hidden) return;
        closeRecovery(true);
        draw();
        login.elements.password.focus();
      } else {
        const result = await request('/admin/api/forgot', 'POST', { email: email.value.trim() }, 202);
        if (typeof result.requestId !== 'string' || !result.requestId) throw new Error();
        if (recovery.hidden) return;
        requestId = result.requestId;
        wrongCodes = 0;
        resendAt = Date.now() + 60000;
        expiresAt = Date.now() + 300000;
        code.value = '';
        clearRecoveryHint();
        forgot.hidden = true;
        resetPassword.hidden = false;
        draw();
      }
    } catch (error) {
      if (error.status === 503) recoveryError = 'recoveryUnavailable';
      else if (error.status === 429) recoveryError = 'recoveryLimited';
      else if (error.status === 400) recoveryError = resetting ? 'passwordRules' : 'invalidEmail';
      else if (error.status === 401 && resetting) {
        wrongCodes++;
        code.value = '';
        recoveryError = 'invalidCode';
      } else recoveryError = 'network';
    } finally {
      recoveryAction = '';
      if (!recovery.hidden) {
        drawRecovery();
        if (!recoveryError || recoveryError === 'invalidCode') code.focus();
        else if (recoveryError === 'passwordRules') newPassword.focus();
        else if (recoveryError === 'invalidEmail') email.focus();
      }
    }
  }

  forgot.onsubmit = event => {
    event.preventDefault();
    submitRecovery('sendCode');
  };
  byId('resendCode').onclick = () => submitRecovery('resendCode');
  resetPassword.onsubmit = event => {
    event.preventDefault();
    submitRecovery('submitPassword');
  };

  function accept(data, saved = false) {
    const slug = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/;
    const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
    const resultCode = /^[a-z][a-z_]{0,31}$/;
    if (!ids.includes(data.primary) || !Number.isSafeInteger(data.revision) ||
        typeof data.auto !== 'boolean' || !Number.isFinite(Date.parse(data.now)) ||
        !Array.isArray(data.channels) || data.channels.length !== ids.length ||
        !ids.every(id => data.channels.some(c => c.id === id && Number.isSafeInteger(c.limit) &&
          Number.isSafeInteger(c.used) && typeof c.configured === 'boolean' && typeof c.enabled === 'boolean' &&
          (!c.lastResult || resultCode.test(c.lastResult)) &&
          (!c.blockedUntil || Number.isFinite(Date.parse(c.blockedUntil))))) ||
        !Array.isArray(data.events) || !Array.isArray(data.apps) ||
        data.events.some(e => !Number.isFinite(Date.parse(e.at)) || !resultCode.test(e.type) ||
          !resultCode.test(e.result) || (e.requestId && !uuid.test(e.requestId)) ||
          (e.app && !slug.test(e.app)) || (e.channel && !ids.includes(e.channel))) ||
        data.apps.some(a => !slug.test(a.id) || !Number.isSafeInteger(a.requests) ||
          !Number.isSafeInteger(a.verified))) throw new Error();

    if (!snapshot) ids.forEach(addChannel);
    if (saved) {
      dirty = conflict = false;
      feedback = 'updated';
    }
    if (dirty && data.revision !== revision) conflict = true;
    snapshot = data;
    stale = false;
    loginError = '';
    byId('checking').hidden = byId('gate').hidden = true;
    byId('logout').hidden = summary.hidden = false;
    draw();
  }

  async function refresh() {
    if (busy) return;
    busy = true;
    updateFeedback();
    try {
      accept(await request('/admin/api/overview'));
    } catch (error) {
      if (error.status === 401) {
        showLogin(snapshot ? 'expired' : '');
      } else if (snapshot) {
        stale = true;
        draw();
      } else {
        showLogin('network');
      }
    } finally {
      busy = false;
      updateFeedback();
    }
  }

  login.onsubmit = async event => {
    event.preventDefault();
    if (busy || login.hidden) return;
    busy = true;
    const button = login.querySelector('button');
    button.disabled = byId('forgotPassword').disabled = true;
    byId('resetSuccess').hidden = true;
    loginError = '';
    draw();
    const password = login.elements.password;
    try {
      const response = request('/admin/api/login', 'POST', {
        username: login.elements.username.value.trim(), password: password.value
      });
      password.value = '';
      if (!(await response).ok) throw new Error();
    } catch (error) {
      showLogin(error.status === 401 ? 'denied' : error.status === 429 ? 'limited' : 'network');
      password.focus();
      return;
    } finally {
      busy = button.disabled = byId('forgotPassword').disabled = false;
    }
    await refresh();
    if (snapshot) byId('main').focus();
  };

  byId('logout').onclick = async () => {
    if (busy || (dirty && !window.confirm(t('discard')))) return;
    busy = true;
    updateFeedback();
    try {
      if (!(await request('/admin/api/logout', 'POST', {})).ok) throw new Error();
      showLogin();
    } catch (error) {
      if (error.status === 401) showLogin();
      else notice = 'failedLogout';
    } finally {
      busy = false;
      updateFeedback();
    }
  };

  route.oninput = event => {
    if (event.target.name === 'primary') controls.get(event.target.value).enabled.checked = true;
    dirty = true;
    feedback = '';
    editOrder();
    updateFeedback();
  };
  byId('reset').onclick = async () => {
    if (conflict || stale) {
      await refresh();
      if (!snapshot || stale) return;
    }
    conflict = dirty = false;
    feedback = '';
    drawChannels();
    updateFeedback();
  };

  route.onsubmit = async event => {
    event.preventDefault();
    if (busy || !dirty || stale || conflict || !snapshot) return;
    const primary = route.elements.primary.value;
    const preferred = controls.get(primary);
    if (!preferred || preferred.primary.disabled || !preferred.enabled.checked) {
      feedback = 'invalidRoute';
      updateFeedback();
      return;
    }
    const channels = ids.map(id => {
      const ui = controls.get(id);
      return { id, enabled: ui.enabled.checked, limit: ui.limit.valueAsNumber };
    });
    busy = true;
    byId('channels').inert = true;
    byId('auto').disabled = true;
    updateFeedback();
    try {
      const data = await request('/admin/api/routing', 'PUT', {
        primary, revision, auto: byId('auto').checked, channels
      });
      accept(data, true);
    } catch (error) {
      if (error.status === 401) showLogin('expired');
      else if (error.status === 409) conflict = true;
      else feedback = error.status === 422 ? 'invalidRoute' : 'saveFailed';
    } finally {
      busy = false;
      byId('channels').inert = false;
      byId('auto').disabled = false;
      updateFeedback();
    }
    if (conflict) await refresh();
  };

  byId('search').oninput = drawEvents;
  byId('refresh').onclick = refresh;
  window.addEventListener('jobs-language', draw);
  window.addEventListener('beforeunload', event => {
    if (!dirty) return;
    event.preventDefault();
    event.returnValue = true;
  });
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  window.addEventListener('pagehide', () => {
    summary.hidden = true;
    closeRecovery();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && !recovery.hidden) drawRecovery();
    if (!document.hidden && snapshot) refresh();
  });
  window.setInterval(() => { if (snapshot && !document.hidden) refresh(); }, 30000);
  draw();
  refresh();
})();
