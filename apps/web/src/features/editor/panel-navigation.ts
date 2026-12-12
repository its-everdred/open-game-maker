import { createContext, useContext } from 'react';

/** The editor rail closes the chat while another panel is active. */
export const PanelNavigationContext = createContext({
  closeChat: () => {},
  map: () => {},
  closeMap: () => {},
});
export const usePanelNavigation = () => useContext(PanelNavigationContext);
