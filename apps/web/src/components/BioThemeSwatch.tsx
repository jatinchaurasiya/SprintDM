import {
  resolveBioRenderTokens,
  type BioThemePresetId,
} from '@sprintdm/shared';

/**
 * Compact visual surface miniature rendered inside Step 2 theme selection cards.
 * Uses data-driven colours and geometry from resolveBioRenderTokens.
 */
export function BioThemeSwatch({
  presetId,
  customAccent,
}: {
  presetId: BioThemePresetId;
  customAccent?: string;
}) {
  const tokens = resolveBioRenderTokens({
    preset: presetId,
    ...(customAccent ? { accentColor: customAccent } : {}),
  });
  const hairline =
    tokens.colorScheme === 'dark'
      ? 'rgba(255,255,255,0.14)'
      : 'rgba(0,0,0,0.12)';
  const pillRadius = Math.max(2, Math.min(tokens.radius, 7));

  return (
    <div
      aria-hidden="true"
      style={{
        width: '100%',
        borderRadius: 10,
        padding: 10,
        backgroundColor: tokens.bg,
        border: `1px solid ${hairline}`,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        gap: 6,
      }}
    >
      <span
        style={{
          width: 22,
          height: 22,
          borderRadius: tokens.avatarRadius,
          border: `2px solid ${tokens.accent}`,
          backgroundColor: tokens.card,
        }}
      />
      <span
        style={{
          fontFamily: tokens.headingFont,
          fontSize: 11,
          fontWeight: 600,
          color: tokens.text,
          lineHeight: 1.1,
        }}
      >
        Aa
      </span>
      <div
        style={{
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: 4,
          marginTop: 2,
        }}
      >
        <div
          style={{
            height: 12,
            borderRadius: pillRadius,
            backgroundColor: tokens.card,
            border: `1px solid ${hairline}`,
          }}
        />
        <div
          style={{
            height: 12,
            borderRadius: pillRadius,
            backgroundColor: tokens.card,
            border: `1px solid ${hairline}`,
          }}
        />
      </div>
      <div
        style={{
          marginTop: 2,
          padding: '2px 7px',
          borderRadius: tokens.socialRadius,
          backgroundColor: tokens.footerBg,
          border: `1px solid ${hairline}`,
          color: tokens.footerText,
          fontSize: 8.5,
          fontWeight: 600,
          letterSpacing: '0.01em',
        }}
      >
        sprintdm.site
      </div>
    </div>
  );
}
