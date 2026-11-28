import React, { useState } from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';
import { resolvePhotoUrl } from '../utils/constants';

export const Avatar = ({
  photo,
  name = 'User',
  size = 28,
  backgroundColor,
  textColor,
  style,
  textStyle,
  isOwner = false,
  ownerBorderColor,
  borderWidth = 1.5,
  borderColor
}) => {
  const [loadError, setLoadError] = useState(false);
  const photoUrl = resolvePhotoUrl(photo);
  const initial = (name || 'U').trim().charAt(0).toUpperCase();

  const radius = Math.round(size / 2);
  const fontSize = Math.max(9, Math.round(size * 0.4));

  const finalBorderColor = borderColor || (isOwner ? (ownerBorderColor || '#10B981') : 'transparent');
  const finalBorderWidth = isOwner || borderColor ? borderWidth : 0;

  return (
    <View
      style={[
        styles.avatarContainer,
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: backgroundColor || '#10B981',
          borderColor: finalBorderColor,
          borderWidth: finalBorderWidth,
        },
        style
      ]}
    >
      {photoUrl && !loadError ? (
        <Image
          source={{ uri: photoUrl }}
          style={[styles.avatarImage, { width: '100%', height: '100%', borderRadius: radius }]}
          resizeMode="cover"
          onError={() => setLoadError(true)}
        />
      ) : (
        <Text
          style={[
            styles.avatarText,
            {
              fontSize,
              color: textColor || '#FFFFFF'
            },
            textStyle
          ]}
        >
          {initial}
        </Text>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  avatarContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarImage: {
    width: '100%',
    height: '100%',
  },
  avatarText: {
    fontWeight: '700',
  }
});
export default Avatar;
