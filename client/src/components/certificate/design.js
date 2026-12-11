// Certificate designs. "Certificate design" in the admin panel holds the main design
// and a list of other designs; a certificate names the one it uses (cert.design).
// A design only lists what differs: every blank field is taken from the main design.

export const ACCENT_HEX = {
  emerald: '#0A6B54',
  blue: '#1D4E89',
  teal: '#0E6E73',
  maroon: '#7A1F2B',
  gold: '#8A6A1F',
  slate: '#3B4A5E',
};

const filled = (v) => typeof v === 'string' && v.trim() !== '';

/** The other designs that can be chosen: those with an ID and a name. */
export const designOptions = (template) =>
  (template?.designs || []).filter((d) => d && filled(d.key)).map((d) => ({ key: d.key, name: filled(d.name) ? d.name : d.key, title: d.title || '' }));

/**
 * The design a certificate is drawn with: the main design, with the named design's
 * filled-in fields laid over it. An unknown or blank key gives the main design.
 * Safe to call on its own result.
 */
export function certificateDesign(template, key) {
  const t = template || {};
  if (t.resolved) return t;
  const out = { ...t, resolved: true, designKey: '', designName: '', accent: ACCENT_HEX.emerald, background: '', showLogo: true, showSeal: true };
  const d = filled(key) ? (t.designs || []).find((x) => x && x.key === key) : null;
  if (!d) return out;

  Object.assign(out, {
    designKey: d.key,
    designName: d.name || d.key,
    accent: ACCENT_HEX[d.accent] || ACCENT_HEX.emerald,
    background: filled(d.background) ? d.background : '',
    showLogo: d.logo !== 'hide',
    showSeal: d.seal !== 'hide',
  });
  ['assessedLine', 'requirementsLine', 'scopeLine', 'propertyNote', 'verifyNote', 'footer'].forEach((k) => {
    if (filled(d[k])) out[k] = d[k];
  });
  // A different signatory replaces the whole block, so a name is never printed over someone else's signature
  if (filled(d.signatory?.name)) out.signatory = { name: d.signatory.name, designation: d.signatory.designation || '', signature: d.signatory.signature || '' };
  if (d.marks === 'own') {
    out.accreditationCode = d.accreditationCode || '';
    out.seals = Array.isArray(d.seals) ? d.seals : [];
  } else if (d.marks === 'none') {
    out.accreditationCode = '';
    out.seals = [];
  }
  return out;
}
