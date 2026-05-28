import React from 'react';
import { View, StyleSheet, Animated } from 'react-native';
import { colors } from '../../theme/colors';
import { spacing, borderRadius } from '../../theme/spacing';

interface SkeletonCardProps { lines?: number; hasImage?: boolean; }

const SkeletonLine: React.FC<{ width?: string | number; height?: number }> = ({ width = '100%', height = 14 }) => {
  const opacity = React.useRef(new Animated.Value(0.3)).current;
  React.useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.3, duration: 800, useNativeDriver: true }),
      ])
    );
    anim.start();
    return () => anim.stop();
  }, [opacity]);
  return (
    <Animated.View style={[styles.line, { width: width as number, height, opacity }]} />
  );
};

const SkeletonCard: React.FC<SkeletonCardProps> = ({ lines = 3, hasImage = false }) => (
  <View style={styles.card}>
    {hasImage && <SkeletonLine height={120} />}
    <View style={styles.content}>
      <SkeletonLine width="60%" height={18} />
      {Array.from({ length: lines - 1 }).map((_, i) => (
        <SkeletonLine key={i} width={i % 2 === 0 ? '100%' : '75%'} />
      ))}
    </View>
  </View>
);

const styles = StyleSheet.create({
  card: { backgroundColor: colors.surface, borderRadius: borderRadius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.border, marginBottom: spacing.md },
  content: { padding: spacing.base, gap: spacing.sm },
  line: { backgroundColor: colors.border, borderRadius: borderRadius.sm },
});

export default SkeletonCard;
