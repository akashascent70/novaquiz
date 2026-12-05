(function () {
  'use strict';

  const Core = window.QuizSthalCore;
  const Shell = window.QuizSthalShell;

  const TEMPLATE_THEMES = {
    challenge_30: {
      heading: 'CERTIFICATE OF CHALLENGE COMPLETION',
      subheading: '30 DAYS COMPUTER CHALLENGE',
      accentHex: '#4f46e5',
      accentRgb: [79, 70, 229],
      goldRgb: [217, 119, 6],
      badgeText: '30-DAY STREAK & FINAL EXAM VERIFIED',
    },
    computer_basics: {
      heading: 'CERTIFICATE OF COURSE COMPLETION',
      subheading: 'COMPUTER BASICS: ZERO TO HERO',
      accentHex: '#0f766e',
      accentRgb: [15, 118, 110],
      goldRgb: [217, 119, 6],
      badgeText: '7-MODULE FOUNDATION COURSE',
    },
    ms_office: {
      heading: 'CERTIFICATE OF COURSE COMPLETION',
      subheading: 'COMPLETE MS OFFICE COURSE',
      accentHex: '#1d4ed8',
      accentRgb: [29, 78, 216],
      goldRgb: [217, 119, 6],
      badgeText: 'MS WORD • MS EXCEL • MS POWERPOINT',
    },
    course_assessment: {
      heading: 'CERTIFICATE OF ACHIEVEMENT',
      subheading: 'ONLINE SKILL ASSESSMENT',
      accentHex: '#4338ca',
      accentRgb: [67, 56, 202],
      goldRgb: [217, 119, 6],
      badgeText: 'VERIFIED SKILL ASSESSMENT',
    },
  };

  async function ensureCertificateLibs() {
    await Promise.all([
      Shell.loadScriptOnce('assets/vendor/jspdf.umd.min.js'),
      Shell.loadScriptOnce('assets/vendor/qrcode.js'),
    ]);
  }

  function generateQrDataUrl(text) {
    if (typeof window.qrcode !== 'function') return '';
    const qr = window.qrcode(0, 'M');
    qr.addData(String(text));
    qr.make();
    return qr.createDataURL(6, 2);
  }

  function normalizeCertRecord(raw) {
    const certNo = raw.certificate_number || raw.id || `QS-${new Date().getFullYear()}-000101`;
    const pct = Number(raw.percentage ?? 0);
    return {
      certificate_number: certNo,
      student_name: raw.student_name || raw.studentName || 'Student Name',
      course_id: raw.course_id || raw.courseId || 'it',
      course_title: raw.course_title || raw.course || 'Skill Assessment',
      template_type: raw.template_type || 'course_assessment',
      duration_label: raw.duration_label || 'Self-Paced Track',
      score: Number(raw.score ?? 0),
      total: Number(raw.total ?? 1),
      percentage: pct,
      grade: raw.grade || Core.computeGrade(pct),
      issued_at: raw.issued_at || raw.submittedIso || new Date().toISOString(),
      status: raw.status || 'valid',
    };
  }

  function ensureCertModal() {
    let modal = document.getElementById('qs-certificate-modal');
    if (modal) return modal;
    modal = document.createElement('div');
    modal.id = 'qs-certificate-modal';
    modal.className = 'hidden fixed inset-0 z-50 bg-slate-900/65 flex items-center justify-center p-4 overflow-y-auto';
    modal.innerHTML = `
      <div class="bg-white rounded-2xl max-w-4xl w-full p-5 sm:p-6 shadow-2xl my-auto">
        <div id="qs-cert-sheet" class="relative border-4 border-double border-indigo-700 rounded-xl p-6 sm:p-8 bg-white text-slate-900">
          <div class="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4 mb-5">
            <div class="flex items-center gap-3">
              <img src="${Shell.resolveAssetUrl('assets/img/quizsthal-logo.svg')}" alt="QuizSthal" width="180" height="38" class="h-9 w-auto" />
            </div>
            <div class="text-right">
              <div id="qs-cert-badge" class="inline-block px-3 py-1 rounded-full bg-indigo-50 text-indigo-700 text-[11px] font-bold uppercase tracking-wider">VERIFIED COMPLETION</div>
              <div id="qs-cert-number" class="font-mono text-xs font-bold text-slate-700 mt-1">Certificate No: QS-2026-000101</div>
            </div>
          </div>

          <div class="text-center space-y-2 py-2">
            <div id="qs-cert-heading" class="text-xs font-extrabold tracking-[0.22em] uppercase text-indigo-700">CERTIFICATE OF COURSE COMPLETION</div>
            <h2 id="qs-cert-subheading" class="text-2xl sm:text-3xl font-extrabold text-slate-900">Course Title</h2>
            <p class="text-sm text-slate-600 pt-2">This is proudly presented to</p>
            <div id="qs-cert-student" class="text-2xl sm:text-3xl font-extrabold text-indigo-700 border-b-2 border-amber-400 inline-block px-8 pb-1">Student Name</div>
            <p id="qs-cert-course-line" class="text-sm text-slate-600 max-w-2xl mx-auto pt-2">
              for successfully completing all required modules, practical exercises, and the final assessment.
            </p>
          </div>

          <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 my-6 text-center">
            <div class="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div class="text-[11px] font-semibold text-slate-500 uppercase">Score</div>
              <div id="qs-cert-score" class="text-base font-extrabold text-slate-900 mt-0.5">0 / 0</div>
            </div>
            <div class="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div class="text-[11px] font-semibold text-slate-500 uppercase">Percentage &amp; Grade</div>
              <div id="qs-cert-grade" class="text-base font-extrabold text-indigo-700 mt-0.5">0% • C</div>
            </div>
            <div class="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div class="text-[11px] font-semibold text-slate-500 uppercase">Duration / Track</div>
              <div id="qs-cert-duration" class="text-sm font-bold text-slate-800 mt-1">Self-Paced</div>
            </div>
            <div class="rounded-xl bg-slate-50 border border-slate-200 p-3">
              <div class="text-[11px] font-semibold text-slate-500 uppercase">Issue Date</div>
              <div id="qs-cert-date" class="text-sm font-bold text-slate-800 mt-1">—</div>
            </div>
          </div>

          <div class="flex flex-wrap items-end justify-between gap-4 pt-4 border-t border-slate-200">
            <div class="flex items-center gap-3">
              <img id="qs-cert-qr-img" src="" alt="Certificate Verification QR Code" width="84" height="84" class="w-20 h-20 border border-slate-200 rounded-lg p-1 bg-white" />
              <div class="text-left">
                <div class="text-[11px] font-bold uppercase text-slate-700">Scan to Verify Authenticity</div>
                <a id="qs-cert-verify-link" href="#" target="_blank" rel="noopener" class="text-[11px] text-indigo-600 font-mono break-all hover:underline">https://quizsthal.pages.dev/verify/</a>
                <div class="text-[10px] text-slate-500 mt-0.5">QuizSthal Official Verification Registry</div>
              </div>
            </div>
            <div class="text-right">
              <div class="w-40 border-t border-slate-400 pt-1 text-xs font-bold text-slate-800 ml-auto">Authorized Signatory</div>
              <div class="text-[11px] text-slate-500">QuizSthal Academic Assessment Board</div>
            </div>
          </div>

          <p class="text-[10px] text-slate-500 text-center mt-4 pt-2 border-t border-slate-100">
            QuizSthal Course Completion Certificate — Issued for online skill completion &amp; assessment on QuizSthal (Learn. Practice. Achieve.). This is a private platform completion certificate and is not affiliated with any Government body, University, AICTE, UGC, or NSDC.
          </p>
        </div>

        <div class="flex flex-wrap items-center justify-end gap-2 mt-5">
          <button id="qs-cert-close-btn" type="button" class="px-4 py-2 rounded-xl border border-slate-300 text-slate-700 hover:bg-slate-50 text-sm font-semibold">Close</button>
          <button id="qs-cert-download-pdf-btn" type="button" class="px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold shadow-sm">Download Landscape A4 PDF</button>
        </div>
      </div>
    `;
    document.body.appendChild(modal);
    document.getElementById('qs-cert-close-btn').addEventListener('click', () => modal.classList.add('hidden'));
    return modal;
  }

  async function openCertificatePreview(rawCert) {
    const cert = normalizeCertRecord(rawCert);
    const modal = ensureCertModal();
    const theme = TEMPLATE_THEMES[cert.template_type] || TEMPLATE_THEMES.course_assessment;
    const verifyUrl = Core.buildVerificationUrl(Shell.getSiteUrl(), cert.certificate_number);

    document.getElementById('qs-cert-badge').textContent = theme.badgeText;
    document.getElementById('qs-cert-number').textContent = `Certificate No: ${cert.certificate_number}`;
    document.getElementById('qs-cert-heading').textContent = theme.heading;
    document.getElementById('qs-cert-subheading').textContent = cert.course_title || theme.subheading;
    document.getElementById('qs-cert-student').textContent = cert.student_name;
    document.getElementById('qs-cert-course-line').textContent = `for successfully completing ${cert.course_title} (${cert.duration_label}) with verified assessment performance.`;
    document.getElementById('qs-cert-score').textContent = `${cert.score} / ${cert.total}`;
    document.getElementById('qs-cert-grade').textContent = `${cert.percentage}% • ${cert.grade.split(' ')[0]}`;
    document.getElementById('qs-cert-duration').textContent = cert.duration_label;
    document.getElementById('qs-cert-date').textContent = Shell.formatDateIN(cert.issued_at);

    const verifyLink = document.getElementById('qs-cert-verify-link');
    verifyLink.textContent = verifyUrl;
    verifyLink.href = Shell.resolveAssetUrl(`verify/?id=${encodeURIComponent(cert.certificate_number)}`);

    modal.classList.remove('hidden');

    try {
      await ensureCertificateLibs();
      const qrDataUrl = generateQrDataUrl(verifyUrl);
      const qrImg = document.getElementById('qs-cert-qr-img');
      if (qrImg && qrDataUrl) qrImg.src = qrDataUrl;
    } catch {
      Shell.showToast('Loaded certificate preview (QR renderer offline).', 'warning');
    }

    const dlBtn = document.getElementById('qs-cert-download-pdf-btn');
    dlBtn.onclick = () => downloadCertificatePdf(cert);
  }

  async function downloadCertificatePdf(rawCert) {
    const cert = normalizeCertRecord(rawCert);
    try {
      await ensureCertificateLibs();
    } catch {
      Shell.showToast('Unable to load PDF generator libraries.', 'error');
      return;
    }

    const jspdfNs = window.jspdf;
    if (!jspdfNs || !jspdfNs.jsPDF) {
      Shell.showToast('PDF engine unavailable in this browser.', 'error');
      return;
    }

    const doc = new jspdfNs.jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
    const W = 297;
    const H = 210;
    const theme = TEMPLATE_THEMES[cert.template_type] || TEMPLATE_THEMES.course_assessment;
    const [ar, ag, ab] = theme.accentRgb;
    const [gr, gg, gb] = theme.goldRgb;
    const verifyUrl = Core.buildVerificationUrl(Shell.getSiteUrl(), cert.certificate_number);
    const qrDataUrl = generateQrDataUrl(verifyUrl);

    // Background & Institutional Double Borders
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, W, H, 'F');

    doc.setDrawColor(ar, ag, ab);
    doc.setLineWidth(2.2);
    doc.rect(10, 10, W - 20, H - 20);

    doc.setDrawColor(gr, gg, gb);
    doc.setLineWidth(0.7);
    doc.rect(14, 14, W - 28, H - 28);

    // Subtle corner accents
    doc.setFillColor(ar, ag, ab);
    doc.rect(10, 10, 18, 4, 'F');
    doc.rect(W - 28, 10, 18, 4, 'F');
    doc.rect(10, H - 14, 18, 4, 'F');
    doc.rect(W - 28, H - 14, 18, 4, 'F');

    // Header Brand & Serial
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(ar, ag, ab);
    doc.text('QuizSthal', 24, 30);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 118, 110);
    doc.text('LEARN. PRACTICE. ACHIEVE.', 24, 35.5);

    doc.setFont('courier', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(51, 65, 85);
    doc.text(`Certificate ID: ${cert.certificate_number}`, W - 24, 29, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(gr, gg, gb);
    doc.text(theme.badgeText, W - 24, 35, { align: 'right' });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.4);
    doc.line(24, 41, W - 24, 41);

    // Main Certificate Body
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(ar, ag, ab);
    doc.text(theme.heading, W / 2, 54, { align: 'center' });

    doc.setFontSize(22);
    doc.setTextColor(15, 23, 42);
    doc.text(cert.course_title, W / 2, 65, { align: 'center', maxWidth: 230 });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(11.5);
    doc.setTextColor(71, 85, 105);
    doc.text('This QuizSthal Course Completion Certificate is proudly awarded to', W / 2, 80, { align: 'center' });

    doc.setFont('times', 'bolditalic');
    doc.setFontSize(30);
    doc.setTextColor(ar, ag, ab);
    doc.text(cert.student_name, W / 2, 95, { align: 'center' });

    doc.setDrawColor(gr, gg, gb);
    doc.setLineWidth(0.8);
    doc.line(82, 99, W - 82, 99);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `for successfully fulfilling the curriculum requirements and passing the assessment (${cert.duration_label}).`,
      W / 2,
      108,
      { align: 'center', maxWidth: 235 }
    );

    // Metrics Strip
    const boxes = [
      { label: 'ASSESSMENT SCORE', val: `${cert.score} / ${cert.total}` },
      { label: 'PERCENTAGE', val: `${cert.percentage}%` },
      { label: 'GRADE', val: cert.grade },
      { label: 'COMPLETION DATE', val: Shell.formatDateIN(cert.issued_at) },
    ];
    const startX = 28;
    const boxW = 56;
    const gap = 6;
    boxes.forEach((b, idx) => {
      const bx = startX + idx * (boxW + gap);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.setLineWidth(0.35);
      doc.roundedRect(bx, 118, boxW, 21, 2.5, 2.5, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(b.label, bx + boxW / 2, 124.5, { align: 'center' });

      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(b.val, bx + boxW / 2, 133.5, { align: 'center' });
    });

    // Bottom QR Verification + Seal + Signatory
    if (qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', 26, 148, 28, 28);
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(15, 23, 42);
    doc.text('VERIFY ONLINE VIA QR OR URL', 58, 155);
    doc.setFont('courier', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(ar, ag, ab);
    doc.text(verifyUrl, 58, 161, { maxWidth: 120 });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Public verification displays Certificate ID, Student Name, Course, Date & Score only.', 58, 168, { maxWidth: 120 });

    // Seal Circle
    doc.setDrawColor(ar, ag, ab);
    doc.setLineWidth(0.8);
    doc.circle(196, 161, 12);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.setTextColor(ar, ag, ab);
    doc.text('QUIZSTHAL', 196, 159.5, { align: 'center' });
    doc.text('VERIFIED', 196, 163.5, { align: 'center' });

    // Signatory
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.5);
    doc.line(222, 166, 272, 166);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(15, 23, 42);
    doc.text('Authorized Signatory', 247, 171, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text('Academic Director, QuizSthal', 247, 175.5, { align: 'center' });

    // Mandatory Legal Compliance Disclaimer
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.setTextColor(100, 116, 139);
    doc.text(
      'QuizSthal Course Completion Certificate — Issued by QuizSthal for online skill completion & practice assessment. Not affiliated with any Government agency, University, AICTE, UGC, or NSDC.',
      W / 2,
      191,
      { align: 'center', maxWidth: 255 }
    );

    const filename = `QuizSthal_Certificate_${cert.certificate_number.replace(/[^A-Za-z0-9_-]/g, '_')}.pdf`;
    doc.save(filename);
    Shell.showToast(`Downloaded ${filename}`, 'success');
  }

  window.QuizSthalCertificate = {
    openCertificatePreview,
    downloadCertificatePdf,
  };
}());
