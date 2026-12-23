(() => {
  const tabs = [...document.querySelectorAll('[data-game-tab]')];
  const panels = [...document.querySelectorAll('[data-game-panel]')];
  const form = byId('dailyForm');
  const submit = byId('dailySubmit');
  const status = byId('dailyStatus');
  const choices = byId('dailyChoices');
  const missions = [['1월', 'score'], ['2월', 'februaryScore'], ['3월', 'marchScore'], ['4월', 'aprilScore']];
  let schedule;
  let scheduleFailed = false;
  let renderedProfile;
  let renderedDate;
  let currentQuestion;

  function showPanel(id, focusId) {
    for (const panel of panels) panel.hidden = panel.id !== id;
    for (const tab of tabs) {
      if (tab.dataset.gameTab === id) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    }
    if (active) window.drawGameNavigation(active);
    if (focusId) {
      const heading = byId(focusId);
      heading.focus({ preventScroll: true });
      heading.scrollIntoView({ block: 'start' });
    }
  }

  function renderQuiz(profile, date) {
    currentQuestion = schedule?.find(item => item.date === date);
    const result = profile.dailyQuizResults?.[date];
    const finished = !!result;
    byId('todayShortcut').textContent = finished ? '오늘 퀴즈 완료 · 결과 보기' : '오늘의 퀴즈';
    form.hidden = !currentQuestion || finished;
    byId('dailyFeedback').hidden = !finished;
    status.textContent = scheduleFailed ? '퀴즈를 불러오지 못했어요. 새로고침해 주세요.'
      : !schedule ? '문제를 불러오는 중이에요.'
      : !currentQuestion && !finished ? '오늘 공개된 퀴즈가 없어요.' : '';
    if (finished) {
      byId('dailyResult').textContent = result.correct ? '정답이에요!' : '정답을 확인해요.';
      byId('dailyExplanation').textContent = '정답 · ' + result.answer + ' / ' + result.explanation;
      return;
    }
    choices.replaceChildren();
    submit.disabled = true;
    if (!currentQuestion) return;
    byId('dailyPrompt').textContent = currentQuestion.prompt;
    currentQuestion.choices.forEach((choice, index) => {
      const label = document.createElement('label');
      const input = document.createElement('input');
      input.type = 'radio';
      input.name = 'dailyAnswer';
      input.value = String(index);
      input.required = true;
      label.append(input, ' ' + choice);
      choices.append(label);
    });
  }

  window.drawGameNavigation = profile => {
    const date = attendanceCalendar.format(new Date());
    const month = date.slice(0, 7);
    if (renderedProfile !== profile || renderedDate !== date) {
      renderedProfile = profile;
      renderedDate = date;
      renderQuiz(profile, date);
    }
    const days = (profile.attendanceDates ?? []).filter(day => day.startsWith(month + '-')).length;
    const [year, monthNumber] = month.split('-').map(Number);
    const monthDays = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
    byId('recordAttendance').textContent = '이번 달 ' + days + '일 출석 · ' + (100 * days / monthDays).toFixed(1) + '%';
    const answers = Object.entries(profile.dailyQuizResults ?? {}).filter(([day]) => day.startsWith(month + '-'));
    const correct = answers.filter(([, result]) => result.correct).length;
    const published = new Set((schedule ?? []).filter(item => item.date.startsWith(month + '-') && item.date <= date).map(item => item.date));
    for (const [day] of answers) published.add(day);
    byId('recordDailyParticipation').textContent = '참여율 · ' + (published.size
      ? (100 * answers.length / published.size).toFixed(1) + '% (' + answers.length + '/' + published.size + '문제)'
      : '공개된 문제 없음');
    byId('recordDailyAccuracy').textContent = '정답률 · ' + (answers.length
      ? (100 * correct / answers.length).toFixed(1) + '% (' + correct + '/' + answers.length + '문제)' : '응답 없음');
    byId('recordMissionScores').replaceChildren(...missions.map(([label, field]) => {
      const li = document.createElement('li');
      li.textContent = label + ' · ' + (profile[field] == null ? '미제출' : profile[field] + '점');
      return li;
    }));
    const passed = [profile.score === 100, (profile.februaryScore ?? 0) >= 80,
      profile.marchScore === 100, (profile.aprilScore ?? 0) >= 80].filter(Boolean).length;
    const next = [3, 6, 9].find(goal => goal > passed);
    byId('recordGrowth').textContent = '미션 합격 ' + passed + '회' + (next ? ' · 다음 진화까지 ' + (next - passed) + '회' : '');
  };

  form.onchange = () => { submit.disabled = !form.querySelector(':checked'); };
  form.onsubmit = event => {
    event.preventDefault();
    if (!active) return;
    const date = attendanceCalendar.format(new Date());
    if (!currentQuestion || currentQuestion.date !== date) {
      renderedDate = undefined;
      window.drawGameNavigation(active);
      return;
    }
    const choice = form.querySelector(':checked');
    if (!choice || form.hidden) return;
    const results = active.dailyQuizResults ??= {};
    if (results[date]) return;
    results[date] = {
      correct: Number(choice.value) === currentQuestion.correct,
      answer: currentQuestion.choices[currentQuestion.correct],
      explanation: currentQuestion.explanation
    };
    if (!save()) {
      delete results[date];
      status.textContent = '이 기기에 퀴즈 결과를 저장하지 못했어요.';
      return;
    }
    renderQuiz(active, date);
    window.drawGameNavigation(active);
  };

  const headings = { gameLearn: 'dailyHeading', gameRecords: 'recordsHeading', gameQuestions: 'questionsPageHeading' };
  for (const tab of tabs) tab.onclick = () => {
    const id = tab.dataset.gameTab;
    showPanel(id, headings[id]);
    if (id === 'gameHome') window.scrollTo(0, 0);
  };
  byId('todayShortcut').onclick = () => showPanel('gameLearn', 'dailyHeading');
  byId('monthShortcut').onclick = () => showPanel('gameLearn', 'monthlyHeading');
  window.resetGameNavigation = () => showPanel('gameHome');

  fetch('./daily-quizzes.json')
    .then(response => {
      if (!response.ok) throw new Error('quiz schedule');
      return response.json();
    })
    .then(items => {
      schedule = items.filter(item => /^\d{4}-\d{2}-\d{2}$/.test(item?.date)
        && typeof item.prompt === 'string' && Array.isArray(item.choices)
        && item.choices.length >= 2 && item.choices.every(choice => typeof choice === 'string')
        && Number.isInteger(item.correct) && item.correct >= 0 && item.correct < item.choices.length
        && typeof item.explanation === 'string');
    })
    .catch(() => { scheduleFailed = true; })
    .finally(() => {
      renderedDate = undefined;
      if (active) window.drawGameNavigation(active);
    });
})();
