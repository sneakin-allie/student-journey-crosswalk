// Unified data for the app: raw seed files → unify() (rules M1–M10).
import { unify } from '../lib/unify';
import { RAW_DATA } from './raw';

export const DATA = unify(RAW_DATA);
