(function () {
  'use strict';

  function initSubpageNavigation() {
    const toggleBtn = document.getElementById('nq-mobile-menu-btn');
    const drawer = document.getElementById('nq-mobile-menu');
    if (toggleBtn && drawer) {
      toggleBtn.addEventListener('click', () => {
        const isHidden = drawer.classList.toggle('hidden');
        toggleBtn.setAttribute('aria-expanded', String(!isHidden));
      });
    }

    // Interactive FAQ accordion support across pages
    document.querySelectorAll('[data-faq-toggle]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const targetId = btn.getAttribute('data-faq-toggle');
        const panel = targetId ? document.getElementById(targetId) : null;
        if (!panel) return;
        const expanded = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-expanded', String(!expanded));
        panel.classList.toggle('hidden', expanded);
        const icon = btn.querySelector('[data-faq-chevron]');
        if (icon) icon.style.transform = expanded ? 'rotate(0deg)' : 'rotate(180deg)';
      });
    });

    // Fix 404 relative navigation dynamically whether hosted on /rmbjs-quiz/ or /
    const rootMarker = document.querySelector('[data-nq-404-links]');
    if (rootMarker) {
      const basePrefix = window.location.pathname.startsWith('/rmbjs-quiz/') ? '/rmbjs-quiz/' : '/';
      rootMarker.querySelectorAll('a[data-rel-href]').forEach((link) => {
        const rel = link.getAttribute('data-rel-href');
        link.setAttribute('href', `${basePrefix}${rel}`);
      });
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initSubpageNavigation);
  } else {
    initSubpageNavigation();
  }
}());
