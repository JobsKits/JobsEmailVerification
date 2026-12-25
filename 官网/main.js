(() => {
  'use strict';
  const { t } = window.JobsUI;
  const $ = id => document.getElementById(id);
  const repo = 'https://github.com/JobsKits/JobsEmailVerification';
  const servers = ['sandbox','production'];
  const states = {};
  const methods = ['send','verify','status','consume','confirm'];
  let metadata, toastTimer, pending = false, current = 'send';

  function link(name, path) {
    const node = $(name);
    node.href = repo + path;
  }
  function announce(text) {
    clearTimeout(toastTimer);
    $('toast').textContent = text;
    toastTimer = setTimeout(() => $('toast').textContent = '', 2600);
  }
  async function copy(value, container) {
    try {
      await navigator.clipboard.writeText(value);
      announce(t('copied'));
    } catch {
      const selection = window.getSelection();
      const range = new Range();
      range.selectNodeContents(container);
      selection.removeAllRanges();
      selection.addRange(range);
      announce(t('selected'));
    }
  }

  // Only probe the published Workers. Deployment metadata can never point a fetch at local or private hosts.
  function checkedOrigin(value) {
    if (typeof value !== 'string' || !/^https:\/\/[a-z0-9-]+\.[a-z0-9-]+\.workers\.dev$/.test(value)) return null;
    return value;
  }
  function stamp(value, full = false) {
    if (!value || !Number.isFinite(Date.parse(value))) return t('unknown');
    const style = full ? { dateStyle:'medium',timeStyle:'short' } : { timeStyle:'medium' };
    return new Intl.DateTimeFormat(document.documentElement.lang, style).format(new Date(value));
  }
  function displayStatus(node, key, time) {
    node.dataset.state = key === 'good' || key === 'bad' ? key : 'unknown';
    node.textContent = t(key) + (time ? ' · ' + stamp(time) : '');
  }
  function renderServer(name) {
    const state = states[name];
    const { row, origin } = state;
    const data = metadata?.[name];
    const find = selector => row.querySelector(selector);
    find('h3').textContent = t(name);
    find('.note').textContent = t(name === 'sandbox' ? 'demo' : 'formal');
    find('.address code').textContent = origin || t(metadata ? 'noAddress' : 'unknown');
    const button = find('.copy-origin');
    button.hidden = find('.external').hidden = !origin;
    button.setAttribute('aria-label', t('copy') + ' · ' + t(name));
    button.title = t('copy');
    if (origin) {
      button.onclick = () => copy(origin,find('.address code'));
      row.querySelectorAll('.external a').forEach(a => {
        a.href = origin + a.textContent.trim();
        a.setAttribute('aria-label', t(name) + ' ' + a.textContent.trim());
      });
    }
    row.querySelectorAll('[data-text]').forEach(node => node.textContent = t(node.dataset.text));
    const snapshot = data?.job === 'failure' ? false : data?.healthy;
    displayStatus(find('.snapshot'), !origin ? 'unknown' : snapshot === true ? 'good' : snapshot === false ? 'bad' : 'unknown');
    if (origin && /^[0-9a-f]{40}$/.test(data?.deployedSha)) {
      const revision = document.createElement('a');
      revision.href = repo + '/commit/' + data.deployedSha;
      revision.textContent = data.deployedSha.slice(0,7);
      find('.snapshot').append(' · ', revision);
    }
    displayStatus(find('.now'), state.result, state.time);
  }
  function renderDeploy() {
    $('built').textContent = stamp(metadata?.builtAt,true);
    $('revision').hidden = !metadata;
    $('check').disabled = pending;
    $('check').querySelector('span').textContent = t(pending ? 'checking' : 'check');
    if (metadata) {
      $('built').dateTime = metadata.builtAt;
      $('revision').textContent = metadata.sha.slice(0,7);
      link('revision','/commit/' + metadata.sha);
      link('download','/archive/' + metadata.sha + '.zip');
      if (typeof metadata.runUrl === 'string' && metadata.runUrl.startsWith(repo) &&
          /^\/actions\/runs\/\d+\/?$/.test(metadata.runUrl.slice(repo.length))) $('run').href = metadata.runUrl;
    }
    servers.forEach(renderServer);
  }
  async function read(url) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(),7500);
    try {
      const response = await fetch(url,{ cache:'no-store',credentials:'omit',redirect:'error',signal:controller.signal });
      return { ok:response.ok, value:await response.json() };
    } finally {
      clearTimeout(timer);
    }
  }
  async function load() {
    $('retry').hidden = true;
    try {
      const { ok, value } = await read('./deployment.json');
      if (!ok || !/^[\da-f]{40}$/.test(value?.sha) || !Number.isFinite(Date.parse(value.builtAt))) throw Error();
      metadata = value;
      for (const key of servers) {
        const origin = checkedOrigin(metadata[key]?.origin);
        if (!origin || new URL(origin).hostname.split('.')[0].endsWith('-test') !== (key === 'sandbox')) continue;
        states[key].origin = origin;
      }
    } catch {
      $('retry').hidden = false;
    }
    renderDeploy();
  }
  async function measure(key) {
    const state = states[key];
    const { origin } = state;
    if (!origin) return;
    state.result = 'checking';
    state.time = null;
    renderServer(key);
    try {
      const [health, ready] = await Promise.all(['/healthz','/readyz'].map(path => read(origin + path)));
      const identity = health.value?.service === 'JobsEmailVerification' &&
        (key === 'sandbox'
          ? health.value.sandbox === true && health.value.realMail === false && ready.value?.delivery === 'simulated'
          : !health.value.sandbox && ready.value?.delivery === 'configured');
      const up = health.ok && health.value?.ok && ready.ok && ready.value?.ok && ready.value?.database === 'ready';
      state.result = !identity ? 'unreachable' : (up ? 'good' : 'bad');
    } catch {
      // A network/CORS failure is not proof that the service is down.
      state.result = 'unreachable';
    }
    state.time = new Date().toISOString();
    renderServer(key);
  }
  $('check').onclick = async () => {
    pending = true;
    renderDeploy();
    try { await Promise.all(servers.map(measure)); }
    finally { pending = false; renderDeploy(); }
  };
  $('retry').onclick = load;
  for (const key of servers) {
    const row = $('server').content.firstElementChild.cloneNode(true);
    $('servers').append(row);
    if (key === 'production') {
      const admin = row.querySelector('.external a').cloneNode(true);
      admin.firstChild.textContent = '/admin';
      row.querySelector('.external').append(admin);
    }
    states[key] = { row,origin:null,result:'unchecked' };
  }

  const {platforms,snippet} = window.JevExamples;
  const platform = $('platform');
  const groups = [
    ['backend',['node']],
    ['native',['objc','swift','java','kotlin','arkts','cangjie']],
    ['hybrid',['rn','dart','uni','wx']],
    ['web',['js','ts','react','vue']]
  ];
  for (const [label,keys] of groups) {
    const group = document.createElement('optgroup');
    group.dataset.group = label;
    for (const key of keys) {
      if (platforms[key]) group.append(new Option(platforms[key],key));
    }
    if (group.childElementCount) platform.append(group);
  }
  try {
    const saved = localStorage.getItem('jev.platform');
    if (Object.hasOwn(platforms,saved)) platform.value = saved;
  } catch { /* 无持久存储也可以切换。 */ }
  platform.onchange = () => {
    try { localStorage.setItem('jev.platform',platform.value); } catch { /* 仅本页生效。 */ }
    select(current);
  };

  function highlight(code) {
    const tokens = /(@?"(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|\/\/[^\n]*|#import|\b(?:as|async|await|catch|class|const|def|else|export|false|final|finally|func|function|fun|guard|if|import|in|let|new|null|private|public|required|return|static|throw|throws|true|try|val|var|void)\b)/g;
    const nodes=code.split(tokens).map((part,index) => {
      if (index%2===0) return document.createTextNode(part);
      const span = document.createElement('span');
      span.className = part.startsWith('//') ? 'comment' : /^[@'"]/.test(part) ? 'literal' : 'word';
      span.textContent = part;
      return span;
    });
    $('snippet').replaceChildren(...nodes);
    $('snippet').parentElement.scrollTo(0,0);
  }

  function select(name, focus = false) {
    current = name;
    const tab = $('tab-' + name);
    $('example').setAttribute('aria-labelledby', tab.id);
    for (const method of methods) {
      const item = $('tab-' + method);
      item.tabIndex = method === name ? 0 : -1;
      item.setAttribute('aria-selected', String(method === name));
      item.querySelector('strong').textContent = t(method);
    }
    $('access-note').textContent = t(platform.value==='node'?'server':'gateway');
    const code = snippet(platform.value,name);
    if ($('snippet').textContent !== code) highlight(code);
    $('hint').textContent = t(name + 'Hint');
    if (focus) tab.focus();
  }
  methods.forEach((name, index) => {
    const tab = document.createElement('button');
    tab.id = 'tab-' + name;
    tab.setAttribute('role','tab');
    tab.setAttribute('aria-controls','example');
    const path = document.createElement('code');
    path.textContent = (name === 'status' ? 'GET' : 'POST') + ' /v1/email/' + name;
    const icon = document.createElementNS('http://www.w3.org/2000/svg','svg');
    const use = document.createElementNS(icon.namespaceURI,'use');
    use.setAttribute('href','#op-' + name);
    icon.setAttribute('aria-hidden','true');
    icon.append(use);
    tab.append(icon,document.createElement('strong'),path);
    tab.onclick = () => select(name);
    tab.onkeydown = event => {
      const next = index + 1, last = methods.length - 1, prev = index - 1;
      const jumps = {ArrowUp:prev,ArrowLeft:prev,ArrowDown:next,ArrowRight:next,Home:0,End:last};
      if (!Object.hasOwn(jumps,event.key)) return;
      event.preventDefault();
      select(methods[(jumps[event.key]+methods.length)%methods.length],true);
    };
    $('methods').append(tab);
  });
  $('copy-code').onclick = () => copy($('snippet').textContent,$('snippet'));

  const jump = document.querySelector('.jump');
  const header = document.querySelector('header');
  const nav = document.querySelectorAll('nav a[href^="#"]');
  function anchors() {
    const y = window.scrollY;
    const height = document.documentElement.scrollHeight - window.innerHeight;
    const top = header.offsetHeight;
    jump.hidden = height <= 1;
    $('start').disabled = y <= 1;
    $('end').disabled = y >= height-1;
    const active = [...nav].reverse().find(a => document.querySelector(a.hash).getBoundingClientRect().top <= top+2);
    for (const a of nav) {
      if ($('end').disabled ? a.hash === '#api' : a === active) a.setAttribute('aria-current','location');
      else a.removeAttribute('aria-current');
    }
  }
  function resize() {
    document.documentElement.style.setProperty('--bar',header.offsetHeight+'px');
    anchors();
  }
  $('start').onclick = () => window.scrollTo(0,0);
  $('end').onclick = () => window.scrollTo(0,document.documentElement.scrollHeight);
  window.addEventListener('scroll',anchors,{passive:true});
  window.addEventListener('resize',resize);
  const observer = new ResizeObserver(resize);
  observer.observe(header);
  observer.observe(document.body);
  function refresh() {
    document.title = 'JobsEmailVerification · ' + t('api');
    document.querySelector('[name=description]').content = t('intro');
    for (const item of ['start','end']) $(item).setAttribute('aria-label',t(item+'Page'));
    $('methods').setAttribute('aria-label',t('api'));
    platform.setAttribute('aria-label',t('platform'));
    for (const group of platform.children) group.label = t(group.dataset.group);
    const zh = document.documentElement.lang.startsWith('zh');
    if (platforms.cangjie) platform.querySelector('[value=cangjie]').textContent = zh ? '鸿蒙 · 仓颉' : platforms.cangjie;
    if (platforms.arkts) platform.querySelector('[value=arkts]').textContent = zh ? '鸿蒙 · ArkTS' : platforms.arkts;
    platform.querySelector('[value=wx]').textContent = zh ? '微信小程序' : platforms.wx;
    renderDeploy();
    select(current);
    resize();
  }
  window.addEventListener('jobs-language',refresh);
  refresh();
  load();
})();
