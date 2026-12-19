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
import { IphoneMockup } from './IphoneMockup';
import { useScrollReveal } from '../lib/useScrollReveal';

const SAMPLE_LINKS = [
  { title: 'Creator Reel Hook Guide' },
  { title: 'Lightroom Studio Presets' },
  { title: 'Book Portfolio Review' },
  { title: 'Weekly Design Dispatch' },
] as const;

export function BioStudioShowcase() {
  const [presetId, setPresetId] = useState<BioThemePresetId>('editorial');
  const [avatarFailed, setAvatarFailed] = useState(false);
  const { ref, revealed } = useScrollReveal<HTMLElement>();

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

  function getLinkCardStyle(idx: number): CSSProperties {
    const base: CSSProperties = {
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: '0.625rem',
      minHeight: '2.6rem',
      padding: '0.55rem 0.85rem',
      fontSize: '0.78rem',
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
        padding: '0.4rem 0.8rem 0.4rem 0.4rem',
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
    <section
      ref={ref}
      className={`reveal-block border-t border-border bg-surface py-20 md:py-28 ${
        revealed ? 'is-revealed' : ''
      }`}
    >
      <div className="site-container">
        <div className="site-studio-panel grid grid-cols-1 gap-10 p-7 md:p-12 lg:grid-cols-12 lg:items-center">
          <div className="flex flex-col gap-7 lg:col-span-7">
            <div className="max-w-xl">
              <h2 className="site-section-h2">
                Your Link-in-Bio at sprintdm.site/@username
              </h2>
              <p className="mt-3 text-base leading-relaxed text-[var(--color-studio-secondary)]">
                Skip paying separately for a bio link tool. Switch between twelve distinct themes—editorial templates and minimal systems—served from the edge with click analytics built in.
              </p>
            </div>

            <div className="flex flex-col gap-3">
              <p className="text-xs font-medium text-[var(--color-studio-secondary)]">
                Creator templates (6 included free)
              </p>
              <div className="flex flex-wrap gap-2">
                {BIO_TEMPLATE_PRESET_IDS.map((id) => {
                  const preset = BIO_THEME_PRESETS[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={presetId === id}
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
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={presetId === id}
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

            <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-[var(--color-studio-secondary)]">
              <li className="inline-flex items-center gap-2">
                <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                <span>20 action links &amp; 13 social platforms</span>
              </li>
              <li className="inline-flex items-center gap-2">
                <Check size={15} className="shrink-0 text-[var(--color-text-accent)]" aria-hidden="true" />
                <span>Custom accent color tuning on Unlimited</span>
              </li>
            </ul>

            <div>
              <Link to="/features/link-in-bio" className="site-btn-accent">
                Explore Link-in-Bio Studio
                <ArrowRight size={15} aria-hidden="true" />
              </Link>
            </div>
          </div>

          {/* Real Machined Titanium iPhone 16 Pro showcasing live Link-in-Bio theme */}
          <div className="lg:col-span-5">
            <IphoneMockup
              ariaLabel="Live Link-in-Bio preview inside titanium iPhone 16 Pro"
              maxWidth={292}
              height={512}
              screenBg={tokens.bg}
              screenText={tokens.text}
            >
              <div
                className={`flex flex-1 flex-col overflow-hidden ${surfacePatternClass}`}
                style={{ fontFamily: tokens.bodyFont, color: tokens.text }}
              >
                <div
                  className="mx-3.5 mt-1 mb-2 rounded-full px-3 py-1 text-center font-mono-meta text-[10px]"
                  style={{
                    backgroundColor:
                      tokens.colorScheme === 'dark'
                        ? 'var(--color-bio-vinyl-border)'
                        : 'var(--color-bio-zine-line)',
                  }}
                >
                  sprintdm.site/@priya.creates
                </div>

                <div className="flex flex-col items-center gap-1.5 px-5 pt-3 pb-3 text-center">
                  {!avatarFailed ? (
                    <img
                      src="/images/creator-avatar.webp"
                      alt="Priya Kapoor profile"
                      width={56}
                      height={56}
                      onError={() => setAvatarFailed(true)}
                      className="h-14 w-14 object-cover"
                      style={{ borderRadius: tokens.avatarRadius }}
                    />
                  ) : (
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
                  )}
                  <p
                    className="mt-1 text-base font-semibold leading-tight"
                    style={{ fontFamily: tokens.headingFont }}
                  >
                    Priya Kapoor
                  </p>
                  <p className="max-w-[14rem] text-[11px] opacity-80">
                    Lighting notes, presets, and creator systems
                  </p>
                </div>

                <div className="flex flex-1 flex-col gap-2 px-4 pb-4">
                  {SAMPLE_LINKS.map((item, idx) => (
                    <div key={item.title} style={getLinkCardStyle(idx)}>
                      <span className="flex min-w-0 items-center gap-2">
                        {layout === 'vinyl' && (
                          <span
                            className="font-mono-meta inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px]"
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
                      <ArrowUpRight size={13} className="shrink-0 opacity-75" aria-hidden="true" />
                    </div>
                  ))}
                </div>

                <div
                  className="mt-auto px-4 py-2 text-center text-[10px] font-medium"
                  style={{
                    backgroundColor: tokens.footerBg,
                    color: tokens.footerText,
                    borderTop: `1px solid ${hairline}`,
                  }}
                >
                  {tokens.presetLabel} theme
                </div>
              </div>
            </IphoneMockup>
          </div>
        </div>
      </div>
    </section>
  );
}
