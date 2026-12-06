import express from 'express';
import cors from 'cors';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { generateSchedule, installmentAmount, installmentStatus, addPeriod, round2 } from './services/schedule.js';
import { affordability, suggestSchedules, todayStr, dailyNet } from './services/forecast.js';
import { riskAssessment, aiAdvice } from './services/risk.js';
import { LATE_FEE_TYPES, lateFeeTotal } from './services/fees.js';
import { buildReminders } from './services/reminders.js';

const SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';

class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}
const bad = (msg) => new HttpError(400, msg);
const isDate = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
const num = (v, name, { min = 0, gt } = {}) => {
  const n = Number(v);
  if (v === '' || v == null || !Number.isFinite(n)) throw bad(`${name} must be a number`);
  if (gt !== undefined ? n <= gt : n < min) throw bad(`${name} is out of range`);
  return n;
};

/** Trimmed string (non-strings rejected). Empty/missing -> null, or a 400 when `required`. */
const str = (v, name, max, { required = false } = {}) => {
  if (v == null || (typeof v === 'string' && !v.trim())) {
    if (required) throw bad(`${name} is required`);
    return null;
  }
  if (typeof v !== 'string') throw bad(`${name} must be text`);
  const s = v.trim();
  if (s.length > max) throw bad(`${name} must be at most ${max} characters`);
  return s;
};
const nowIso = () => new Date().toISOString();
const csvCell = (v) => {
  if (v == null) return '';
  let s = String(v);
  if (typeof v === 'string' && /^[=+\-@\t\r]/.test(s)) s = "'" + s; // neutralise spreadsheet formulas
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (rows) => rows.map((r) => r.map(csvCell).join(',')).join('\r\n') + '\r\n';
const clampInt = (v, def, min, max) => Math.min(max, Math.max(min, Math.floor(Number(v)) || def));

/** `db` may be a database or a promise/factory-resolved one; it is awaited once per request. */
export function createApp(dbOrPromise) {
  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '100kb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);

  let db;
  app.use((_req, _res, next) => {
    Promise.resolve(dbOrPromise).then((d) => { db = d; next(); }, next);
  });

  const auth = (req, _res, next) => {
    const h = req.headers.authorization || '';
    try {
      req.userId = jwt.verify(h.replace(/^Bearer /, ''), SECRET).id;
      next();
    } catch { next(new HttpError(401, 'Not authenticated')); }
  };
  const token = (u) => jwt.sign({ id: u.id }, SECRET, { expiresIn: '7d' });

  // ---------- auth ----------
  app.post('/api/auth/register', wrap(async (req, res) => {
    const b = req.body ?? {};
    if (!b.name || !b.email || !b.password) throw bad('name, email and password are required');
    const name = str(b.name, 'name', 100, { required: true });
    const phone = str(b.phone, 'phone', 30) ?? '';
    const password = String(b.password);
    if (password.length < 6) throw bad('password must be at least 6 characters');
    const mail = str(b.email, 'email', 254, { required: true }).toLowerCase();
    if (await db.get('SELECT 1 AS x FROM users WHERE email = ?', [mail])) throw new HttpError(409, 'Email already registered');
    const r = await db.run('INSERT INTO users(name, phone, email, password_hash) VALUES (?,?,?,?)',
      [name, phone, mail, bcrypt.hashSync(password, 8)]);
    res.status(201).json({ token: token({ id: r.lastInsertRowid }), user: { id: r.lastInsertRowid, name, email: mail } });
  }));

  app.post('/api/auth/login', wrap(async (req, res) => {
    const { email, password } = req.body ?? {};
    const u = await db.get('SELECT * FROM users WHERE email = ?', [String(email || '').trim().toLowerCase()]);
    if (!u || !bcrypt.compareSync(String(password || ''), u.password_hash)) throw new HttpError(401, 'Invalid email or password');
    res.json({ token: token(u), user: { id: u.id, name: u.name, email: u.email } });
  }));

  app.get('/api/auth/me', auth, wrap(async (req, res) => {
    const u = await db.get('SELECT id, name, phone, email FROM users WHERE id = ?', [req.userId]);
    if (!u) throw new HttpError(401, 'Not authenticated');
    res.json(u);
  }));

  app.patch('/api/auth/me', auth, wrap(async (req, res) => {
    const b = req.body ?? {};
    const cur = await db.get('SELECT id, name, phone, email FROM users WHERE id = ?', [req.userId]);
    if (!cur) throw new HttpError(401, 'Not authenticated');
    const name = b.name !== undefined ? str(b.name, 'name', 100, { required: true }) : cur.name;
    const phone = b.phone !== undefined ? (str(b.phone, 'phone', 30) ?? '') : cur.phone;
    await db.run('UPDATE users SET name = ?, phone = ? WHERE id = ?', [name, phone, req.userId]);
    res.json({ id: cur.id, name, phone, email: cur.email });
  }));

  app.post('/api/auth/password', auth, wrap(async (req, res) => {
    const { current_password, new_password } = req.body ?? {};
    const u = await db.get('SELECT * FROM users WHERE id = ?', [req.userId]);
    if (!u) throw new HttpError(401, 'Not authenticated');
    if (!bcrypt.compareSync(String(current_password || ''), u.password_hash)) throw new HttpError(401, 'Current password is incorrect');
    if (String(new_password ?? '').length < 6) throw bad('new_password must be at least 6 characters');
    await db.run('UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(String(new_password), 8), req.userId]);
    res.status(204).end();
  }));

  // ---------- helpers ----------
  const ownLoan = async (userId, id) => {
    const l = await db.get('SELECT * FROM loans WHERE id = ? AND user_id = ?', [id, userId]);
    if (!l) throw new HttpError(404, 'Loan not found');
    return l;
  };
  /** Recompute installment statuses and loan status. `d` is the db or an open transaction. */
  const refreshLoan = async (loanId, d = db) => {
    const today = todayStr();
    const insts = await d.all('SELECT * FROM installments WHERE loan_id = ?', [loanId]);
    for (const i of insts) {
      const s = installmentStatus(i, today);
      if (s !== i.status) await d.run('UPDATE installments SET status = ? WHERE id = ?', [s, i.id]);
    }
    const unpaid = insts.some((i) => i.amount_paid < i.amount_due - 0.005);
    await d.run('UPDATE loans SET status = ? WHERE id = ?', [unpaid ? 'active' : 'closed', loanId]);
  };
  const summarize = async (loan) => {
    await refreshLoan(loan.id);
    const insts = await db.all('SELECT * FROM installments WHERE loan_id = ? ORDER BY seq', [loan.id]);
    const total = round2(insts.reduce((s, i) => s + i.amount_due, 0));
    const paid = round2(insts.reduce((s, i) => s + i.amount_paid, 0));
    const next = insts.find((i) => i.amount_paid < i.amount_due - 0.005);
    const paidCount = insts.filter((i) => i.amount_paid >= i.amount_due - 0.005).length;
    const fresh = await db.get('SELECT status FROM loans WHERE id = ?', [loan.id]);
    return {
      ...loan,
      status: fresh.status,
      total_repayable: total, total_paid: paid, outstanding: round2(total - paid),
      total_interest: round2(total - loan.principal),
      progress_pct: total > 0 && paidCount < insts.length ? Math.min(99, Math.floor((paid / total) * 100)) : (total > 0 ? 100 : 0),
      paid_count: paidCount, installment_count: insts.length,
      end_date: insts.length ? insts[insts.length - 1].due_date : null,
      overdue_count: insts.filter((i) => installmentStatus(i, todayStr()) === 'overdue').length,
      late_fee_accrued: lateFeeTotal(insts, loan, todayStr()),
      outstanding_with_fees: round2(total - paid + lateFeeTotal(insts, loan, todayStr())),
      next_due: next ? { due_date: next.due_date, amount: round2(next.amount_due - next.amount_paid) } : null,
    };
  };

  // ---------- loans ----------
  app.get('/api/loans', auth, wrap(async (req, res) => {
    const loans = await db.all('SELECT * FROM loans WHERE user_id = ? ORDER BY id DESC', [req.userId]);
    res.json(await Promise.all(loans.map(summarize)));
  }));

  /** Late-fee policy: none | flat (rupees per overdue installment) | percent (of the unpaid part). */
  const parseLateFee = (b, cur = {}) => {
    const type = b.late_fee_type ?? cur.late_fee_type ?? 'none';
    if (!LATE_FEE_TYPES.includes(type)) throw bad('late_fee_type must be none, flat or percent');
    if (type === 'none') return { late_fee_type: 'none', late_fee_value: 0 };
    const value = num(b.late_fee_value ?? cur.late_fee_value ?? 0, 'late_fee_value', { gt: 0 });
    if (type === 'percent' && value > 100) throw bad('late_fee_value must be 100 or less for a percent fee');
    return { late_fee_type: type, late_fee_value: value };
  };

  /** Shared by create and preview. */
  const parseLoan = (b, { needLender = true } = {}) => {
    const loan = {
      lender: str(b.lender, 'lender', 100, { required: needLender }),
      notes: str(b.notes, 'notes', 500),
      principal: num(b.principal, 'principal', { gt: 0 }),
      interest_rate: num(b.interest_rate ?? 0, 'interest_rate'),
      interest_type: b.interest_type ?? 'flat',
      term_count: Math.floor(num(b.term_count, 'term_count', { gt: 0 })),
      frequency: b.frequency ?? 'weekly',
      start_date: b.start_date ?? todayStr(),
      lender_phone: str(b.lender_phone, 'lender_phone', 30),
      ...parseLateFee(b),
    };
    if (!['flat', 'reducing'].includes(loan.interest_type)) throw bad('interest_type must be flat or reducing');
    if (!['daily', 'weekly', 'monthly'].includes(loan.frequency)) throw bad('frequency must be daily, weekly or monthly');
    if (!isDate(loan.start_date)) throw bad('start_date must be YYYY-MM-DD');
    if (loan.term_count > 1000) throw bad('term_count is too large');
    return loan;
  };

  app.post('/api/loans/preview', auth, wrap(async (req, res) => {
    const loan = parseLoan(req.body ?? {}, { needLender: false });
    const schedule = generateSchedule(loan);
    const total = round2(schedule.reduce((s, r) => s + r.amount_due, 0));
    res.json({
      installment_amount: round2(installmentAmount(loan)),
      total_repayable: total,
      total_interest: round2(total - loan.principal),
      end_date: schedule[schedule.length - 1].due_date,
      schedule,
    });
  }));

  app.post('/api/loans', auth, wrap(async (req, res) => {
    const loan = parseLoan(req.body ?? {});
    const rows = generateSchedule(loan);
    const id = await db.tx(async (t) => {
      const r = await t.run(
        `INSERT INTO loans(user_id, lender, principal, interest_rate, interest_type, term_count, frequency, start_date, notes, created_at, lender_phone, late_fee_type, late_fee_value)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [req.userId, loan.lender, loan.principal, loan.interest_rate, loan.interest_type, loan.term_count, loan.frequency, loan.start_date, loan.notes, nowIso(), loan.lender_phone, loan.late_fee_type, loan.late_fee_value]
      );
      for (const x of rows) {
        await t.run('INSERT INTO installments(loan_id, seq, due_date, amount_due) VALUES (?,?,?,?)',
          [r.lastInsertRowid, x.seq, x.due_date, x.amount_due]);
      }
      await refreshLoan(r.lastInsertRowid, t);
      return r.lastInsertRowid;
    });
    res.status(201).json(await summarize(await ownLoan(req.userId, id)));
  }));

  app.get('/api/loans/:id', auth, wrap(async (req, res) => {
    const loan = await ownLoan(req.userId, req.params.id);
    const summary = await summarize(loan);
    res.json({
      ...summary,
      installments: await db.all('SELECT * FROM installments WHERE loan_id = ? ORDER BY seq', [loan.id]),
      payments: await db.all('SELECT * FROM payments WHERE loan_id = ? ORDER BY paid_on DESC, id DESC', [loan.id]),
    });
  }));

  app.patch('/api/loans/:id', auth, wrap(async (req, res) => {
    const loan = await ownLoan(req.userId, req.params.id);
    const b = req.body ?? {};
    const lender = b.lender !== undefined ? str(b.lender, 'lender', 100, { required: true }) : loan.lender;
    const notes = b.notes !== undefined ? str(b.notes, 'notes', 500) : loan.notes;
    const lender_phone = b.lender_phone !== undefined ? str(b.lender_phone, 'lender_phone', 30) : loan.lender_phone;
    const fee = (b.late_fee_type !== undefined || b.late_fee_value !== undefined) ? parseLateFee(b, loan) : { late_fee_type: loan.late_fee_type ?? 'none', late_fee_value: loan.late_fee_value ?? 0 };
    await db.run('UPDATE loans SET lender = ?, notes = ?, lender_phone = ?, late_fee_type = ?, late_fee_value = ? WHERE id = ?',
      [lender, notes, lender_phone, fee.late_fee_type, fee.late_fee_value, loan.id]);
    res.json(await summarize(await ownLoan(req.userId, loan.id)));
  }));

  app.delete('/api/loans/:id', auth, wrap(async (req, res) => {
    const loan = await ownLoan(req.userId, req.params.id);
    await db.tx(async (t) => {
      await t.run('DELETE FROM installments WHERE loan_id = ?', [loan.id]);
      await t.run('DELETE FROM payments WHERE loan_id = ?', [loan.id]);
      await t.run('DELETE FROM loans WHERE id = ?', [loan.id]);
    });
    res.status(204).end();
  }));

  // ---------- payments: allocate to oldest unpaid installments ----------
  /** Apply `amount` to the oldest unpaid installments of a loan (`t` is the db or an open transaction). */
  const allocate = async (t, loanId, amount) => {
    const insts = await t.all('SELECT * FROM installments WHERE loan_id = ? ORDER BY seq', [loanId]);
    let left = amount;
    for (const i of insts) {
      if (left <= 0.0001) break;
      const room = i.amount_due - i.amount_paid;
      if (room <= 0.005) continue;
      const take = Math.min(room, left);
      await t.run('UPDATE installments SET amount_paid = ? WHERE id = ?', [round2(i.amount_paid + take), i.id]);
      left = round2(left - take);
    }
  };

  app.post('/api/loans/:id/payments', auth, wrap(async (req, res) => {
    const loan = await ownLoan(req.userId, req.params.id);
    const amount = num(req.body?.amount, 'amount', { gt: 0 });
    const paid_on = req.body?.paid_on ?? todayStr();
    if (!isDate(paid_on)) throw bad('paid_on must be YYYY-MM-DD');
    const note = str(req.body?.note, 'note', 500);

    const id = await db.tx(async (t) => {
      const o = await t.get('SELECT SUM(amount_due - amount_paid) AS owed FROM installments WHERE loan_id = ?', [loan.id]);
      const owed = round2(o?.owed ?? 0);
      if (amount > owed + 0.005) throw bad(`Payment exceeds outstanding balance (${owed})`);
      await allocate(t, loan.id, amount);
      const r = await t.run('INSERT INTO payments(loan_id, amount, paid_on, note, created_at) VALUES (?,?,?,?,?)',
        [loan.id, amount, paid_on, note, nowIso()]);
      await refreshLoan(loan.id, t);
      return r.lastInsertRowid;
    });
    res.status(201).json({ id, loan: await summarize(await ownLoan(req.userId, loan.id)) });
  }));

  // Removing a payment: reset the schedule and replay the remaining payments in order.
  app.delete('/api/loans/:id/payments/:paymentId', auth, wrap(async (req, res) => {
    const loan = await ownLoan(req.userId, req.params.id);
    const pay = await db.get('SELECT id FROM payments WHERE id = ? AND loan_id = ?', [req.params.paymentId, loan.id]);
    if (!pay) throw new HttpError(404, 'Payment not found');
    await db.tx(async (t) => {
      await t.run('DELETE FROM payments WHERE id = ?', [pay.id]);
      await t.run('UPDATE installments SET amount_paid = 0 WHERE loan_id = ?', [loan.id]);
      for (const p of await t.all('SELECT amount FROM payments WHERE loan_id = ? ORDER BY paid_on, id', [loan.id])) {
        await allocate(t, loan.id, p.amount);
      }
      await refreshLoan(loan.id, t);
    });
    res.json({ loan: await summarize(await ownLoan(req.userId, loan.id)) });
  }));

  // ---------- cash flow ----------
  const CASH_TYPES = ['income', 'expense'];
  /** Validate cash fields; `cur` supplies defaults (the existing entry on PATCH). */
  const parseCash = (b, cur = {}) => {
    const type = b.type ?? cur.type;
    if (!CASH_TYPES.includes(type)) throw bad('type must be income or expense');
    const date = b.date ?? cur.date ?? todayStr();
    if (!isDate(date)) throw bad('date must be YYYY-MM-DD');
    return {
      type, date,
      amount: num(b.amount ?? cur.amount, 'amount', { gt: 0 }),
      category: b.category !== undefined ? str(b.category, 'category', 50) : (cur.category ?? null),
      note: b.note !== undefined ? str(b.note, 'note', 500) : (cur.note ?? null),
    };
  };

  app.get('/api/cash', auth, wrap(async (req, res) => {
    const { from, to, type, q } = req.query;
    let sql = 'SELECT * FROM cash_entries WHERE user_id = ? AND date >= ? AND date <= ?';
    const args = [req.userId, from || '0000-00-00', to || '9999-12-31'];
    if (type) {
      if (!CASH_TYPES.includes(type)) throw bad('type must be income or expense');
      sql += ' AND type = ?'; args.push(type);
    }
    if (q) {
      const like = `%${String(q).toLowerCase().replace(/[\\%_]/g, '\\$&')}%`;
      sql += " AND (LOWER(category) LIKE ? ESCAPE '\\' OR LOWER(note) LIKE ? ESCAPE '\\')"; args.push(like, like);
    }
    sql += ' ORDER BY date DESC, id DESC LIMIT ?'; args.push(clampInt(req.query.limit, 200, 1, 1000));
    res.json(await db.all(sql, args));
  }));

  app.post('/api/cash', auth, wrap(async (req, res) => {
    const e = parseCash(req.body ?? {});
    const r = await db.run('INSERT INTO cash_entries(user_id, date, type, category, amount, note, created_at) VALUES (?,?,?,?,?,?,?)',
      [req.userId, e.date, e.type, e.category, e.amount, e.note, nowIso()]);
    res.status(201).json(await db.get('SELECT * FROM cash_entries WHERE id = ?', [r.lastInsertRowid]));
  }));

  app.patch('/api/cash/:id', auth, wrap(async (req, res) => {
    const cur = await db.get('SELECT * FROM cash_entries WHERE id = ? AND user_id = ?', [req.params.id, req.userId]);
    if (!cur) throw new HttpError(404, 'Entry not found');
    const e = parseCash(req.body ?? {}, cur);
    await db.run('UPDATE cash_entries SET date = ?, type = ?, category = ?, amount = ?, note = ? WHERE id = ?',
      [e.date, e.type, e.category, e.amount, e.note, cur.id]);
    res.json(await db.get('SELECT * FROM cash_entries WHERE id = ?', [cur.id]));
  }));

  app.delete('/api/cash/:id', auth, wrap(async (req, res) => {
    const r = await db.run('DELETE FROM cash_entries WHERE id = ? AND user_id = ?', [req.params.id, req.userId]);
    if (!r.changes) throw new HttpError(404, 'Entry not found');
    res.status(204).end();
  }));

  app.get('/api/cash/categories', auth, wrap(async (req, res) => {
    const days = clampInt(req.query.days, 30, 1, 365);
    const rows = await db.all(
      `SELECT type, COALESCE(NULLIF(TRIM(category), ''), 'Other') AS category, SUM(amount) AS total, COUNT(*) AS count
       FROM cash_entries WHERE user_id = ? AND date >= ? AND date <= ?
       GROUP BY type, COALESCE(NULLIF(TRIM(category), ''), 'Other') ORDER BY total DESC`,
      [req.userId, addPeriod(todayStr(), 'daily', -(days - 1)), todayStr()]
    );
    res.json(rows.map((r) => ({ ...r, total: round2(r.total) })));
  }));

  app.get('/api/cash/summary', auth, wrap(async (req, res) => {
    const days = Math.min(365, Math.max(1, Number(req.query.days) || 28));
    const series = await dailyNet(db, req.userId, days);
    const rows = await db.all(
      `SELECT date, SUM(CASE WHEN type='income' THEN amount ELSE 0 END) AS income,
              SUM(CASE WHEN type='expense' THEN amount ELSE 0 END) AS expense
       FROM cash_entries WHERE user_id = ? AND date >= ? GROUP BY date`,
      [req.userId, series[0].date]
    );
    const m = new Map(rows.map((r) => [r.date, r]));
    const daily = series.map((s) => ({ date: s.date, income: m.get(s.date)?.income ?? 0, expense: m.get(s.date)?.expense ?? 0, net: round2(s.net) }));
    const sum = (k) => round2(daily.reduce((a, d) => a + d[k], 0));
    res.json({ daily, totals: { income: sum('income'), expense: sum('expense'), net: sum('net') } });
  }));

  // ---------- planning ----------
  app.get('/api/planner/forecast', auth, wrap(async (req, res) => res.json(await affordability(db, req.userId))));

  app.post('/api/planner/suggest', auth, wrap(async (req, res) => {
    const b = req.body ?? {};
    const input = {
      principal: num(b.principal, 'principal', { gt: 0 }),
      interest_rate: num(b.interest_rate ?? 0, 'interest_rate'),
      interest_type: b.interest_type === 'reducing' ? 'reducing' : 'flat',
    };
    const share = Math.min(0.8, Math.max(0.1, Number(b.share) || 0.35));
    res.json({ share, options: await suggestSchedules(db, req.userId, input, share) });
  }));

  app.get('/api/planner/risk', auth, wrap(async (req, res) => {
    const risk = await riskAssessment(db, req.userId, todayStr());
    const { advice, source } = await aiAdvice(risk);
    res.json({ ...risk, advice, advice_source: source });
  }));

  app.get('/api/activity', auth, wrap(async (req, res) => {
    const limit = clampInt(req.query.limit, 20, 1, 100);
    const rows = await db.all(
      `SELECT kind, id, date, amount, label, loan_id FROM (
         SELECT 'payment' AS kind, p.id AS id, p.paid_on AS date, p.amount AS amount, l.lender AS label, p.loan_id AS loan_id,
                COALESCE(p.created_at, '') AS ts
         FROM payments p JOIN loans l ON l.id = p.loan_id WHERE l.user_id = ?
         UNION ALL
         SELECT type, id, date, amount, COALESCE(NULLIF(TRIM(category), ''), type), NULL, COALESCE(created_at, '')
         FROM cash_entries WHERE user_id = ?
       ) ORDER BY date DESC, ts DESC, id DESC LIMIT ?`,
      [req.userId, req.userId, limit]
    );
    res.json(rows.map((r) => ({ ...r, amount: round2(r.amount) })));
  }));

  app.get('/api/dashboard', auth, wrap(async (req, res) => {
    const rows = await db.all('SELECT * FROM loans WHERE user_id = ?', [req.userId]);
    const loans = await Promise.all(rows.map(summarize)); // also refreshes installment statuses
    const active = loans.filter((l) => l.status === 'active');
    const today = todayStr();
    const upcoming = (await db.all(
      `SELECT i.*, l.lender FROM installments i JOIN loans l ON l.id = i.loan_id
       WHERE l.user_id = ? AND l.status = 'active' AND i.amount_paid < i.amount_due - 0.005 ORDER BY i.due_date, i.id LIMIT 5`,
      [req.userId]
    )).map((i) => ({ ...i, amount: round2(i.amount_due - i.amount_paid) }));
    const from = (await dailyNet(db, req.userId, 30))[0].date;
    const summary = await db.get(
      `SELECT SUM(CASE WHEN type='income' THEN amount ELSE -amount END) AS net,
              SUM(CASE WHEN type='income' THEN amount ELSE 0 END) AS income,
              SUM(CASE WHEN type='expense' THEN amount ELSE 0 END) AS expense
       FROM cash_entries WHERE user_id = ? AND date >= ?`,
      [req.userId, from]
    );
    const month = await db.get(
      `SELECT SUM(p.amount) AS paid FROM payments p JOIN loans l ON l.id = p.loan_id
       WHERE l.user_id = ? AND substr(p.paid_on, 1, 7) = ?`,
      [req.userId, today.slice(0, 7)]
    );
    const dates = new Set((await db.all(
      'SELECT DISTINCT date FROM cash_entries WHERE user_id = ? AND date <= ? AND date >= ?',
      [req.userId, today, addPeriod(today, 'daily', -400)]
    )).map((r) => r.date));
    let streak = 0;
    for (let d = dates.has(today) ? today : addPeriod(today, 'daily', -1); dates.has(d); d = addPeriod(d, 'daily', -1)) streak++;
    const user = await db.get('SELECT id, name FROM users WHERE id = ?', [req.userId]);
    const n = upcoming[0];
    res.json({
      active_loans: active.length,
      total_outstanding: round2(active.reduce((s, l) => s + l.outstanding, 0)),
      total_repayable: round2(active.reduce((s, l) => s + l.total_repayable, 0)),
      total_paid: round2(active.reduce((s, l) => s + l.total_paid, 0)),
      overdue_installments: active.reduce((s, l) => s + l.overdue_count, 0),
      net_cash_30d: round2(summary.net ?? 0),
      income_30d: round2(summary.income ?? 0),
      expense_30d: round2(summary.expense ?? 0),
      paid_this_month: round2(month.paid ?? 0),
      next_due: n ? { id: n.id, loan_id: n.loan_id, lender: n.lender, due_date: n.due_date, amount: n.amount } : null,
      spark: (await dailyNet(db, req.userId, 14)).map((d) => ({ date: d.date, net: round2(d.net) })),
      logging_streak: streak,
      user,
      upcoming,
    });
  }));

  // ---------- reminders: overdue + due within the next few days ----------
  app.get('/api/reminders', auth, wrap(async (req, res) => {
    const windowDays = clampInt(req.query.days, 3, 0, 30);
    const today = todayStr();
    const rows = await db.all(
      `SELECT i.id, i.loan_id, i.seq, i.due_date, i.amount_due, i.amount_paid,
              l.lender, l.lender_phone, l.late_fee_type, l.late_fee_value
       FROM installments i JOIN loans l ON l.id = i.loan_id
       WHERE l.user_id = ? AND i.amount_paid < i.amount_due - 0.005 AND i.due_date <= ?
       ORDER BY i.due_date, i.id LIMIT 200`,
      [req.userId, addPeriod(today, 'daily', windowDays)]
    );
    res.json(buildReminders(rows, today, windowDays));
  }));

  // ---------- exports ----------
  const sendCsv = (res, name, rows) => {
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': `attachment; filename="${name}"` }).send(toCsv(rows));
  };

  app.get('/api/export/cash.csv', auth, wrap(async (req, res) => {
    const rows = await db.all('SELECT date, type, category, amount, note FROM cash_entries WHERE user_id = ? ORDER BY date, id', [req.userId]);
    sendCsv(res, 'cash.csv', [['date', 'type', 'category', 'amount', 'note'], ...rows.map((r) => [r.date, r.type, r.category, r.amount, r.note])]);
  }));

  app.get('/api/export/loans.csv', auth, wrap(async (req, res) => {
    for (const l of await db.all('SELECT id FROM loans WHERE user_id = ?', [req.userId])) await refreshLoan(l.id);
    const rows = await db.all(
      `SELECT l.lender, i.seq, i.due_date, i.amount_due, i.amount_paid, i.status FROM installments i
       JOIN loans l ON l.id = i.loan_id WHERE l.user_id = ? ORDER BY l.id, i.seq`,
      [req.userId]
    );
    sendCsv(res, 'loans.csv', [['lender', 'seq', 'due_date', 'amount_due', 'amount_paid', 'status'],
      ...rows.map((r) => [r.lender, r.seq, r.due_date, r.amount_due, r.amount_paid, r.status])]);
  }));

  app.use('/api', (_req, _res, next) => next(new HttpError(404, 'Not found')));
  // eslint-disable-next-line no-unused-vars
  app.use((err, _req, res, _next) => {
    if (!err.status) console.error(err);
    res.status(err.status || 500).json({ error: err.status ? err.message : 'Internal server error' });
  });
  return app;
}
