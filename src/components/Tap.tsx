import { Pressable, View, type PressableProps, type StyleProp, type ViewStyle } from "react-native";

type Props = Omit<PressableProps, "style" | "children"> & {
  /** A style, or a function of the pressed state. Applied to an inner View. */
  style?: StyleProp<ViewStyle> | ((state: { pressed: boolean }) => StyleProp<ViewStyle>);
  children?: React.ReactNode;
};

/**
 * Pressable whose pressed-state style goes on an inner View.
 *
 * With NativeWind v4 (jsxImportSource "nativewind"), a function passed to
 * Pressable's `style` is dropped on Android, so the card lost its background,
 * border and row layout. A function child is safe, so we use that instead.
 */
export function Tap({ style, children, ...rest }: Props) {
  return (
    <Pressable {...rest}>
      {({ pressed }) => <View style={typeof style === "function" ? style({ pressed }) : style}>{children}</View>}
    </Pressable>
  );
}
