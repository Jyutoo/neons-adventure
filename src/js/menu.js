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
