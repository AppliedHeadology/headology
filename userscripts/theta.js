// ==UserScript==
// @name         Theta – Wider Feeds column
// @namespace    headology.userscripts
// @version      1.0.0
// @description  app.theta.dk: extra window width goes to the centre Feeds column instead of expanding the page margins.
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

  const style = document.createElement('style');
  style.id = 'theta-wide-feeds';
  style.textContent = rules.join('\n');
  (document.head || document.documentElement).appendChild(style);
})();
