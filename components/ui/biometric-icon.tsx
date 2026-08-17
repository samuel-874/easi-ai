import React from 'react';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';

interface BiometricIconProps {
  type: string;
  size?: number;
  color?: string;
}

export function BiometricIcon({ type, size = 24, color }: BiometricIconProps) {
  const normalizedType = type.toLowerCase();

  if (normalizedType.includes('face')) {
    return <MaterialCommunityIcons name="face-recognition" size={size} color={color} />;
  } else if (normalizedType.includes('finger') || normalizedType.includes('touch')) {
    return <Ionicons name="finger-print" size={size} color={color} />;
  } else if (normalizedType.includes('iris')) {
    return <MaterialCommunityIcons name="eye-outline" size={size} color={color} />;
  } else {
    return <Ionicons name="finger-print" size={size} color={color} />;
  }
}
