/** Texts of the docking, the ending screen and the region titles. */
import { L } from './lang';

export const ENDING = L({
  en: {
    skip: 'Skip',
    headline: 'You made it!',
    docked: 'Docked at the Spaceport',
    flights: (n: number): string => (n === 1 ? 'flight' : 'flights'),
    flown: 'flown in all',
    coins: 'coins earned',
    route: 'Every region crossed',
    beyondTag: 'Unlocked',
    beyondTitle: 'Beyond',
    beyondText: 'The world goes on forever now, and the Sky Gate is open. How far can you fly?',
    keepFlying: 'Keep flying',
    // The Orbit Station (2.0).
    stationHeadline: 'Welcome aboard!',
    stationDocked: 'Docked at the Orbit Station',
    stationRoute: 'All the way to orbit',
    stationTitle: 'Deep orbit',
    stationText: 'The station tops up your tank whenever you pass. Space goes on forever: how far can you go?',
  },
  de: {
    skip: 'Überspringen',
    headline: 'Geschafft!',
    docked: 'Am Raumhafen angedockt',
    flights: (n: number) => (n === 1 ? 'Flug' : 'Flüge'),
    flown: 'insgesamt geflogen',
    coins: 'Münzen verdient',
    route: 'Jedes Gebiet durchquert',
    beyondTag: 'Freigeschaltet',
    beyondTitle: 'Jenseits',
    beyondText: 'Die Welt geht jetzt endlos weiter, und das Himmelstor ist offen. Wie weit fliegst du?',
    keepFlying: 'Weiterfliegen',
    stationHeadline: 'Willkommen!',
    stationDocked: 'An der Orbitalstation angedockt',
    stationRoute: 'Bis hinauf in den Orbit',
    stationTitle: 'Tiefer Orbit',
    stationText: 'Die Station füllt deinen Tank bei jedem Vorbeiflug. Das All ist endlos: Wie weit kommst du?',
  },
});

export const REGION_TITLE = L({
  en: {
    newRegion: 'New region!',
    beyond: 'Beyond',
    bonus: (coins: string) => `+${coins}`,
    orbit: 'Orbit',
    space: 'Space',
  },
  de: {
    newRegion: 'Neues Gebiet!',
    beyond: 'Jenseits',
    bonus: (coins: string) => `+${coins}`,
    orbit: 'Orbit',
    space: 'Weltall',
  },
});
