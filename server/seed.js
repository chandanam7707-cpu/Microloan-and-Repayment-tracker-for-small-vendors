import { fileURLToPath } from 'node:url';
import bcrypt from 'bcryptjs';
import { openDb } from './db.js';
import { generateSchedule, installmentStatus, addPeriod } from './services/schedule.js';
import { todayStr } from './services/forecast.js';

/**
 * Insert the demo vendor (demo@vendor.com / demo123): 8 weeks of categorised cash entries and three loans
 * (main weekly loan up to date, a monthly group loan with exactly one overdue installment, a closed past loan).
 */
export async function seedDemo(db) {
  if (await db.get("SELECT 1 AS x FROM users WHERE email = 'demo@vendor.com'")) return false;
  const u = await db.run('INSERT INTO users(name, phone, email, password_hash) VALUES (?,?,?,?)',
    ['Demo Vendor', '0700000000', 'demo@vendor.com', bcrypt.hashSync('demo123', 8)]);
  const uid = u.lastInsertRowid;
  const today = todayStr();
  const ago = (n) => addPeriod(today, 'daily', -n);

  await db.tx(async (t) => {
    const cash = (date, type, category, amount, note = null) => t.run(
      'INSERT INTO cash_entries(user_id, date, type, category, amount, note, created_at) VALUES (?,?,?,?,?,?,?)',
      [uid, date, type, category, amount, note, date + 'T18:00:00.000Z']);
    // 8 weeks of sales: weekends stronger, deterministic pseudo-variation
    for (let i = 56; i >= 1; i--) {
      const date = ago(i);
      const dow = new Date(date + 'T00:00:00Z').getUTCDay();
      const base = dow === 0 || dow === 6 ? 1800 : 1000;
      await cash(date, 'income', 'sales', base + ((i * 37) % 300), i % 9 === 0 ? 'Market day crowd' : null);
      await cash(date, 'expense', 'stock', 350 + ((i * 53) % 150), i % 7 === 0 ? 'Bulk purchase from wholesaler' : null);
      await cash(date, 'expense', 'food', 70 + ((i * 29) % 40));
      if (i % 2 === 0) await cash(date, 'expense', 'transport', 50 + ((i * 17) % 40), i % 6 === 0 ? 'Auto fare to wholesale market' : null);
      if (i === 12 || i === 40) await cash(date, 'expense', 'rent', 3000, 'Stall rent');
      if (i === 30) await cash(date, 'income', 'other', 450, 'Sold old display shelves');
    }

    const addLoan = async (loan, paidSeqs) => {
      const closed = paidSeqs.length === loan.term_count;
      const l = await t.run(
        `INSERT INTO loans(user_id, lender, principal, interest_rate, interest_type, term_count, frequency, start_date, status, notes, created_at, lender_phone, late_fee_type, late_fee_value)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [uid, loan.lender, loan.principal, loan.interest_rate, loan.interest_type, loan.term_count, loan.frequency, loan.start_date,
          closed ? 'closed' : 'active', loan.notes, loan.start_date + 'T09:00:00.000Z',
          loan.lender_phone ?? null, loan.late_fee_type ?? 'none', loan.late_fee_value ?? 0]);
      for (const r of generateSchedule(loan)) {
        const paid = paidSeqs.includes(r.seq);
        const inst = { due_date: r.due_date, amount_due: r.amount_due, amount_paid: paid ? r.amount_due : 0 };
        await t.run('INSERT INTO installments(loan_id, seq, due_date, amount_due, amount_paid, status) VALUES (?,?,?,?,?,?)',
          [l.lastInsertRowid, r.seq, r.due_date, r.amount_due, inst.amount_paid, installmentStatus(inst, today)]);
        if (paid) {
          await t.run('INSERT INTO payments(loan_id, amount, paid_on, note, created_at) VALUES (?,?,?,?,?)',
            [l.lastInsertRowid, r.amount_due, r.due_date, r.seq === 1 ? 'First installment' : null, r.due_date + 'T10:00:00.000Z']);
        }
      }
    };
    // main loan: weekly, 3 of 10 paid, next one due today (not overdue)
    await addLoan({ lender: 'Community MFI', principal: 20000, interest_rate: 12, interest_type: 'flat', term_count: 10, frequency: 'weekly',
      start_date: ago(28), notes: 'Working capital for stall expansion', lender_phone: '9876543210', late_fee_type: 'percent', late_fee_value: 2 }, [1, 2, 3]);
    // group loan: monthly, started ~2.5 months ago; installment 1 paid, installment 2 is the one overdue installment in the demo
    await addLoan({ lender: 'Sahayog Self-Help Group', principal: 8000, interest_rate: 18, interest_type: 'reducing', term_count: 6, frequency: 'monthly',
      start_date: ago(75), notes: 'Group loan, repaid at the monthly meeting', lender_phone: '9123456780', late_fee_type: 'flat', late_fee_value: 50 }, [1]);
    // past loan, fully repaid
    await addLoan({ lender: 'Ravi Traders (supplier credit)', principal: 3000, interest_rate: 5, interest_type: 'flat', term_count: 4, frequency: 'weekly',
      start_date: ago(120), notes: 'Short-term stock credit, cleared on time' }, [1, 2, 3, 4]);
  });
  return true;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const db = await openDb();
  console.log((await seedDemo(db)) ? 'Seeded demo vendor: demo@vendor.com / demo123' : 'Demo vendor already exists (demo@vendor.com / demo123)');
  db.close();
}
