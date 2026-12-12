import { defineTheme } from '@astryxdesign/core/theme';
import { neutralTheme } from '@astryxdesign/theme-neutral';

export const colorModes = ['light', 'dark'] as const;

/**
 * SprintDm brand theme, extended from Astryx neutral.
 *
 * Ink violet accent (from the supplied logo marks) on near-black surfaces in
 * dark mode: body `#0B0C14` matches the app-icon tile in the brand artwork.
 * Light mode uses violet-tinted paper instead of pure white. All surfaces are
 * solid colours; the blue-to-violet gradient exists only inside the logo
 * artwork itself, never on UI surfaces.
 */
export const sprintdmTheme = defineTheme({
  name: 'sprintdm',
  extends: neutralTheme,
  tokens: {
    '--color-accent': ['#521FE6', '#612DF5'],
    '--color-accent-muted': ['#EDE9FE', '#612DF538'],
    '--color-on-accent': ['#FFFFFF', '#FFFFFF'],
    '--color-text-accent': ['#521FE6', '#B79CFF'],
    '--color-icon-accent': ['#521FE6', '#B79CFF'],
    '--focus-outline-color': ['#521FE6', '#A986FF'],
    '--color-background-body': ['#F2F2F6', '#0B0C14'],
    '--color-background-surface': ['#FDFDFE', '#12131C'],
    '--color-background-card': ['#FFFFFF', '#171824'],
    '--color-background-popover': ['#FFFFFF', '#171824'],
    '--color-background-muted': ['#E9E9F1', '#1E1F2C'],
    '--color-text-primary': ['#101019', '#F5F5F7'],
    '--color-text-secondary': ['#4A4A5C', '#A7A7B8'],
  },
});
