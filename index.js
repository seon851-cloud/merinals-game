const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } });
const denied = () => json({ error: '잘못된 접근입니다' }, 401);
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const encoder = new TextEncoder();

async function matches(key, input, digest) {
  if (!/^[a-f0-9]{64}$/.test(digest ?? '')) return false;
  const signature = Uint8Array.from(digest.match(/../g), byte => parseInt(byte, 16));
  return crypto.subtle.verify('HMAC', key, signature, encoder.encode(input));
}

async function sessionKey(env) {
  const key = Uint8Array.from(env.MERRY_ADMIN_KEY.match(/../g), byte => parseInt(byte, 16));
  return crypto.subtle.importKey('raw', key, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

const sessionCookie = (value, age) =>
  'merry_admin=' + value + '; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=' + age;

async function isAdmin(request, env) {
  const cookie = request.headers.get('Cookie')?.match(/(?:^|; *)merry_admin=([^;]+)/)?.[1];
  if (!cookie) return false;
  const [expiry, nonce, signature] = cookie.split('.');
  return Number(expiry) > Date.now() && !!nonce && await matches(await sessionKey(env), 'session:' + expiry + '.' + nonce, signature);
}

async function login(request, env) {
  const window = Math.floor(Date.now() / 60000);
  const attempt = await env.DB.prepare(
    'INSERT INTO login_attempts VALUES (?, 1) ON CONFLICT(window) DO UPDATE SET attempts = attempts + 1 RETURNING attempts'
  ).bind(window).first();
  if (attempt.attempts > 8) return denied();
  if (attempt.attempts === 1) await env.DB.prepare('DELETE FROM login_attempts WHERE window < ?').bind(window).run();
  const { staff, name } = await request.json();
  if (typeof staff !== 'string' || typeof name !== 'string' || staff.length > 32 || name.length > 80) return denied();
  const key = await sessionKey(env);
  if (!await matches(key, JSON.stringify([staff.trim(), name.trim()]), env.MERRY_ADMIN_DIGEST)) return denied();
  const token = (Date.now() + 3600000) + '.' + crypto.randomUUID();
  const signature = hex(await crypto.subtle.sign('HMAC', key, encoder.encode('session:' + token)));
  return json({}, 200, { 'Set-Cookie': sessionCookie(token + '.' + signature, 3600) });
}

async function sync(request, env) {
  const { ward, staff, name, dates, scores, marks = {} } = await request.json();
  if (![ward, staff, name].every(value => typeof value === 'string' && value.trim() && value.length <= 80) ||
      ward === '교육간호팀' || !Array.isArray(dates) || dates.length > 4000 ||
      !dates.every(date => typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)) ||
      !Array.isArray(scores) || scores.length !== 4 ||
      !scores.every(score => score === null || Number.isInteger(score) && score >= 0 && score <= 100)) {
    return json({ error: '교육 기록을 확인해 주세요.' }, 400);
  }
  const fields = ['january', 'february', 'march', 'april'];
  const lengths = [6, 5, 4, 5];
  const update = env.DB.prepare(`
    INSERT INTO trainees VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(ward, staff) DO UPDATE SET
      attendance = (SELECT json_group_array(value) FROM (
        SELECT value FROM json_each(trainees.attendance)
        UNION SELECT value FROM json_each(excluded.attendance)
      )),
      january = coalesce(trainees.january, excluded.january),
      february = coalesce(trainees.february, excluded.february),
      march = coalesce(trainees.march, excluded.march),
      april = coalesce(trainees.april, excluded.april)
  `).bind(ward, staff, name, JSON.stringify([...new Set(dates)]), ...scores);
  const items = fields.flatMap((field, i) => {
    const values = marks?.[i + 1];
    if (scores[i] === null || !Array.isArray(values) || values.length !== lengths[i] ||
        !values.every(value => typeof value === 'boolean')) return [];
    return [env.DB.prepare(`
      INSERT OR IGNORE INTO mission_marks
      SELECT ward, staff, ?, ? FROM trainees WHERE ward = ? AND staff = ? AND ${field} = ?
    `).bind(i + 1, JSON.stringify(values), ward, staff, scores[i])];
  });
  await env.DB.batch([update, ...items]);
  return json({});
}

async function questionOwner(request) {
  const token = request.headers.get('X-Question-Key') ?? '';
  if (!/^[a-f0-9]{64}$/.test(token)) return null;
  return hex(await crypto.subtle.digest('SHA-256', encoder.encode(token)));
}

const validText = (value, max) => typeof value === 'string' && value.trim().length > 0 && value.length <= max;

function questionAuthor(ward, name) {
  const unit = ward.replace(/^(\d+)병동(?=\s|\(|$)/, '$1W');
  const letters = Array.from(name.trim());
  const masked = letters.length < 2 ? '*' : letters.length === 2
    ? letters[0] + '*' : letters[0] + '*'.repeat(letters.length - 2) + letters.at(-1);
  return unit + ' ' + masked;
}

const validQuestionPassword = value =>
  typeof value === 'string' && value.trim().length >= 4 && value.length <= 64;

async function questionPassword(id, password) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({
    name: 'PBKDF2', hash: 'SHA-256', salt: encoder.encode(id), iterations: 100000
  }, key, 256));
}

async function unlockQuestion(request, env) {
  const owner = await questionOwner(request);
  if (!owner) return denied();
  const data = await request.json();
  if (typeof data?.id !== 'string' || !/^[a-f0-9-]{36}$/.test(data.id) || !validQuestionPassword(data.password)) {
    return json({ error: '비밀번호를 4~64자로 입력해 주세요.' }, 400);
  }
  const window = Math.floor(Date.now() / 60000);
  const question = await env.DB.prepare(`
    UPDATE questions SET password_attempts = CASE WHEN password_window = ? THEN password_attempts + 1 ELSE 1 END,
      password_window = ?
    WHERE id = ? AND owner = ? AND visibility = 'private'
      AND (password_window != ? OR password_attempts < 8)
    RETURNING title, body, answer, password_digest
  `).bind(window, window, data.id, owner, window).first();
  if (!question) return json({ error: '질문을 열 수 없어요. 잠시 후 다시 시도해 주세요.' }, 403);
  const digest = await questionPassword(data.id, data.password);
  if (question.password_digest === null) {
    const result = await env.DB.prepare(`
      UPDATE questions SET password_digest = ? WHERE id = ? AND owner = ? AND password_digest IS NULL
    `).bind(digest, data.id, owner).run();
    if (!result.meta.changes) return json({ error: '비밀번호가 설정됐어요. 목록을 다시 열어 주세요.' }, 409);
  } else {
    let difference = 0;
    for (let i = 0; i < digest.length; i++) difference |= digest.charCodeAt(i) ^ question.password_digest.charCodeAt(i);
    if (difference !== 0) return json({ error: '비밀번호가 일치하지 않아요.' }, 403);
  }
  const { title, body, answer } = question;
  return json({ title, body, answer });
}

async function questions(request, env, url) {
  const admin = url.pathname === '/api/education/questions';
  const method = request.method;
  if (admin && !await isAdmin(request, env)) return denied();

  if (method === 'GET') {
    const page = Number(url.searchParams.get('page') ?? 0);
    if (!Number.isSafeInteger(page) || page < 0 || page > 10000) return json({ error: '페이지를 확인해 주세요.' }, 400);
    const fields = 'id, visibility, title, body, created_at, answer, answered_at';
    const order = ' ORDER BY created_at DESC, id DESC LIMIT 21 OFFSET ?';
    const query = admin
      ? env.DB.prepare('SELECT ' + fields + ', ward, name FROM questions' + order).bind(page * 20)
      : env.DB.prepare('SELECT ' + fields + ", ward, name, password_digest FROM questions WHERE visibility = 'public' OR owner = ?" + order)
          .bind(await questionOwner(request), page * 20);
    const { results } = await query.all();
    const rows = results.slice(0, 20);
    return json({
      results: admin ? rows : rows.map(({ ward, name, password_digest, ...question }) => {
        const author = questionAuthor(ward, name);
        if (question.visibility === 'public') return { ...question, author };
        return {
          id: question.id, visibility: question.visibility, created_at: question.created_at,
          answered_at: question.answered_at, author, locked: true, needsPassword: password_digest === null
        };
      }),
      more: results.length > 20
    });
  }

  if (method !== 'POST') return json({ error: '지원하지 않는 요청입니다.' }, 405);

  const data = await request.json();
  if (!data || typeof data.id !== 'string' || !/^[a-f0-9-]{36}$/.test(data.id)) {
    return json({ error: '질문 정보를 확인해 주세요.' }, 400);
  }
  if (admin) {
    if (!validText(data.answer, 3000)) return json({ error: '답변을 3,000자 이내로 입력해 주세요.' }, 400);
    const result = await env.DB.prepare(
      'UPDATE questions SET answer = ?, answered_at = ? WHERE id = ? AND answer IS NULL'
    ).bind(data.answer.trim(), Date.now(), data.id).run();
    if (!result.meta.changes) return json({ error: '이미 답변이 등록됐거나 찾을 수 없는 질문이에요.' }, 409);
    return json({});
  }
  const owner = await questionOwner(request);
  if (!owner) return denied();
  if (!['public', 'private'].includes(data.visibility) ||
      !validText(data.title, 100) || !validText(data.body, 3000) ||
      !validText(data.ward, 80) || !validText(data.name, 80) || data.ward === '교육간호팀') {
    return json({ error: '제목과 질문 내용을 확인해 주세요.' }, 400);
  }
  if (data.visibility === 'private' && !validQuestionPassword(data.password)) {
    return json({ error: '비밀 질문 비밀번호를 4~64자로 입력해 주세요.' }, 400);
  }
  const digest = data.visibility === 'private' ? await questionPassword(data.id, data.password) : null;
  const result = await env.DB.prepare(`
    INSERT INTO questions (id, owner, visibility, ward, name, title, body, created_at, password_digest)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(id) DO NOTHING
  `).bind(data.id, owner, data.visibility, data.ward.trim(), data.name.trim(),
    data.title.trim(), data.body.trim(), Date.now(), digest).run();
  if (!result.meta.changes) {
    const original = await env.DB.prepare('SELECT owner FROM questions WHERE id = ?').bind(data.id).first();
    if (original?.owner !== owner) return denied();
  }
  return json({}, 201);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(request);
    if (request.method === 'POST' && request.headers.get('Origin') !== url.origin) return denied();
    try {
      if (request.method === 'POST' && url.pathname === '/api/questions/unlock') return await unlockQuestion(request, env);
      if (url.pathname === '/api/questions' || url.pathname === '/api/education/questions') {
        return await questions(request, env, url);
      }
      if (request.method === 'POST' && url.pathname === '/api/education/login') return await login(request, env);
      if (request.method === 'POST' && url.pathname === '/api/education/logout') {
        return json({}, 200, { 'Set-Cookie': sessionCookie('', 0) });
      }
      if (request.method === 'POST' && url.pathname === '/api/education/sync') return await sync(request, env);
      if (request.method === 'GET' && url.pathname === '/api/education/results') {
        if (!await isAdmin(request, env)) return denied();
        const { results } = await env.DB.prepare(`
          SELECT trainees.*, (
            SELECT json_group_object(month, json(marks))
            FROM mission_marks m WHERE m.ward = trainees.ward AND m.staff = trainees.staff
          ) AS item_marks FROM trainees ORDER BY ward, name, staff
        `).all();
        return json({ results });
      }
      return json({ error: '페이지를 찾을 수 없어요.' }, 404);
    } catch {
      return json({ error: '지금은 교육 기록에 연결할 수 없어요.' }, 503);
    }
  }
};
