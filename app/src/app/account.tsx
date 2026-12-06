import { Stack, router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';

import { SymbolView } from '@/components/icon';
import { ThemedText } from '@/components/themed-text';
import { Button, SectionHeader } from '@/components/ui';
import { Fold } from '@/components/fold';
import { Radius } from '@/constants/theme';
import { countNodes } from '@/db/nodes';
import { useTheme } from '@/hooks/use-theme';
import { DEMO_CODE, DEMO_EMAIL, type Member } from '@/lib/account-types';
import { accountSupported, deleteAccount, finishSignIn, joinLibrary, leaveLibrary, listMembers, rotateInvite, signInDemo, signOut, startSignIn, syncNow } from '@/lib/account';
import { useAccount } from '@/lib/account-hook';
import { dialog } from '@/lib/dialog';
import { timeAgo } from '@/lib/time';

function Field(props: React.ComponentProps<typeof TextInput> & { label: string }) {
  const theme = useTheme();
  const { label, ...rest } = props;
  return (
    <View style={{ gap: 6 }}>
      <ThemedText type="small" themeColor="textSecondary">{label}</ThemedText>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={theme.textSecondary}
        autoCapitalize="none"
        autoCorrect={false}
        {...rest}
        style={[{ height: 48, borderRadius: 12, paddingHorizontal: 14, fontSize: 17, color: theme.text, backgroundColor: theme.background, borderWidth: 1, borderColor: theme.border, outlineStyle: 'none' } as any, rest.style]}
      />
    </View>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return <View style={{ marginHorizontal: 16, borderRadius: Radius.md, backgroundColor: theme.backgroundElement, padding: 16, gap: 14 }}>{children}</View>;
}

export default function AccountScreen() {
  const acct = useAccount();
  const theme = useTheme();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.background }} contentContainerStyle={{ paddingTop: 8, paddingBottom: 60, gap: 8 }} keyboardShouldPersistTaps="handled">
      <Stack.Screen options={{ title: 'Account' }} />
      {!accountSupported ? (
        <Card>
          <ThemedText type="subtitle">Accounts are on the web app</ThemedText>
          <ThemedText themeColor="textSecondary">Open Boxy in your browser to sign in and sync. The app on this device keeps working on its own.</ThemedText>
        </Card>
      ) : acct.user ? <SignedIn /> : <SignedOut />}
    </ScrollView>
  );
}

function SignedOut() {
  const theme = useTheme();
  const acct = useAccount();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [nonce, setNonce] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!nonce) return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [nonce]);

  const sendCode = async () => {
    if (busy) return;
    setError(null);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) return setError('Enter a valid email address.');
    setBusy(true);
    try {
      const r = await startSignIn(email.trim(), name.trim());
      setNonce(r.nonce);
      setCode('');
      setResendAt(Date.now() + 30000);
      setNow(Date.now());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const verify = async (value = code) => {
    if (busy || !nonce) return;
    setError(null);
    if (!/^[0-9]{6}$/.test(value.replace(/\s/g, ''))) return setError('Enter the six-digit code from the email.');
    setBusy(true);
    try {
      await finishSignIn(nonce, value.replace(/\s/g, ''));
      router.dismissAll?.();
      router.navigate('/');
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const demo = async () => {
    const n = await countNodes();
    const go = async () => {
      setBusy(true);
      setError(null);
      try {
        await signInDemo();
        router.dismissAll?.();
        router.navigate('/');
      } catch (e) {
        setError(e instanceof Error ? e.message : String(e));
      } finally {
        setBusy(false);
      }
    };
    if (n > 0) dialog('Open the demo library?', 'It replaces what is on this device until you leave the demo. Back up first if you want to keep it.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Open demo', style: 'destructive', onPress: go }]);
    else go();
  };

  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));

  return (
    <>
      <View style={{ paddingHorizontal: 16, gap: 8 }}>
        <ThemedText style={{ fontFamily: 'var(--font-serif)' as any, fontSize: 34, lineHeight: 40 }} accessibilityRole="header">
          {nonce ? 'Check your email' : 'Keep it safe and share it'}
        </ThemedText>
        <ThemedText themeColor="textSecondary">
          {nonce
            ? `We sent a six-digit code to ${email.trim()}. It works for ten minutes.`
            : 'Optional. An account backs your library up online, keeps your phones and computers in step, and lets you share a library with family. Everything also works without one.'}
        </ThemedText>
      </View>
      <Card>
        {!nonce ? (
          <>
            <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoComplete="email" placeholder="you@example.com" onSubmitEditing={sendCode} />
            <Field label="Your name (for a new account)" value={name} onChangeText={setName} placeholder="Shown next to what you check" autoCapitalize="words" autoComplete="name" onSubmitEditing={sendCode} />
          </>
        ) : (
          <Field label="Six-digit code" value={code} onChangeText={(t) => { const v = t.replace(/[^0-9]/g, '').slice(0, 6); setCode(v); if (v.length === 6) verify(v); }} keyboardType="number-pad" autoComplete="one-time-code" placeholder="123456" maxLength={6} autoFocus onSubmitEditing={() => verify()} style={{ letterSpacing: 8, fontSize: 24, textAlign: 'center' }} />
        )}
        {error ? <ThemedText style={{ color: theme.danger }} accessibilityRole="alert">{error}</ThemedText> : null}
        {acct.error && !error ? <ThemedText style={{ color: theme.danger }}>{acct.error}</ThemedText> : null}
        <Button title={busy ? 'One moment…' : nonce ? 'Continue' : 'Email me a code'} onPress={() => (nonce ? verify() : sendCode())} disabled={busy} />
        {nonce ? (
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <Button title={wait > 0 ? `Send again in ${wait}s` : 'Send a new code'} kind="secondary" disabled={busy || wait > 0} onPress={sendCode} style={{ flex: 1 }} />
            <Button title="Different email" kind="secondary" onPress={() => { setNonce(null); setError(null); }} style={{ flex: 1 }} />
          </View>
        ) : (
          <ThemedText type="small" themeColor="textSecondary">
            No password to remember. If you already use Expert AI, use the same email and you are in. New here? The same step creates your account (and Expert AI membership). What is on this device is uploaded to the account.
          </ThemedText>
        )}
      </Card>

      <SectionHeader title="Just looking?" />
      <Card>
        <ThemedText themeColor="textSecondary">
          Open a read-only demo account, {DEMO_EMAIL}, to see Boxy the way a long-time user does: four areas, boxes, items, history and people.
        </ThemedText>
        <Button title="Open the demo library" kind="secondary" icon="sparkles" onPress={demo} disabled={busy} />
        <ThemedText type="small" themeColor="textSecondary">
          Or enter {DEMO_EMAIL} above and the code {DEMO_CODE}.
        </ThemedText>
      </Card>
    </>
  );
}

function SignedIn() {
  const theme = useTheme();
  const acct = useAccount();
  const user = acct.user!;
  const lib = acct.libraries.find((l) => l.id === acct.libraryId) ?? acct.libraries[0];
  const [members, setMembers] = useState<Member[]>([]);
  const [code, setCode] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (user.demo) return;
    listMembers().then(setMembers).catch(() => {});
  }, [user.demo, acct.libraryId, acct.libraries]);

  const run = async (fn: () => Promise<unknown>, ok?: string) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      if (ok) setMsg(ok);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const status = acct.syncing ? `Syncing… ${acct.note ?? ''}`.trim() : acct.error ? acct.error : acct.lastSyncAt ? `Synced ${timeAgo(acct.lastSyncAt)}` : 'Not synced yet';
  const copy = async (text: string) => {
    try { await navigator.clipboard.writeText(text); setMsg('Copied.'); } catch { setMsg(`Your code: ${text}`); }
  };

  return (
    <>
      <Card>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: theme.accent, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ color: theme.onAccent, fontSize: 20, fontWeight: '700' }}>{(user.name || user.email).charAt(0).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <ThemedText type="subtitle" style={{ fontSize: 20, lineHeight: 26 }}>{user.name}</ThemedText>
            <ThemedText themeColor="textSecondary" type="small">{user.email}</ThemedText>
          </View>
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <SymbolView name={acct.error ? 'clock' : 'checkmark.circle'} size={18} tintColor={acct.error ? theme.danger : theme.textSecondary} />
          <ThemedText type="small" themeColor={acct.error ? undefined : 'textSecondary'} style={{ flex: 1, color: acct.error ? theme.danger : undefined }} accessibilityLiveRegion="polite">{status}</ThemedText>
        </View>
        <Button title="Sync now" kind="secondary" onPress={() => { syncNow(); }} disabled={acct.syncing} />
      </Card>

      {user.demo ? (
        <>
          <SectionHeader title="Demo" />
          <Card>
            <ThemedText themeColor="textSecondary">You are looking at the read-only demo library. You can open, search and edit anything, but changes stay on this device and are not saved to the demo.</ThemedText>
            <Button title="Leave the demo" onPress={() => dialog('Leave the demo?', 'The demo items are removed from this device.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => run(async () => { await signOut({ wipe: true }); router.back(); }) }])} />
          </Card>
        </>
      ) : (
        <>
          <Fold id="acct-share" title="Share this library">
          <Card>
            <ThemedText themeColor="textSecondary">Anyone with this code can join your library after creating their own account. They see everything in it and can change it.</ThemedText>
            {lib?.role === 'owner' && lib.invite ? (
              <View style={{ gap: 10 }}>
                <Text selectable accessibilityLabel={`Invite code ${lib.invite}`} style={{ color: theme.text, fontSize: 32, letterSpacing: 6, fontWeight: '600', fontVariant: ['tabular-nums'] }}>{lib.invite}</Text>
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button title="Copy code" kind="secondary" onPress={() => copy(lib.invite!)} style={{ flex: 1 }} />
                  <Button title="New code" kind="secondary" onPress={() => run(rotateInvite, 'The old code no longer works.')} style={{ flex: 1 }} />
                </View>
              </View>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">Only the owner of this library can invite people.</ThemedText>
            )}
            {members.length ? (
              <View style={{ gap: 4 }}>
                <ThemedText type="small" themeColor="textSecondary">{members.length === 1 ? 'Just you so far' : `${members.length} people`}</ThemedText>
                {members.map((m, i) => <ThemedText key={i}>{m.name}{m.role === 'owner' ? ' · owner' : ''}</ThemedText>)}
              </View>
            ) : null}
          </Card></Fold>

          <Fold id="acct-join" title="Join someone else's library">
          <Card>
            <Field label="Code from the owner" value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="8 letters and numbers" autoCapitalize="characters" maxLength={8} />
            <Button title="Join library" kind="secondary" disabled={code.trim().length < 6 || busy} onPress={() => dialog('Join this library?', 'Its items are added to this device and yours are shared with it.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Join', onPress: () => run(async () => { await joinLibrary(code.trim()); setCode(''); }, 'Joined.') }])} />
            {lib?.role === 'member' ? <Button title="Leave this library" kind="danger" onPress={() => dialog('Leave this library?', 'Its items are removed from this device.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Leave', style: 'destructive', onPress: () => run(leaveLibrary) }])} /> : null}
          </Card></Fold>

        </>
      )}

      {msg ? <ThemedText style={{ marginHorizontal: 16, color: theme.textSecondary }} accessibilityLiveRegion="polite">{msg}</ThemedText> : null}

      {!user.demo ? <Fold id="acct-session" title="Session"><Card>
        {!user.demo ? (
          <Button title="Sign out" kind="secondary" onPress={() => dialog('Sign out?', 'Your library stays on this device. It just stops syncing.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', onPress: () => run(async () => { await signOut(); router.back(); }) }])} />
        ) : null}
        {!user.demo ? (
          <Button title="Delete account and online data" kind="danger" onPress={() => dialog('Delete your account?', 'Your account, the library you own and its photos are permanently removed from our servers. Your data on this device stays.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: () => run(async () => { await deleteAccount(); router.back(); }) }])} />
        ) : null}
      </Card></Fold> : null}
    </>
  );
}
