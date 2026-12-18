(() => {
  const screen = byId('mayScreen');
  const question = byId('mayQuestion');
  const feedback = byId('mayFeedback');
  const next = byId('nextMayQuestion');
  const questionTwo = byId('mayQuestionTwo');
  const feedbackTwo = byId('mayFeedbackTwo');
  const submitOne = byId('submitMayOne');
  const summary = byId('maySummary');
  const showSummary = byId('showMaySummary');
  const answerOneLabel = ['①', '②', '③', '④'];
  const naverFormUrl = ''; // 교육 담당자가 안내한 HTTPS 폼 주소를 입력하세요.
  if (naverFormUrl) {
    const link = byId('mayNaverForm');
    link.href = naverFormUrl;
    link.hidden = false;
    byId('mayNaverPending').hidden = true;
  }
  let firstAnswer = '';
  let secondAnswer = '';
  const submitTwo = byId('submitMayTwo');

  byId('startMay').onclick = () => {
    firstAnswer = secondAnswer = '';
    question.reset();
    submitOne.disabled = true;
    summary.hidden = showSummary.hidden = true;
    question.hidden = false;
    feedback.hidden = true;
    questionTwo.hidden = feedbackTwo.hidden = next.hidden = true;
    byId('game').hidden = true;
    screen.hidden = false;
    byId('mayPrompt').focus();
  };

  question.onchange = () => {
    submitOne.disabled = !question.elements.mayAnswer.value;
  };

  question.onsubmit = event => {
    event.preventDefault();
    const answer = question.elements.mayAnswer.value;
    const number = answerOneLabel[Number(answer) - 1];
    if (question.hidden || !number) return;
    firstAnswer = answer;
    byId('maySelection').textContent = '내 선택 ' + number + (answer === '2' ? ' · 맞았어요!' : ' · 해설을 확인해 보세요.');
    question.hidden = true;
    feedback.hidden = false;
    next.hidden = false;
    byId('mayFeedbackTitle').focus();
  };

  next.onclick = () => {
    next.hidden = feedback.hidden = true;
    questionTwo.reset();
    submitTwo.disabled = true;
    questionTwo.hidden = false;
    byId('mayPromptTwo').focus();
  };

  questionTwo.onchange = () => {
    submitTwo.disabled = !questionTwo.elements.mayAnswerTwo.value;
  };

  questionTwo.onsubmit = event => {
    event.preventDefault();
    const answer = questionTwo.elements.mayAnswerTwo.value;
    if (questionTwo.hidden || !['O', 'X'].includes(answer)) return;
    secondAnswer = answer;
    byId('maySelectionTwo').textContent = '내 선택 ' + answer + (answer === 'X' ? ' · 맞았어요!' : ' · 해설을 확인해 보세요.');
    questionTwo.hidden = true;
    feedbackTwo.hidden = false;
    showSummary.hidden = false;
    byId('mayFeedbackTitleTwo').focus();
  };

  showSummary.onclick = () => {
    if (!firstAnswer || !secondAnswer) return;
    const firstCorrect = firstAnswer === '2';
    const secondCorrect = secondAnswer === 'X';
    byId('mayCorrectCount').textContent = '2문항 중 ' + (Number(firstCorrect) + Number(secondCorrect)) + '문항 정답';
    byId('mayResultOne').textContent = '1번 · ' + (firstCorrect ? '정답' : '오답') +
      ' · 내 선택 ' + answerOneLabel[Number(firstAnswer) - 1] + ' · 정답 ②';
    byId('mayResultTwo').textContent = '2번 · ' + (secondCorrect ? '정답' : '오답') +
      ' · 내 선택 ' + secondAnswer + ' · 정답 X';
    showSummary.hidden = true;
    summary.hidden = false;
    byId('maySummaryTitle').focus();
  };

  byId('leaveMay').onclick = () => {
    screen.hidden = true;
    byId('game').hidden = false;
    byId('startMay').focus();
  };

  const viewer = byId('mayReferenceViewer');
  const image = byId('mayReferenceImage');
  const scroll = byId('mayReferenceScroll');
  const zoom = byId('mayReferenceZoom');

  function setOriginal(zoomed) {
    scroll.dataset.original = String(zoomed);
    zoom.textContent = zoomed ? '화면에 맞추기' : '원본 크기';
    zoom.setAttribute('aria-pressed', String(zoomed));
    if (!zoomed) scroll.scrollTo(0, 0);
  }

  let opener;
  for (const button of screen.querySelectorAll('[data-may-expand]')) {
    button.onclick = () => {
      const figure = button.closest('figure');
      const source = figure.querySelector('img');
      image.src = source.src;
      image.alt = source.alt;
      byId('mayReferenceTitle').textContent = figure.querySelector('strong').textContent;
      opener = button;
      viewer.showModal();
      setOriginal(false);
    };
  }
  zoom.onclick = () => setOriginal(scroll.dataset.original !== 'true');
  viewer.onclose = () => opener?.focus();
})();
