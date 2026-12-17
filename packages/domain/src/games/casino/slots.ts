const THREE_OF_A_KIND_PAYOUTS: Record<string, number> = {
  '💎💎💎': 60,
  '7️⃣7️⃣7️⃣': 30,
  '⭐⭐⭐': 20,
  '🔔🔔🔔': 15,
  '🍇🍇🍇': 10,
  '🍊🍊🍊': 8,
  '🍋🍋🍋': 6,
  '🍒🍒🍒': 4,
};

const ANY_TWO_MULTIPLIER = 2;

export function calculatePayout(result: string[]): {
  multiplier: number;
  winType: string;
} {
  if (result.length !== 3) {
    return { multiplier: 0, winType: 'Sem prêmio' };
  }

  const resultString = result.join('');
  const threePayout = THREE_OF_A_KIND_PAYOUTS[resultString];
  if (threePayout !== undefined) {
    return { multiplier: threePayout, winType: resultString };
  }

  if (
    result[0] === result[1] ||
    result[1] === result[2] ||
    result[0] === result[2]
  ) {
    return { multiplier: ANY_TWO_MULTIPLIER, winType: 'Dois iguais' };
  }

  return { multiplier: 0, winType: 'Sem prêmio' };
}
