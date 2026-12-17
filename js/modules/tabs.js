// tabs.js - The page tabs: switching between them.

export function initializeTabNavigation() {
  const tabButtons = document.querySelectorAll('.tab-button');
  const tabContents = document.querySelectorAll('.tab-content');

  tabButtons.forEach(button => {
    button.addEventListener('click', () => {
      const targetTab = button.getAttribute('data-tab');

      tabButtons.forEach(btn => btn.classList.remove('active'));
      button.classList.add('active');

      tabContents.forEach(content => {
        content.style.display = 'none';
      });
      const targetContent = document.getElementById(targetTab);
      if (targetContent) {
        targetContent.style.display = 'block';
      }

      // The investor type and DCF settings belong to the analysis tabs
      const analysisBar = document.getElementById('analysis-bar');
      if (analysisBar) analysisBar.hidden = targetTab === 'data-sources';

      if (targetTab === 'data-sources') {
        import('./data-page.js').then(m => m.showDataPage());
      }
    });
  });
}
