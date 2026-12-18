(() => {
  const form = byId('educationLogin');
  const status = byId('educationStatus');
  const results = byId('educationResults');
  const ward = byId('educationWard');
  const records = byId('educationRecords');
  let participants = [];
  let selectedReport = null;
  const missions = [
    ['january', '손씻기 순서'], ['february', 'PDA 투약 5 Rights'],
    ['march', '우선순위 정하기'], ['april', '항암요법']
  ];
  const sent = new Map();
  const pending = new Map();

  async function request(action, body) {
    const response = await fetch('/api/education/' + action, body === undefined ? {} : {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body)
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data;
  }

  async function syncRecord(staff, profile) {
    if (!staff) return;
    const { ward, name, attendanceDates, score, februaryScore, marchScore, aprilScore } = profile;
    const data = {
      ward, staff, name, dates: attendanceDates ?? [],
      scores: [score, februaryScore, marchScore, aprilScore].map(value => value ?? null),
      marks: profile.missionMarks ?? {}
    };
    const key = JSON.stringify([ward, staff]);
    const snapshot = JSON.stringify(data);
    const previous = pending.get(key);
    if (previous) await previous.catch(() => {});
    if (sent.get(key) === snapshot) return;
    const transfer = request('sync', data).then(() => sent.set(key, snapshot));
    pending.set(key, transfer);
    try { await transfer; }
    finally { if (pending.get(key) === transfer) pending.delete(key); }
  }

  window.syncEducationRecord = async (staff, profile) => {
    const notice = byId('educationSyncNotice');
    try {
      await syncRecord(staff, profile);
      notice.hidden = true;
    } catch {
      notice.textContent = '교육간호팀에 기록을 보내지 못했어요. 브라우저에 저장된 기록은 다음 연결 때 다시 전송돼요.';
      notice.hidden = false;
    }
  };

  async function syncBrowserRecords() {
    const transfers = Object.entries(profiles).map(async ([key, profile]) => {
      const [, staff] = JSON.parse(key);
      return syncRecord(staff, profile);
    });
    return (await Promise.allSettled(transfers)).some(result => result.status === 'rejected');
  }

  function appendTable(title, labels, rows) {
    const heading = document.createElement('h3');
    heading.textContent = title;
    const wrapper = document.createElement('div');
    wrapper.style.overflowX = 'auto';
    const table = document.createElement('table');
    const header = table.createTHead().insertRow();
    for (const label of labels) {
      const th = document.createElement('th');
      th.scope = 'col';
      th.textContent = label;
      header.append(th);
    }
    const body = table.createTBody();
    for (const values of rows) {
      const row = body.insertRow();
      for (const value of values) row.insertCell().textContent = value;
    }
    if (!rows.length) {
      const cell = body.insertRow().insertCell();
      cell.colSpan = labels.length;
      cell.textContent = '조회할 참여자가 없어요.';
    }
    wrapper.append(table);
    records.append(heading, wrapper);
  }

  function appendErrorChart(month, learners) {
    const labels = [
      steps.map((step, i) => (i + 1) + '단계 · ' + step),
      februaryCases.map((_, i) => '사례 ' + (i + 1)),
      marchLetters.map(letter => '환자 ' + letter),
      aprilTopics.map((topic, i) => (i + 1) + '번 · ' + topic)
    ][month - 1];
    const completed = learners.filter(person => person[missions[month - 1][0]] != null);
    let derivedCount = 0;
    const samples = completed.flatMap(person => {
      const marks = JSON.parse(person.item_marks || '{}')[month];
      if (Array.isArray(marks) && marks.length === labels.length) return [marks];
      if (month === 1 && (person.january === 0 || person.january === 100)) {
        derivedCount++;
        return [labels.map(() => person.january === 100)];
      }
      return [];
    });
    const heading = document.createElement('h4');
    heading.textContent = month === 2 ? '사례별 오답률' : '문항별 오답률';
    const note = document.createElement('p');
    note.textContent = samples.length
      ? '공식 제출 ' + completed.length + '명 중 ' + samples.length + '명 집계'
      : completed.length
        ? '공식 제출 ' + completed.length + '명 · 총점만 저장되어 문항별 오답을 확인할 수 없어요.'
        : '아직 공식 제출이 없어요.';
    if (derivedCount) note.append(' · 총점으로 6단계 결과를 확인한 ' + derivedCount + '명 포함');
    if (samples.length && month === 2) note.append(' · 항목 하나라도 틀린 사례를 오답으로 집계');
    records.append(heading, note);
    if (!samples.length) return;
    const counts = labels.map((_, i) => samples.filter(marks => marks[i] === false).length);
    const max = Math.max(...counts);
    if (max > 0) {
      const summary = document.createElement('p');
      summary.textContent = '오답 최다 · ' + labels.filter((_, i) => counts[i] === max).join(', ');
      records.append(summary);
    }
    labels.forEach((label, i) => {
      const row = document.createElement('div');
      row.style.marginBottom = '8px';
      const value = document.createElement('span');
      const percent = counts[i] * 100 / samples.length;
      value.textContent = label + ' · ' + percent.toFixed(1) + '% (' + counts[i] + '/' + samples.length + '명)';
      const bar = document.createElement('progress');
      bar.max = 100;
      bar.value = percent;
      bar.style.cssText = 'display:block;width:100%;height:14px;accent-color:' +
        (max > 0 && counts[i] === max ? '#a23d62' : '#514087');
      bar.setAttribute('aria-label', value.textContent);
      row.append(value, bar);
      records.append(row);
    });
  }

  function renderDetail() {
    records.replaceChildren();
    const attendance = selectedReport === 'attendance';
    const mission = attendance ? null : missions[selectedReport - 1];
    byId('educationWardFilter').hidden = !attendance && !mission;
    if (!attendance && !mission) {
      const message = document.createElement('p');
      message.textContent = '이 달의 미션은 아직 등록되지 않았어요.';
      records.append(message);
      return;
    }
    const filtered = participants.filter(person => !ward.value || person.ward === ward.value);
    const year = attendanceCalendar.format(new Date()).slice(0, 4) + '-';
    const labels = attendance ? ['사번', '이름', '출석일수', '출석률'] : ['사번', '이름', '공식 점수'];
    const wards = [...new Set(filtered.map(person => person.ward))];
    if (!wards.length) {
      appendTable(ward.value || '전체 병동', labels, []);
      return;
    }
    for (const unit of wards) {
      const rows = filtered.filter(person => person.ward === unit).map(person => {
        if (!attendance) {
          const score = person[mission[0]];
          return [person.staff, person.name, score == null ? '미제출' : score + '점'];
        }
        const days = JSON.parse(person.attendance).filter(date => date.startsWith(year)).length;
        return [person.staff, person.name, days + '일', Math.min(100, days * 100 / 365).toFixed(2) + '%'];
      });
      appendTable(unit, labels, rows);
      if (!attendance) appendErrorChart(selectedReport, filtered.filter(person => person.ward === unit));
    }
  }

  function openReport(report) {
    selectedReport = report;
    ward.value = '';
    byId('educationOverview').hidden = true;
    byId('educationDetail').hidden = false;
    const title = byId('educationDetailTitle');
    const mission = missions[report - 1];
    title.textContent = report === 'attendance' ? '올해 출석 현황'
      : report + '월' + (mission ? ' · ' + mission[1] : ' 미션');
    renderDetail();
    title.focus();
  }

  function showOverview() {
    const previous = selectedReport;
    selectedReport = null;
    byId('educationDetail').hidden = true;
    byId('educationOverview').hidden = false;
    if (previous === 'attendance') byId('educationAttendance').focus();
    else if (previous) byId('educationMonths').children[previous - 1]?.focus();
  }

  for (let month = 1; month <= 12; month++) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'primary';
    card.style.minHeight = '64px';
    const name = document.createElement('strong');
    name.textContent = month + '월';
    const description = document.createElement('small');
    description.style.display = 'block';
    description.textContent = missions[month - 1]?.[1] ?? '미션 미등록';
    card.append(name, description);
    card.onclick = () => openReport(month);
    byId('educationMonths').append(card);
  }
  byId('educationAttendance').onclick = () => openReport('attendance');
  byId('educationBackMonths').onclick = showOverview;

  async function load() {
    const syncFailed = await syncBrowserRecords();
    participants = (await request('results')).results;
    const previous = ward.value;
    const wards = [...new Set(participants.map(person => person.ward))].sort((a, b) => a.localeCompare(b, 'ko', { numeric: true }));
    ward.replaceChildren(new Option('전체 병동', ''), ...wards.map(value => new Option(value, value)));
    ward.value = wards.includes(previous) ? previous : '';
    if (selectedReport !== null) renderDetail();
    status.textContent = syncFailed ? '이 브라우저의 일부 기록을 보내지 못했어요. 새로고침으로 다시 시도해 주세요.' : '';
  }

  function close() {
    byId('educationPanel').hidden = true;
    results.hidden = true;
    form.hidden = false;
    form.reset();
    status.textContent = '';
    participants = [];
    showOverview();
    records.replaceChildren();
    showWelcome();
  }

  window.openEducationLogin = () => {
    byId('welcome').hidden = true;
    byId('login').hidden = true;
    byId('educationPanel').hidden = false;
    form.elements.staff.focus();
  };
  byId('welcomeAdmin').onclick = window.openEducationLogin;
  byId('educationBack').onclick = close;
  ward.onchange = renderDetail;
  form.onsubmit = async event => {
    event.preventDefault();
    const button = form.querySelector('button');
    button.disabled = true;
    status.textContent = '';
    try {
      await request('login', Object.fromEntries(new FormData(form)));
      await load();
      form.reset();
      form.hidden = true;
      results.hidden = false;
    } catch (error) {
      status.textContent = error.message;
      if (error.message === '잘못된 접근입니다') window.alert(error.message);
    } finally {
      button.disabled = false;
    }
  };
  byId('educationRefresh').onclick = async () => {
    try { await load(); }
    catch (error) { status.textContent = error.message; }
  };
  byId('educationLogout').onclick = async () => {
    try { await request('logout', {}); close(); }
    catch (error) { status.textContent = error.message; }
  };
})();
