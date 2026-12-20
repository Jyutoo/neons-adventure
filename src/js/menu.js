(function () {
  const modals = Array.from(document.querySelectorAll('.modal'));
  const bestEls = Array.from(document.querySelectorAll('[data-best-wave]'));
  const milkCoinEls = Array.from(document.querySelectorAll('[data-milkcoin-balance]'));

  function readBest() {
    return ProgressStore.load().endlessBest;
  }

  function readMilkCoin() {
    return ProgressStore.load().milkCoin;
  }

  function renderBest() {
    const best = readBest();
    const label = best && best.wave ? `最佳：第 ${best.wave} 波` : '暂无记录';
    bestEls.forEach(el => { el.textContent = label; });
  }

  function renderMilkCoin() {
    const milkCoin = readMilkCoin();
    milkCoinEls.forEach(el => { el.textContent = milkCoin; });
  }

  function renderAlbum() {
    const { stars } = ProgressStore.load();
    const seasons = ['春莓', '夏荷', '秋枫', '冬雪'];
    let total = 0;
    document.getElementById('album').innerHTML = seasons.map((name, index) => {
      const first = index * 3 + 1;
      const levels = [first, first + 1, first + 2];
      let clears = 0;
      let score = 0;
      const row = (mode, label) => `<div><b>${label}</b>${levels.map(level => {
        const value = stars[mode][level] || 0;
        if (value) clears++;
        score += value;
        return `<span aria-label="第${level}关${value}星">${value || '–'}</span>`;
      }).join('')}</div>`;
      const ratings = row('tower', '庭院') + row('action', '横版');
      total += score;
      return `<section class="badge ${score === 18 ? 'gold' : clears === 6 ? 'lit' : ''}">
        <i class="pin" aria-hidden="true"></i>
        <h3>${name} · ${score === 18 ? '金章' : clears === 6 ? '已点亮' : clears + '/6'}</h3>
        <div><b>关卡</b>${levels.map(level => `<span>${level}</span>`).join('')}</div>
        ${ratings}
      </section>`;
    }).join('');
    document.getElementById('starCount').textContent = `★ ${total} / 72`;
  }

  const tactics = {
    basic: ['治疗', '成群时会互相回血。先把火力集中在最前面的一只。', '趁治疗间隔连续出拳，别让它一直跟着大块头。'],
    cone: ['鼓舞', '周围敌人攻击更强。用奶猴同时打击前排和后方的肥嘟嘟。', '把它打出人群，或用音波一起击中它和附近敌人。'],
    bucket: ['护盾', '定期给同伴套盾。在它靠近前就用远程角色消耗。', '打破护盾后有短暂空档，留重击和音波追击。'],
    runner: ['加速', '倒下后同行敌人会加速。先留好一张挡路的奶牛。', '近战击倒会被拖慢。用音波收尾，保留冲刺脱身。'],
    brute: ['光环', '靠近后持续伤害身边的角色。尽早用奶蛇消耗，奶娃大笑也无法一击击倒。', '光环会持续扣血。打完就撤，用远处的音波消耗。'],
    spitter: ['投掷', '在远处停下扔橘子。把耐打的奶牛放在输出角色前面。', '看橘子飞来的高度再跳。趁投掷间隔靠近出拳。'],
    elite: ['狂暴', '半血后会加速冲向防线。提早在它那行布置近战角色。', '前半段跳过子弹，半血后提防快速近战。受击不会打断它的蓄力。'],
    spring: ['莓酱飞罐', '莓罐瞄准前排。点红圈把罐子弹回去，保住挡路的奶牛。', '等落点出现再移动。看准红圈边缘，离开后转身重击。'],
    summer: ['叠浪掌', '潮涌让整行的敌人加速。点红圈退潮，把它们一起推回去。', '冲击波快到脚下再跳。落地后别急着追，先数清还有几道浪。'],
    autumn: ['千叶扇', '它会给自己和邻行的同伴套盾。点红圈打断，秋风也会移到那一列。', '赶到绿叶下的空隙里，跳起来也躲不过扇风。等风停后再冲刺贴近。'],
    boss: ['寒潮', '点红圈挡住寒潮，为两行补盾。清完三批援军后，灯格上的射手能跨行合围。', '跳过子弹和冲击波。冬章半血出现冰甲，连中红区会积寒增伤。躲开红区能清除积寒、削去约三成冰甲。']
  };

  function initEnemies() {
    const choices = document.getElementById('enemyChoices');
    if (choices.children.length) return;
    for (const [id, [skill, tower, action]] of Object.entries(tactics)) {
      const enemy = ACTION_DATA.guardians[id] || (id === 'boss' ? ACTION_DATA.boss : ACTION_DATA.enemies[id]);
      const image = enemy.art ? 'assets/guardians/' + enemy.art + '.webp' : enemy.image;
      const button = document.createElement('button');
      button.innerHTML = `<img src="${image}" alt="">${enemy.name}`;
      button.addEventListener('click', () => {
        for (const other of choices.children) other.setAttribute('aria-pressed', String(other === button));
        document.getElementById('enemyPortrait').src = image;
        document.getElementById('enemyTitle').textContent = `${enemy.name} · ${skill}`;
        document.getElementById('enemyTower').textContent = tower;
        document.getElementById('enemyAction').textContent = action;
      });
      choices.appendChild(button);
    }
    choices.firstElementChild.click();
  }

  document.querySelectorAll('[data-guide]').forEach(button => {
    button.addEventListener('click', () => {
      const page = button.dataset.guide;
      if (page !== 'backup') clearReview();
      if (page === 'enemies') initEnemies();
      document.querySelectorAll('.guide-page').forEach(panel => { panel.hidden = panel.id !== page; });
      document.querySelectorAll('[data-guide]').forEach(tab => tab.setAttribute('aria-pressed', String(tab === button)));
    });
  });

  const picker = document.getElementById('backupFile');
  const review = document.getElementById('backupReview');
  const notice = document.getElementById('backupNotice');
  let pending = null;

  function clearReview(message = '') {
    picker.value = '';
    pending = null;
    review.hidden = true;
    notice.textContent = message;
  }

  function describe(p) {
    const ranks = Object.values(p.upgrades).reduce((a, b) => a + b, 0);
    const stars = [...Object.values(p.stars.action), ...Object.values(p.stars.tower)].reduce((a, b) => a + b, 0);
    const rush = p.rushBestMs ? ' · 连战 ' + (p.rushBestMs / 1000).toFixed(2) + ' 秒' : '';
    return `庭院 ${p.highestCleared} 关 · 横版 ${p.actionCleared.length} 关 · ${stars} 星 · 无尽 ${p.endlessBest.wave} 波 · 强化 ${ranks} 级 · ${p.milkCoin} 奶币${rush}`;
  }

  document.getElementById('downloadSave').addEventListener('click', () => {
    const data = new Blob([ProgressStore.exportBackup()], { type: 'application/json' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(data);
    link.download = `奶家人的奇妙冒险-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
    notice.textContent = '已请求下载，请在浏览器下载列表里检查文件。';
  });
  document.getElementById('chooseSave').addEventListener('click', () => {
    clearReview();
    picker.click();
  });
  picker.addEventListener('change', async () => {
    const file = picker.files[0];
    if (!file) return;
    if (file.size > ProgressStore.BACKUP_LIMIT) return clearReview('文件过大，请选择游戏导出的备份。');
    let text;
    try {
      text = await file.text();
    } catch {
      if (picker.files[0] === file) clearReview('无法读取文件，请重试。');
      return;
    }
    if (picker.files[0] !== file) return;
    const after = ProgressStore.parseBackup(text);
    if (!after) return clearReview('文件损坏或版本不匹配，当前进度未改变。');
    const before = ProgressStore.load();
    pending = { text, before };
    document.getElementById('backupBefore').textContent = '本机　' + describe(before);
    document.getElementById('backupAfter').textContent = '备份　' + describe(after);
    review.hidden = false;
    document.getElementById('cancelSave').focus();
  });
  document.getElementById('cancelSave').addEventListener('click', () => {
    clearReview('已取消，当前进度未改变。');
    document.getElementById('chooseSave').focus();
  });
  document.getElementById('replaceSave').addEventListener('click', () => {
    if (!pending) return;
    const result = ProgressStore.restoreBackup(pending.text, pending.before);
    if (result === 'ok') {
      renderMilkCoin();
      renderBest();
    }
    clearReview({
      ok: '已恢复备份。请重新打开其他正在游戏的页面。',
      changed: '本机进度已变化，请重新选择文件并核对。',
      invalid: '备份无效，当前进度未改变。',
      storage: '写入失败，请检查浏览器的存储空间。'
    }[result]);
    document.getElementById('chooseSave').focus();
  });

  function open(id) {
    if (id === 'albumModal') renderAlbum();
    const modal = document.getElementById(id);
    if (!modal) return;
    DialogA11y.open(modal);
  }

  function close(modal) {
    if (!modal) return;
    if (modal.id === 'helpModal') clearReview();
    DialogA11y.close(modal);
  }

  document.querySelectorAll('[data-open]').forEach(button => {
    button.addEventListener('click', () => open(button.dataset.open));
  });

  document.querySelectorAll('[data-close]').forEach(button => {
    button.addEventListener('click', () => close(button.closest('.modal')));
  });

  modals.forEach(modal => {
    modal.addEventListener('click', event => {
      if (event.target === modal) close(modal);
    });
  });

  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape') return;
    modals.filter(modal => modal.classList.contains('visible')).forEach(close);
  });

  renderBest();
  renderMilkCoin();
})();
