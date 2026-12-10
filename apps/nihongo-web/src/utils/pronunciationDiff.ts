export type TranscriptDiffKind = 'match' | 'substitution' | 'missing' | 'extra';

export interface TranscriptDiffOperation {
  kind: TranscriptDiffKind;
  expected: string;
  recognized: string;
}

export interface TranscriptDifference {
  kind: Exclude<TranscriptDiffKind, 'match'>;
  expected: string;
  recognized: string;
}

function normalizeTranscript(text: string): string[] {
  return [...text.normalize('NFKC').toLowerCase().replace(/[\s、。,.!?！？・「」『』（）()]+/gu, '')];
}

function toHiragana(character: string): string {
  const codePoint = character.codePointAt(0) ?? 0;
  return codePoint >= 0x30a1 && codePoint <= 0x30f6
    ? String.fromCodePoint(codePoint - 0x60)
    : character;
}

export function compareJapaneseTranscript(
  expectedText: string,
  recognizedText: string,
): TranscriptDiffOperation[] {
  const expected = normalizeTranscript(expectedText);
  const recognized = normalizeTranscript(recognizedText);
  const expectedForComparison = expected.map(toHiragana);
  const recognizedForComparison = recognized.map(toHiragana);
  const rows = expected.length + 1;
  const columns = recognized.length + 1;

  if (rows * columns > 250_000) {
    return [
      ...expected.map((character) => ({
        kind: 'missing' as const,
        expected: character,
        recognized: '',
      })),
      ...recognized.map((character) => ({
        kind: 'extra' as const,
        expected: '',
        recognized: character,
      })),
    ];
  }

  const directions = new Uint8Array(rows * columns);
  let previousCosts = new Uint32Array(columns);
  let currentCosts = new Uint32Array(columns);

  for (let column = 1; column < columns; column += 1) {
    previousCosts[column] = column;
    directions[column] = 3;
  }

  for (let row = 1; row < rows; row += 1) {
    currentCosts[0] = row;
    directions[row * columns] = 2;

    for (let column = 1; column < columns; column += 1) {
      const index = row * columns + column;
      if (expectedForComparison[row - 1] === recognizedForComparison[column - 1]) {
        currentCosts[column] = previousCosts[column - 1];
        directions[index] = 1;
        continue;
      }

      const substitutionCost = previousCosts[column - 1] + 1;
      const deletionCost = previousCosts[column] + 1;
      const insertionCost = currentCosts[column - 1] + 1;
      if (substitutionCost <= deletionCost && substitutionCost <= insertionCost) {
        currentCosts[column] = substitutionCost;
        directions[index] = 1;
      } else if (deletionCost <= insertionCost) {
        currentCosts[column] = deletionCost;
        directions[index] = 2;
      } else {
        currentCosts[column] = insertionCost;
        directions[index] = 3;
      }
    }

    [previousCosts, currentCosts] = [currentCosts, previousCosts];
  }

  const operations: TranscriptDiffOperation[] = [];
  let row = expected.length;
  let column = recognized.length;

  while (row > 0 || column > 0) {
    const direction = directions[row * columns + column];
    if (direction === 1 && row > 0 && column > 0) {
      const expectedCharacter = expected[row - 1];
      const recognizedCharacter = recognized[column - 1];
      operations.push({
        kind:
          expectedForComparison[row - 1] === recognizedForComparison[column - 1]
            ? 'match'
            : 'substitution',
        expected: expectedCharacter,
        recognized: recognizedCharacter,
      });
      row -= 1;
      column -= 1;
    } else if (direction === 2 && row > 0) {
      operations.push({ kind: 'missing', expected: expected[row - 1], recognized: '' });
      row -= 1;
    } else {
      operations.push({ kind: 'extra', expected: '', recognized: recognized[column - 1] });
      column -= 1;
    }
  }

  return operations.reverse();
}

export function groupTranscriptDifferences(
  operations: TranscriptDiffOperation[],
): TranscriptDifference[] {
  const groups: TranscriptDifference[] = [];
  for (const operation of operations) {
    if (operation.kind === 'match') continue;
    const previous = groups[groups.length - 1];
    if (previous?.kind === operation.kind) {
      previous.expected += operation.expected;
      previous.recognized += operation.recognized;
    } else {
      groups.push({
        kind: operation.kind,
        expected: operation.expected,
        recognized: operation.recognized,
      });
    }
  }
  return groups;
}
