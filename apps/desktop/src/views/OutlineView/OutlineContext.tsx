/* eslint-disable react-refresh/only-export-components */
import type { ReactNode } from 'react';
import { createContext } from 'react';
import type { ID } from '../../types/outline';
import type { UseOutlineStateResult } from '../../hooks/useOutlineState';

export interface OutlineContextValue extends UseOutlineStateResult {
  focusSlice: (sliceId: ID) => void;
  focusCard: (cardId: ID) => void;
  focusLine: (lineId: ID) => void;
  focusJunction: (segmentId: ID) => void;
  clearFocus: () => void;
}

export const OutlineContext = createContext<OutlineContextValue | null>(null);

export interface OutlineProviderProps {
  children: ReactNode;
  state: UseOutlineStateResult;
}

export function OutlineProvider({ children, state }: OutlineProviderProps) {
  const { setFocus } = state;

  const focusSlice = (sliceId: ID) => setFocus('SLICE', sliceId);
  const focusCard = (cardId: ID) => setFocus('CARD', cardId);
  const focusLine = (lineId: ID) => setFocus('LINE', lineId);
  const focusJunction = (segmentId: ID) => setFocus('SEGMENT', segmentId);
  const clearFocus = () => setFocus(null, null);

  const value: OutlineContextValue = {
    ...state,
    focusSlice,
    focusCard,
    focusLine,
    focusJunction,
    clearFocus,
  };

  return (
    <OutlineContext.Provider value={value}>
      {children}
    </OutlineContext.Provider>
  );
}
