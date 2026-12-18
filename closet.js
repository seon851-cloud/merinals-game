const scenes = [["night", "밤하늘", "🌙　✦　☁️", "#172042", "#60588d", "#252849"], ["cherry", "벚꽃길", "🌸　🌳　🌸", "#ffeaef", "#ffc5d8", "#f6d4be"], ["christmas", "크리스마스", "🎄　🎁　🎄", "#294f55", "#81a99b", "#d8efeb"], ["beach", "해변", "🌴　☀️　🐚", "#80d5f0", "#54c9c7", "#f9d395"], ["camp", "캠핑장", "🌲　⛺　🌲", "#f7bb83", "#8aab82", "#536a51"], ["space", "우주", "🪐　✧　🚀", "#211941", "#6953a2", "#242444"], ["flowers", "꽃밭", "🌷　🌼　🌻", "#bde7fa", "#bfe3a1", "#83b779"], ["winter", "겨울밤", "❄️　☃️　❄️", "#253657", "#6d8baf", "#d9eaf8"]];
const accessories = [["", "없음", "–"], ["nurse", "간호사 모자", "✚"], ["rabbit", "토끼 모자", ""], ["bear", "곰돌이 모자", ""], ["frog", "개구리 모자", ""], ["crown", "왕관", "👑"], ["bow", "리본", "🎀"], ["surgery", "수술 모자", "✦"], ["flowers", "꽃 화관", ""], ["santa", "산타 모자", ""], ["witch", "마녀 모자", ""], ["party", "파티 모자", ""], ["star", "별 머리핀", "⭐"], ["donut", "도넛", "🍩"], ["strawberry", "딸기 모자", ""], ["earmuffs", "귀마개", ""], ["mask", "마스크", ""]];

function sceneStyle(element, scene) {
  const [id, , , sky, horizon, floor] = scene;
  element.style.setProperty('--scene-sky', sky);
  element.style.setProperty('--scene-horizon', horizon);
  element.style.setProperty('--scene-floor', floor);
  element.dataset.scene = id;
}
function choices(container, options, key) {
  for (const option of options) {
    const [value, label, art] = option;
    const button = document.createElement('button');
    const preview = document.createElement('span');
    button.type = 'button';
    button.value = value;
    if (option.length > 3) {
      preview.className = 'scene-art';
      sceneStyle(preview, option);
    } else {
      preview.textContent = art;
      preview.className = 'item-art';
      preview.dataset.item = value;
    }
    preview.setAttribute('aria-hidden', 'true');
    button.append(preview, document.createTextNode(label));
    button.onclick = () => { active[key] = value; save(); draw(); };
    container.append(button);
  }
}
choices(byId('scenes'), [['','병원 공간','🏥'], ...scenes], 'scene');
choices(byId('accessories'), accessories, 'accessory');
function drawCloset() {
  const scene = scenes.find(([id]) => id === active.scene);
  const backdrop = byId('backdrop');
  backdrop.classList.toggle('scene-art', Boolean(scene));
  if (scene) {
    sceneStyle(backdrop, scene);
    backdrop.style.removeProperty('background-image');
  }
  const item = accessories.find(([id]) => id === active.accessory) || accessories[0];
  const overlay = byId('accessory');
  overlay.dataset.item = item[0];
  overlay.textContent = item[0] ? item[2] : '';
  for (const [id, current] of [['scenes', scene?.[0] || ''], ['accessories', item[0]]]) {
    for (const button of byId(id).children) button.setAttribute('aria-pressed', button.value === current);
  }
}
if ('serviceWorker' in navigator && isSecureContext) {
  navigator.serviceWorker.register('./sw.js').catch(console.error);
}
