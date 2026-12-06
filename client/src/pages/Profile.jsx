import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Download, FileSpreadsheet, KeyRound, Languages, LogOut, Mail, Monitor, Moon, Phone, Sun, User } from 'lucide-react';
import { api, downloadFile } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useToast } from '../context/ToastContext.jsx';
import { Card, CardHead, Rise, Stagger } from '../components/ui/Card.jsx';
import Avatar from '../components/ui/Avatar.jsx';
import Button from '../components/ui/Button.jsx';
import Segmented from '../components/ui/Segmented.jsx';
import ConfirmDialog from '../components/ui/ConfirmDialog.jsx';
import { Field, Input } from '../components/ui/Field.jsx';
import { LANGS } from '../i18n/strings.js';
import { useT } from '../i18n/LangContext.jsx';

function ProfileForm() {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const { t } = useT();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (user) { setName(user.name || ''); setPhone(user.phone || ''); } }, [user]);
  const dirty = user && (name !== (user.name || '') || phone !== (user.phone || ''));

  async function save(e) {
    e.preventDefault();
    if (!name.trim()) { setErr(t('pf.errName')); return; }
    setBusy(true); setErr('');
    try { const u = await api('/auth/me', { method: 'PATCH', body: { name: name.trim(), phone: phone.trim() } }); setUser((s) => ({ ...s, ...u })); toast.success(t('pf.saved')); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  return (
    <Card>
      <CardHead title={t('pf.details')} />
      <form className="form" onSubmit={save}>
        <Field label={t('pf.name')}>{(id) => <Input id={id} icon={User} value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />}</Field>
        <Field label={t('pf.phone')}>{(id) => <Input id={id} icon={Phone} type="tel" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />}</Field>
        <Field label={t('pf.email')} hint={t('pf.emailHint')}><Input icon={Mail} value={user?.email || ''} readOnly disabled aria-label={t('pf.email')} /></Field>
        {err && <p className="form-err" role="alert">{err}</p>}
        <Button type="submit" loading={busy} disabled={!dirty} block>{t('pf.save')}</Button>
      </form>
    </Card>
  );
}

function PasswordForm() {
  const toast = useToast();
  const { t } = useT();
  const [cur, setCur] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  async function save(e) {
    e.preventDefault();
    if (next.length < 6) { setErr(t('pf.errPw')); return; }
    setBusy(true); setErr('');
    try { await api('/auth/password', { method: 'POST', body: { current_password: cur, new_password: next } }); toast.success(t('pf.pwChanged')); setCur(''); setNext(''); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  return (
    <Card>
      <CardHead title={t('pf.changePw')} />
      <form className="form" onSubmit={save}>
        <Field label={t('pf.curPw')}>{(id) => <Input id={id} icon={KeyRound} type="password" value={cur} onChange={(e) => setCur(e.target.value)} autoComplete="current-password" required />}</Field>
        <Field label={t('pf.newPw')} hint={t('login.pwHint')}>{(id) => <Input id={id} icon={KeyRound} type="password" value={next} onChange={(e) => setNext(e.target.value)} autoComplete="new-password" required minLength={6} />}</Field>
        {err && <p className="form-err" role="alert">{err}</p>}
        <Button type="submit" variant="soft" loading={busy} disabled={!cur || !next} block>{t('pf.updatePw')}</Button>
      </form>
    </Card>
  );
}

function Exports() {
  const toast = useToast();
  const { t } = useT();
  const [busy, setBusy] = useState('');
  const go = async (kind) => {
    setBusy(kind);
    try { await downloadFile(`/export/${kind}.csv`, `${kind}.csv`); toast.success(t('pf.dlStarted')); }
    catch (x) { toast.error(x.message); } finally { setBusy(''); }
  };
  return (
    <Card>
      <CardHead title={t('pf.data')} sub={t('pf.dataSub')} />
      <div className="export-row">
        <Button variant="soft" icon={FileSpreadsheet} loading={busy === 'cash'} onClick={() => go('cash')}>{t('pf.cashEntries')}</Button>
        <Button variant="soft" icon={Download} loading={busy === 'loans'} onClick={() => go('loans')}>{t('pf.loansCsv')}</Button>
      </div>
    </Card>
  );
}

export default function Profile() {
  const { user, signOut } = useAuth();
  const { theme, setTheme } = useTheme();
  const { t, lang, setLang } = useT();
  const nav = useNavigate();
  const [confirm, setConfirm] = useState(false);
  const out = () => { signOut(); nav('/login', { replace: true }); };

  return (
    <Stagger className="page page-narrow">
      <Rise>
        <Card className="profile-hero">
          <Avatar name={user?.name} size={64} />
          <div className="profile-id"><h1>{user?.name || t('nav.account')}</h1><p>{user?.email}</p></div>
        </Card>
      </Rise>

      <div className="profile-grid">
        <div className="col">
          <Rise><ProfileForm /></Rise>
          <Rise><PasswordForm /></Rise>
        </div>
        <div className="col">
          <Rise>
            <Card>
              <CardHead title={t('pf.appearance')} />
              <Segmented label={t('pf.theme')} value={theme} onChange={setTheme} options={[{ value: 'light', label: t('pf.light'), icon: Sun }, { value: 'dark', label: t('pf.dark'), icon: Moon }, { value: 'system', label: t('pf.system'), icon: Monitor }]} />
            </Card>
          </Rise>
          <Rise>
            <Card>
              <CardHead title={t('pf.language')} sub={t('pf.languageSub')} icon={Languages} />
              <Segmented label={t('pf.language')} value={lang} onChange={setLang} options={LANGS.map((l) => ({ value: l.code, label: l.label }))} />
            </Card>
          </Rise>
          <Rise><Exports /></Rise>
          <Rise><Button variant="ghost-danger" icon={LogOut} size="lg" block onClick={() => setConfirm(true)}>{t('pf.logout')}</Button></Rise>
        </div>
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} title={t('pf.logoutTitle')} message={t('pf.logoutMsg')} confirmLabel={t('pf.logout')} tone="primary" onConfirm={out} />
    </Stagger>
  );
}
