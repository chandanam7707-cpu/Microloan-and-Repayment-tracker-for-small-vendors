import { useState } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Eye, EyeOff, Lock, Mail, Phone, ShieldCheck, Sparkles, TrendingUp, User, Zap } from 'lucide-react';
import { api } from '../api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Brand from '../components/layout/Brand.jsx';
import Segmented from '../components/ui/Segmented.jsx';
import Button from '../components/ui/Button.jsx';
import { Field, Input } from '../components/ui/Field.jsx';
import { LANGS } from '../i18n/strings.js';
import { useT } from '../i18n/LangContext.jsx';

const PERKS = [
  { icon: ShieldCheck, text: 'login.perk1' },
  { icon: TrendingUp, text: 'login.perk2' },
  { icon: Sparkles, text: 'login.perk3' },
];

export default function Login() {
  const { authed, signIn } = useAuth();
  const { t, lang, setLang } = useT();
  const nav = useNavigate();
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', phone: '', email: '', password: '' });
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  if (authed) return <Navigate to="/" replace />;

  async function go(path, body) {
    setBusy(true); setErr('');
    try { signIn(await api(path, { method: 'POST', body })); nav('/', { replace: true }); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  }
  const submit = (e) => {
    e.preventDefault();
    if (mode === 'login') go('/auth/login', { email: f.email, password: f.password });
    else go('/auth/register', f);
  };
  const demo = () => { setF((s) => ({ ...s, email: 'demo@vendor.com', password: 'demo123' })); setMode('login'); go('/auth/login', { email: 'demo@vendor.com', password: 'demo123' }); };

  return (
    <div className="auth">
      <div className="auth-bg" aria-hidden="true">
        <motion.i className="orb orb-1" animate={{ x: [0, 40, -20, 0], y: [0, -30, 20, 0], scale: [1, 1.12, 0.95, 1] }} transition={{ duration: 18, repeat: Infinity, ease: 'easeInOut' }} />
        <motion.i className="orb orb-2" animate={{ x: [0, -50, 30, 0], y: [0, 40, -20, 0], scale: [1, 0.92, 1.1, 1] }} transition={{ duration: 22, repeat: Infinity, ease: 'easeInOut' }} />
        <motion.i className="orb orb-3" animate={{ x: [0, 30, -40, 0], y: [0, -40, 30, 0] }} transition={{ duration: 26, repeat: Infinity, ease: 'easeInOut' }} />
        <span className="auth-grid" />
      </div>

      <div className="auth-wrap">
        <motion.div className="auth-intro" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}>
          <Brand />
          <h1 className="auth-title">{t('login.title1')}<br /><span>{t('login.title2')}</span></h1>
          <ul className="auth-perks">
            {PERKS.map((p, i) => (
              <motion.li key={p.text} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + i * 0.1 }}>
                <p.icon size={18} aria-hidden="true" />{t(p.text)}
              </motion.li>
            ))}
          </ul>
        </motion.div>

        <motion.div className="auth-card" initial={{ opacity: 0, y: 48, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 170, damping: 22, delay: 0.1 }}>
          <div className="lang-pick" role="group" aria-label={t('pf.language')}>{LANGS.map((l) => <button key={l.code} type="button" className={`lang-chip${lang === l.code ? ' on' : ''}`} aria-pressed={lang === l.code} onClick={() => setLang(l.code)}>{l.label}</button>)}</div>
          <Segmented label={t('login.tabAria')} value={mode} onChange={(m) => { setMode(m); setErr(''); }} options={[{ value: 'login', label: t('login.tabLogin') }, { value: 'register', label: t('login.tabRegister') }]} />
          <AnimatePresence mode="wait" initial={false}>
            <motion.form
              key={mode} onSubmit={submit} className="form auth-form" noValidate={false}
              initial={{ opacity: 0, x: mode === 'login' ? -24 : 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: mode === 'login' ? 24 : -24 }} transition={{ duration: 0.22 }}
            >
              <div className="auth-head">
                <h2>{mode === 'login' ? t('login.welcome') : t('login.start')}</h2>
                <p>{mode === 'login' ? t('login.subLogin') : t('login.subRegister')}</p>
              </div>
              {mode === 'register' && (
                <>
                  <Field label={t('login.name')}>{(id) => <Input id={id} icon={User} value={f.name} onChange={set('name')} autoComplete="name" required placeholder="Asha Devi" />}</Field>
                  <Field label={t('login.phone')}>{(id) => <Input id={id} icon={Phone} type="tel" inputMode="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" placeholder="98765 43210" />}</Field>
                </>
              )}
              <Field label={t('login.email')}>{(id) => <Input id={id} icon={Mail} type="email" value={f.email} onChange={set('email')} autoComplete="email" required placeholder="you@example.com" />}</Field>
              <Field label={t('login.password')} hint={mode === 'register' ? t('login.pwHint') : undefined}>
                {(id) => (
                  <Input id={id} icon={Lock} type={show ? 'text' : 'password'} value={f.password} onChange={set('password')} autoComplete={mode === 'login' ? 'current-password' : 'new-password'} required minLength={mode === 'register' ? 6 : undefined}
                    right={<button type="button" className="icon-btn icon-btn-sm" aria-label={show ? t('login.hide') : t('login.show')} onClick={() => setShow((s) => !s)}>{show ? <EyeOff size={18} /> : <Eye size={18} />}</button>} />
                )}
              </Field>
              <AnimatePresence>
                {err && <motion.p className="form-err" role="alert" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>{err}</motion.p>}
              </AnimatePresence>
              <Button type="submit" size="lg" block loading={busy}>{mode === 'login' ? t('login.tabLogin') : t('login.tabRegister')}</Button>
            </motion.form>
          </AnimatePresence>
          <div className="auth-or"><span>{t('login.or')}</span></div>
          <Button variant="soft" size="lg" block icon={Zap} onClick={demo} disabled={busy}>{t('login.demo')}</Button>
        </motion.div>
      </div>
    </div>
  );
}
