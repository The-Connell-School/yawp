import { describe, expect, test } from 'bun:test';
import { celebrationSoundData } from './assignment-celebration-sound.server';

function form(entries: Array<[string, string]>) {
  const fd = new FormData();
  for (const [key, value] of entries) fd.append(key, value);
  return fd;
}

describe('celebrationSoundData', () => {
  test('writes nothing when the form has no switch, so the stored value (or the default, on) stands', () => {
    expect(celebrationSoundData(form([]))).toEqual({});
  });

  test('reads the switch when the builder sends it', () => {
    expect(
      celebrationSoundData(form([['celebrationSoundEnabled', 'false']]))
    ).toEqual({ celebrationSoundEnabled: false });
    expect(
      celebrationSoundData(form([['celebrationSoundEnabled', 'true']]))
    ).toEqual({ celebrationSoundEnabled: true });
    expect(
      celebrationSoundData(form([['celebrationSoundEnabled', 'on']]))
    ).toEqual({ celebrationSoundEnabled: true });
  });

  test('the last value wins, and anything unreadable leaves the sound on', () => {
    expect(
      celebrationSoundData(
        form([
          ['celebrationSoundEnabled', 'true'],
          ['celebrationSoundEnabled', 'false'],
        ])
      )
    ).toEqual({ celebrationSoundEnabled: false });
    expect(
      celebrationSoundData(form([['celebrationSoundEnabled', 'maybe']]))
    ).toEqual({ celebrationSoundEnabled: true });
  });
});
