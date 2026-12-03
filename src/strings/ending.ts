/** Texts of the docking, the ending screen and the region titles. */

export const ENDING = {
  skip: 'Skip',
  headline: 'You made it!',
  docked: 'Docked at the Spaceport',
  flights: (n: number) => (n === 1 ? 'flight' : 'flights'),
  flown: 'flown in all',
  coins: 'coins earned',
  route: 'Every region crossed',
  beyondTag: 'Unlocked',
  beyondTitle: 'Beyond',
  beyondText: 'The world goes on forever now. How far can you fly?',
  keepFlying: 'Keep flying',
};

export const REGION_TITLE = {
  newRegion: 'New region!',
  beyond: 'Beyond',
  bonus: (coins: string) => `+${coins}`,
};
