import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { lightTheme, darkTheme } from '../utils/theme';

interface DataSourceBadgeProps {
  source?: 'manual' | 'google_fit';
  isDarkMode?: boolean;
  size?: 'small' | 'medium';
}

export default function DataSourceBadge({ 
  source = 'manual', 
  isDarkMode = false,
  size = 'small' 
}: DataSourceBadgeProps) {
  const theme = isDarkMode ? darkTheme : lightTheme;
  
  const isGoogleFit = source === 'google_fit';
  
  const badgeStyles = [
    styles.badge,
    size === 'medium' && styles.badgeMedium,
    {
      backgroundColor: isGoogleFit ? '#4285F4' : theme.textSecondary,
    }
  ];
  
  const textStyles = [
    styles.badgeText,
    size === 'medium' && styles.badgeTextMedium,
    { color: '#ffffff' }
  ];
  
  const iconStyles = [
    styles.badgeIcon,
    size === 'medium' && styles.badgeIconMedium,
  ];

  return (
    <View style={badgeStyles}>
      <Text style={iconStyles}>
        {isGoogleFit ? '🏃‍♂️' : '✏️'}
      </Text>
      <Text style={textStyles}>
        {isGoogleFit ? 'Google Fit' : '手动'}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 8,
    alignSelf: 'flex-start',
  },
  badgeMedium: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 10,
  },
  badgeText: {
    fontSize: 10,
    fontWeight: '600',
    marginLeft: 2,
  },
  badgeTextMedium: {
    fontSize: 12,
    marginLeft: 4,
  },
  badgeIcon: {
    fontSize: 8,
  },
  badgeIconMedium: {
    fontSize: 10,
  },
});