import { Box, Row, Style, Text } from '@meonode/canvas';
import { render } from '../render';

export function nytWordleImage(word: string) {
  const center = Style.Align.Center;
  return render(
    [
      Box({
        width: 360,
        backgroundColor: '#121213',
        padding: 20,
        gap: 14,
        alignItems: center,
        children: [
          Row({
            gap: 5,
            children: [...word.toUpperCase()].map((letter) =>
              Box({
                width: 60,
                height: 60,
                backgroundColor: '#538d4e',
                alignItems: center,
                justifyContent: Style.Justify.Center,
                children: [
                  Text(letter, {
                    fontFamily: 'Inter',
                    fontWeight: 'bold',
                    fontSize: 34,
                    color: '#ffffff',
                  }),
                ],
              }),
            ),
          }),
        ],
      }),
    ],
    { scale: 2 },
  );
}
