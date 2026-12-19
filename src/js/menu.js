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
    boss: ['首领', '同时占两行。两边都要留输出，别把两次大笑都用在小兵身上。', '跳过降维子弹和重砸后的冲击波。箭头标记冲锋路线，奶康撞墙眩晕时反击。']
  };

  function initEnemies() {
    const choices = document.getElementById('enemyChoices');
    if (choices.children.length) return;
    for (const [id, [skill, tower, action]] of Object.entries(tactics)) {
      const enemy = id === 'boss' ? ACTION_DATA.boss : ACTION_DATA.enemies[id];
      const button = document.createElement('button');
      button.innerHTML = `<img src="${enemy.image}" alt="">${enemy.name}`;
      button.addEventListener('click', () => {
        for (const other of choices.children) other.setAttribute('aria-pressed', String(other === button));
        document.getElementById('enemyPortrait').src = enemy.image;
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
      if (page === 'enemies') initEnemies();
      document.querySelectorAll('.guide-page').forEach(panel => { panel.hidden = panel.id !== page; });
      document.querySelectorAll('[data-guide]').forEach(tab => tab.setAttribute('aria-pressed', String(tab === button)));
    });
  });

  function open(id) {
    if (id === 'albumModal') renderAlbum();
    const modal = document.getElementById(id);
    if (!modal) return;
    DialogA11y.open(modal);
  }

  function close(modal) {
    if (!modal) return;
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
