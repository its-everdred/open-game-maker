import { createContext, useContext } from 'react';

/** The workspace owns the chat sheet; the editor rail can toggle it without duplicating the sheet. */
export const PanelNavigationContext = createContext({
  chat: () => {},
  closeChat: () => {},
  map: () => {},
  closeMap: () => {},
  mapOpen: false,
  chatOpen: false,
});
export const usePanelNavigation = () => useContext(PanelNavigationContext);
