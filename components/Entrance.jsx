import React, { useEffect, useRef } from 'react';
import { Animated, AccessibilityInfo } from 'react-native';
export default function Entrance({ children, style }) {
  const opacity = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    let mounted = true;
    let animation;
    AccessibilityInfo.isReduceMotionEnabled().then(reduced => {
      if (!mounted || reduced) return;
      opacity.setValue(0);
      animation = Animated.timing(opacity, { toValue: 1, duration: 240, useNativeDriver: true });
      animation.start();
    }).catch(() => {});
    return () => { mounted = false; animation?.stop(); };
  }, [opacity]);
  return <Animated.View style={[style, { opacity }]}>{children}</Animated.View>;
}
