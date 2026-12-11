// The certificate design and standards as currently saved in the admin panel
// (drafts), so previews, prints and the certificate form reflect edits before they
// are published. Falls back to what is built into the site.
import { useEffect, useState } from 'react';
import { api } from './api';
import { CERTIFICATE } from '../data/certification';
import { STANDARDS_ALL } from '../data/standards';
import { SITE } from '../data/site';

let cached = null;
let pending = null;
const listeners = new Set();

const builtIn = () => ({ template: CERTIFICATE, siteUrl: SITE.url, standards: STANDARDS_ALL, loaded: false });

function load() {
  if (pending) return pending;
  pending = Promise.all([
    api('/admin/content/certificate'),
    api('/admin/content/settings'),
    api('/admin/content/standards').catch(() => null),
  ])
    .then(([tpl, settings, standards]) => {
      const items = standards?.draft?.items;
      cached = {
        template: { ...CERTIFICATE, ...tpl.draft },
        siteUrl: settings.draft?.url || SITE.url,
        standards: Array.isArray(items) ? items : STANDARDS_ALL,
        loaded: true,
      };
      listeners.forEach((fn) => fn(cached));
    })
    .catch(() => {
      /* keep the built-in design */
    })
    .finally(() => {
      pending = null;
    });
  return pending;
}

export function useCertificateTemplate() {
  const [state, setState] = useState(cached || builtIn());
  useEffect(() => {
    listeners.add(setState);
    if (cached) setState(cached);
    else load();
    return () => listeners.delete(setState);
  }, []);
  return state;
}

/** Forget the cached design and standards (after "Certificate design", "Standards" or settings are saved). */
export const resetCertificateTemplate = () => {
  cached = null;
};
