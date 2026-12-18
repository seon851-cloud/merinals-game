(() => {
  const dialog = byId('questionsDialog');
  const form = byId('questionForm');
  const status = byId('questionsStatus');
  const list = byId('questionsList');
  const previous = byId('questionsPrevious');
  const next = byId('questionsNext');
  const clock = new Intl.DateTimeFormat('ko-KR', {
    dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Seoul'
  });
  let mode = 'learner';
  let page = 0;
  let key = '';
  let sequence = 0;
  let draft;
  let submitting = false;

  function browserKey() {
    const storage = 'merry-nurse-question-key:' + JSON.stringify([active.ward, activeStaff, active.name]);
    let token = localStorage.getItem(storage);
    if (!/^[a-f0-9]{64}$/.test(token ?? '')) {
      token = Array.from(crypto.getRandomValues(new Uint8Array(32)),
        byte => byte.toString(16).padStart(2, '0')).join('');
      localStorage.setItem(storage, token);
    }
    return token;
  }

  async function api(path, options = {}) {
    const response = await fetch(path, { cache: 'no-store', ...options });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '질문을 불러오지 못했어요.');
    return data;
  }

  function post(path, data, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['X-Question-Key'] = token;
    return api(path, { method: 'POST', headers, body: JSON.stringify(data) });
  }

  function text(tag, value) {
    const el = document.createElement(tag);
    el.textContent = value;
    return el;
  }

  function answerForm(id) {
    const form = document.createElement('form');
    const label = text('label', '교육간호팀 답변');
    label.style.display = 'grid';
    const answer = document.createElement('textarea');
    answer.required = true;
    answer.maxLength = 3000;
    answer.rows = 3;
    const button = text('button', '답변 등록');
    label.append(answer);
    form.append(label, button);
    form.onsubmit = async event => {
      event.preventDefault();
      button.disabled = true;
      const current = sequence;
      try {
        await post('/api/education/questions', { id, answer: answer.value });
        if (current === sequence) await load(page, '답변을 등록했어요.');
      } catch (error) {
        if (current === sequence) status.textContent = error.message;
      } finally { button.disabled = false; }
    };
    return form;
  }

  function unlockForm(article, question) {
    const form = document.createElement('form');
    const label = text('label', question.needsPassword ? '비밀번호 설정' : '비밀번호');
    const password = document.createElement('input');
    password.type = 'password';
    password.required = true;
    password.minLength = 4;
    password.maxLength = 64;
    password.autocomplete = question.needsPassword ? 'new-password' : 'off';
    const button = text('button', question.needsPassword ? '설정하고 열기' : '비밀 질문 열기');
    const feedback = text('p', '');
    feedback.setAttribute('role', 'status');
    label.append(password);
    form.append(label, button, feedback);
    form.onsubmit = async event => {
      event.preventDefault();
      button.disabled = true;
      feedback.textContent = '';
      const current = sequence;
      try {
        const unlocked = await post('/api/questions/unlock', { id: question.id, password: password.value }, key);
        if (current !== sequence) return;
        const revealed = questionCard({ ...question, ...unlocked, locked: false });
        article.replaceWith(revealed);
        revealed.tabIndex = -1;
        revealed.focus();
      } catch (error) {
        if (current === sequence) feedback.textContent = error.message;
      } finally { button.disabled = false; }
    };
    return form;
  }

  function updatePasswordField() {
    const isPrivate = form.elements.visibility.value === 'private';
    byId('questionPasswordLabel').hidden = !isPrivate;
    form.elements.password.required = isPrivate;
    if (!isPrivate) form.elements.password.value = '';
  }

  function questionCard(question) {
    const article = document.createElement('article');
    article.style.cssText = 'border-top:1px solid #ddd5eb;padding:12px 0;overflow-wrap:anywhere';
    const visibility = question.visibility === 'private' ? '비밀 질문' : '공개 질문';
    const state = question.answered_at == null ? '답변 대기' : '답변 완료';
    const meta = [visibility, state, clock.format(question.created_at)];
    if (mode === 'admin') meta.push(question.ward, question.name);
    else if (question.author) meta.push(question.author);
    if (question.locked) {
      article.append(text('small', meta.join(' · ')), unlockForm(article, question));
      return article;
    }
    const body = text('p', question.body);
    body.style.whiteSpace = 'pre-wrap';
    article.append(text('small', meta.join(' · ')), text('h3', question.title), body);
    if (question.answer !== null) {
      const reply = text('p', question.answer);
      reply.style.whiteSpace = 'pre-wrap';
      article.append(text('strong', '교육간호팀 답변'), reply);
    } else if (mode === 'admin') article.append(answerForm(question.id));
    return article;
  }

  async function load(targetPage, message = '') {
    const current = ++sequence;
    status.textContent = '질문을 불러오는 중이에요.';
    previous.disabled = next.disabled = true;
    try {
      const path = mode === 'admin' ? '/api/education/questions' : '/api/questions';
      const headers = key ? { 'X-Question-Key': key } : {};
      const data = await api(path + '?page=' + targetPage, { headers });
      if (current !== sequence) return;
      page = targetPage;
      list.replaceChildren(...(data.results.length
        ? data.results.map(questionCard) : [text('p', '아직 등록된 질문이 없어요.')]));
      previous.hidden = page === 0;
      next.hidden = !data.more;
      status.textContent = message;
    } catch (error) {
      if (current === sequence) status.textContent = error.message;
    } finally {
      if (current === sequence) previous.disabled = next.disabled = false;
    }
  }

  function open(type) {
    mode = type;
    key = '';
    if (mode === 'learner') {
      try { key = browserKey(); }
      catch {
        key = '';
      }
    }
    page = 0;
    draft = undefined;
    form.reset();
    updatePasswordField();
    form.hidden = mode !== 'learner';
    form.querySelector('button').disabled = !key;
    list.replaceChildren();
    previous.hidden = next.hidden = true;
    const title = byId('questionsTitle');
    title.textContent = mode === 'admin' ? '교육간호팀 · 질문 관리' : '질문하기';
    dialog.showModal();
    title.focus();
    load(0, mode === 'learner' && !key ? '브라우저 저장이 차단되어 질문을 등록할 수 없어요.' : '');
  }

  form.addEventListener('change', updatePasswordField);
  form.onsubmit = async event => {
    event.preventDefault();
    if (!active || !key || submitting) return;
    const data = Object.fromEntries(new FormData(form));
    const serialized = JSON.stringify(data);
    if (draft?.serialized !== serialized) draft = { serialized, id: crypto.randomUUID() };
    const button = form.querySelector('button');
    const current = sequence;
    submitting = button.disabled = true;
    try {
      await post('/api/questions', { ...data, id: draft.id, ward: active.ward, name: active.name }, key);
      if (current !== sequence) return;
      form.reset();
      updatePasswordField();
      draft = undefined;
      await load(0, '질문을 등록했어요.');
    } catch (error) {
      if (current === sequence) status.textContent = error.message;
    } finally { submitting = button.disabled = false; }
  };

  byId('openQuestions').onclick = () => open('learner');
  byId('educationQuestions').onclick = () => open('admin');
  previous.onclick = () => load(page - 1);
  next.onclick = () => load(page + 1);
  dialog.addEventListener('close', () => {
    sequence++;
    key = '';
    form.reset();
    draft = undefined;
    list.replaceChildren();
    status.textContent = '';
  });
})();
