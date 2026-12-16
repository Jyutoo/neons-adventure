/* dialog.js — 全站弹窗可访问性（无依赖）。

   - 打开时写入 role="dialog" / aria-modal="true" / aria-labelledby，
     把焦点移入弹窗面板，并把 Tab / Shift+Tab 圈定在弹窗内；
   - 关闭时还原 aria-hidden，并把焦点还给触发弹窗的元素；
   - 页面可以通过 open(container, { onEscape }) 接管 Esc。 */

(function (root) {
  'use strict';

  const FOCUSABLE_SELECTOR = [
    'a[href]',
    'area[href]',
    'button:not([disabled])',
    'input:not([disabled])',
    'select:not([disabled])',
    'textarea:not([disabled])',
    '[tabindex]:not([tabindex="-1"])'
  ].join(',');
  const CARD_SELECTOR = '.modal-card, .result-card, .upgrade-card';
  const controllers = new WeakMap();

  function attribute(el, name) {
    return el && typeof el.getAttribute === 'function' ? el.getAttribute(name) : null;
  }

  function isVisible(el) {
    if (!el || el.hidden) return false;
    if (attribute(el, 'aria-hidden') === 'true') return false;
    if (typeof el.getClientRects === 'function') {
      let rects;
      try { rects = el.getClientRects(); } catch { rects = null; }
      if (rects && rects.length === 0) return false;
    }
    if (typeof root.getComputedStyle === 'function') {
      let style;
      try { style = root.getComputedStyle(el); } catch { style = null; }
      if (style && (style.display === 'none' || style.visibility === 'hidden')) return false;
    }
    return true;
  }

  function focusableWithin(container) {
    if (!container || typeof container.querySelectorAll !== 'function') return [];
    const list = Array.from(container.querySelectorAll(FOCUSABLE_SELECTOR) || []);
    return list.filter(isVisible);
  }

  function cardOf(container) {
    if (container && typeof container.querySelector === 'function') {
      const card = container.querySelector(CARD_SELECTOR);
      if (card) return card;
    }
    return container;
  }

  function focusElement(el) {
    if (!el || typeof el.focus !== 'function') return;
    try { el.focus({ preventScroll: true }); } catch { el.focus(); }
  }

  function applySemantics(container) {
    container.setAttribute('role', 'dialog');
    container.setAttribute('aria-modal', 'true');
    container.setAttribute('aria-hidden', 'false');
    const heading = typeof container.querySelector === 'function'
      ? container.querySelector('h2, h3')
      : null;
    if (heading) {
      if (!heading.id) heading.id = `${container.id || 'dialog'}-title`;
      container.setAttribute('aria-labelledby', heading.id);
    } else if (typeof container.removeAttribute === 'function') {
      container.removeAttribute('aria-labelledby');
    }
    const card = cardOf(container);
    if (card && typeof card.hasAttribute === 'function' && !card.hasAttribute('tabindex')
      && !/^(A|BUTTON|INPUT|SELECT|TEXTAREA)$/.test(card.tagName || '')) {
      card.setAttribute('tabindex', '-1');
    }
  }

  function getController(container) {
    let controller = controllers.get(container);
    if (!controller) {
      controller = { keyHandler: null, docHandler: null, opener: null, onEscape: null, doc: null };
      controllers.set(container, controller);
    }
    return controller;
  }

  function trapTab(event, container) {
    const items = focusableWithin(container);
    if (items.length === 0) {
      event.preventDefault();
      focusElement(cardOf(container));
      return;
    }
    const doc = container.ownerDocument || root.document;
    const active = doc ? doc.activeElement : null;
    const index = items.indexOf(active);
    if (event.shiftKey) {
      if (index <= 0) {
        event.preventDefault();
        focusElement(items[items.length - 1]);
      }
    } else if (index === -1 || index === items.length - 1) {
      event.preventDefault();
      focusElement(items[0]);
    }
  }

  function ensureKeyHandler(container, controller) {
    if (controller.keyHandler) return;
    controller.keyHandler = event => {
      if (event.key === 'Tab') {
        trapTab(event, container);
        return;
      }
      if (event.key === 'Escape' && typeof controller.onEscape === 'function') {
        event.preventDefault();
        event.stopPropagation();
        controller.onEscape(event);
      }
    };
    container.addEventListener('keydown', controller.keyHandler);
    // 兜底：若脚本把焦点移到了弹窗外，Tab 仍被拉回弹窗内。
    const doc = controller.doc;
    if (doc && typeof doc.addEventListener === 'function') {
      controller.docHandler = event => {
        if (!container.classList.contains('visible')) return;
        if (event.key === 'Tab' && !event.defaultPrevented) trapTab(event, container);
      };
      doc.addEventListener('keydown', controller.docHandler);
    }
  }

  function open(container, options = {}) {
    if (!container) return null;
    const controller = getController(container);
    if (!controller.doc) controller.doc = container.ownerDocument || root.document || null;
    const doc = controller.doc;
    const active = doc ? doc.activeElement : null;
    if (!controller.opener && active && active !== doc.body
      && (!container.contains || !container.contains(active))) {
      controller.opener = active;
    }
    controller.onEscape = typeof options.onEscape === 'function' ? options.onEscape : null;
    container.classList.add('visible');
    applySemantics(container);
    ensureKeyHandler(container, controller);
    const requested = options.initialFocus && typeof container.querySelector === 'function'
      ? container.querySelector(options.initialFocus)
      : null;
    focusElement(requested || cardOf(container));
    return controller;
  }

  function close(container, options = {}) {
    if (!container) return;
    const controller = controllers.get(container);
    container.classList.remove('visible');
    container.setAttribute('aria-hidden', 'true');
    if (typeof container.removeAttribute === 'function') container.removeAttribute('aria-modal');
    if (!controller) return;
    controller.onEscape = null;
    if (controller.keyHandler) {
      container.removeEventListener('keydown', controller.keyHandler);
      controller.keyHandler = null;
    }
    if (controller.docHandler) {
      const doc = controller.doc;
      if (doc && typeof doc.removeEventListener === 'function') {
        doc.removeEventListener('keydown', controller.docHandler);
      }
      controller.docHandler = null;
    }
    const opener = controller.opener;
    controller.opener = null;
    if (options.restoreFocus !== false && opener && opener.isConnected !== false) {
      focusElement(opener);
    }
  }

  const api = {
    open,
    close,
    focusableWithin,
    isOpen: container => Boolean(container && container.classList.contains('visible'))
  };

  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.DialogA11y = api;
})(typeof window !== 'undefined' ? window : globalThis);
