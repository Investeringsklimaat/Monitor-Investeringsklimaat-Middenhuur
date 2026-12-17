// tabs.js - The page tabs: the page tab is a page choice (page-state.js
// 'pageTab'); the tab buttons choose it, and this shows the tab chosen.

import * as page from './page-state.js';

export function initializeTabNavigation() {
  const tabButtons = document.querySelectorAll('.tab-button');
  tabButtons.forEach(button => {
    button.addEventListener('click', () => page.set('pageTab', button.getAttribute('data-tab')));
  });
  page.onChange('pageTab', showTab);
}

function showTab(targetTab) {
  document.querySelectorAll('.tab-button').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-tab') === targetTab);
  });
  document.querySelectorAll('.tab-content').forEach(content => {
    content.style.display = content.id === targetTab ? 'block' : 'none';
  });

  // The investor type and DCF settings belong to the analysis tabs
  const analysisBar = document.getElementById('analysis-bar');
  if (analysisBar) analysisBar.hidden = targetTab === 'data-sources';

  if (targetTab === 'data-sources') {
    import('./data-page.js').then(m => m.showDataPage());
  }
}
