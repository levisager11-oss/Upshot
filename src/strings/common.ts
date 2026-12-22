/** Names used on several screens. Screens keep their own texts in their own file in this folder. */
import type { AreaId, BodyId, LayerId, PartId, RegionId, TrackId } from '../core/types';
import { L } from './lang';

export const GAME_TITLE = 'Upshot';

export const REGION_NAMES: Record<RegionId, string> = L({
  en: { meadows: 'Meadows', coast: 'Coast', desert: 'Desert Canyons', mountains: 'Snowy Mountains', city: 'Night City', spaceport: 'Spaceport' },
  de: { meadows: 'Wiesen', coast: 'Küste', desert: 'Wüstenschluchten', mountains: 'Schneeberge', city: 'Nachtstadt', spaceport: 'Raumhafen' },
});

/** The same in one word, for small panels. */
export const REGION_SHORT: Record<RegionId, string> = L({
  en: { meadows: 'Meadows', coast: 'Coast', desert: 'Desert', mountains: 'Snow', city: 'City', spaceport: 'Port' },
  de: { meadows: 'Wiesen', coast: 'Küste', desert: 'Wüste', mountains: 'Berge', city: 'Stadt', spaceport: 'Hafen' },
});

/** The areas with a mission list: the regions, and Orbit. */
export const AREA_NAMES: Record<AreaId, string> = { ...REGION_NAMES, orbit: L({ en: 'Orbit', de: 'Orbit' }) };

export const LAYER_NAMES: Record<LayerId, string> = L({
  en: { low: 'Low', mid: 'Middle', high: 'High' },
  de: { low: 'Unten', mid: 'Mitte', high: 'Oben' },
});

export const TRACK_NAMES: Record<TrackId, string> = L({
  en: { catapult: 'Catapult', engine: 'Engine', tank: 'Tank', wings: 'Wings', fins: 'Fins', hull: 'Hull', magnet: 'Magnet', value: 'Coin value' },
  de: { catapult: 'Katapult', engine: 'Triebwerk', tank: 'Tank', wings: 'Flügel', fins: 'Flossen', hull: 'Rumpf', magnet: 'Magnet', value: 'Münzwert' },
});

export const TRACK_BLURBS: Record<TrackId, string> = L({
  en: {
    catapult: 'Leave the catapult faster.',
    engine: 'Stronger boost.',
    tank: 'More fuel to burn.',
    wings: 'Glide farther.',
    fins: 'Turn the nose quicker.',
    hull: 'Keep more speed when you skip.',
    magnet: 'Pull pickups from farther away.',
    value: 'Every coin is worth more.',
  },
  de: {
    catapult: 'Schneller vom Katapult.',
    engine: 'Stärkerer Schub.',
    tank: 'Mehr Treibstoff.',
    wings: 'Weiter gleiten.',
    fins: 'Die Nase dreht schneller.',
    hull: 'Mehr Tempo beim Hüpfen.',
    magnet: 'Zieht Sachen von weiter her an.',
    value: 'Jede Münze ist mehr wert.',
  },
});

export const BODY_NAMES: Record<BodyId, string> = L({
  en: { tincan: 'Tin Can', kite: 'Kite', dart: 'Dart', pebble: 'Pebble', anvil: 'Anvil', comet: 'Comet', shuttle: 'Shuttle' },
  de: { tincan: 'Blechdose', kite: 'Drachen', dart: 'Pfeil', pebble: 'Kiesel', anvil: 'Amboss', comet: 'Komet', shuttle: 'Raumgleiter' },
});

export const BODY_BLURBS: Record<BodyId, string> = L({
  en: {
    tincan: 'Does a bit of everything.',
    kite: 'Big wings. Floats far, weak engine.',
    dart: 'Strong engine and a big tank. Falls like a stone.',
    pebble: 'Skips like nothing else, and every skip puts fuel back in the tank.',
    anvil: 'Huge tank and heavy. Needs a strong catapult.',
    comet: 'Slim and slippery. Its engine keeps its power up in the thin air.',
    shuttle: 'A space plane: glides well, and in space it burns half the fuel.',
  },
  de: {
    tincan: 'Kann von allem ein bisschen.',
    kite: 'Grosse Flügel. Schwebt weit, schwaches Triebwerk.',
    dart: 'Starkes Triebwerk, grosser Tank. Fällt wie ein Stein.',
    pebble: 'Hüpft wie kein anderer, und jeder Hüpfer füllt den Tank etwas auf.',
    anvil: 'Riesiger Tank und schwer. Braucht ein starkes Katapult.',
    comet: 'Schlank und windschnittig. Das Triebwerk bleibt auch in dünner Luft stark.',
    shuttle: 'Ein Raumflugzeug: gleitet gut und braucht im All nur halb so viel Treibstoff.',
  },
});

export const PART_NAMES: Record<PartId, string> = L({
  en: { booster: 'Booster', chute: 'Parachute', floats: 'Floats', sparetank: 'Spare tank', afterburner: 'Afterburner', scoop: 'Ram scoop', solar: 'Solar wings', shield: 'Shield' },
  de: { booster: 'Zusatzrakete', chute: 'Fallschirm', floats: 'Schwimmer', sparetank: 'Reservetank', afterburner: 'Nachbrenner', scoop: 'Lufthutze', solar: 'Solarflügel', shield: 'Schutzschild' },
});

export const PART_BLURBS: Record<PartId, string> = L({
  en: {
    booster: 'Fires by itself off the catapult for a free push, then drops off.',
    chute: 'Saves one crash per flight: you bounce on instead of tumbling.',
    floats: 'Skips off the water lose almost no speed and hop up. Land skips are worse.',
    sparetank: 'Lots more fuel, burnt first. When it is empty it drops off and you fly lighter.',
    afterburner: 'A much stronger boost that burns fuel much faster.',
    scoop: 'Every boost ring puts fuel back, and fuel cans give half as much again.',
    solar: 'Fills the tank slowly while the engine is off. Faster high up.',
    shield: 'Rocks bounce off without slowing you, and steep landings still skip.',
  },
  de: {
    booster: 'Zündet von selbst nach dem Abschuss für einen Gratis-Schub und fällt dann ab.',
    chute: 'Rettet einen Absturz pro Flug: Du hüpfst weiter, statt zu überschlagen.',
    floats: 'Hüpfer übers Wasser kosten kaum Tempo und springen hoch. An Land hüpfst du schlechter.',
    sparetank: 'Viel mehr Treibstoff, der zuerst verbrennt. Leer fällt er ab und du fliegst leichter.',
    afterburner: 'Viel stärkerer Schub, der viel schneller Treibstoff frisst.',
    scoop: 'Jeder Schubring gibt Treibstoff zurück, und Kanister geben die Hälfte mehr.',
    solar: 'Füllt den Tank langsam, solange das Triebwerk aus ist. Weiter oben schneller.',
    shield: 'Felsen prallen ab, ohne dich zu bremsen, und steile Landungen hüpfen noch.',
  },
});
