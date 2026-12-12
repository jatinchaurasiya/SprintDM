import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral';

export const colorModes = ['light', 'dark'] as const;

/**
 * SprintDm brand theme, extended from Astryx neutral.
 *
 * System (unslop colour pass): surfaces are a neutral graphite ramp in both
 * modes — near-black steps in dark, paper steps in light — separated by
 * hairline borders, never by tint or shadow. The ink-violet accent from the
 * supplied logo marks is the single hue and is spent only where it means
 * something: the primary action, selection, focus. Semantic muted surfaces
 * are solid deep tones, not translucent washes. The blue-to-violet gradient
 * exists only inside the logo artwork itself.
 */
export const sprintdmTheme = defineTheme({
  name: 'sprintdm',
  extends: neutralTheme,
  tokens: {
    // Accent (brand violet, from the supplied marks)
    '--color-accent': ['#521FE6', '#612DF5'],
    '--color-accent-muted': ['#EDE9FE', '#612DF52E'],
    '--color-on-accent': ['#FFFFFF', '#FFFFFF'],
    '--color-text-accent': ['#521FE6', '#B79CFF'],
    '--color-icon-accent': ['#521FE6', '#B79CFF'],
    '--focus-outline-color': ['#521FE6', '#A986FF'],

    // Surfaces: one graphite ramp, steps apart in lightness
    '--color-background-body': ['#F4F4F5', '#0A0A0C'],
    '--color-background-surface': ['#FFFFFF', '#121215'],
    '--color-background-card': ['#FFFFFF', '#17171B'],
    '--color-background-popover': ['#FFFFFF', '#1C1C21'],
    '--color-background-muted': ['#ECECF1', '#202027'],

    // Hairlines and field edges
    '--color-border': ['#10101414', '#FFFFFF14'],
    '--color-border-emphasized': ['#10101426', '#FFFFFF26'],
    '--color-border-control': ['#6E6E78', '#8E8E99'],

    // Text roles: primary, secondary, disabled
    '--color-text-primary': ['#141418', '#F4F4F6'],
    '--color-text-secondary': ['#52525B', '#A8A8B3'],
    '--color-text-disabled': ['#A1A1AA', '#63636E'],
    '--color-icon-secondary': ['#5C5C66', '#A8A8B3'],

    // Solid semantic surfaces (no translucent muddy washes)
    '--color-success-muted': ['#DFF2DF', '#1E2B1F'],
    '--color-error-muted': ['#FFE0DB', '#301D1D'],
    '--color-info-muted': ['#DEEAFF', '#1C2735'],
    '--color-warning-muted': ['#FAEBC0', '#332B10'],
    '--color-background-yellow': ['#FBF0C4', '#2E2A12'],
    '--color-border-yellow': ['#E8D48A', '#75651F'],
    '--color-icon-yellow': ['#7A5A00', '#EAC96E'],
    '--color-text-yellow': ['#7A5A00', '#EAC96E'],

    // Radii: controls 8, cards 12, page panels 16 (single values: light-dark()
    // only accepts colours, so non-colour tokens must not be tuples)
    '--radius-element': '0.5rem',
    '--radius-container': '0.75rem',
    '--radius-page': '1rem',

    // Type: hierarchy by size, weights capped at 600
    '--text-heading-1-weight': '600',
    '--text-heading-2-weight': '600',
    '--text-heading-3-weight': '600',
    '--text-heading-4-weight': '500',
  },
});
