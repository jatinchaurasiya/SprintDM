import type { BioSocialPlatform } from './constants.js';

export type BioSocialIconElement =
  | { tag: 'path'; d: string; fillCurrent?: boolean }
  | { tag: 'rect'; x: number; y: number; width: number; height: number; rx: number }
  | { tag: 'circle'; cx: number; cy: number; r: number; fillCurrent?: boolean };

/**
 * Single source of truth for crisp 24x24 outline social media brand glyphs
 * shared 1:1 between the React Studio / iPhone preview and SSR public bio HTML.
 */
export const BIO_SOCIAL_ICON_ELEMENTS: Record<
  BioSocialPlatform,
  readonly BioSocialIconElement[]
> = {
  instagram: [
    { tag: 'rect', x: 3, y: 3, width: 18, height: 18, rx: 5 },
    { tag: 'circle', cx: 12, cy: 12, r: 4 },
    { tag: 'circle', cx: 17.2, cy: 6.8, r: 1, fillCurrent: true },
  ],
  facebook: [
    {
      tag: 'path',
      d: 'M16.75 3h-2.5a4.5 4.5 0 0 0-4.5 4.5V10H7.25v3.5h2.5V21h3.5v-7.5h2.8l.7-3.5h-3.5V7.8a1.2 1.2 0 0 1 1.2-1.2h2.3V3Z',
    },
  ],
  x: [
    { tag: 'path', d: 'M4 4l11.733 16h4.267l-11.733-16z' },
    { tag: 'path', d: 'M4 20l6.768-6.768m2.46-2.46l6.772-6.772' },
  ],
  linkedin: [
    { tag: 'rect', x: 3, y: 3, width: 18, height: 18, rx: 3 },
    { tag: 'path', d: 'M8 11v5' },
    { tag: 'circle', cx: 8, cy: 8, r: 0.9, fillCurrent: true },
    { tag: 'path', d: 'M12 16v-5' },
    { tag: 'path', d: 'M16 16v-3a2 2 0 1 0-4 0' },
  ],
  youtube: [
    {
      tag: 'path',
      d: 'M2.5 17a24.12 24.12 0 0 1 0-10 2 2 0 0 1 1.4-1.4 49.56 49.56 0 0 1 16.2 0A2 2 0 0 1 21.5 7a24.12 24.12 0 0 1 0 10 2 2 0 0 1-1.4 1.4 49.55 49.55 0 0 1-16.2 0A2 2 0 0 1 2.5 17Z',
    },
    { tag: 'path', d: 'M10 9l5 3-5 3z' },
  ],
  tiktok: [
    {
      tag: 'path',
      d: 'M21 7.917v4.034a9.948 9.948 0 0 1-5-1.951v4.5a6.5 6.5 0 1 1-8-6.326v4.326a2.5 2.5 0 1 0 4 2V3h4.083a6.005 6.005 0 0 0 4.917 4.917z',
    },
  ],
  vimeo: [
    {
      tag: 'path',
      d: 'M3 8.8c1.1-1.7 3.1-3.3 4.8-3.3 2.1 0 2.8 2.2 3.3 4.7.4 1.9.8 3.8 1.5 3.8.7 0 1.8-1.5 2.4-2.8.6-1.3 0-2.6-1.9-2.2.4-2.4 2.1-4 4.8-4 2.8 0 3.3 2.9 1.5 7.2-1.9 4.5-5.7 7.8-7.8 7.8-1.5 0-2.3-1.2-2.9-2.5-.9-2-1.4-5-2-7.2-.4-1.4-.8-2-1.5-2-.6 0-1.2.7-1.7 1.6z',
    },
  ],
  snapchat: [
    {
      tag: 'path',
      d: 'M16.872 9.687c-.13-3.111-2.145-5.687-4.872-5.687-2.742 0-4.742 2.527-4.873 5.643-.033.77.002 1.545.086 2.313l-.923.385c-.6.25-.986.622-.75 1.132.197.427.766.533 1.244.696.336.114.687.248.904.496-.483 1.387-1.531 2.473-3.053 2.953-.562.178-.625.683-.268.994.72.628 1.883.83 2.712 1.077.25.074.356.32.447.562.1.267.294.447.584.447.546 0 1.012-.327 1.64-.327.836 0 1.311.828 2.25 1.124.939-.296 1.414-1.124 2.25-1.124.628 0 1.094.327 1.64.327.29 0 .484-.18.584-.447.09-.242.197-.488.447-.562.83-.247 1.992-.45 2.712-1.077.357-.311.294-.816-.268-.994-1.522-.48-2.57-1.566-3.053-2.953.217-.248.568-.382.904-.496.478-.163 1.047-.27 1.244-.696.236-.51-.15-.882-.75-1.132l-.923-.385c.084-.768.12-1.543.087-2.269z',
    },
  ],
  whatsapp: [
    { tag: 'path', d: 'M3 21l1.65-3.8a9 9 0 1 1 3.4 2.9l-5.05.9Z' },
    {
      tag: 'path',
      d: 'M9 10a.5.5 0 0 0 1 0v-1a.5.5 0 0 0-1 0v1a5 5 0 0 0 5 5h1a.5.5 0 0 0 0-1h-1a.5.5 0 0 0 0 1',
    },
  ],
  pinterest: [
    { tag: 'circle', cx: 12, cy: 12, r: 9 },
    { tag: 'path', d: 'M8 20l4-9' },
    {
      tag: 'path',
      d: 'M10.7 14c.437 1.263 1.43 2 2.55 2 2.071 0 3.75-1.554 3.75-4a5 5 0 1 0-9.7 1.7',
    },
  ],
  threads: [
    {
      tag: 'path',
      d: 'M19.2 8.2C18 4.8 15.2 3 12 3 7.1 3 4 6.8 4 12s3.1 9 8 9c3.7 0 6.4-1.7 7.5-5.1',
    },
    {
      tag: 'path',
      d: 'M8.8 9.8C9.5 8.3 10.8 7.5 12.3 7.5c2.2 0 3.5 1.4 3.5 4.2 0 3.2-1.4 4.8-3.8 4.8-1.9 0-3.2-1-3.2-2.5 0-1.5 1.2-2.5 3.3-2.5 2.8 0 5.8 1.2 7.4 4.4',
    },
  ],
  email: [
    { tag: 'rect', x: 3, y: 5, width: 18, height: 14, rx: 2.5 },
    { tag: 'path', d: 'M3.5 6.5l8.5 6 8.5-6' },
  ],
  website: [
    { tag: 'circle', cx: 12, cy: 12, r: 9 },
    { tag: 'path', d: 'M3.6 9h16.8M3.6 15h16.8' },
    { tag: 'path', d: 'M11.5 3a17 17 0 0 0 0 18M12.5 3a17 17 0 0 1 0 18' },
  ],
};

function renderElementSvgString(el: BioSocialIconElement): string {
  if (el.tag === 'path') {
    return el.fillCurrent
      ? `<path d="${el.d}" fill="currentColor" stroke="none" />`
      : `<path d="${el.d}" />`;
  }
  if (el.tag === 'rect') {
    return `<rect x="${el.x}" y="${el.y}" width="${el.width}" height="${el.height}" rx="${el.rx}" />`;
  }
  return el.fillCurrent
    ? `<circle cx="${el.cx}" cy="${el.cy}" r="${el.r}" fill="currentColor" stroke="none" />`
    : `<circle cx="${el.cx}" cy="${el.cy}" r="${el.r}" />`;
}

/** Build an inline crisp SVG markup string for SSR public Link-in-Bio pages. */
export function buildBioSocialIconSvg(
  platform: BioSocialPlatform,
  size = 18,
): string {
  const elements = BIO_SOCIAL_ICON_ELEMENTS[platform] ?? BIO_SOCIAL_ICON_ELEMENTS.website;
  const inner = elements.map(renderElementSvgString).join('');
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
}
