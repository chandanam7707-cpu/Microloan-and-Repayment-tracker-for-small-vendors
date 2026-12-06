import { createContext, useCallback, useMemo, useState } from 'react';

export const DataContext = createContext({ version: 0, bump: () => {} });

/** Mutations call bump(); every mounted useApi() revalidates. */
export function DataProvider({ children }) {
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((v) => v + 1), []);
  const value = useMemo(() => ({ version, bump }), [version, bump]);
  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}
