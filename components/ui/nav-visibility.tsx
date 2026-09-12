"use client";

// Bottom nav visibility — React equivalent of Fadebook's
// Alpine.store('nav') + hide-bottom-nav / show-bottom-nav events (Section 9
// mapping). Sheets/dialogs hide the nav while open (same event names kept
// as helper functions for parity with the source).

import {
  createContext,
  useContext,
  useState,
  type ReactNode,
} from "react";

const NavVisibilityContext = createContext<{
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
}>({ hidden: false, setHidden: () => {} });

export function NavVisibilityProvider({
  children,
}: {
  children: ReactNode;
}) {
  const [hidden, setHidden] = useState(false);
  return (
    <NavVisibilityContext.Provider value={{ hidden, setHidden }}>
      {children}
    </NavVisibilityContext.Provider>
  );
}

export function useNavVisibility() {
  return useContext(NavVisibilityContext);
}
