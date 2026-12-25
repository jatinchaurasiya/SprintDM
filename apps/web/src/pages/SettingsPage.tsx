import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQueryClient } from '@tanstack/react-query';
import {
  Download,
  Instagram,
  LogOut,
  RefreshCw,
  Shield,
  Trash2,
  User,
} from 'lucide-react';
import { Card } from '@astryxdesign/core/Card';
import { Heading } from '@astryxdesign/core/Heading';
import { Text } from '@astryxdesign/core/Text';
import { TextInput } from '@astryxdesign/core/TextInput';
import { Button } from '@astryxdesign/core/Button';
import { Badge } from '@astryxdesign/core/Badge';
import { Banner } from '@astryxdesign/core/Banner';
import { StatusDot } from '@astryxdesign/core/StatusDot';
import { Divider } from '@astryxdesign/core/Divider';
import { Dialog, DialogHeader } from '@astryxdesign/core/Dialog';
import { VStack } from '@astryxdesign/core/VStack';
import { HStack } from '@astryxdesign/core/HStack';
import { Grid } from '@astryxdesign/core/Grid';
import {
  SegmentedControl,
  SegmentedControlItem,
} from '@astryxdesign/core/SegmentedControl';
import { Link } from '@astryxdesign/core/Link';
import { Thumbnail } from '@astryxdesign/core/Thumbnail';
import { useToast } from '@astryxdesign/core/Toast';
import { API_BASE, SITE_BASE, apiFetch, type AuthMeResponse } from '../lib/api';
import { useThemeMode } from '../contexts/ThemeModeContext';

const PROVIDER_LABELS: Record<AuthMeResponse['user']['authProvider'], string> = {
  instagram: 'Instagram Login',
  email: 'Email & password',
  google: 'Google Sign-In',
};

function formatDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

function getDaysUntil(ts: number): number {
  return Math.max(0, Math.ceil((ts - Date.now()) / (1000 * 60 * 60 * 24)));
}

export function SettingsPage({
  me,
  onLogout,
}: {
  me: AuthMeResponse;
  onLogout: () => void;
}) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const showToast = useToast();
  const { mode, setMode } = useThemeMode();

  // Profile form state
  const [name, setName] = useState(me.user.name ?? '');
  const [email, setEmail] = useState(me.user.email ?? '');
  const [profileSaving, setProfileSaving] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  // Password form state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{
    kind: 'success' | 'error';
    text: string;
  } | null>(null);

  // Connected accounts disconnect state
  const [disconnectTarget, setDisconnectTarget] = useState<
    AuthMeResponse['igAccounts'][number] | null
  >(null);
  const [disconnecting, setDisconnecting] = useState(false);
  const [disconnectError, setDisconnectError] = useState<string | null>(null);

  // Sign out all sessions dialog
  const [logoutAllOpen, setLogoutAllOpen] = useState(false);
  const [loggingOutAll, setLoggingOutAll] = useState(false);

  // Export state
  const [exporting, setExporting] = useState(false);

  // Delete account dialog
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  useEffect(() => {
    setName(me.user.name ?? '');
    setEmail(me.user.email ?? '');
  }, [me.user.name, me.user.email]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const googleStatus = params.get('google');
    const errParam = params.get('error');
    if (googleStatus === 'linked') {
      setPasswordNotice({
        kind: 'success',
        text: 'Google Sign-In linked and email verified for this account.',
      });
      void qc.invalidateQueries({ queryKey: ['auth-me'] });
      window.history.replaceState({}, '', window.location.pathname);
    } else if (errParam) {
      const messages: Record<string, string> = {
        google_already_linked:
          'That Google account is already linked to a different SprintDM account.',
        google_email_mismatch:
          'Choose a Google account matching your SprintDM email address.',
        google_email_not_verified:
          'Your Google account email must be verified before linking.',
        google_login_failed:
          'Could not link Google right now. Please try again.',
      };
      setPasswordNotice({
        kind: 'error',
        text: messages[errParam] ?? errParam,
      });
      window.history.replaceState({}, '', window.location.pathname);
    }
  }, [qc]);

  const canLinkEmail = !me.user.email;
  const profileDirty =
    name.trim() !== (me.user.name ?? '').trim() ||
    (canLinkEmail && email.trim().length > 0);
  const canAddMoreAccounts = me.igAccounts.length < me.limits.maxIgAccounts;

  async function handleSaveProfile() {
    setProfileNotice(null);
    if (!name.trim()) {
      setProfileNotice({ kind: 'error', text: 'Display name is required.' });
      return;
    }
    setProfileSaving(true);
    try {
      await apiFetch('/api/auth/profile', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          ...(canLinkEmail && email.trim() ? { email: email.trim() } : {}),
        }),
      });
      await qc.invalidateQueries({ queryKey: ['auth-me'] });
      setProfileNotice({ kind: 'success', text: 'Profile updated.' });
      showToast({ type: 'info', body: 'Profile updated.' });
    } catch (err) {
      setProfileNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not update profile.',
      });
    } finally {
      setProfileSaving(false);
    }
  }

  async function handleSavePassword() {
    setPasswordNotice(null);
    if (!me.user.email) {
      setPasswordNotice({
        kind: 'error',
        text: 'Add an email address in Profile above before setting a password.',
      });
      return;
    }
    if (me.user.hasPassword && !currentPassword) {
      setPasswordNotice({
        kind: 'error',
        text: 'Enter your current password.',
      });
      return;
    }
    if (newPassword.length < 8) {
      setPasswordNotice({
        kind: 'error',
        text: 'New password must be at least 8 characters.',
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordNotice({
        kind: 'error',
        text: 'New passwords do not match.',
      });
      return;
    }

    setPasswordSaving(true);
    try {
      await apiFetch('/api/auth/password', {
        method: 'POST',
        body: JSON.stringify({
          ...(me.user.hasPassword ? { currentPassword } : {}),
          newPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      await qc.invalidateQueries({ queryKey: ['auth-me'] });
      setPasswordNotice({
        kind: 'success',
        text: me.user.hasPassword
          ? 'Password updated. Other signed-in devices have been signed out.'
          : 'Password added. You can now sign in with email and password.',
      });
      showToast({ type: 'info', body: 'Password saved.' });
    } catch (err) {
      setPasswordNotice({
        kind: 'error',
        text: err instanceof Error ? err.message : 'Could not update password.',
      });
    } finally {
      setPasswordSaving(false);
    }
  }

  async function handleDisconnectAccount() {
    if (!disconnectTarget) return;
    setDisconnecting(true);
    setDisconnectError(null);
    try {
      await apiFetch(`/api/ig/accounts/${disconnectTarget.id}`, {
        method: 'DELETE',
      });
      const removedName = disconnectTarget.username;
      setDisconnectTarget(null);
      await qc.invalidateQueries({ queryKey: ['auth-me'] });
      await qc.invalidateQueries({ queryKey: ['rules'] });
      await qc.invalidateQueries({ queryKey: ['scheduler'] });
      await qc.invalidateQueries({ queryKey: ['analytics'] });
      showToast({
        type: 'info',
        body: `Disconnected @${removedName} and cleared its data.`,
      });
    } catch (err) {
      setDisconnectError(
        err instanceof Error ? err.message : 'Could not disconnect account.',
      );
    } finally {
      setDisconnecting(false);
    }
  }

  async function handleLogoutAll() {
    setLoggingOutAll(true);
    try {
      await apiFetch('/api/auth/logout-all', { method: 'POST' });
    } catch {
      showToast({
        type: 'error',
        body: 'Could not revoke sessions on the server; signed out on this device.',
      });
    } finally {
      setLoggingOutAll(false);
      setLogoutAllOpen(false);
      onLogout();
      navigate('/login');
    }
  }

  async function handleExportData() {
    setExporting(true);
    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 30_000);
      let res: Response;
      try {
        res = await fetch(`${API_BASE}/api/auth/export`, {
          credentials: 'include',
          signal: controller.signal,
        });
      } finally {
        window.clearTimeout(timeoutId);
      }
      if (res.status === 401) {
        window.dispatchEvent(new Event('sprintdm:session-expired'));
        throw new Error('Session expired. Please sign in again.');
      }
      if (!res.ok) {
        throw new Error(`Export failed (${res.status})`);
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `sprintdm-data-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast({ type: 'info', body: 'Workspace data exported.' });
    } catch (err) {
      showToast({
        type: 'error',
        body: err instanceof Error ? err.message : 'Could not export data.',
      });
    } finally {
      setExporting(false);
    }
  }

  async function handleDeleteAccount() {
    if (deleteConfirmText !== 'DELETE') return;
    setDeletingAccount(true);
    setDeleteError(null);
    try {
      await apiFetch('/api/auth/account', {
        method: 'DELETE',
        body: JSON.stringify({ confirm: 'DELETE' }),
      });
      setDeleteOpen(false);
      onLogout();
      navigate('/login');
    } catch (err) {
      setDeleteError(
        err instanceof Error ? err.message : 'Could not delete account.',
      );
      setDeletingAccount(false);
    }
  }

  return (
    <VStack gap={6} maxWidth={880}>
      <VStack gap={1}>
        <Heading level={1}>Settings</Heading>
        <Text type="supporting" color="secondary">
          Manage your profile, connected Instagram accounts, security, and privacy controls.
        </Text>
      </VStack>

      {/* Profile */}
      <Card padding={6}>
        <VStack gap={4}>
          <HStack justify="between" align="center" wrap="wrap" gap={2}>
            <HStack gap={2} align="center">
              <User size={18} strokeWidth={1.5} />
              <Heading level={2}>Profile</Heading>
            </HStack>
            <Badge
              variant="neutral"
              label={PROVIDER_LABELS[me.user.authProvider]}
            />
          </HStack>

          {profileNotice && (
            <Banner
              status={profileNotice.kind}
              role={profileNotice.kind === 'error' ? 'alert' : undefined}
              title={profileNotice.kind === 'success' ? 'Saved' : 'Could not save'}
              description={profileNotice.text}
              isDismissable
              onDismiss={() => setProfileNotice(null)}
            />
          )}

          <Grid columns={{ minWidth: 240, max: 2 }} gap={4}>
            <TextInput
              label="Display name"
              value={name}
              onChange={(val) => setName(val.slice(0, 60))}
              placeholder="Your name"
              width="100%"
            />
            <TextInput
              label="Email address"
              type="email"
              value={email}
              isDisabled={!canLinkEmail}
              onChange={(val) => setEmail(val.slice(0, 160))}
              placeholder="you@example.com"
              description={
                canLinkEmail
                  ? 'Add an email so you can also sign in with email and password'
                  : 'Primary sign-in email for this workspace'
              }
              width="100%"
            />
          </Grid>

          <HStack justify="between" align="center" wrap="wrap" gap={3}>
            <Text type="supporting" color="secondary">
              Member since {formatDate(me.user.createdAt)} · Plan:{' '}
              {me.user.plan === 'lifetime' ? 'Creator Unlimited' : 'Free Starter'}
            </Text>
            <Button
              variant="primary"
              size="md"
              label="Save profile"
              isLoading={profileSaving}
              isDisabled={!profileDirty || !name.trim()}
              onClick={() => void handleSaveProfile()}
            />
          </HStack>
        </VStack>
      </Card>

      {/* Connected Instagram accounts */}
      <Card padding={6}>
        <VStack gap={4}>
          <HStack justify="between" align="center" wrap="wrap" gap={3}>
            <HStack gap={2} align="center">
              <Instagram size={18} strokeWidth={1.5} />
              <VStack gap={0.5}>
                <Heading level={2}>Connected Instagram accounts</Heading>
                <Text type="supporting" color="secondary">
                  {me.igAccounts.length} of {me.limits.maxIgAccounts} account
                  {me.limits.maxIgAccounts === 1 ? '' : 's'} used on your plan
                </Text>
              </VStack>
            </HStack>

            {canAddMoreAccounts ? (
              <Button
                variant="secondary"
                size="sm"
                icon={<Instagram size={15} strokeWidth={1.5} />}
                label={
                  me.igAccounts.length === 0 ? 'Connect Instagram' : 'Add account'
                }
                href={
                  me.igAccounts.length === 0
                    ? `${API_BASE}/api/ig/connect`
                    : `${API_BASE}/api/ig/connect?force=1`
                }
              />
            ) : (
              <Button
                variant="secondary"
                size="sm"
                label="Upgrade for 3 accounts"
                href="/billing"
              />
            )}
          </HStack>

          <Divider />

          {me.igAccounts.length === 0 ? (
            <Text type="supporting" color="secondary">
              No Instagram accounts connected yet. Connect a Creator or Business account to start automating DMs and scheduling posts.
            </Text>
          ) : (
            <VStack gap={3}>
              {me.igAccounts.map((acct, index) => {
                const daysLeft = getDaysUntil(acct.tokenExpiresAt);
                const needsReconnect = !acct.isActive || daysLeft <= 7;
                return (
                  <VStack key={acct.id} gap={3}>
                    {index > 0 && <Divider />}
                    <HStack
                      justify="between"
                      align="center"
                      wrap="wrap"
                      gap={3}
                    >
                      <HStack gap={3} align="center">
                        {acct.profilePicUrl ? (
                          <Thumbnail
                            src={acct.profilePicUrl}
                            alt={`@${acct.username}`}
                            label={`@${acct.username}`}
                          />
                        ) : (
                          <Instagram size={20} strokeWidth={1.5} />
                        )}
                        <VStack gap={0.5}>
                          <HStack gap={2} align="center" wrap="wrap">
                            <Text weight="medium">@{acct.username}</Text>
                            <Badge
                              variant="neutral"
                              label={
                                acct.accountType === 'CREATOR'
                                  ? 'Creator'
                                  : 'Business'
                              }
                            />
                            <HStack gap={1} align="center">
                              <StatusDot
                                variant={
                                  !acct.isActive
                                    ? 'error'
                                    : needsReconnect
                                      ? 'warning'
                                      : 'success'
                                }
                                label={
                                  !acct.isActive
                                    ? 'Reconnect needed'
                                    : needsReconnect
                                      ? `Token expires in ${daysLeft} days`
                                      : 'Active'
                                }
                              />
                              <Text type="supporting" color="secondary">
                                {!acct.isActive
                                  ? 'Reconnect needed'
                                  : needsReconnect
                                    ? `Token expires in ${daysLeft}d`
                                    : `Active · renews by ${formatDate(acct.tokenExpiresAt)}`}
                              </Text>
                            </HStack>
                          </HStack>
                          <Text type="supporting" color="secondary">
                            Instagram ID: {acct.igUserId}
                          </Text>
                        </VStack>
                      </HStack>

                      <HStack gap={2} align="center">
                        <Button
                          variant={needsReconnect ? 'primary' : 'secondary'}
                          size="sm"
                          icon={<RefreshCw size={14} strokeWidth={1.5} />}
                          label="Reconnect"
                          href={`${API_BASE}/api/ig/connect`}
                        />
                        <Button
                          variant="ghost"
                          size="sm"
                          icon={<Trash2 size={14} strokeWidth={1.5} />}
                          label="Disconnect"
                          onClick={() => {
                            setDisconnectError(null);
                            setDisconnectTarget(acct);
                          }}
                        />
                      </HStack>
                    </HStack>
                  </VStack>
                );
              })}
            </VStack>
          )}
        </VStack>
      </Card>

      {/* Appearance */}
      <Card padding={6}>
        <HStack justify="between" align="center" wrap="wrap" gap={4}>
          <VStack gap={0.5}>
            <Heading level={2}>Appearance</Heading>
            <Text type="supporting" color="secondary">
              Choose your preferred workspace color theme.
            </Text>
          </VStack>
          <SegmentedControl
            label="Theme mode"
            value={mode}
            onChange={(val) => {
              if (val === 'light' || val === 'dark') setMode(val);
            }}
          >
            <SegmentedControlItem value="dark" label="Dark" />
            <SegmentedControlItem value="light" label="Light" />
          </SegmentedControl>
        </HStack>
      </Card>

      {/* Security & Password */}
      <Card padding={6}>
        <VStack gap={4}>
          <HStack gap={2} align="center">
            <Shield size={18} strokeWidth={1.5} />
            <Heading level={2}>Security</Heading>
          </HStack>

          {passwordNotice && (
            <Banner
              status={passwordNotice.kind}
              role={passwordNotice.kind === 'error' ? 'alert' : undefined}
              title={
                passwordNotice.kind === 'success'
                  ? 'Security updated'
                  : 'Could not update password'
              }
              description={passwordNotice.text}
              isDismissable
              onDismiss={() => setPasswordNotice(null)}
            />
          )}

          {!me.user.email ? (
            <Text type="supporting" color="secondary">
              Add an email address in the Profile section above if you want to set a password for email sign-in.
            </Text>
          ) : (
            <VStack gap={3}>
              <Text type="supporting" color="secondary">
                {me.user.hasPassword
                  ? 'Change your sign-in password. Updating it signs out all other devices.'
                  : 'Add a password so you can sign in with email and password in addition to Instagram/Google.'}
              </Text>
              <Grid
                columns={{ minWidth: 200, max: me.user.hasPassword ? 3 : 2 }}
                gap={4}
              >
                {me.user.hasPassword && (
                  <TextInput
                    label="Current password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={setCurrentPassword}
                    placeholder="Current password"
                    width="100%"
                  />
                )}
                <TextInput
                  label="New password"
                  type="password"
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={setNewPassword}
                  placeholder="Minimum 8 characters"
                  width="100%"
                />
                <TextInput
                  label="Confirm new password"
                  type="password"
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  placeholder="Repeat new password"
                  width="100%"
                />
              </Grid>
              <HStack justify="end">
                <Button
                  variant="secondary"
                  size="md"
                  label={
                    me.user.hasPassword ? 'Update password' : 'Set password'
                  }
                  isLoading={passwordSaving}
                  isDisabled={!newPassword || !confirmPassword}
                  onClick={() => void handleSavePassword()}
                />
              </HStack>
            </VStack>
          )}

          <Divider />

          <HStack justify="between" align="center" wrap="wrap" gap={3}>
            <VStack gap={0.5}>
              <Text weight="medium">Google Sign-In</Text>
              <Text type="supporting" color="secondary">
                {me.user.hasGoogle
                  ? 'Linked to your Google account with verified email ownership.'
                  : 'Link Google to verify your email and enable one-click Google Sign-In.'}
              </Text>
            </VStack>
            {me.user.hasGoogle ? (
              <Badge variant="success" label="Linked" />
            ) : (
              <Button
                variant="secondary"
                size="sm"
                label="Link Google account"
                href={`${API_BASE}/api/auth/google?mode=link`}
              />
            )}
          </HStack>

          <Divider />

          <HStack justify="between" align="center" wrap="wrap" gap={3}>
            <VStack gap={0.5}>
              <Text weight="medium">Active sessions</Text>
              <Text type="supporting" color="secondary">
                Sign out from every browser and device immediately.
              </Text>
            </VStack>
            <Button
              variant="secondary"
              size="sm"
              icon={<LogOut size={14} strokeWidth={1.5} />}
              label="Sign out all devices"
              onClick={() => setLogoutAllOpen(true)}
            />
          </HStack>
        </VStack>
      </Card>

      {/* Privacy & Data */}
      <Card padding={6}>
        <VStack gap={4}>
          <HStack justify="between" align="center" wrap="wrap" gap={3}>
            <VStack gap={0.5}>
              <Heading level={2}>Privacy & data</Heading>
              <Text type="supporting" color="secondary">
                Download a JSON copy of your workspace data (never includes passwords or Instagram tokens).
              </Text>
            </VStack>
            <Button
              variant="secondary"
              size="sm"
              icon={<Download size={14} strokeWidth={1.5} />}
              label="Export my data"
              isLoading={exporting}
              onClick={() => void handleExportData()}
            />
          </HStack>

          <Divider />

          <HStack gap={5} wrap="wrap" align="center">
            <Link href={`${SITE_BASE}/privacy`} isExternalLink>
              Privacy Policy
            </Link>
            <Link href={`${SITE_BASE}/terms`} isExternalLink>
              Terms of Service
            </Link>
            <Link href={`${SITE_BASE}/deletion-status`} isExternalLink>
              Data Deletion Status
            </Link>
            <Link href="mailto:support@sprintdm.site">
              support@sprintdm.site
            </Link>
          </HStack>
        </VStack>
      </Card>

      {/* Danger Zone */}
      <Card padding={6}>
        <HStack justify="between" align="center" wrap="wrap" gap={4}>
          <VStack gap={0.5}>
            <Heading level={2}>Delete account</Heading>
            <Text type="supporting" color="secondary">
              Permanently delete your SprintDM account, connected Instagram tokens, automations, scheduled media, Link-in-Bio pages, and analytics.
            </Text>
          </VStack>
          <Button
            variant="destructive"
            size="sm"
            icon={<Trash2 size={14} strokeWidth={1.5} />}
            label="Delete account"
            onClick={() => {
              setDeleteConfirmText('');
              setDeleteError(null);
              setDeleteOpen(true);
            }}
          />
        </HStack>
      </Card>

      {/* Disconnect Instagram Confirmation Dialog */}
      <Dialog
        isOpen={Boolean(disconnectTarget)}
        onOpenChange={(open) => {
          if (!open && !disconnecting) {
            setDisconnectTarget(null);
            setDisconnectError(null);
          }
        }}
        purpose="info"
        padding={6}
      >
        <VStack gap={4}>
          <DialogHeader
            title={
              disconnectTarget
                ? `Disconnect @${disconnectTarget.username}?`
                : 'Disconnect Instagram account'
            }
            subtitle="This immediately deletes the encrypted token, automation rules, scheduled posts and media, Link-in-Bio page, leads, and analytics for this Instagram account."
          />
          {disconnectError && (
            <Banner
              status="error"
              role="alert"
              title="Could not disconnect"
              description={disconnectError}
            />
          )}
          <HStack justify="end" gap={2}>
            <Button
              variant="secondary"
              size="md"
              label="Cancel"
              isDisabled={disconnecting}
              onClick={() => setDisconnectTarget(null)}
            />
            <Button
              variant="destructive"
              size="md"
              label="Disconnect & remove data"
              isLoading={disconnecting}
              onClick={() => void handleDisconnectAccount()}
            />
          </HStack>
        </VStack>
      </Dialog>

      {/* Sign Out All Devices Dialog */}
      <Dialog
        isOpen={logoutAllOpen}
        onOpenChange={(open) => {
          if (!open && !loggingOutAll) setLogoutAllOpen(false);
        }}
        purpose="info"
        padding={6}
      >
        <VStack gap={4}>
          <DialogHeader
            title="Sign out of all devices?"
            subtitle="All active sessions — including this browser — will be revoked immediately. You will need to sign in again."
          />
          <HStack justify="end" gap={2}>
            <Button
              variant="secondary"
              size="md"
              label="Cancel"
              isDisabled={loggingOutAll}
              onClick={() => setLogoutAllOpen(false)}
            />
            <Button
              variant="primary"
              size="md"
              label="Sign out everywhere"
              isLoading={loggingOutAll}
              onClick={() => void handleLogoutAll()}
            />
          </HStack>
        </VStack>
      </Dialog>

      {/* Delete Account Dialog */}
      <Dialog
        isOpen={deleteOpen}
        onOpenChange={(open) => {
          if (!open && !deletingAccount) {
            setDeleteOpen(false);
            setDeleteError(null);
          }
        }}
        purpose="info"
        padding={6}
      >
        <VStack gap={4}>
          <DialogHeader
            title="Delete your SprintDM account?"
            subtitle="This action cannot be undone. All connected Instagram tokens, automation rules, scheduled posts and media, Link-in-Bio pages, leads, and analytics will be permanently deleted."
          />
          {deleteError && (
            <Banner
              status="error"
              role="alert"
              title="Deletion failed"
              description={deleteError}
            />
          )}
          <TextInput
            label="Type DELETE to confirm"
            value={deleteConfirmText}
            onChange={setDeleteConfirmText}
            placeholder="DELETE"
            width="100%"
          />
          <HStack justify="end" gap={2}>
            <Button
              variant="secondary"
              size="md"
              label="Cancel"
              isDisabled={deletingAccount}
              onClick={() => setDeleteOpen(false)}
            />
            <Button
              variant="destructive"
              size="md"
              label="Permanently delete account"
              isLoading={deletingAccount}
              isDisabled={deleteConfirmText !== 'DELETE'}
              onClick={() => void handleDeleteAccount()}
            />
          </HStack>
        </VStack>
      </Dialog>
    </VStack>
  );
}
