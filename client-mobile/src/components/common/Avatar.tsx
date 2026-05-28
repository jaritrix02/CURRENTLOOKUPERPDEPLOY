import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { colors } from '../../theme/colors';
import { typography } from '../../theme/typography';
import { getInitials } from '../../utils/formatters';

interface AvatarProps { name: string; uri?: string; size?: number; }

const Avatar: React.FC<AvatarProps> = ({ name, uri, size = 40 }) => {
  const initials = getInitials(name);
  const fontSize = size * 0.36;

  if (uri) {
    return (
      <Image
        source={{ uri }}
        style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: colors.border }}
        accessibilityLabel={`Avatar of ${name}`}
      />
    );
  }

  const seed = name.charCodeAt(0) % 5;
  const bgColors = [colors.primary, colors.accent, colors.success, colors.warning, colors.info];

  return (
    <View style={[styles.container, { width: size, height: size, borderRadius: size / 2, backgroundColor: bgColors[seed] }]}>
      <Text style={[styles.initials, { fontSize }]}>{initials}</Text>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { alignItems: 'center', justifyContent: 'center' },
  initials: { fontFamily: typography.fonts.subheading, color: colors.text.inverse },
});

export default React.memo(Avatar);
