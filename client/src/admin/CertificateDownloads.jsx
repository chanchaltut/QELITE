// "Word" and "PDF" download buttons for one certificate. The Word file is for sending to
// the certified organisation so they can propose corrections; the PDF is the finished copy.
// Both are generated in the browser from the same design as the preview.
import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CertificateDocument, PAGE_W } from '../components/certificate/CertificateDocument';
import { SITE } from '../data/site';
import { certificateDesign } from '../components/certificate/design';

export default function CertificateDownloads({ cert, template, siteUrl, watermark = '', notice = '', disabled = false, disabledHint = '', className = '' }) {
  const [job, setJob] = useState(''); // '' | 'pdf' | 'docx'
  const [error, setError] = useState('');
  const pageRef = useRef(null);

  const t = certificateDesign(template, cert?.design);
  const issuer = t.issuer || SITE.legalName || 'QELITE Certification Services';
  const site = String(siteUrl || SITE.url).replace(/\/$/, '');
  const host = site.replace(/^https?:\/\//, '');
  const verifyHref = `${site}/verify?cert=${encodeURIComponent(cert?.number || '')}`;

  useEffect(() => {
    if (!job) return undefined;
    let cancelled = false;
    (async () => {
      try {
        // Wait for the off-screen certificate to mount
        for (let i = 0; i < 20 && !pageRef.current?.querySelector('.certificate-page'); i += 1) {
          await new Promise((r) => setTimeout(r, 50));
        }
        const page = pageRef.current?.querySelector('.certificate-page');
        if (!page) throw new Error('The certificate could not be drawn. Reload the page and try again.');
        const exporter = await import('./certificateExport.js');
        const options = { cert, template: t, issuer, host, email: SITE.email, verifyHref, notice };
        if (job === 'pdf') await exporter.downloadPdf(page, options);
        else await exporter.downloadDocx(page, options);
      } catch (err) {
        if (!cancelled) setError(err?.message || 'The download failed. Check your connection and try again.');
      } finally {
        if (!cancelled) setJob('');
      }
    })();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job]);

  const start = (kind) => {
    setError('');
    setJob(kind);
  };
  const busy = Boolean(job);
  const off = disabled || busy || !cert?.number;

  return (
    <>
      <span className={`inline-flex flex-wrap items-center gap-2 ${className}`}>
        <button type="button" onClick={() => start('docx')} disabled={off} title={disabled ? disabledHint : 'Editable Word file to send to the client for changes'} className="btn-outline btn-sm">
          <i className={job === 'docx' ? 'ri-loader-4-line animate-spin' : 'ri-file-word-2-line'} /> {job === 'docx' ? 'Preparing…' : 'Download Word'}
        </button>
        <button type="button" onClick={() => start('pdf')} disabled={off} title={disabled ? disabledHint : 'Finished A4 PDF'} className="btn-dark btn-sm">
          <i className={job === 'pdf' ? 'ri-loader-4-line animate-spin' : 'ri-file-pdf-2-line'} /> {job === 'pdf' ? 'Preparing…' : 'Download PDF'}
        </button>
      </span>
      {error && <p role="alert" className="mt-2 w-full text-xs font-semibold text-red-700">{error}</p>}
      {busy && createPortal(
        <div ref={pageRef} aria-hidden="true" style={{ position: 'fixed', left: -(PAGE_W + 4000), top: 0, width: PAGE_W, pointerEvents: 'none' }}>
          <CertificateDocument cert={cert} template={t} siteUrl={site} watermark={watermark} notice={notice} />
        </div>,
        document.body,
      )}
    </>
  );
}
