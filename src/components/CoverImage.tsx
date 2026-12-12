import { Image, Platform, StyleSheet, type ImageSourcePropType } from "react-native";

/**
 * A photo that fills its parent and crops like CSS `object-fit: cover`.
 * Native uses plain absoluteFill (edges pinned to 0). React Native Web needs an
 * explicit 100% size too, or it falls back to the image's own pixel size.
 */
export function CoverImage({ source }: { source: ImageSourcePropType }) {
  return <Image source={source} style={[StyleSheet.absoluteFill, Platform.OS === "web" ? styles.web : null]} resizeMode="cover" />;
}

const styles = StyleSheet.create({
  web: { width: "100%", height: "100%" },
});
