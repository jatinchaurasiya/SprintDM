import { useEffect, useState } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  MessageSquareMore,
  Calendar,
  CalendarDays,
  Link2,
  BarChart3,
  CreditCard,
  Settings,
  LogOut,
  Download,
  Instagram,
  Plus,
  Sun,
  Moon,
} from 'lucide-react';
import { AppShell } from '@astryxdesign/core/AppShell';
import {
  SideNav,
  SideNavItem,
  SideNavSection,
} from '@astryxdesign/core/SideNav';
import { TopNav, TopNavHeading } from '@astryxdesign/core/TopNav';
import { Button } from '@astryxdesign/core/Button';
import { IconButton } from '@astryxdesign/core/IconButton';
import { Selector } from '@astryxdesign/core/Selector';
import { Banner } from '@astryxdesign/core/Banner';
import { Badge } from '@astryxdesign/core/Badge';
import { HStack } from '@astryxdesign/core/HStack';
import { VStack } from '@astryxdesign/core/VStack';
import { Section } from '@astryxdesign/core/Section';
import { Divider } from '@astryxdesign/core/Divider';
import { useToast } from '@astryxdesign/core/Toast';
import { API_BASE, apiFetch, type AuthMeResponse } from '../lib/api';
import { useThemeMode } from '../contexts/ThemeModeContext';
import { BrandLogo } from './BrandLogo';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const IOS_TIP_DISMISSED_KEY = 'sprintdm_ios_tip_dismissed';
const SIDENAV_COLLAPSED_KEY = 'sprintdm_sidenav_collapsed';

const workspaceNavItems = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/automations', label: 'Automations', icon: MessageSquareMore },
  { to: '/scheduler', label: 'Scheduler', icon: Calendar },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays },
  { to: '/bio', label: 'Link-in-Bio', icon: Link2 },
  { to: '/analytics', label: 'Analytics', icon: BarChart3 },
];

export function Layout({
  me,
  selectedAccountId,
  onSelectAccount,
  onLogout,
}: {
  me: AuthMeResponse;
  selectedAccountId: string;
  onSelectAccount: (id: string) => void;
  onLogout: () => void;
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const showToast = useToast();
  const { mode, toggleMode } = useThemeMode();
  const [installPrompt, setInstallPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [showIosTip, setShowIosTip] = useState(false);
  const [isSideNavCollapsed, setIsSideNavCollapsed] = useState(() => {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(SIDENAV_COLLAPSED_KEY) === '1';
  });

  function handleSideNavCollapsedChange(collapsed: boolean) {
    setIsSideNavCollapsed(collapsed);
    try {
      window.localStorage.setItem(SIDENAV_COLLAPSED_KEY, collapsed ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  }

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setInstallPrompt(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);

    const isIos = /iPad|iPhone|iPod/.test(navigator.userAgent);
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    const dismissed = window.localStorage.getItem(IOS_TIP_DISMISSED_KEY) === '1';
    if (isIos && !isStandalone && !dismissed) setShowIosTip(true);

    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      showToast({
        type: 'error',
        body: 'Could not reach the server to revoke your session; signed out on this device.',
      });
    } finally {
      onLogout();
      navigate('/login');
    }
  }

  function dismissIosTip() {
    setShowIosTip(false);
    window.localStorage.setItem(IOS_TIP_DISMISSED_KEY, '1');
  }

  const planLabel =
    me.user.plan === 'lifetime' ? 'Creator Unlimited' : 'Free Starter';

  const sideNav = (
    <SideNav
      collapsible={{
        isCollapsed: isSideNavCollapsed,
        onCollapsedChange: handleSideNavCollapsedChange,
      }}
      topContent={
        isSideNavCollapsed ? (
          <Button
            variant="secondary"
            size="md"
            isIconOnly
            icon={<Plus size={16} strokeWidth={1.5} />}
            label="New rule"
            href="/automations?new=1"
          />
        ) : (
          <Button
            variant="secondary"
            size="md"
            width="100%"
            icon={<Plus size={16} strokeWidth={1.5} />}
            label="New rule"
            href="/automations?new=1"
          />
        )
      }
      footer={
        <VStack gap={2}>
          {installPrompt &&
            (isSideNavCollapsed ? (
              <Button
                variant="secondary"
                size="md"
                isIconOnly
                icon={<Download size={16} strokeWidth={1.5} />}
                label="Install app"
                onClick={() => void installPrompt.prompt()}
              />
            ) : (
              <Button
                variant="secondary"
                size="md"
                width="100%"
                icon={<Download size={16} strokeWidth={1.5} />}
                label="Install app"
                onClick={() => void installPrompt.prompt()}
              />
            ))}
          <Divider />
          <SideNavItem
            label="Sign out"
            icon={<LogOut size={16} strokeWidth={1.5} />}
            onClick={() => void handleLogout()}
          />
        </VStack>
      }
    >
      <SideNavSection title="Workspace">
        {workspaceNavItems.map((item) => {
          const Icon = item.icon;
          const active = location.pathname === item.to;
          return (
            <SideNavItem
              key={item.to}
              label={item.label}
              href={item.to}
              isSelected={active}
              icon={<Icon size={16} strokeWidth={1.5} />}
            />
          );
        })}
      </SideNavSection>

      <SideNavSection title="Account">
        <SideNavItem
          label="Plans & Billing"
          href="/billing"
          isSelected={location.pathname === '/billing'}
          icon={<CreditCard size={16} strokeWidth={1.5} />}
          endContent={
            me.user.plan === 'lifetime' ? (
              <Badge variant="purple" label="Unlimited" />
            ) : undefined
          }
        />
        <SideNavItem
          label="Settings"
          href="/settings"
          isSelected={location.pathname === '/settings'}
          icon={<Settings size={16} strokeWidth={1.5} />}
        />
      </SideNavSection>
    </SideNav>
  );

  const topNav = (
    <TopNav
      label="Workspace controls"
      heading={
        <TopNavHeading
          logo={<BrandLogo variant="mark" size={24} />}
          heading="SprintDm"
          subheading={planLabel}
          headingHref="/dashboard"
        />
      }
      endContent={
        <HStack gap={2} align="center" wrap="nowrap" className="shrink-0">
          {me.igAccounts.length > 0 && (
            <Selector
              label="Instagram account"
              isLabelHidden
              variant="secondary"
              size="md"
              value={selectedAccountId}
              onChange={(val) => {
                if (val) onSelectAccount(val);
              }}
              options={me.igAccounts.map((a) => ({
                value: a.id,
                label: `@${a.username}`,
                description:
                  a.accountType === 'CREATOR' ? 'Creator' : 'Business',
              }))}
            />
          )}

          <span className="hidden md:inline-flex">
            <Button
              variant="secondary"
              size="md"
              icon={<Instagram size={16} strokeWidth={1.5} />}
              label={
                me.igAccounts.length === 0 ? 'Connect Instagram' : 'Add account'
              }
              href={
                me.igAccounts.length === 0
                  ? `${API_BASE}/api/ig/connect`
                  : `${API_BASE}/api/ig/connect?force=1`
              }
            />
          </span>
          <span className="md:hidden">
            <Button
              variant="secondary"
              size="md"
              isIconOnly
              icon={<Instagram size={16} strokeWidth={1.5} />}
              label={
                me.igAccounts.length === 0
                  ? 'Connect Instagram'
                  : 'Add Instagram account'
              }
              href={
                me.igAccounts.length === 0
                  ? `${API_BASE}/api/ig/connect`
                  : `${API_BASE}/api/ig/connect?force=1`
              }
            />
          </span>

          <IconButton
            variant="ghost"
            size="md"
            label={
              mode === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
            }
            icon={
              mode === 'dark' ? (
                <Sun size={16} strokeWidth={1.5} />
              ) : (
                <Moon size={16} strokeWidth={1.5} />
              )
            }
            onClick={toggleMode}
          />
        </HStack>
      }
    />
  );

  const banner = showIosTip ? (
    <Banner
      status="info"
      container="section"
      title="Install SprintDm on iPhone"
      description="Open the browser Share menu and tap Add to Home Screen."
      isDismissable
      onDismiss={dismissIosTip}
    />
  ) : undefined;

  return (
    <AppShell
      variant="surface"
      height="fill"
      contentPadding={0}
      sideNav={sideNav}
      topNav={topNav}
      banner={banner}
    >
      <Section
        variant="transparent"
        maxWidth={1360}
        padding={6}
        className="mx-auto w-full"
      >
        <Outlet />
      </Section>
    </AppShell>
  );
}
