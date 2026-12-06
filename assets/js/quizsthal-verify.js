(function () {
  'use strict';

  const Supa = window.QuizSthalSupabase;
  const Shell = window.QuizSthalShell;

  function extractCertificateIdFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const qId = params.get('id') || params.get('cert') || params.get('code');
    if (qId && qId.trim()) return qId.trim();

    const parts = window.location.pathname.split('/').filter(Boolean);
    const routeIdx = parts.findIndex((p) => p === 'verify' || p === 'certificate');
    if (routeIdx !== -1 && parts[routeIdx + 1] && parts[routeIdx + 1] !== 'index.html') {
      return decodeURIComponent(parts[routeIdx + 1]);
    }
    return '';
  }

  function renderVerificationResult(cert, errorMessage) {
    const emptyEl = document.getElementById('verify-empty-state');
    const cardEl = document.getElementById('verify-result-card');
    const errEl = document.getElementById('verify-error-box');

    if (errorMessage || !cert) {
      cardEl.classList.add('hidden');
      emptyEl.classList.add('hidden');
      errEl.classList.remove('hidden');
      document.getElementById('verify-error-text').textContent = errorMessage || 'Certificate not found.';
      return;
    }

    errEl.classList.add('hidden');
    emptyEl.classList.add('hidden');
    cardEl.classList.remove('hidden');

    const isRevoked = String(cert.status || '').toLowerCase() === 'revoked';
    const badge = document.getElementById('verify-status-badge');
    badge.textContent = isRevoked ? 'REVOKED' : 'VALID CERTIFICATE';
    badge.className = isRevoked
      ? 'inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-rose-100 text-rose-700'
      : 'inline-flex items-center px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wider bg-emerald-100 text-emerald-700';

    document.getElementById('verify-cert-id').textContent = cert.certificate_number;
    document.getElementById('verify-student-name').textContent = cert.student_name;
    document.getElementById('verify-course-title').textContent = cert.course_title;
    document.getElementById('verify-issue-date').textContent = Shell.formatDateIN(cert.issued_at);
    document.getElementById('verify-score-grade').textContent = `${cert.score}/${cert.total} (${cert.percentage}%) • ${cert.grade || 'Pass'}`;

    const revokedWrap = document.getElementById('verify-revoked-reason-wrap');
    if (isRevoked) {
      revokedWrap.classList.remove('hidden');
      document.getElementById('verify-revoked-reason').textContent = cert.revoked_reason || 'Revoked by administrator.';
    } else {
      revokedWrap.classList.add('hidden');
    }
  }

  async function lookupCertificate(certId) {
    const clean = String(certId || '').trim();
    if (!clean) {
      document.getElementById('verify-empty-state').classList.remove('hidden');
      document.getElementById('verify-result-card').classList.add('hidden');
      document.getElementById('verify-error-box').classList.add('hidden');
      return;
    }

    const st = Shell.getState();
    const cfg = Supa ? Supa.resolveConfig(st.settings) : { configured: false };
    if (cfg.configured && Supa) {
      const res = await Supa.verifyCertificatePublic(clean, st.settings);
      if (res.ok && res.found && res.certificate) {
        return renderVerificationResult(res.certificate, null);
      }
    }

    // Local registry fallback (for offline / local QA testing)
    const localCert = (st.certificates || []).find(
      (c) => String(c.certificate_number || '').toUpperCase() === clean.toUpperCase()
    );
    if (localCert) {
      return renderVerificationResult({
        certificate_number: localCert.certificate_number,
        student_name: localCert.student_name,
        course_title: localCert.course_title,
        issued_at: localCert.issued_at,
        score: localCert.score,
        total: localCert.total,
        percentage: localCert.percentage,
        grade: localCert.grade,
        status: localCert.status || 'valid',
        revoked_reason: localCert.revoked_reason || null,
      }, null);
    }

    renderVerificationResult(null, `No QuizSthal certificate found for ID "${clean}". Please double-check the Certificate Number.`);
  }

  function initVerifyPage() {
    const input = document.getElementById('verify-input-id');
    const form = document.getElementById('verify-search-form');
    const initialId = extractCertificateIdFromUrl();
    if (initialId && input) {
      input.value = initialId;
      lookupCertificate(initialId);
    }

    if (form) {
      form.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = input.value.trim();
        if (!val) return Shell.showToast('Enter a Certificate ID (e.g. QS-2026-000101).', 'error');
        lookupCertificate(val);
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initVerifyPage);
  else initVerifyPage();
}());
