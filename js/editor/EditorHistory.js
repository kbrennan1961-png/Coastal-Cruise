/* Coastal Cruise Map Editor - named undo/redo History Panel. */
(function () {
  'use strict';
  const CC = (window.CC = window.CC || {});

  const History = (CC.EditorHistory = {
    ensure(state) {
      if (!Array.isArray(state.undo)) state.undo = [];
      if (!Array.isArray(state.redo)) state.redo = [];
    },

    init(ctx) {
      const state = ctx.getState();
      History.ensure(state);
      History.render(ctx);
    },

    render(ctx) {
      const host = ctx.$('historyList');
      if (!host) return;
      const state = ctx.getState();
      History.ensure(state);
      const model = ctx.getHistoryTimeline ? ctx.getHistoryTimeline() : { nodes: [], current: 0 };
      const count = ctx.$('historyCount');
      if (count) {
        count.textContent = (state.undo.length) + ' undo · ' + (state.redo.length) + ' redo' +
          ' · click an entry to jump';
      }
      host.textContent = '';
      if (!model.nodes.length) {
        const empty = document.createElement('div');
        empty.className = 'empty';
        empty.textContent = 'No edits yet. Every edit appears here with its operation name.';
        host.appendChild(empty);
        return;
      }
      model.nodes.forEach(function (node) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'historyRow' + (node.current ? ' current' : '') + (node.future ? ' future' : '');
        btn.dataset.target = String(node.target);
        btn.title = node.future ? 'Redo forward to this state' : 'Jump back to this state';
        const dot = document.createElement('span');
        dot.className = 'historyDot';
        dot.textContent = node.current ? '●' : node.future ? '○' : '↶';
        const label = document.createElement('span');
        label.className = 'historyLabel';
        label.textContent = node.label;
        const sub = document.createElement('span');
        sub.className = 'historySub';
        sub.textContent = node.sub || '';
        btn.appendChild(dot);
        btn.appendChild(label);
        btn.appendChild(sub);
        btn.addEventListener('click', function () {
          if (node.target !== model.current && ctx.jumpHistory) ctx.jumpHistory(node.target);
        });
        host.appendChild(btn);
      });
      // Keep current entry visible in the scrollable panel.
      const active = host.querySelector('.historyRow.current');
      if (active && active.scrollIntoView) {
        try { active.scrollIntoView({ block: 'nearest' }); } catch (e) { /* ignore */ }
      }
    }
  });
})();
