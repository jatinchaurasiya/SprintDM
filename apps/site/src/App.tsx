import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import { DOMAIN_CONFIG } from '@sprintdm/shared';
import { SiteThemeProvider } from './contexts/ThemeContext';
import { PublicLayout } from './components/PublicLayout';
import { findRouteMeta } from './seo/metadata';
import { HomePage } from './pages/HomePage';
import { PricingPage } from './pages/PricingPage';
import { FeaturesPage } from './pages/FeaturesPage';
import { FeatureDetailPage } from './pages/FeatureDetailPage';
import { DeletionStatusPage, PrivacyPage, TermsPage } from './pages/LegalPage';
import { NotFoundPage } from './pages/NotFoundPage';

export function App() {
  const location = useLocation();
  const meta = findRouteMeta(location.pathname);

  useEffect(() => {
    document.title = meta.title;
    const descEl = document.querySelector('meta[name="description"]');
    if (descEl) {
      descEl.setAttribute('content', meta.description);
    }
    const canonicalEl = document.querySelector('link[rel="canonical"]');
    if (canonicalEl && meta.path !== '/404') {
      canonicalEl.setAttribute(
        'href',
        `${DOMAIN_CONFIG.siteUrl}${meta.path === '/' ? '/' : meta.path}`,
      );
    }
  }, [meta.title, meta.description, meta.path]);

  return (
    <SiteThemeProvider>
      <PublicLayout breadcrumbs={meta.breadcrumbs}>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/pricing" element={<PricingPage />} />
          <Route path="/features" element={<FeaturesPage />} />
          <Route
            path="/features/comment-to-dm"
            element={<FeatureDetailPage feature="comment-to-dm" />}
          />
          <Route
            path="/features/story-replies"
            element={<FeatureDetailPage feature="story-replies" />}
          />
          <Route
            path="/features/follow-gate"
            element={<FeatureDetailPage feature="follow-gate" />}
          />
          <Route
            path="/features/scheduler"
            element={<FeatureDetailPage feature="scheduler" />}
          />
          <Route
            path="/features/link-in-bio"
            element={<FeatureDetailPage feature="link-in-bio" />}
          />
          <Route path="/privacy" element={<PrivacyPage />} />
          <Route path="/terms" element={<TermsPage />} />
          <Route path="/deletion-status" element={<DeletionStatusPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </PublicLayout>
    </SiteThemeProvider>
  );
}
