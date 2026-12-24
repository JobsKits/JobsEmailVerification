(() => {
  'use strict';

  // Drop the fragment from this history entry before rendering or loading any other script.
  function takeToken() {
    const parts = new URLSearchParams(location.hash.slice(1));
    history.replaceState(null, '', location.pathname);
    const value = parts.get('token');
    if (parts.getAll('token').length === 1 &&
        /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}\.[a-zA-Z0-9_-]{43}$/i.test(value)) {
      return value;
    }
    return null;
  }

  let token = takeToken();
  let state = token ? 'ask' : 'invalid';
  document.addEventListener('DOMContentLoaded', () => {
    const { t, request } = window.JobsUI;
    const button = document.getElementById('submit');
    const title = document.getElementById('title');

    function render() {
      document.title = title.textContent = t(state);
      document.getElementById('message').textContent = t(state + 'Hint');
      button.hidden = !token;
      button.disabled = state === 'pending';
      button.textContent = t(state === 'retry' ? 'retryButton' : 'confirm');
    }

    button.addEventListener('click', async () => {
      if (!token || state === 'pending') return;
      state = 'pending';
      render();
      const submitted = token;
      try {
        const result = await request('/v1/email/confirm', 'POST', { token });
        if (submitted !== token) return;
        if (result.status !== 'verified') throw new Error();
        token = null;
        state = 'success';
      } catch (error) {
        if (submitted !== token) return;
        if ([400, 401, 403, 404, 409, 410, 422, 423].includes(error.status)) {
          token = null;
          state = 'invalid';
        } else {
          state = 'retry';
        }
      }
      render();
      title.focus();
    });

    window.addEventListener('hashchange', () => {
      const incoming = takeToken();
      if (state === 'pending' && incoming === token) return;
      token = incoming;
      state = token ? 'ask' : 'invalid';
      render();
    });
    window.addEventListener('pagehide', () => {
      token = null;
      if (state !== 'success') state = 'invalid';
      render();
    });
    window.addEventListener('jobs-language', render);
    render();
  });
})();
