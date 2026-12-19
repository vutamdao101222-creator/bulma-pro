import React from 'react';
import {Defs, G, LinearGradient, Path, Stop, Svg} from 'react-native-svg';

const PIECE_PATH = 'M 8.45 3.5 L 47.87 3.5 A 48 48 0 0 1 36.33 31.38 Z';

export function StaticEmblem({size = 58}: {size?: number}) {
  return (
    <Svg width={size} height={size} viewBox="-55 -55 110 110">
      <Defs>
        <LinearGradient id="lumiasBrandOrange" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#ffac19" />
          <Stop offset="1" stopColor="#ff7600" />
        </LinearGradient>
      </Defs>
      {Array.from({length: 8}).map((_, index) => (
        <G key={index} rotation={index * 45}>
          <Path d={PIECE_PATH} fill="url(#lumiasBrandOrange)" />
        </G>
      ))}
    </Svg>
  );
}

export function Wordmark({width = 184}: {width?: number}) {
  return (
    <Svg width={width} height={Math.round(width * 0.129)} viewBox="0 0 256 33">
      <G
        fill="none"
        stroke="#111111"
        strokeWidth="6.2"
        strokeLinecap="round"
        strokeLinejoin="round">
        <Path d="M5 5 V22 Q5 28 12 28 H41" />
        <Path d="M51 5 V18 Q51 28 62 28 H78 Q91 28 91 18 V5" />
        <Path d="M102 28 V7 Q102 3 105 6 L124 26 Q126 29 129 26 L148 6 Q151 3 151 7 V28" />
        <Path d="M163 5 V28" />
        <Path d="M175 28 L193 6 Q195 3 198 6 L215 28" />
        <Path d="M251 5 H228 Q221 5 221 11 Q221 17 228 17 H244 Q251 17 251 22 Q251 28 244 28 H222" />
      </G>
    </Svg>
  );
}
