import { useEffect, useMemo, useRef } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";
import Svg, { Circle, ClipPath, Defs, Ellipse, G, Path, RadialGradient, Stop } from "react-native-svg";
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { CAST, type CastId, type CastMember, type Gesture, type Mood } from "./cast";

const AEllipse = Animated.createAnimatedComponent(Ellipse);
const ACircle = Animated.createAnimatedComponent(Circle);
const APath = Animated.createAnimatedComponent(Path);

/** Artboard: the character is centred on x = 70, shoulders run off the bottom edge. */
const VB_W = 140;
const VB_H = 132;

type MoodShape = {
  smile: number;
  open: number;
  /** <1 makes a round "o" mouth. */
  narrow: number;
  eyes: "open" | "arc";
  eyeScale: number;
  look: [number, number];
  brows: "none" | "soft" | "think" | "sad" | "up";
};

const MOODS: Record<Mood, MoodShape> = {
  happy: { smile: 0.85, open: 0.45, narrow: 1, eyes: "open", eyeScale: 1, look: [0, 0], brows: "soft" },
  calm: { smile: 0.55, open: 0, narrow: 1, eyes: "open", eyeScale: 1, look: [0, 0], brows: "none" },
  listen: { smile: 0.45, open: 0, narrow: 1, eyes: "open", eyeScale: 1, look: [0, 0], brows: "soft" },
  think: { smile: 0.1, open: 0, narrow: 0.8, eyes: "open", eyeScale: 1, look: [2.5, -3], brows: "think" },
  sad: { smile: -0.8, open: 0.05, narrow: 0.9, eyes: "open", eyeScale: 0.95, look: [0, 2.5], brows: "sad" },
  wow: { smile: 0, open: 0.8, narrow: 0.55, eyes: "open", eyeScale: 1.12, look: [0, 0], brows: "up" },
  cheer: { smile: 1, open: 0.85, narrow: 1, eyes: "arc", eyeScale: 1, look: [0, 0], brows: "up" },
};

const MOUTH_Y: Record<CastMember["species"], number> = { cat: 75, fox: 77, bear: 80 };
const EYE_R: Record<CastMember["species"], number> = { cat: 11, fox: 10, bear: 9.5 };

export type CritterProps = {
  who?: CastId;
  /** Rendered width in px; height follows the artboard (140 x 132). */
  size?: number;
  mood?: Mood;
  /** Mouth moves like speech while true. */
  talking?: boolean;
  gesture?: Gesture;
  /** Where the pupils point, -1 (left) .. 1 (right). Overrides the mood's gaze sideways. */
  lookX?: number;
  /** Small tilt toward someone who is talking, in degrees. */
  tilt?: number;
  /** Pop in on mount. */
  enter?: boolean;
  /** Idle life: blinking and breathing. On by default. */
  alive?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * One animated cast member: blinks, breathes, moves the mouth while talking,
 * changes expression with `mood` and gestures with a paw.
 */
export function Critter({ who = "kilo", size = 120, mood = "happy", talking = false, gesture = "none", lookX, tilt = 0, enter = false, alive = true, style }: CritterProps) {
  const c = CAST[who];
  const m = MOODS[mood];
  const scale = size / VB_W;
  const height = VB_H * scale;
  const uid = useMemo(() => `${who}${Math.random().toString(36).slice(2, 7)}`, [who]);

  const open = useSharedValue(m.open);
  const smile = useSharedValue(m.smile);
  const blink = useSharedValue(1);
  const look = useSharedValue(lookX != null ? lookX * 3 : m.look[0]);
  const lookY = useSharedValue(m.look[1]);
  const bob = useSharedValue(0);
  const sway = useSharedValue(0);
  const pop = useSharedValue(enter ? 0.4 : 1);
  const pawR = useSharedValue(0);
  const pawL = useSharedValue(0);

  // Expression changes ease in.
  useEffect(() => {
    smile.value = withTiming(m.smile, { duration: 220 });
    if (!talking) open.value = withTiming(m.open, { duration: 200 });
    lookY.value = withTiming(m.look[1], { duration: 260 });
  }, [m, talking, open, smile, lookY]);
  useEffect(() => {
    look.value = withTiming(lookX != null ? lookX * 3 : m.look[0], { duration: 260 });
  }, [lookX, m, look]);

  useEffect(() => {
    if (enter) pop.value = withSpring(1, { damping: 9, stiffness: 160 });
  }, [enter, pop]);

  useTalkingMouth(talking, open, m.open);

  // Blink every 2.5-5 s; breathe; sway a little more while talking.
  useEffect(() => {
    if (!alive) return;
    let t: ReturnType<typeof setTimeout>;
    const loop = () => {
      t = setTimeout(() => {
        blink.value = withSequence(withTiming(0.08, { duration: 70 }), withTiming(1, { duration: 110 }));
        loop();
      }, 2500 + Math.random() * 2500);
    };
    loop();
    return () => clearTimeout(t);
  }, [alive, blink]);

  useEffect(() => {
    if (!alive) return;
    const amp = talking ? 2.2 : 1;
    bob.value = withRepeat(withSequence(withTiming(-amp, { duration: talking ? 420 : 1500, easing: Easing.inOut(Easing.sin) }), withTiming(0, { duration: talking ? 420 : 1500, easing: Easing.inOut(Easing.sin) })), -1);
    sway.value = talking
      ? withRepeat(withSequence(withTiming(-2.5, { duration: 700, easing: Easing.inOut(Easing.sin) }), withTiming(2.5, { duration: 700, easing: Easing.inOut(Easing.sin) })), -1, true)
      : withTiming(0, { duration: 300 });
    return () => {
      cancelAnimation(bob);
      cancelAnimation(sway);
    };
  }, [alive, talking, bob, sway]);

  // Paws: wave, cheer, explain (lifts now and then while talking), point.
  useEffect(() => {
    cancelAnimation(pawR);
    cancelAnimation(pawL);
    let t: ReturnType<typeof setInterval> | undefined;
    if (gesture === "wave") {
      pawL.value = withTiming(0, { duration: 200 });
      pawR.value = withSequence(withTiming(1, { duration: 260 }), withRepeat(withSequence(withTiming(1.35, { duration: 220 }), withTiming(0.85, { duration: 220 })), 4, true), withTiming(1, { duration: 200 }));
    } else if (gesture === "cheer") {
      pawR.value = withRepeat(withSequence(withTiming(1.1, { duration: 260 }), withTiming(0.9, { duration: 260 })), -1, true);
      pawL.value = withDelay(130, withRepeat(withSequence(withTiming(1.1, { duration: 260 }), withTiming(0.9, { duration: 260 })), -1, true));
    } else if (gesture === "point") {
      pawL.value = withTiming(0, { duration: 200 });
      pawR.value = withSpring(0.7, { damping: 10 });
    } else if (gesture === "explain" && talking) {
      const lift = () => {
        pawR.value = withSequence(withTiming(0.6 + Math.random() * 0.3, { duration: 300 }), withDelay(500 + Math.random() * 700, withTiming(0, { duration: 320 })));
      };
      lift();
      t = setInterval(lift, 2600 + Math.random() * 1200);
    } else {
      pawR.value = withTiming(0, { duration: 260 });
      pawL.value = withTiming(0, { duration: 260 });
    }
    return () => {
      if (t) clearInterval(t);
    };
  }, [gesture, talking, pawR, pawL]);

  const rootStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: bob.value * scale }, { rotate: `${sway.value + tilt}deg` }, { scale: pop.value }],
  }));

  const my = MOUTH_Y[c.species];
  const eyeR = EYE_R[c.species] * m.eyeScale;

  const mouthProps = useAnimatedProps(() => ({ d: mouthPath(70, my, open.value, smile.value, m.narrow) }));
  const tongueProps = useAnimatedProps(() => {
    const o = open.value;
    const s = smile.value;
    // The lowest point of the lower lip (half way to its control point).
    const lip = (my - 2.6 * s + my + 1.4 * s + 3 + 26 * o) / 2;
    return { cy: lip - 2.6 * o, rx: 5.5 * o * m.narrow, ry: 2.8 * o, opacity: o > 0.3 ? 1 : 0 };
  });
  const eyeWhite = useAnimatedProps(() => ({ ry: eyeR * blink.value }));
  const pupilL = useAnimatedProps(() => ({ cx: 54 + look.value, cy: 59 + lookY.value * blink.value, ry: eyeR * 0.5 * blink.value }));
  const pupilR = useAnimatedProps(() => ({ cx: 86 + look.value, cy: 59 + lookY.value * blink.value, ry: eyeR * 0.5 * blink.value }));
  const shineL = useAnimatedProps(() => ({ cx: 56.4 + look.value, cy: 56 + lookY.value, opacity: blink.value > 0.5 ? 1 : 0 }));
  const shineR = useAnimatedProps(() => ({ cx: 88.4 + look.value, cy: 56 + lookY.value, opacity: blink.value > 0.5 ? 1 : 0 }));

  return (
    <Animated.View style={[{ width: size, height, transformOrigin: "50% 100%" }, rootStyle, style]} pointerEvents="none">
      {/* Left paw sits behind the body; the right one in front so a wave reads clearly. */}
      <Paw side="left" lift={pawL} member={c} scale={scale} />
      <Svg width={size} height={height} viewBox={`0 0 ${VB_W} ${VB_H}`} style={StyleSheet.absoluteFill}>
        <Defs>
          <RadialGradient id={`${uid}f`} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(56 40) scale(66 56)">
            <Stop offset="0" stopColor={c.fur[0]} />
            <Stop offset="0.5" stopColor={c.fur[1]} />
            <Stop offset="1" stopColor={c.fur[2]} />
          </RadialGradient>
          <ClipPath id={`${uid}h`}>
            <Ellipse cx={70} cy={57} rx={42} ry={36} />
          </ClipPath>
        </Defs>

        <Body c={c} />
        <Ears c={c} uid={uid} />
        <Ellipse cx={70} cy={57} rx={42} ry={36} fill={`url(#${uid}f)`} />
        <Path d="M33 52 C35 40 44 31 58 28" stroke="#FFFFFF" strokeOpacity={0.16} strokeWidth={2.6} strokeLinecap="round" fill="none" />
        <FaceMarks c={c} uid={uid} />

        {/* Cheeks */}
        <Ellipse cx={39} cy={75} rx={6.2} ry={3.6} fill="#FF6F6A" fillOpacity={0.38} />
        <Ellipse cx={101} cy={75} rx={6.2} ry={3.6} fill="#FF6F6A" fillOpacity={0.38} />

        {/* Eyes */}
        {m.eyes === "arc" ? (
          <G>
            <Path d="M45 61 Q54 50 63 61" stroke={c.line} strokeWidth={3.4} strokeLinecap="round" fill="none" />
            <Path d="M77 61 Q86 50 95 61" stroke={c.line} strokeWidth={3.4} strokeLinecap="round" fill="none" />
          </G>
        ) : (
          <G>
            <AEllipse cx={54} cy={58} rx={eyeR} animatedProps={eyeWhite} fill="#FFFFFF" />
            <AEllipse cx={86} cy={58} rx={eyeR} animatedProps={eyeWhite} fill="#FFFFFF" />
            <AEllipse rx={eyeR * 0.5} animatedProps={pupilL} fill="#141414" />
            <AEllipse rx={eyeR * 0.5} animatedProps={pupilR} fill="#141414" />
            <ACircle r={1.8} animatedProps={shineL} fill="#FFFFFF" />
            <ACircle r={1.8} animatedProps={shineR} fill="#FFFFFF" />
          </G>
        )}
        <Brows kind={m.brows} color={c.brow} />

        <Nose c={c} />
        <APath animatedProps={mouthProps} fill="#4A1F28" stroke={c.species === "cat" ? "#7A7A7A" : "#4A1F28"} strokeWidth={1.6} strokeLinejoin="round" />
        <AEllipse cx={70} animatedProps={tongueProps} fill="#FF7A86" />

        {c.species === "cat" ? <Headband c={c} uid={uid} /> : null}
      </Svg>
      <Paw side="right" lift={pawR} member={c} scale={scale} />
    </Animated.View>
  );
}

/** Lens-shaped mouth: smile bends the corners up, open drops the lower lip. */
function mouthPath(cx: number, cy: number, o: number, s: number, narrow: number): string {
  "worklet";
  const w = (8.5 + 4 * o + 2.5 * Math.max(s, 0)) * narrow;
  const corner = cy - 2.6 * s;
  const top = cy + 1.4 * s;
  const bottom = top + 3 + 26 * o;
  return `M${cx - w} ${corner} Q${cx} ${top} ${cx + w} ${corner} Q${cx} ${bottom} ${cx - w} ${corner} Z`;
}

/**
 * Syllable-like mouth movement: quick open/close beats of varied size,
 * with a short closed pause every 6-14 beats, like breaths between phrases.
 */
function useTalkingMouth(talking: boolean, open: SharedValue<number>, rest: number) {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    if (!talking) {
      open.value = withTiming(rest, { duration: 140 });
      return;
    }
    let beats = 0;
    let phrase = 6 + Math.floor(Math.random() * 9);
    const step = () => {
      beats += 1;
      if (beats >= phrase) {
        beats = 0;
        phrase = 6 + Math.floor(Math.random() * 9);
        open.value = withTiming(0.05, { duration: 90 });
        timer.current = setTimeout(step, 180 + Math.random() * 220);
        return;
      }
      const target = 0.25 + Math.random() * 0.75;
      const ms = 85 + Math.random() * 90;
      open.value = withSequence(withTiming(target, { duration: ms * 0.55 }), withTiming(0.08 + Math.random() * 0.15, { duration: ms * 0.45 }));
      timer.current = setTimeout(step, ms + 10);
    };
    step();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [talking, open, rest]);
}

function Body({ c }: { c: CastMember }) {
  return (
    <G>
      <Path d="M26 132 C26 104 44 90 70 90 C96 90 114 104 114 132 Z" fill={c.body} />
      {c.species === "cat" ? <Ellipse cx={70} cy={124} rx={21} ry={17} fill={c.bodyShade} /> : null}
      {c.species === "fox" ? (
        <G>
          <Path d="M70 92 C62 104 62 122 70 132 C78 122 78 104 70 92 Z" fill={c.inner} />
          <Path d="M40 98 Q70 112 100 98 L102 108 Q70 122 38 108 Z" fill={c.accentDark} />
          <Path d="M88 106 L96 128 L86 126 L82 108 Z" fill={c.accentDark} />
        </G>
      ) : null}
      {c.species === "bear" ? (
        <G>
          <Path d="M56 92 L70 108 L84 92 Z" fill={c.inner} />
          <Path d="M58 92 L70 104 L82 92" stroke={c.bodyShade} strokeWidth={3} fill="none" strokeLinejoin="round" />
          <Circle cx={70} cy={116} r={2.4} fill={c.bodyShade} />
          <Circle cx={70} cy={126} r={2.4} fill={c.bodyShade} />
        </G>
      ) : null}
    </G>
  );
}

function Ears({ c, uid }: { c: CastMember; uid: string }) {
  if (c.species === "bear") {
    return (
      <G>
        <Circle cx={38} cy={28} r={13} fill={`url(#${uid}f)`} />
        <Circle cx={102} cy={28} r={13} fill={`url(#${uid}f)`} />
        <Circle cx={38} cy={28} r={7} fill={c.inner} />
        <Circle cx={102} cy={28} r={7} fill={c.inner} />
      </G>
    );
  }
  const fox = c.species === "fox";
  const outerL = fox ? "M32 48 C26 28 30 8 36 2 C46 10 56 20 60 30 Z" : "M33 46 C30 30 33 16 39 10 C47 15 55 22 59 30 Z";
  const innerL = fox ? "M38 38 C35 26 37 15 40 11 C45 16 50 22 53 29 Z" : "M38 38 C37 28 39 20 42 16 C46 20 50 24 53 29 Z";
  const mirror = (d: string) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_, x, y) => `${140 - Number(x)} ${y}`);
  return (
    <G>
      <Path d={outerL} fill={`url(#${uid}f)`} />
      <Path d={mirror(outerL)} fill={`url(#${uid}f)`} />
      <Path d={innerL} fill={c.inner} fillOpacity={fox ? 1 : 0.6} />
      <Path d={mirror(innerL)} fill={c.inner} fillOpacity={fox ? 1 : 0.6} />
      {fox ? (
        <G>
          <Path d="M36 2 C38 6 39 9 40 11 C38 9 37 6 36 2 Z" fill="#3B1A0B" />
          <Path d="M104 2 C102 6 101 9 100 11 C102 9 103 6 104 2 Z" fill="#3B1A0B" />
        </G>
      ) : null}
    </G>
  );
}

/** Muzzle patches (fox, bear) drawn inside the head outline. */
function FaceMarks({ c, uid }: { c: CastMember; uid: string }) {
  if (c.species === "fox") {
    return (
      <G clipPath={`url(#${uid}h)`}>
        <Path d="M70 64 C58 66 42 70 26 84 C40 96 56 96 70 96 C84 96 100 96 114 84 C98 70 82 66 70 64 Z" fill={c.inner} />
      </G>
    );
  }
  if (c.species === "bear") return <Ellipse cx={70} cy={77} rx={17} ry={12.5} fill={c.inner} />;
  return null;
}

function Nose({ c }: { c: CastMember }) {
  if (c.species === "cat") return <Path d="M66 67.5 Q70 66 74 67.5 Q71.4 71 70 71 Q68.6 71 66 67.5 Z" fill={c.nose} />;
  if (c.species === "fox") return <Ellipse cx={70} cy={69.5} rx={3.8} ry={2.8} fill={c.nose} />;
  return <Ellipse cx={70} cy={71.5} rx={5.2} ry={3.6} fill={c.nose} />;
}

function Brows({ kind, color }: { kind: MoodShape["brows"]; color: string }) {
  if (kind === "none") return null;
  const d =
    kind === "soft"
      ? ["M46 45 Q54 42 62 45", "M78 45 Q86 42 94 45"]
      : kind === "think"
        ? ["M46 42 Q54 38 62 42", "M78 46 L94 45"]
        : kind === "sad"
          ? ["M46 46 L61 42", "M79 42 L94 46"]
          : ["M46 42 Q54 37 62 42", "M78 42 Q86 37 94 42"];
  return (
    <G>
      {d.map((p) => (
        <Path key={p} d={p} stroke={color} strokeWidth={2.4} strokeLinecap="round" fill="none" />
      ))}
    </G>
  );
}

/** Kilo's Royal Blue headband with the knot and tails on his left. */
function Headband({ c, uid }: { c: CastMember; uid: string }) {
  return (
    <G>
      <G clipPath={`url(#${uid}h)`}>
        <Path d="M24 33 C48 25 92 25 116 33 V42 C92 34 48 34 24 42 Z" fill={c.accent} />
        <Path d="M26 33 C48 26 92 26 114 33" stroke="#FFFFFF" strokeOpacity={0.45} strokeWidth={1.4} strokeLinecap="round" fill="none" />
      </G>
      <Path d="M110 34 C116 31 122 32 127 35 L123 38.5 L126.5 42 C121 42 115.5 40.5 110 37.5 Z" fill={c.accent} />
      <Path d="M109 37 C112.5 41 114.5 46.5 114 52.5 L110.5 49.5 L107 52 C106.4 47 107 42 109 37 Z" fill={c.accentDark} />
      <Circle cx={109.6} cy={35.8} r={4} fill={c.accent} />
    </G>
  );
}

/** A paw that rises from the shoulder. `lift` 0 = hidden at the side, 1 = raised by the head. */
function Paw({ side, lift, member, scale }: { side: "left" | "right"; lift: SharedValue<number>; member: CastMember; scale: number }) {
  const right = side === "right";
  const w = 24 * scale;
  const h = 30 * scale;
  const style = useAnimatedStyle(() => {
    const l = lift.value;
    const angle = (right ? 1 : -1) * (110 - 100 * Math.min(l, 1.4));
    return {
      opacity: l > 0.04 ? 1 : 0,
      transform: [{ translateY: (1 - Math.min(l, 1)) * 10 * scale }, { rotate: `${angle}deg` }],
    };
  });
  return (
    <Animated.View
      style={[
        { position: "absolute", width: w, height: h, top: 84 * scale, left: (right ? 98 : 18) * scale, transformOrigin: "50% 100%" },
        style,
      ]}
    >
      <Svg width={w} height={h} viewBox="0 0 24 30">
        <Path d="M3 30 V13 C3 6 7 1.5 12 1.5 C17 1.5 21 6 21 13 V30 Z" fill={member.species === "cat" ? "#2C2C2C" : member.fur[1]} />
        <Ellipse cx={12} cy={12} rx={5.5} ry={4.6} fill={member.species === "cat" ? "#4A4A4A" : member.inner} />
        <Circle cx={7.2} cy={6.4} r={2} fill={member.species === "cat" ? "#4A4A4A" : member.inner} />
        <Circle cx={12} cy={4.6} r={2} fill={member.species === "cat" ? "#4A4A4A" : member.inner} />
        <Circle cx={16.8} cy={6.4} r={2} fill={member.species === "cat" ? "#4A4A4A" : member.inner} />
      </Svg>
    </Animated.View>
  );
}
