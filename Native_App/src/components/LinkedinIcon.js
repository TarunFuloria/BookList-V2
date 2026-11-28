import React from 'react';
import Svg, { Path } from 'react-native-svg';

export const LinkedinIcon = ({ size = 16, color = '#0A66C2' }) => (
  <Svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={2}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <Path d="M16 8a6 6 0 0 1 6 6v7h-4v-7a2 2 0 0 0-2-2 2 2 0 0 0-2 2v7h-4v-7a6 6 0 0 1 6-6z" />
    <Path d="M2 9h4v12H2z" />
    <Path d="M4 4a2 2 0 1 0 0 4 2 2 0 0 0 0-4z" />
  </Svg>
);

export const Linkedin = LinkedinIcon;
export default LinkedinIcon;
