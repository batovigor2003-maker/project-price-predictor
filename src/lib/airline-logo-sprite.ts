export const airlineLogoSprite = '/airlines/directory-3x.webp';

// Tiles in the bundled Aviasales logo image, in row order, using logical CSS pixels for the 3× asset.
const columns = 10;
const tileSize = 24;
const tileInset = 2;
const codes = [
  '2S', '3F', '3U', '4G', '4S', '5G', '5N', '6R', '7R', '9G',
  'A4', 'A9', 'AH', 'AT', 'B2', 'BA', 'BJ', 'C6', 'CA', 'CZ',
  'D2', 'DP', 'DV', 'EK', 'EO', 'ET', 'EU', 'EY', 'FG', 'FR',
  'FV', 'FZ', 'G9', 'GF', 'GS', 'HH', 'HU', 'HY', 'HZ', 'I8',
  'IO', 'J2', 'J9', 'JD', 'JS', 'JU', 'KC', 'KN', 'KV', 'LH',
  'MS', 'MU', 'N4', 'NE', 'PC', 'PI', 'QR', 'R3', 'R8', 'RB',
  'RJ', 'RT', 'S7', 'SM', 'SU', 'SV', 'SZ', 'TC', 'TK', 'U2',
  'U6', 'UJ', 'UT', 'VF', 'VJ', 'VN', 'W5', 'W6', 'WY', 'WZ',
  'Y7', 'YC', 'YK', 'ZF',
];
const tiles = new Map(codes.map((code, index) => [code, index]));

export function airlineLogoTile(code: string) {
  const index = tiles.get(code);
  if (index === undefined) return;
  return {
    backgroundImage: `url(${airlineLogoSprite})`,
    backgroundPosition: `${-(index % columns) * tileSize - tileInset}px ${-Math.floor(index / columns) * tileSize - tileInset}px`,
    backgroundSize: `${columns * tileSize}px auto`,
  };
}
