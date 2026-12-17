import type { Lang } from '../config';
import type { Dictionary } from './types';
import en from './en';
import bn from './bn';
import hi from './hi';
import es from './es';
import id from './id';
import pt from './pt';
import ru from './ru';

const dictionaries: Record<Lang, Dictionary> = { en, bn, hi, es, id, pt, ru };

export default dictionaries;
