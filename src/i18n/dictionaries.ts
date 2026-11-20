import type { Locale } from "./config";
import { ar } from "./dict/ar";
import { de } from "./dict/de";
import { type Dict, en } from "./dict/en";
import { es } from "./dict/es";
import { fr } from "./dict/fr";
import { it } from "./dict/it";
import { pt } from "./dict/pt";
import { ru } from "./dict/ru";
import { tr } from "./dict/tr";

export const DICTIONARIES: Record<Locale, Dict> = { en, it, es, pt, tr, ru, de, fr, ar };
export type { Dict };
