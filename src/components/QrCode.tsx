import { useMemo } from 'react';
import Svg, { Path, Rect } from 'react-native-svg';

import { qrMatrix } from '../sync/qr';
import { colors } from '../theme/tokens';

interface QrCodeProps {
  value: string;
  size: number;
}

/** The household QR. One path, dark modules on white, 4-module quiet zone. */
export function QrCode({ value, size }: QrCodeProps) {
  const { d, n } = useMemo(() => {
    const m = qrMatrix(value);
    let path = '';
    m.forEach((row, r) => row.forEach((dark, c) => {
      if (dark) path += `M${c + 4} ${r + 4}h1v1h-1z`;
    }));
    return { d: path, n: m.length + 8 };
  }, [value]);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${n} ${n}`} accessibilityLabel="Household QR code">
      <Rect width={n} height={n} fill={colors.surface} />
      <Path d={d} fill={colors.ink} />
    </Svg>
  );
}
