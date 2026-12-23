/* action-levels.js — Mode B level select logic */

const MAX_LEVEL = ProgressStore.MAX_LEVEL;
const PER_PAGE = 5;

let trackStart = 1;
let selectedLevel = 1;

function loadProgress() {
  return ProgressStore.load();
}

function unlockedLevel() {
  const progress = loadProgress();
  return ProgressStore.actionLevelsUnlocked(progress.endlessBest.wave, progress.actionCleared);
}

function unlockRequirement(target, cleared) {
  const missing = [];
  for (let level = 1; level < target; level++) {
    if (!cleared.has(level)) missing.push(level);
  }
  const route = missing.length === 1
    ? `通关第 ${missing[0]} 关`
    : `从第 ${missing[0]} 关起补齐前 ${target - 1} 关`;
  return `${route}，或无尽最佳达到第 ${(target - 1) * 3} 波`;
}

function renderLevelTrack() {
  const track = document.getElementById('levelTrack');
  const unlocked = unlockedLevel();
  const progress = loadProgress();
  const cleared = new Set(progress.actionCleared || []);

  track.innerHTML = '';
  const end = Math.min(MAX_LEVEL, trackStart + PER_PAGE - 1);

  for (let i = trackStart; i <= end; i++) {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'level-card';

    const isCleared = cleared.has(i);
    const isAvailable = i <= unlocked && !isCleared;
    const isLocked = i > unlocked;

    if (isCleared) card.classList.add('cleared');
    else if (isAvailable) card.classList.add('available');
    else card.classList.add('locked');

    if (i === selectedLevel && !isLocked) card.classList.add('selected');

    const { chapter, encounter } = ActionLogic.levelConfig(i);
    const starCount = isCleared ? Math.max(0, Math.min(3, progress.stars.action[i] || 0)) : 0;
    const requirement = isLocked ? unlockRequirement(i, cleared) : '';
    card.setAttribute('aria-label', `第 ${i} 关，${encounter.title}${isLocked ? `，${requirement}后解锁` : isCleared ? `，已通关${starCount}星` : ''}`);
    card.innerHTML = `
      <span class="level-number">${chapter.name}</span>
      <span class="level-title">第 ${i} 关</span>
      <span class="level-name">${encounter.title}</span>
      ${starCount ? `<span class="level-stars" aria-hidden="true">${'★'.repeat(starCount)}</span>` : ''}
      ${isLocked ? '<span class="level-lock-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="5" y="10" width="14" height="11" rx="3" fill="none" stroke="currentColor" stroke-width="2.2"/><path d="M8 10V7a4 4 0 0 1 8 0v3M12 14v3" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg></span>' : ''}
      ${i === MAX_LEVEL ? '<span class="boss-tag">BOSS</span>' : ''}
    `;
    card.addEventListener('click', () => {
      if (isLocked) {
        document.getElementById('unlockHint').textContent = `第 ${i} 关需${requirement}后解锁。`;
      } else {
        selectLevel(i);
      }
    });

    track.appendChild(card);
  }

  document.getElementById('trackRange').textContent = `第 ${trackStart} – ${end} 关`;
  document.getElementById('trackPrev').disabled = trackStart <= 1;
  document.getElementById('trackNext').disabled = end >= MAX_LEVEL;
}

function selectLevel(level) {
  const picked = Math.floor(Number(level));
  const safe = Number.isFinite(picked) ? picked : 1;
  selectedLevel = Math.max(1, Math.min(MAX_LEVEL, unlockedLevel(), safe));
  const remembered = ProgressStore.update(saved => { saved.actionSelectedLevel = selectedLevel; });
  renderLevelTrack();
  renderLevelPreview();
  renderUnlockHint();
  if (!remembered) document.getElementById('unlockHint').textContent = '选关保存失败，本次仍可开始闯关。';
}

function renderUnlockHint() {
  const unlocked = unlockedLevel();
  document.getElementById('unlockHint').textContent = unlocked >= MAX_LEVEL
    ? '全部闯关关卡已解锁。'
    : `${unlockRequirement(unlocked + 1, new Set(loadProgress().actionCleared))}，即可解锁第 ${unlocked + 1} 关。`;
}

function renderLevelPreview() {
  const preview = document.getElementById('levelPreview');
  const isBoss = selectedLevel === MAX_LEVEL;
  const progress = loadProgress();
  const isCleared = (progress.actionCleared || []).includes(selectedLevel);
  const firstClear = !isCleared;
  const { chapter, screens, encounter, guardian } = ActionLogic.levelConfig(selectedLevel);
  preview.style.setProperty('--chapter-art', `url("../${chapter.image}")`);
  const combatSegments = screens.filter(screen => !screen.boss).length;
  const reward = firstClear
    ? GameEconomy.firstClearReward(selectedLevel)
    : GameEconomy.repeatReward(selectedLevel);

  preview.innerHTML = `
    <div class="preview-main">
      <span class="preview-kicker">${['春', '夏', '秋', '冬'][Math.floor((selectedLevel - 1) / 3)]} · ${chapter.name} · 8 连击 / 剩余生命 ≥ 60%${isBoss ? ' · 最终决战' : ''}</span>
      <div class="preview-title"><h3>第 ${selectedLevel} 关</h3><strong>${encounter.title}</strong></div>
      <div class="preview-tip">
        <div class="vanguard" aria-label="首批敌人">${encounter.lead.map(type => {
          const enemy = ACTION_DATA.enemies[type];
          return `<img src="${enemy.image}" alt="${enemy.name}" title="${enemy.name}">`;
        }).join('')}</div>
        <span>${encounter.tip}</span>
      </div>
      <p class="feature-tip"><img src="assets/guardians/${chapter.season}.webp" alt="">${chapter.feature.hint}</p>
      <p class="preview-desc">${isCleared ? '已通关 · ' : ''}${combatSegments} 段战斗 + ${guardian.name} · ${guardian.tip}</p>
      <p class="preview-reward">${firstClear ? '首通奖励' : '重复通关奖励（30%）'}：<strong>+${reward} 奶币</strong> · 奶币余额 ${progress.milkCoin || 0}</p>
    </div>
    <div class="preview-action">
      <img class="guardian-preview" src="${guardian.image}" alt="${guardian.name}">
      <button id="startButton" class="primary-button">${isCleared ? '再次闯关' : '开始闯关'}</button>
    </div>
  `;
  document.getElementById('startButton').addEventListener('click', startLevel);
}

function startLevel() {
  window.location.href = `action.html?mode=level&level=${selectedLevel}`;
}

// Event listeners
document.getElementById('backButton').addEventListener('click', () => {
  window.location.href = 'index.html';
});

document.getElementById('trackPrev').addEventListener('click', () => {
  if (trackStart > 1) {
    trackStart = Math.max(1, trackStart - PER_PAGE);
    renderLevelTrack();
  }
});

document.getElementById('trackNext').addEventListener('click', () => {
  if (trackStart + PER_PAGE <= MAX_LEVEL) {
    // 末页不足 5 关时自然收为 11–12 关，避免回跳造成与上一页（6–10 关）重复。
    trackStart = trackStart + PER_PAGE;
    renderLevelTrack();
  }
});

function renderTrialPanel(progress) {
  const { practice, rush } = ActionLogic.trialAccess(unlockedLevel(), progress.actionCleared);
  const fighters = ACTION_DATA.trial.levels.map(level => {
    const { chapter, guardian } = ActionLogic.levelConfig(level);
    const open = practice.includes(level);
    const description = open ? '单场练习' : '第 ' + level + ' 关开放';
    return `<a class="duel-entry ${chapter.season}" ${open ? 'href="action.html?mode=duel&level=' + level + '"' : 'aria-disabled="true"'}>
      <img src="${guardian.image}" alt=""><span>${guardian.name}<small>${description}</small></span>
    </a>`;
  }).join('');
  const best = progress.rushBestMs ? '最佳 ' + ActionLogic.trialTime(progress.rushBestMs) : '挑战最佳用时';
  document.getElementById('trialPanel').innerHTML = `
    <div class="trial-heading"><img src="assets/guardians/drum.webp" alt="">
      <div><h2>四季擂台</h2><small>固定能力 · 无奶币</small></div></div>
    <div class="duels">${fighters}</div>
    <a class="rush-entry" ${rush ? 'href="action.html?mode=rush"' : 'aria-disabled="true"'}>
      <strong>一命四战${rush ? ' ›' : ''}</strong><small>${rush ? best : '通关四个章末关开放'}</small>
    </a>`;
}

// Initialize
function init() {
  const progress = loadProgress();
  document.getElementById('actionCleared').textContent = (progress.actionCleared || []).length;
  const best = progress.endlessBest;
  document.getElementById('actionEndlessBest').textContent = best?.wave > 0 ? `第 ${best.wave} 波` : '暂无';
  const milkCoinEl = document.getElementById('milkCoinBalance');
  if (milkCoinEl) milkCoinEl.textContent = progress.milkCoin || 0;
  selectedLevel = progress.actionSelectedLevel || 1;
  // 选关页打开时直接翻到已选关卡所在的那一页，而不是永远从第 1 关开始。
  trackStart = Math.min(MAX_LEVEL - PER_PAGE + 1,
    Math.max(1, Math.floor((selectedLevel - 1) / PER_PAGE) * PER_PAGE + 1));
  renderLevelTrack();
  renderLevelPreview();
  renderUnlockHint();
  renderTrialPanel(progress);
}

init();
