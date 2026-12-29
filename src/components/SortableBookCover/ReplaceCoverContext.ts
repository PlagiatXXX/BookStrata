import { createContext } from 'react';
import type { Book } from '@/types';

export const ReplaceCoverContext = createContext<((book: Book) => void) | null>(null);
