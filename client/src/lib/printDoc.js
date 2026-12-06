import { fmtDate, freqLabel, interestLabel, rupee, today } from './format.js';
import { getLang, tr } from '../i18n/translate.js';

const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const CSS = `
  *{box-sizing:border-box}
  body{font-family:'Noto Sans','Noto Sans Kannada','Noto Sans Devanagari',system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;color:#0b1c17;margin:0;padding:28px;font-size:13px;line-height:1.5}
  .head{display:flex;justify-content:space-between;align-items:flex-start;border-bottom:3px solid #0f766e;padding-bottom:12px;margin-bottom:18px}
  h1{margin:0;font-size:22px;color:#0f766e} .muted{color:#566a63;font-size:12px}
  h2{font-size:14px;margin:20px 0 8px;color:#0f766e;text-transform:uppercase;letter-spacing:.04em}
  dl{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin:0} dt{color:#566a63} dd{margin:0;font-weight:600;text-align:right}
  .row{display:flex;justify-content:space-between;gap:12px;border-bottom:1px solid #e3ece7;padding:6px 0}
  table{width:100%;border-collapse:collapse} th,td{padding:6px 8px;border-bottom:1px solid #e3ece7;text-align:left} th{background:#eef6f3;font-size:12px}
  td.r,th.r{text-align:right} .big{font-size:26px;font-weight:800;color:#0f766e}
  .box{border:1.5px solid #0f766e;border-radius:10px;padding:16px;margin:14px 0}
  .sign{margin-top:48px;display:flex;justify-content:flex-end} .sign div{border-top:1px solid #0b1c17;padding-top:4px;min-width:200px;text-align:center;font-size:12px}
  .foot{margin-top:28px;font-size:11px;color:#566a63;border-top:1px solid #e3ece7;padding-top:8px}
  .hint{background:#fef0cf;color:#92400e;padding:8px 12px;border-radius:8px;margin-bottom:14px}
  @media print{.hint{display:none}body{padding:0}}
`;

/** Open a print-ready page; the person picks "Save as PDF" in the print dialog (handles Kannada/Hindi text correctly). */
function openPrint(title, bodyHtml) {
  const w = window.open('', '_blank');
  if (!w) throw new Error(tr('doc.popupBlocked'));
  const html = `<!doctype html><html lang="${getLang()}"><head><meta charset="utf-8"><title>${esc(title)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com"><link href="https://fonts.googleapis.com/css2?family=Noto+Sans:wght@400;600;800&family=Noto+Sans+Kannada:wght@400;600;800&family=Noto+Sans+Devanagari:wght@400;600;800&display=swap" rel="stylesheet">
<style>${CSS}</style></head><body><p class="hint">${esc(tr('doc.printHint'))}</p>${bodyHtml}
<script>window.addEventListener('load',function(){setTimeout(function(){window.focus();window.print();},500)});</script></body></html>`;
  w.document.open(); w.document.write(html); w.document.close();
}

const header = (title, user, sub) => `
  <div class="head"><div><h1>${esc(title)}</h1><div class="muted">${esc(sub)}</div></div>
  <div style="text-align:right"><strong>Vendor Loan Tracker</strong><div class="muted">${esc(tr('doc.generated', { date: fmtDate(today(), { year: true }) }))}</div></div></div>
  <div class="row"><span><span class="muted">${esc(tr('doc.borrower'))}:</span> <strong>${esc(user?.name || '')}</strong>${user?.phone ? ` · ${esc(user.phone)}` : ''}</span></div>`;

const feeText = (loan) => (loan.late_fee_type === 'flat' ? tr('ld.feeFlat', { amt: rupee(loan.late_fee_value) })
  : loan.late_fee_type === 'percent' ? tr('ld.feePercent', { pct: loan.late_fee_value }) : tr('ld.feeNone'));

/** Balance remaining on the loan after each payment, replaying payments oldest-first. */
export function balancesAfter(loan) {
  const sorted = [...(loan.payments || [])].sort((a, b) => (a.paid_on === b.paid_on ? a.id - b.id : a.paid_on < b.paid_on ? -1 : 1));
  let paid = 0; const out = new Map();
  for (const p of sorted) { paid += Number(p.amount) || 0; out.set(p.id, Math.max(0, Math.round(((Number(loan.total_repayable) || 0) - paid) * 100) / 100)); }
  return out;
}

export function printStatement(loan, user) {
  const inst = loan.installments || [];
  const pays = loan.payments || [];
  const body = `${header(tr('doc.statement'), user, loan.lender)}
  <h2>${esc(tr('doc.loanDetails'))}</h2>
  <dl>
    <dt>${esc(tr('doc.lender'))}</dt><dd>${esc(loan.lender)}${loan.lender_phone ? ` · ${esc(loan.lender_phone)}` : ''}</dd>
    <dt>${esc(tr('doc.principal'))}</dt><dd>${esc(rupee(loan.principal))}</dd>
    <dt>${esc(tr('doc.interest'))}</dt><dd>${esc(loan.interest_rate)}% ${esc(interestLabel(loan.interest_type))}</dd>
    <dt>${esc(tr('doc.repayment'))}</dt><dd>${esc(loan.term_count)} × ${esc(freqLabel(loan.frequency))}</dd>
    <dt>${esc(tr('doc.started'))}</dt><dd>${esc(fmtDate(loan.start_date, { year: true }))}</dd>
    <dt>${esc(tr('doc.ends'))}</dt><dd>${esc(fmtDate(loan.end_date, { year: true }))}</dd>
    <dt>${esc(tr('ld.lateFeePolicy'))}</dt><dd>${esc(feeText(loan))}</dd>
  </dl>
  <div class="box"><dl>
    <dt>${esc(tr('doc.totalRepayable'))}</dt><dd>${esc(rupee(loan.total_repayable))}</dd>
    <dt>${esc(tr('doc.totalPaid'))}</dt><dd>${esc(rupee(loan.total_paid))}</dd>
    <dt>${esc(tr('doc.outstanding'))}</dt><dd class="big">${esc(rupee(loan.outstanding))}</dd>
    ${loan.late_fee_accrued > 0 ? `<dt>${esc(tr('doc.lateFees'))}</dt><dd>${esc(rupee(loan.late_fee_accrued))}</dd>` : ''}
  </dl></div>
  <h2>${esc(tr('doc.schedule'))}</h2>
  <table><thead><tr><th>#</th><th>${esc(tr('ld.thDue'))}</th><th class="r">${esc(tr('ld.thAmount'))}</th><th class="r">${esc(tr('ld.thPaid'))}</th><th class="r">${esc(tr('ld.thBalance'))}</th><th>${esc(tr('ld.thStatus'))}</th></tr></thead><tbody>
  ${inst.map((r) => `<tr><td>${esc(r.seq)}</td><td>${esc(fmtDate(r.due_date, { year: true }))}</td><td class="r">${esc(rupee(r.amount_due))}</td><td class="r">${esc(rupee(r.amount_paid))}</td><td class="r">${esc(rupee((r.amount_due || 0) - (r.amount_paid || 0)))}</td><td>${esc(tr(`st.${r.status}`))}</td></tr>`).join('')}
  </tbody></table>
  <h2>${esc(tr('doc.payments'))}</h2>
  ${pays.length === 0 ? `<p class="muted">${esc(tr('doc.noPayments'))}</p>` : `<table><thead><tr><th>${esc(tr('doc.date'))}</th><th class="r">${esc(tr('doc.amount'))}</th><th>${esc(tr('doc.note'))}</th></tr></thead><tbody>
  ${[...pays].reverse().map((p) => `<tr><td>${esc(fmtDate(p.paid_on, { year: true }))}</td><td class="r">${esc(rupee(p.amount))}</td><td>${esc(p.note || '')}</td></tr>`).join('')}</tbody></table>`}
  <div class="foot">${esc(tr('doc.footer'))}</div>`;
  openPrint(`${tr('doc.statement')} - ${loan.lender}`, body);
}

export function printReceipt(loan, payment, user) {
  const bal = balancesAfter(loan).get(payment.id);
  const body = `${header(tr('doc.receipt'), user, `${tr('doc.receiptNo')}: L${loan.id}-P${payment.id}`)}
  <div class="box">
    <div class="muted">${esc(tr('doc.amountPaid'))}</div><div class="big">${esc(rupee(payment.amount))}</div>
  </div>
  <dl>
    <dt>${esc(tr('doc.paidTo'))}</dt><dd>${esc(loan.lender)}${loan.lender_phone ? ` · ${esc(loan.lender_phone)}` : ''}</dd>
    <dt>${esc(tr('doc.paidBy'))}</dt><dd>${esc(user?.name || '')}</dd>
    <dt>${esc(tr('doc.paidOn'))}</dt><dd>${esc(fmtDate(payment.paid_on, { year: true }))}</dd>
    <dt>${esc(tr('doc.forLoan'))}</dt><dd>${esc(rupee(loan.principal))} · ${esc(loan.interest_rate)}% ${esc(interestLabel(loan.interest_type))}</dd>
    ${payment.note ? `<dt>${esc(tr('doc.note'))}</dt><dd>${esc(payment.note)}</dd>` : ''}
    <dt>${esc(tr('doc.balanceAfter'))}</dt><dd>${esc(rupee(bal ?? loan.outstanding))}</dd>
  </dl>
  <div class="sign"><div>${esc(tr('doc.signature'))}</div></div>
  <div class="foot">${esc(tr('doc.footer'))}</div>`;
  openPrint(`${tr('doc.receipt')} - ${loan.lender}`, body);
}
