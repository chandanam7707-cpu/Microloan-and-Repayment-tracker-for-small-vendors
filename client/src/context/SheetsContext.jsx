import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import QuickAddMenu from '../components/sheets/QuickAddMenu.jsx';
import CashSheet from '../components/sheets/CashSheet.jsx';
import PaymentSheet from '../components/sheets/PaymentSheet.jsx';
import LoanSheet from '../components/sheets/LoanSheet.jsx';
import EditLoanSheet from '../components/sheets/EditLoanSheet.jsx';

const SheetsContext = createContext(null);

/** Hosts every global sheet so any page/component can open them with useSheets(). */
export function SheetsProvider({ children }) {
  const [menu, setMenu] = useState(false);
  const [cash, setCash] = useState({ open: false, type: 'income', entry: null });
  const [pay, setPay] = useState({ open: false, loan: null });
  const [loanOpen, setLoanOpen] = useState(false);
  const [edit, setEdit] = useState({ open: false, loan: null });

  const api = useMemo(() => ({
    openMenu: () => setMenu(true),
    openCash: ({ type = 'income', entry = null } = {}) => setCash({ open: true, type, entry }),
    openPayment: ({ loan = null } = {}) => setPay({ open: true, loan }),
    openLoan: () => setLoanOpen(true),
    openEditLoan: (loan) => setEdit({ open: true, loan }),
  }), []);

  const pick = useCallback((kind) => {
    setMenu(false);
    setTimeout(() => {
      if (kind === 'sale') api.openCash({ type: 'income' });
      else if (kind === 'expense') api.openCash({ type: 'expense' });
      else if (kind === 'payment') api.openPayment();
      else api.openLoan();
    }, 180);
  }, [api]);

  return (
    <SheetsContext.Provider value={api}>
      {children}
      <QuickAddMenu open={menu} onClose={() => setMenu(false)} onPick={pick} />
      <CashSheet open={cash.open} entry={cash.entry} defaultType={cash.type} onClose={() => setCash((s) => ({ ...s, open: false }))} />
      <PaymentSheet open={pay.open} loan={pay.loan} onClose={() => setPay((s) => ({ ...s, open: false }))} />
      <LoanSheet open={loanOpen} onClose={() => setLoanOpen(false)} />
      <EditLoanSheet open={edit.open} loan={edit.loan} onClose={() => setEdit((s) => ({ ...s, open: false }))} />
    </SheetsContext.Provider>
  );
}

export const useSheets = () => useContext(SheetsContext);
