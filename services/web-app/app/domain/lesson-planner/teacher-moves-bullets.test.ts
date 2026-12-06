import { describe, expect, test } from 'bun:test';
import { bulletTeacherMoves } from './teacher-moves-bullets';

describe('bulletTeacherMoves (Kevin, Dec 6: "Bullet teacher moves")', () => {
  test('each sentence of a prose paragraph becomes a bullet', () => {
    expect(
      bulletTeacherMoves(
        'Teach this directly — one idea at a time, in the order below. This is what students need to read pp. 1–10 without getting lost.'
      )
    ).toBe(
      '- Teach this directly — one idea at a time, in the order below.\n- This is what students need to read pp. 1–10 without getting lost.'
    );
  });

  test('a bold subheading stays a subheading, and its list stays a list', () => {
    const moves = '**Who wrote it and when**\n\n- Ray Bradbury published it in 1953.\n- He was 33.';
    expect(bulletTeacherMoves(moves)).toBe(moves);
  });

  test('a labelled paragraph is one bullet, label first', () => {
    expect(
      bulletTeacherMoves(
        '**Quick check (3 min):** Everyone answers at once. If most miss it, reteach it.\n\n**Leave on the board:** *What does a society gain by burning books?*'
      )
    ).toBe(
      '- **Quick check (3 min):** Everyone answers at once. If most miss it, reteach it.\n- **Leave on the board:** *What does a society gain by burning books?*'
    );
  });

  test('a lead-in to a list stays as it is', () => {
    const moves = 'A few options for how to run it:\n\n- Read it aloud yourself.\n- Popcorn reading.';
    expect(bulletTeacherMoves(moves)).toBe(moves);
  });

  test('quotes, tables and code are left alone', () => {
    const moves = '> ***"Say this aloud to the class, word for word."***\n\n| a | b |\n|---|---|\n| 1 | 2 |';
    expect(bulletTeacherMoves(moves)).toBe(moves);
  });
});
