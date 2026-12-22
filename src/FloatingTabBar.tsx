import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Dimensions,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import { C } from './theme';
import type { Tab } from './types';

type Props = {
  lang: string;
  tab: Tab;
  setTab: (tab: Tab) => void;
  labels: any;
  compact: boolean;
  onDragChange?: (active: boolean) => void;
};

export function FloatingTabBar({
  lang, tab, setTab, labels, compact, onDragChange,
}: Props) {
  const rtl = lang === 'ar';
  const tabs: Tab[] = ['home', 'training', 'library', 'nutrition', 'ai', 'more'];
  const icons: Record<Tab, string> = {
    home: '⌂',
    training: '↗',
    library: '▤',
    nutrition: '◈',
    ai: '✳',
    more: '•••',
  };

  const screen = Dimensions.get('window');
  const dockWidth = screen.width * 0.86;
  const dockHeight = 76;

  const [position, setPosition] = useState({
    left: (screen.width - dockWidth) / 2,
    top: Math.max(12, screen.height - 112),
  });
  const positionRef = useRef(position);
  const pan = useRef(new Animated.ValueXY()).current;
  const scale = useRef(new Animated.Value(1)).current;
  const [barWidth, setBarWidth] = useState(0);

  const holdingRef = useRef(false);
  const draggingRef = useRef(false);
  const suppressPressRef = useRef(false);
  const holdTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activePosition = useRef(
    new Animated.Value(rtl ? tabs.length - 1 - tabs.indexOf(tab) : tabs.indexOf(tab))
  ).current;
  const compactProgress = useRef(new Animated.Value(compact ? 1 : 0)).current;

  const onDragChangeRef = useRef(onDragChange);
  onDragChangeRef.current = onDragChange;

  const animateScale = (value: number) => {
    Animated.spring(scale, {
      toValue: value,
      speed: 22,
      bounciness: 8,
      useNativeDriver: true,
    }).start();
  };

  const beginHold = () => {
    if (holdingRef.current) return;
    holdingRef.current = true;
    suppressPressRef.current = true;
    animateScale(1.10);
    onDragChangeRef.current?.(true);
  };

  const finishInteraction = () => {
    if (holdTimer.current) clearTimeout(holdTimer.current);
    holdTimer.current = null;
    holdingRef.current = false;
    draggingRef.current = false;
    animateScale(1);
    onDragChangeRef.current?.(false);
  };

  const clamp = (value: number, min: number, max: number) =>
    Math.min(Math.max(value, min), max);

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_, gesture) =>
        holdingRef.current ||
        Math.abs(gesture.dx) > 5 ||
        Math.abs(gesture.dy) > 5,

      onPanResponderGrant: () => {
        if (holdTimer.current) clearTimeout(holdTimer.current);
        holdTimer.current = null;
        beginHold();
        draggingRef.current = true;
      },

      onPanResponderMove: (_, gesture) => {
        const base = positionRef.current;
        const left = clamp(
          base.left + gesture.dx,
          8,
          screen.width - dockWidth - 8
        );
        const top = clamp(
          base.top + gesture.dy,
          8,
          screen.height - dockHeight - 8
        );

        pan.setValue({
          x: left - base.left,
          y: top - base.top,
        });
      },

      onPanResponderRelease: (_, gesture) => {
        const base = positionRef.current;
        const next = {
          left: clamp(base.left + gesture.dx, 8, screen.width - dockWidth - 8),
          top: clamp(base.top + gesture.dy, 8, screen.height - dockHeight - 8),
        };

        positionRef.current = next;
        setPosition(next);
        pan.setValue({ x: 0, y: 0 });
        finishInteraction();
      },

      onPanResponderTerminate: () => {
        finishInteraction();
      },
    })
  ).current;

  useEffect(() => {
    const index = rtl ? tabs.length - 1 - tabs.indexOf(tab) : tabs.indexOf(tab);
    Animated.spring(activePosition, {
      toValue: index,
      speed: 18,
      bounciness: 7,
      useNativeDriver: false,
    }).start();
  }, [tab, rtl]);

  useEffect(() => {
    Animated.spring(compactProgress, {
      toValue: compact ? 1 : 0,
      speed: 20,
      bounciness: 5,
      useNativeDriver: false,
    }).start();
  }, [compact]);

  const height = compactProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [76, 56],
  });

  const labelOpacity = compactProgress.interpolate({
    inputRange: [0, 0.65, 1],
    outputRange: [1, 0, 0],
  });

  const labelHeight = compactProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [13, 0],
  });

  const itemWidth = Math.max(0, (barWidth - 14) / tabs.length);
  const capsuleX = activePosition.interpolate({
    inputRange: [0, tabs.length - 1],
    outputRange: [0, itemWidth * (tabs.length - 1)],
  });

  return (
    <Animated.View
      {...panResponder.panHandlers}
      onTouchStart={() => {
        if (holdTimer.current) clearTimeout(holdTimer.current);
        holdTimer.current = setTimeout(beginHold, 220);
      }}
      onTouchEnd={() => {
        if (!draggingRef.current) finishInteraction();
        setTimeout(() => {
          suppressPressRef.current = false;
        }, 450);
      }}
      onTouchCancel={finishInteraction}
      style={{
        position: 'absolute',
        left: position.left,
        top: position.top,
        width: dockWidth,
        height,
        zIndex: 100,
        elevation: 20,
        transform: [
          { translateX: pan.x },
          { translateY: pan.y },
          { scale },
        ],
      }}
    >
      <View
        style={{
          flex: 1,
          borderRadius: 27,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: 'rgba(220,245,226,0.24)',
          backgroundColor: 'rgba(13,19,15,0.72)',
          shadowColor: '#A5F36B',
          shadowOpacity: 0.20,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 5 },
        }}
      >
        <BlurView
          intensity={85}
          tint="dark"
          style={StyleSheet.absoluteFillObject}
        />

        <View
          pointerEvents="none"
          style={{
            ...StyleSheet.absoluteFillObject,
            borderTopWidth: 1,
            borderTopColor: 'rgba(255,255,255,0.20)',
            backgroundColor: 'rgba(255,255,255,0.025)',
          }}
        />

        <View
          onLayout={(event) => setBarWidth(event.nativeEvent.layout.width)}
          style={{
            flex: 1,
            flexDirection: rtl ? 'row-reverse' : 'row',
            alignItems: 'center',
            paddingHorizontal: 7,
            paddingVertical: 5,
          }}
        >
          {itemWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: 7,
                top: 5,
                bottom: 5,
                width: itemWidth,
                borderRadius: 21,
                backgroundColor: 'rgba(165,243,107,0.15)',
                borderWidth: 1,
                borderColor: 'rgba(190,255,160,0.48)',
                transform: [{ translateX: capsuleX }],
              }}
            />
          )}

          {tabs.map((key) => {
            const active = tab === key;

            return (
              <Pressable
                key={key}
                onPress={() => {
                  if (suppressPressRef.current) {
                    suppressPressRef.current = false;
                    return;
                  }
                  setTab(key);
                }}
                style={{
                  flex: 1,
                  height: '100%',
                  alignItems: 'center',
                  justifyContent: 'center',
                  borderRadius: 21,
                  gap: 2,
                }}
              >
                <Text
                  style={{
                    color: active ? C.green : '#A0AAA3',
                    fontSize: compact ? 21 : 20,
                    fontWeight: '800',
                  }}
                >
                  {icons[key]}
                </Text>

                <Animated.Text
                  numberOfLines={1}
                  style={{
                    color: active ? '#F2F4F2' : '#A0AAA3',
                    fontSize: 9,
                    fontWeight: active ? '800' : '600',
                    opacity: labelOpacity,
                    height: labelHeight,
                    overflow: 'hidden',
                  }}
                >
                  {labels[key]}
                </Animated.Text>
              </Pressable>
            );
          })}
        </View>
      </View>
    </Animated.View>
  );
}
