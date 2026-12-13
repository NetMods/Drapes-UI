"use client";

import { createContext, use } from "react";

/**
 * Whether the sidebar around this content has finished sliding in (set by
 * BlurSidebar). Sidebar tiles and buttons refract only once it has: a
 * displacement filter on content that is still moving costs frames and
 * smears. Outside a sidebar the answer is always yes.
 */
export const DrawerSettledContext = createContext(true);

export const useDrawerSettled = () => use(DrawerSettledContext);
