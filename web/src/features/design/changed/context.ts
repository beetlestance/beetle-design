/* What differs on the version shown, for the panels that say it. */
import { createContext, useContext } from 'react';
import { NOTHING, type Changed } from './useChanged.js';

export const ComponentChanges = createContext<Pick<NonNullable<Changed['since']>, 'components' | 'label'> | undefined>(
  undefined,
);
export const useComponentChanges = () => useContext(ComponentChanges);

export const ChangedContext = createContext<Changed>(NOTHING);
export const useChangedHere = () => useContext(ChangedContext);
