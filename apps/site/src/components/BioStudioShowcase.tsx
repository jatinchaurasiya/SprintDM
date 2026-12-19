import { useState, type CSSProperties } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Check } from 'lucide-react';
import {
  BIO_MINIMAL_PRESET_IDS,
  BIO_TEMPLATE_PRESET_IDS,
  BIO_THEME_PRESETS,
  resolveBioRenderTokens,
  type BioThemePresetId,
} from '@sprintdm/shared';

const SAMPLE_LINKS = [
  { title: 'Creator Reel Hook Guide', subtitle: 'Free Notion checklist' },
  { title: 'Lightroom Studio Presets', subtitle: '12 mobile DNG profiles' },
  { title: 'Book 1-on-1 Portfolio Review', subtitle: '30 min video call' },
  { title: 'Weekly Design Dispatch', subtitle: 'Sunday notes' },
] as const;

export function BioStudioShowcase() {
  const [presetId, setPresetId] = useState<BioThemePresetId>('vinyl');
  const tokens = resolveBioRenderTokens({ preset: presetId });
  const layout = tokens.layoutStyle;

  const hairline =
    tokens.colorScheme === 'dark'
      ? 'var(--color-bio-hairline-dark)'
      : 'var(--color-bio-hairline-light)';

  const surfacePatternClass =
    layout === 'signature'
      ? 'bio-pattern-signature'
      : layout === 'window'
        ? 'bio-pattern-window'
        : layout === 'zine'
          ? 'bio-pattern-zine'
          : '';

  const previewSurfaceStyle: CSSProperties = {
    backgroundColor: tokens.bg,
    color: tokens.text,
    fontFamily: tokens.bodyFont,
  };

  function getLinkCardStyle(idx: number): CSSProperties {
    const base: CSSProperties = {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '0.75rem',
      minHeight: '2.75rem',
      padding: '0.625rem 0.875rem',
      fontSize: '0.8125rem',
      fontWeight: 600,
    };

    if (layout === 'portrait' || layout === 'lilac') {
      const lead = idx === 0;
      return {
        ...base,
        borderRadius: 999,
        backgroundColor: lead ? tokens.accent : tokens.card,
        color: lead ? tokens.accentText : tokens.text,
        border: `1.5px solid ${layout === 'portrait' ? tokens.accent : hairline}`,
      };
    }
    if (layout === 'signature') {
      return {
        ...base,
        borderRadius: 999,
        backgroundColor: tokens.card,
        color: tokens.text,
        border: `1px solid ${hairline}`,
      };
    }
    if (layout === 'vinyl') {
      return {
        ...base,
        borderRadius: 999,
        padding: '0.45rem 0.875rem 0.45rem 0.45rem',
        backgroundColor: tokens.card,
        color: tokens.buttonText,
        border: '1px solid var(--color-bio-vinyl-border)',
      };
    }
    if (layout === 'window') {
      return {
        ...base,
        borderRadius: 4,
        backgroundColor: 'var(--color-bio-window-btn)',
        color: 'var(--color-bio-window-ink)',
        border: '1.5px solid var(--color-bio-window-ink)',
        boxShadow: '2px 2px 0 var(--color-bio-window-ink)',
      };
    }
    if (layout === 'zine') {
      return {
        ...base,
        borderRadius: 10,
        backgroundColor: tokens.card,
        color: tokens.buttonText,
        border: '1.5px solid var(--color-bio-zine-ink)',
        boxShadow: '3px 3px 0 var(--color-bio-zine-ink)',
      };
    }
    return {
      ...base,
      borderRadius: tokens.radius,
      backgroundColor: tokens.card,
      color: tokens.buttonText,
      border: `1px solid ${hairline}`,
    };
  }

  return (
    <section className="border-t border-border bg-surface py-16 md:py-24">
      <div className="site-container">
        <div className="site-studio-panel grid grid-cols-1 gap-8 p-6 md:p-10 lg:grid-cols-12 lg:items-center">
          <div className="flex flex-col gap-6 lg:col-span-7">
            <div className="max-w-xl">
              <h2 className="site-section-h2">
                Your Link-in-Bio at sprintdm.site/@username
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--color-studio-secondary)]">
                Skip separate link-in-bio subscriptions. Choose from twelve curated visual themes across editorial templates and minimal systems, served from the edge with real-time click analytics.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-xs font-medium text-[var(--color-studio-secondary)]">
                Creator templates (6 included free)
              </p>
              <div className="flex flex-wrap gap-2">
                {BIO_TEMPLATE_PRESET_IDS.map((id) => {
                  const preset = BIO_THEME_PRESETS[id];
                  const active = presetId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPresetId(id)}
                      className="site-studio-chip"
                    >
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 rounded-full border"
                        style={{
                          backgroundColor: preset.bgColor,
                          borderColor: preset.accentColor,
                        }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>

              <p className="mt-1 text-xs font-medium text-[var(--color-studio-secondary)]">
                Minimal systems (6 included free)
              </p>
              <div className="flex flex-wrap gap-2">
                {BIO_MINIMAL_PRESET_IDS.map((id) => {
                  const preset = BIO_THEME_PRESETS[id];
                  const active = presetId === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setPresetId(id)}
                      className="site-studio-chip"
                    >
                      <span
                        aria-hidden="true"
                        className="h-3 w-3 rounded-full border"
                        style={{
                          backgroundColor: preset.bgColor,
                          borderColor: preset.accentColor,
                        }}
                      />
                      <span>{preset.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 pt-2 sm:grid-cols-2 sm:items-center">
              <ul className="flex flex-col gap-2 text-sm text-[var(--color-studio-secondary)]">
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                  <span>Up to 20 action links and 13 social platforms</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                  <span>Custom accent color tuning on Creator Unlimited</span>
                </li>
              </ul>

              <div className="site-studio-photo aspect-[4/3]">
                <img
                  src="/images/bio-materials-still.webp"
                  alt="Tactile material swatches of matte vinyl, warm cotton paper, lavender linen, and smoked glass"
                  width={1152}
                  height={864}
                  loading="lazy"
                />
                <div className="site-studio-photo-mask" aria-hidden="true" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Link to="/features/link-in-bio" className="site-btn-primary">
                Explore Link-in-Bio Studio
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>

          <div className="lg:col-span-5">
            <div className="mx-auto max-w-[21rem]">
              <div
                className={`bio-frame-card overflow-hidden rounded-[2rem] border ${surfacePatternClass}`}
                style={{
                  borderColor: 'var(--color-studio-border)',
                  ...previewSurfaceStyle,
                }}
              >
                <div
                  className="flex items-center justify-between border-b px-4 py-2.5 text-xs"
                  style={{ borderColor: hairline }}
                >
                  <span className="font-mono-meta truncate">
                    sprintdm.site/@priya.creates
                  </span>
                  <span className="font-medium opacity-75">{tokens.presetLabel}</span>
                </div>

                <div className="flex flex-col items-center gap-2 px-5 pt-6 pb-4 text-center">
                  <span
                    aria-hidden="true"
                    className="flex h-14 w-14 items-center justify-center text-sm font-semibold"
                    style={{
                      borderRadius: tokens.avatarRadius,
                      backgroundColor: tokens.accent,
                      color: tokens.accentText,
                    }}
                  >
                    PC
                  </span>
                  <p
                    className="mt-1 text-lg font-semibold leading-tight"
                    style={{ fontFamily: tokens.headingFont }}
                  >
                    Priya Kapoor
                  </p>
                  <p className="max-w-xs text-xs opacity-80">
                    Short-form lighting notes, Lightroom packs, and creator systems
                  </p>
                </div>

                <div className="flex flex-col gap-2.5 px-5 pb-6">
                  {SAMPLE_LINKS.map((item, idx) => (
                    <div key={item.title} style={getLinkCardStyle(idx)}>
                      <span className="flex min-w-0 items-center gap-2.5">
                        {layout === 'vinyl' && (
                          <span
                            className="font-mono-meta inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px]"
                            style={{
                              backgroundColor: tokens.accent,
                              color: tokens.accentText,
                            }}
                          >
                            0{idx + 1}
                          </span>
                        )}
                        <span className="truncate">{item.title}</span>
                      </span>
                      <ArrowUpRight size={14} className="shrink-0 opacity-75" aria-hidden="true" />
                    </div>
                  ))}
                </div>

                <div
                  className="flex items-center justify-center px-4 py-2.5 text-[11px] font-medium"
                  style={{
                    backgroundColor: tokens.footerBg,
                    color: tokens.footerText,
                    borderTop: `1px solid ${hairline}`,
                  }}
                >
                  sprintdm.site/@priya.creates
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
