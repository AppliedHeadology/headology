// ==UserScript==
// @name         Theta – Wider Feeds column
// @namespace    headology.userscripts
// @version      1.3.0
// @description  app.theta.dk: extra window width goes to the centre Feeds column instead of expanding the page margins; code blocks in posts/comments wrap their lines — with a discreet, non-copyable marker at each wrap point and a hover-revealed toggle to switch back to horizontal scrolling — instead of hiding them behind a slim horizontal scrollbar.
// @author       Deadlock Vimes
// @match        https://app.theta.dk/*
// @run-at       document-start
// @grant        none
// @updateURL    https://github.com/AppliedHeadology/headology/raw/refs/heads/trunk/userscripts/theta.js
// @downloadURL  https://github.com/AppliedHeadology/headology/raw/refs/heads/trunk/userscripts/theta.js
// ==/UserScript==

(function () {
  'use strict';

  // Set to false to keep the header's own 1400px content cap (centred top bar)
  // while the feed row below still stretches edge-to-edge. (Default: on.)
  const WIDEN_HEADER = true;

  // Post/comment bodies render code blocks as <pre><code>; the site CSS gives
  // them overflow-x:auto, so long lines hide behind a slim horizontal
  // scrollbar. Force wrapping instead (matches the wrap-anywhere behaviour of
  // the surrounding prose). Set to false to restore the scrollable blocks.
  // (Default: on.)
  const WRAP_CODE_BLOCKS = true;

  // Small hover-revealed button in the corner of each code block's enclosure
  // (its .prose wrapper) that toggles wrap mode for all blocks at once. The
  // label shows the current mode ("wrap" / "scroll"); the choice persists
  // across reloads via localStorage. user-select:none keeps the label out of
  // any cut'n'paste — even a whole-enclosure selection. Ignored unless
  // WRAP_CODE_BLOCKS is on. (Default: on.)
  const WRAP_TOGGLE_BUTTON = true;

  // Discreet marker at each soft-wrap point: a small arrow drawn in the block's
  // right padding gutter, at the end of the wrapped line. Copy-proof by
  // construction — the anchor span holds no text and the glyph itself is CSS
  // ::after generated content; neither is document text, so a cut'n'paste
  // yields exactly the original code. Ignored unless WRAP_CODE_BLOCKS is on.
  // (Default: on.)
  const SHOW_WRAP_MARKERS = true;
  const WRAP_MARK_CHAR = '↵'; // single character, drawn at ~0.72em in a subtle colour

  // Layout of the /feed page (from the served markup):
  //   main#indhold > … > div.w-full.flex-1.max-w-[1400px].mx-auto.flex
  //     ├─ left nav    w-72/w-80, shrink-0  → stays fixed width
  //     ├─ div.flex-1.min-w-0.max-w-2xl     → Feeds column (672px cap)
  //     └─ right aside w-72/w-80, shrink-0  → stays fixed width
  // Lifting the row's 1400px cap and the feed column's max-w-2xl cap lets the
  // flex-1 hand every extra pixel to the Feeds column on window resize.

  const rules = [
    // 3-column row: fill the viewport instead of stopping at 1400px
    'main#indhold div.flex.flex-1.max-w-\\[1400px\\] { max-width: none !important; }',
    // Feeds column: grow past its 672px (max-w-2xl) cap
    'main#indhold div.flex-1.min-w-0.max-w-2xl { max-width: none !important; }'
  ];
  if (WIDEN_HEADER) {
    rules.push('header div.relative.max-w-\\[1400px\\] { max-width: none !important; }');
  }
  if (WRAP_CODE_BLOCKS) {
    // .prose pre{contain:inline-size;overflow-x:auto} in the site CSS is what
    // creates the scrollable blocks; pre-wrap + overflow-wrap:anywhere makes
    // every line fit, so no scrollbar can appear. overflow-x is left as-is:
    // if anything ever overflows anyway it scrolls rather than spilling out of
    // the bubble.
    rules.push('main#indhold .prose pre { white-space: pre-wrap !important; overflow-wrap: anywhere !important; }');
  }
  if (WRAP_CODE_BLOCKS && SHOW_WRAP_MARKERS) {
    // Marker anchors: empty, out-of-flow spans pinned to each soft-wrap point.
    // The glyph is generated content (::after), invisible to selection/copy.
    rules.push(
      'main#indhold .prose pre { position: relative; }',
      '.theta-wrapmark { position:absolute; display:block; width:1ch;' +
      ' pointer-events:none; z-index:1; color:var(--color-subtle-foreground, #a1a1aa);' +
      ' font-size:0.72em; line-height:inherit; text-align:right; opacity:.65; }',
      '.theta-wrapmark::after { content:"' + WRAP_MARK_CHAR + '"; display:inline-block; }'
    );
  }
  if (WRAP_CODE_BLOCKS && WRAP_TOGGLE_BUTTON) {
    // The enclosure hosts the button (position context); scroll mode restores
    // the site's own white-space for its blocks and hides the markers.
    // .prose.theta-nowrap carries one more class than the base wrap rule, so
    // it wins the !important tie.
    rules.push(
      '.theta-wrap-host { position:relative; }',
      '.theta-wraptoggle { position:absolute; top:2px; right:4px; z-index:2;' +
      ' margin:0; padding:1px 7px 2px; border-radius:6px; cursor:pointer;' +
      " font:500 0.65rem/1.5 ui-sans-serif, system-ui, sans-serif;" +
      ' color:var(--color-subtle-foreground, #a1a1aa);' +
      ' background:var(--color-card, #fff); border:1px solid var(--color-border, rgba(0,0,0,.15));' +
      ' opacity:0; transition:opacity .12s ease; user-select:none; }',
      '.theta-wrap-host:hover .theta-wraptoggle,' +
      ' .theta-wraptoggle:focus-visible { opacity:.9; }',
      'main#indhold .prose.theta-nowrap pre { white-space: pre !important; overflow-wrap: normal !important; }',
      '.theta-nowrap .theta-wrapmark { display:none; }'
    );
  }

  const style = document.createElement('style');
  style.id = 'theta-wide-feeds';
  style.textContent = rules.join('\n');
  (document.head || document.documentElement).appendChild(style);

  // --- code-block wrapping, wrap-point markers, and the enclosure toggle ----
  // A soft line break carries no character in the DOM, so each one has to be
  // located by measurement: walk every text node char-by-char with Range
  // rects; where the top jumps, a line wrapped. An empty, out-of-flow span is
  // then pinned at the end of that line and drawn on by CSS (see rules above).
  // Copy-proof: the span contains no characters and the glyph is generated
  // content — copying the block yields exactly the original code. The toggle
  // button is user-select:none for the same reason.

  let wrapMode = 'wrap'; // one shared mode for all enclosures: 'wrap' | 'scroll'
  let remarkAll = null;  // set by the marker block: re-measure every tracked block
  const passes = [];     // scan passes; one shared MutationObserver drives them

  if (WRAP_CODE_BLOCKS) {
    if (WRAP_TOGGLE_BUTTON) {
      try {
        const saved = localStorage.getItem('theta.wrapmode');
        if (saved === 'wrap' || saved === 'scroll') wrapMode = saved;
      } catch (e) { /* storage blocked: session-only state */ }

      const hosts = new Map(); // enclosure element -> { host, btn }; pruned each scan

      function hostOf(pre) {
        return pre.closest('.prose') || pre.parentElement;
      }

      function applyHostClass(rec) {
        rec.host.classList.toggle('theta-nowrap', wrapMode === 'scroll');
        if (!rec.btn) return;
        const on = wrapMode === 'wrap';
        rec.btn.textContent = on ? 'wrap' : 'scroll';
        rec.btn.title = on
          ? 'Switch code blocks back to horizontal scrolling'
          : 'Wrap lines in the code blocks again';
        rec.btn.setAttribute('aria-pressed', String(on));
      }

      function ensureHost(host) {
        const rec = hosts.get(host);
        if (rec) return rec;
        const fresh = { host, btn: null };
        host.classList.add('theta-wrap-host');
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'theta-wraptoggle';
        btn.addEventListener('click', () =>
          setWrapMode(wrapMode === 'wrap' ? 'scroll' : 'wrap'));
        host.appendChild(btn); // position:absolute: out of flow, zero layout impact
        fresh.btn = btn;
        hosts.set(host, fresh);
        applyHostClass(fresh);
        return fresh;
      }

      function setWrapMode(m) {
        wrapMode = m;
        try { localStorage.setItem('theta.wrapmode', m); } catch (e) {}
        for (const rec of hosts.values()) applyHostClass(rec);
        if (remarkAll) remarkAll(); // re-measure markers under the new mode
      }

      passes.push(() => { // keep one button per enclosure, prune the departed
        const main = document.querySelector('main#indhold');
        if (!main) return;
        for (const pre of main.querySelectorAll('.prose pre')) ensureHost(hostOf(pre));
        for (const rec of [...hosts.values()]) {
          if (!rec.host.isConnected) hosts.delete(rec.host);
        }
      });
    }

    if (SHOW_WRAP_MARKERS) {
      const MAX_BLOCK_CHARS = 8000; // skip pathological blocks instead of crawling them
      const tracked = new Set();
      const lastState = new WeakMap();

      function textLen(pre) {
        let n = 0;
        const w = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = w.nextNode())) n += node.data.length;
        return n;
      }

      function softWrapPoints(pre) {
        // One entry per soft break: right edge + line rect of the last char on
        // the wrapped line. Hard newlines (\n / \r) are never marked.
        const pts = [];
        let prevRect = null;
        let prevWasBreak = false;
        const walker = document.createTreeWalker(pre, NodeFilter.SHOW_TEXT);
        let node;
        while ((node = walker.nextNode())) {
          const text = node.data;
          for (let i = 0; i < text.length; i++) {
            const range = document.createRange();
            range.setStart(node, i);
            range.setEnd(node, i + 1);
            const rect = range.getBoundingClientRect();
            const curIsBreak = text[i] === '\n' || text[i] === '\r';
            if (prevRect && !curIsBreak && !prevWasBreak &&
                rect.top > prevRect.top + 2) {
              pts.push({ x: prevRect.right, top: prevRect.top, height: prevRect.height });
            }
            prevRect = rect;
            prevWasBreak = curIsBreak;
          }
        }
        return pts;
      }

      function markPre(pre) {
        const len = textLen(pre);
        const off = wrapMode === 'scroll';
        const state = pre.clientWidth + ':' + len + (off ? ':s' : ':w');
        if (lastState.get(pre) === state) return; // width+text+mode unchanged: no-op
        lastState.set(pre, state);
        pre.querySelectorAll('.theta-wrapmark').forEach(m => m.remove());
        if (off) return; // hidden anyway while scrolling; skip the crawl
        if (!pre.clientWidth || len > MAX_BLOCK_CHARS) return;
        const preRect = pre.getBoundingClientRect();
        for (const p of softWrapPoints(pre)) {
          const span = document.createElement('span');
          span.className = 'theta-wrapmark';
          span.setAttribute('aria-hidden', 'true');
          pre.appendChild(span); // out-of-flow: zero layout impact, positions stay valid
          const mw = span.offsetWidth || 8;
          let left = p.x - preRect.left + 2;    // into the block's right padding gutter
          const maxLeft = pre.clientWidth - mw; // never past the padding box
          if (left > maxLeft) left = Math.max(0, maxLeft);
          span.style.left = left + 'px';
          span.style.top = (p.top - preRect.top) + 'px';
          span.style.height = p.height + 'px';
        }
      }

      let rafId = 0;
      const resizeQueued = new Set();
      const resizeObserver = new ResizeObserver(entries => {
        for (const e of entries) resizeQueued.add(e.target);
        if (rafId) return;
        rafId = requestAnimationFrame(() => { // one re-measure per frame, max
          rafId = 0;
          const q = [...resizeQueued];
          resizeQueued.clear();
          for (const pre of q) markPre(pre);
        });
      });

      passes.push(() => { // track new blocks, measure, prune the departed
        const main = document.querySelector('main#indhold');
        if (!main) return;
        for (const pre of main.querySelectorAll('.prose pre')) {
          if (!tracked.has(pre)) {
            tracked.add(pre);
            resizeObserver.observe(pre);
          }
          markPre(pre);
        }
        for (const pre of [...tracked]) {
          if (!pre.isConnected) {
            tracked.delete(pre);
            resizeObserver.unobserve(pre);
          }
        }
      });

      remarkAll = () => { for (const pre of tracked) markPre(pre); };
    }
  }

  if (WRAP_CODE_BLOCKS && passes.length) {
    const scan = () => { for (const p of passes) p(); };
    let scanTimer = 0;
    const mutationObserver = new MutationObserver(() => {
      clearTimeout(scanTimer);
      scanTimer = setTimeout(scan, 200); // feed updates arrive in bursts; coalesce
    });
    mutationObserver.observe(document.documentElement, {
      subtree: true, childList: true, characterData: true
    });
    setTimeout(scan, 250); // initial pass for content parsed before observe()
  }
})();
