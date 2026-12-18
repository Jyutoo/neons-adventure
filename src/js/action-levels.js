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

    card.innerHTML = `
      <span class="level-number">LEVEL ${String(i).padStart(2, '0')}</span>
      <span class="level-title">第 ${i} 关</span>
      ${i === MAX_LEVEL ? '<span class="boss-tag">BOSS</span>' : ''}
    `;

    card.setAttribute('aria-label', `第 ${i} 关${isLocked ? `，通关第 ${i - 1} 关或无尽最佳达到第 ${(i - 1) * 3} 波后解锁` : ''}`);
    card.addEventListener('click', () => {
      if (isLocked) {
        document.getElementById('unlockHint').textContent = `第 ${i} 关需通关第 ${i - 1} 关，或无尽最佳达到第 ${(i - 1) * 3} 波后解锁。`;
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
  ProgressStore.update(saved => { saved.actionSelectedLevel = selectedLevel; });
  renderLevelTrack();
  renderLevelPreview();
  renderUnlockHint();
}

function renderUnlockHint() {
  const unlocked = unlockedLevel();
  document.getElementById('unlockHint').textContent = unlocked >= MAX_LEVEL
    ? '全部闯关关卡已解锁。'
    : `通关第 ${unlocked} 关，或无尽最佳达到第 ${unlocked * 3} 波，即可解锁第 ${unlocked + 1} 关。`;
}

function renderLevelPreview() {
  const preview = document.getElementById('levelPreview');
  const isBoss = selectedLevel === MAX_LEVEL;
  const progress = loadProgress();
  const isCleared = (progress.actionCleared || []).includes(selectedLevel);
  const firstClear = !isCleared;
  const combatSegments = ActionLogic.levelConfig(selectedLevel).screens.filter(screen => !screen.boss).length;
  const reward = firstClear
    ? GameEconomy.firstClearReward(selectedLevel)
    : GameEconomy.repeatReward(selectedLevel);

  preview.innerHTML = `
    <div class="preview-main">
      <span class="preview-kicker">LEVEL ${String(selectedLevel).padStart(2, '0')} · ${isBoss ? 'BOSS 关' : '闯关'}</span>
      <h3>第 ${selectedLevel} 关</h3>
      <p class="preview-desc">${isCleared ? '已通关 · ' : ''}${combatSegments} 段战斗 + 奶康 Boss 战</p>
      <p class="preview-reward">${firstClear ? '首通奖励' : '重复通关奖励（30%）'}：<strong>+${reward} 奶币</strong> · 奶币余额 ${progress.milkCoin || 0}</p>
    </div>
    <div class="preview-action">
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
    trackStart = Math.min(MAX_LEVEL - PER_PAGE + 1, trackStart + PER_PAGE);
    renderLevelTrack();
  }
});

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
}

init();
