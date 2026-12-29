/* What `data` on a use may say: a dotted path of content keys, such as `menus.screens`. */
export const isDataPath = (path: string): boolean => /^[^\s.]+(\.[^\s.]+)*$/.test(path);
