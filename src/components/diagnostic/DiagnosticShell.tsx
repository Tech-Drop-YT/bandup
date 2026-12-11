import { forwardRef } from "react";
import { Platform, ScrollView, StyleSheet, View, type ScrollViewInstance } from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useKeyboardHeight } from "@/hooks/useKeyboardHeight";
import { colors, spacing } from "@/theme/tokens";

type Props = {
  header: React.ReactNode;
  footer: React.ReactNode;
  children: React.ReactNode;
  /**
   * Text-input stages: pad the scroll content by the live keyboard height and
   * tuck the sticky CTA away while typing so the prompt and input stay visible.
   */
  keyboardAware?: boolean;
};

export const DiagnosticShell = forwardRef<ScrollViewInstance, Props>(function DiagnosticShell({ header, footer, children, keyboardAware = false }, ref) {
  const insets = useSafeAreaInsets();
  const keyboard = useKeyboardHeight();
  const typing = keyboardAware && keyboard > 0;
  // Android resizes the window itself (softwareKeyboardLayoutMode: "resize"), so it only
  // needs breathing room; iOS needs the full keyboard height.
  const keyboardPad = typing ? (Platform.OS === "ios" ? keyboard : spacing.lg) : 0;

  return (
    <View style={[styles.root, { paddingTop: insets.top }]}>
      <StatusBar style="dark" />
      {header}
      <ScrollView
        ref={ref}
        style={{ flex: 1 }}
        contentContainerStyle={[styles.body, { paddingBottom: typing ? keyboardPad + spacing.lg : 140 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
      {typing ? null : (
        <View style={[styles.footer, { paddingBottom: insets.bottom + spacing.lg }]}>
          <LinearGradient pointerEvents="none" colors={["rgba(248,250,252,0)", colors.background]} style={styles.fade} />
          {footer}
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  body: { paddingHorizontal: spacing.gutter, gap: spacing.xl },
  footer: { position: "absolute", left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.gutter, paddingTop: spacing.md, gap: spacing.md },
  fade: { position: "absolute", left: 0, right: 0, top: -48, height: 60 },
});
