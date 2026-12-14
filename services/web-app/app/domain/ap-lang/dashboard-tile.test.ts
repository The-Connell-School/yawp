import { describe, expect, test } from 'bun:test';
import { AP_LANG_TILE_IMAGE_SRC, groupApLangDashboardTiles } from './dashboard-tile';

const types = [
  { id: 'tde', title: 'The Thesis-Driven Essay', kind: null },
  { id: 'syn', title: 'AP Lang: Synthesis Essay', kind: 'ap_lang_synthesis' },
  { id: 'act', title: 'ACT Writing Section', kind: 'act_writing' },
  { id: 'ra', title: 'AP Lang: Rhetorical Analysis Essay', kind: 'ap_lang_rhetorical_analysis' },
  { id: 'arg', title: 'AP Lang: Argument Essay', kind: 'ap_lang_argument' },
];

describe('groupApLangDashboardTiles', () => {
  test('flag on: one AP Lang tile, in the first AP type’s place, opening the homepage', () => {
    const tiles = groupApLangDashboardTiles(types, true);
    expect(tiles.map((t) => t.title)).toEqual([
      'The Thesis-Driven Essay',
      'AP Lang Essay Practice',
      'ACT Writing Section',
    ]);
    expect(tiles[1].homeHref).toBe('/app/ap-lang');
    expect(tiles[0].homeHref).toBeUndefined();
  });

  test('flag on: the AP Lang tile shows the AP Lang booklet art (Brian, Dec 11)', () => {
    const tiles = groupApLangDashboardTiles(types, true);
    expect(AP_LANG_TILE_IMAGE_SRC).toBe('/img/ap/ap-lang-tile.webp');
    expect(tiles[1].imageSrc).toBe(AP_LANG_TILE_IMAGE_SRC);
    expect(tiles[0].imageSrc).toBeUndefined();
  });

  test('flag off: every type keeps its own tile', () => {
    expect(groupApLangDashboardTiles(types, false)).toEqual(types);
  });
});
