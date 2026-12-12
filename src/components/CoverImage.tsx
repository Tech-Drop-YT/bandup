import { useState } from "react";
import { Image, StyleSheet, View, type ImageSourcePropType } from "react-native";

/**
 * A photo that fills its parent and crops like CSS `object-fit: cover`.
 * The box is measured and the Image gets plain numbers, so it can't fall back
 * to the photo's own pixel size (which showed only a blurry corner on Android).
 */
export function CoverImage({ source }: { source: ImageSourcePropType }) {
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  return (
    <View
      pointerEvents="none"
      style={StyleSheet.absoluteFill}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (!size || size.width !== width || size.height !== height) setSize({ width, height });
      }}
    >
      {size ? <Image source={source} style={{ width: size.width, height: size.height }} resizeMode="cover" /> : null}
    </View>
  );
}
