import {
  resolveBioRenderTokens,
  type BioThemePresetId,
} from '@sprintdm/shared';

/**
 * Compact visual surface & layout miniature rendered inside Step 2 theme cards.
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
  const layout = tokens.layoutStyle;

  if (layout === 'portrait') {
    return (
      <div
        aria-hidden="true"
        style={{
          width: '100%',
          borderRadius: 10,
          overflow: 'hidden',
          backgroundColor: tokens.bg,
          border: `1px solid ${hairline}`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 5,
          paddingBottom: 8,
        }}
      >
        <div
          style={{
            width: '100%',
            height: 36,
            borderRadius: '0 0 12px 12px',
            background: `linear-gradient(155deg, ${tokens.accent} 0%, #241B16 100%)`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 10px',
            color: '#FFFFFF',
            fontFamily: tokens.headingFont,
            fontSize: 11,
            fontWeight: 600,
          }}
        >
          <span>Aa</span>
          <span style={{ opacity: 0.72, fontSize: 9 }}>Bio</span>
        </div>
        <div
          style={{
            width: '86%',
            height: 11,
            borderRadius: 999,
            backgroundColor: tokens.accent,
            marginTop: 2,
          }}
        />
        <div
          style={{
            width: '86%',
            height: 11,
            borderRadius: 999,
            backgroundColor: tokens.card,
            border: `1px solid ${tokens.accent}`,
          }}
        />
        <div
          style={{
            marginTop: 2,
            padding: '2px 7px',
            borderRadius: 999,
            backgroundColor: tokens.footerBg,
            border: `1px solid ${hairline}`,
            color: tokens.footerText,
            fontSize: 8.5,
            fontWeight: 600,
          }}
        >
          sprintdm.site
        </div>
      </div>
    );
  }

  if (layout === 'signature') {
    return (
      <div
        aria-hidden="true"
        style={{
          width: '100%',
          borderRadius: 10,
          padding: 10,
          backgroundColor: tokens.bg,
          backgroundImage:
            'radial-gradient(rgba(42,36,32,0.08) 1px, transparent 0)',
          backgroundSize: '6px 6px',
          border: `1px solid ${hairline}`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 5,
        }}
      >
        <span
          style={{
            width: 22,
            height: 22,
            borderRadius: 999,
            border: `1px solid ${tokens.accent}`,
            backgroundColor: tokens.card,
          }}
        />
        <span
          style={{
            fontFamily: tokens.headingFont,
            fontStyle: 'italic',
            fontSize: 12,
            color: tokens.text,
            lineHeight: 1.1,
          }}
        >
          Aa
        </span>
        <div
          style={{
            width: '82%',
            height: 11,
            borderRadius: 999,
            backgroundColor: tokens.card,
            border: `1px solid ${tokens.text}88`,
            marginTop: 2,
          }}
        />
        <div
          style={{
            width: '82%',
            height: 11,
            borderRadius: 999,
            backgroundColor: tokens.card,
            border: `1px solid ${tokens.text}88`,
          }}
        />
        <div
          style={{
            marginTop: 2,
            padding: '2px 7px',
            borderRadius: 999,
            backgroundColor: tokens.footerBg,
            border: `1px solid ${hairline}`,
            color: tokens.footerText,
            fontSize: 8.5,
            fontWeight: 600,
          }}
        >
          sprintdm.site
        </div>
      </div>
    );
  }

  if (layout === 'vinyl') {
    return (
      <div
        aria-hidden="true"
        style={{
          width: '100%',
          borderRadius: 10,
          overflow: 'hidden',
          backgroundColor: tokens.bg,
          border: `1px solid ${hairline}`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 5,
          paddingBottom: 8,
        }}
      >
        <div
          style={{
            width: '100%',
            height: 20,
            background: `linear-gradient(135deg, ${tokens.accent} 0%, #1F150E 100%)`,
          }}
        />
        <span
          style={{
            width: 22,
            height: 22,
            marginTop: -15,
            borderRadius: 999,
            border: `2.5px solid ${tokens.bg}`,
            backgroundColor: tokens.card,
          }}
        />
        <div
          style={{
            width: '88%',
            height: 13,
            borderRadius: 999,
            backgroundColor: tokens.card,
            color: tokens.buttonText,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 7px',
            fontSize: 7.5,
            fontWeight: 700,
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: 999,
              backgroundColor: tokens.accent,
            }}
          />
          <span>01</span>
        </div>
        <div
          style={{
            width: '88%',
            height: 13,
            borderRadius: 999,
            backgroundColor: tokens.card,
            color: tokens.buttonText,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 7px',
            fontSize: 7.5,
            fontWeight: 700,
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: 999,
              backgroundColor: tokens.accent,
            }}
          />
          <span>02</span>
        </div>
        <div
          style={{
            marginTop: 2,
            padding: '2px 7px',
            borderRadius: 999,
            backgroundColor: tokens.footerBg,
            border: `1px solid ${hairline}`,
            color: tokens.footerText,
            fontSize: 8.5,
            fontWeight: 600,
          }}
        >
          sprintdm.site
        </div>
      </div>
    );
  }

  if (layout === 'window') {
    return (
      <div
        aria-hidden="true"
        style={{
          width: '100%',
          borderRadius: 10,
          padding: 9,
          background:
            'linear-gradient(180deg, #91A8C3 0%, #C6D3E1 52%, #839AB4 100%)',
          border: `1px solid ${hairline}`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 5,
        }}
      >
        <div
          style={{
            width: '100%',
            backgroundColor: '#DEDAD4',
            border: '1.5px solid #14161A',
            boxShadow: '2px 2px 0 #14161A',
            borderRadius: 2,
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: 9,
              backgroundColor: tokens.accent,
              borderBottom: '1px solid #14161A',
            }}
          />
          <div
            style={{
              padding: '4px 6px',
              fontFamily: tokens.headingFont,
              fontSize: 9.5,
              fontWeight: 700,
              color: '#14161A',
              textAlign: 'center',
            }}
          >
            Aa
          </div>
        </div>
        <div
          style={{
            width: '100%',
            height: 11,
            borderRadius: 3,
            backgroundColor: 'rgba(255,255,255,0.82)',
            border: '1px solid #14161A',
          }}
        />
        <div
          style={{
            width: '100%',
            height: 11,
            borderRadius: 3,
            backgroundColor: 'rgba(255,255,255,0.82)',
            border: '1px solid #14161A',
          }}
        />
        <div
          style={{
            marginTop: 1,
            padding: '2px 7px',
            borderRadius: 3,
            backgroundColor: tokens.footerBg,
            border: '1px solid #14161A',
            color: tokens.footerText,
            fontSize: 8.5,
            fontWeight: 600,
          }}
        >
          sprintdm.site
        </div>
      </div>
    );
  }

  if (layout === 'lilac') {
    return (
      <div
        aria-hidden="true"
        style={{
          width: '100%',
          borderRadius: 10,
          padding: 9,
          backgroundColor: tokens.bg,
          border: `1px solid ${hairline}`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 5,
        }}
      >
        <div
          style={{
            width: '100%',
            borderRadius: 7,
            backgroundColor: tokens.card,
            padding: '5px 4px 10px',
            textAlign: 'center',
            fontFamily: tokens.headingFont,
            fontSize: 11,
            fontWeight: 600,
            color: tokens.text,
          }}
        >
          Aa
        </div>
        <span
          style={{
            width: 18,
            height: 18,
            marginTop: -12,
            borderRadius: 999,
            border: `2px solid ${tokens.bg}`,
            backgroundColor: tokens.accent,
          }}
        />
        <div
          style={{
            width: '100%',
            height: 11,
            borderRadius: 999,
            backgroundColor: tokens.accent,
          }}
        />
        <div
          style={{
            width: '100%',
            height: 11,
            borderRadius: 999,
            backgroundColor: tokens.card,
          }}
        />
        <div
          style={{
            marginTop: 2,
            padding: '2px 7px',
            borderRadius: 999,
            backgroundColor: tokens.footerBg,
            border: `1px solid ${hairline}`,
            color: tokens.footerText,
            fontSize: 8.5,
            fontWeight: 600,
          }}
        >
          sprintdm.site
        </div>
      </div>
    );
  }

  if (layout === 'zine') {
    return (
      <div
        aria-hidden="true"
        style={{
          width: '100%',
          borderRadius: 10,
          padding: 9,
          backgroundColor: tokens.bg,
          backgroundImage:
            'repeating-linear-gradient(0deg, rgba(20,20,20,0.03) 0px, rgba(20,20,20,0.03) 1px, transparent 1px, transparent 4px)',
          border: `1px solid ${hairline}`,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 5,
        }}
      >
        <span
          style={{
            fontFamily: tokens.headingFont,
            fontSize: 11,
            fontWeight: 800,
            color: tokens.card,
            lineHeight: 1.05,
          }}
        >
          Aa
        </span>
        <div
          style={{
            width: '100%',
            padding: 5,
            borderRadius: 3,
            backgroundColor: tokens.accent,
            border: '1.5px solid #141414',
            boxShadow: '2px 2px 0 #141414',
            display: 'flex',
            flexDirection: 'column',
            gap: 4,
          }}
        >
          <div
            style={{
              height: 10,
              borderRadius: 4,
              backgroundColor: tokens.card,
              border: '1px solid #141414',
            }}
          />
          <div
            style={{
              height: 10,
              borderRadius: 4,
              backgroundColor: tokens.card,
              border: '1px solid #141414',
            }}
          />
        </div>
        <div
          style={{
            marginTop: 2,
            padding: '2px 7px',
            borderRadius: 6,
            backgroundColor: tokens.footerBg,
            border: '1px solid #141414',
            color: tokens.footerText,
            fontSize: 8.5,
            fontWeight: 600,
          }}
        >
          sprintdm.site
        </div>
      </div>
    );
  }

  // Minimal solid themes (ink, paper, editorial, dusk, forest, mono)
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
