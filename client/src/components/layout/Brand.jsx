export default function Brand({ compact }) {
  return (
    <span className="brand">
      <span className="brand-mark" aria-hidden="true">{'₹'}</span>
      {!compact && <span className="brand-name">Vendor<b>Ledger</b></span>}
    </span>
  );
}
