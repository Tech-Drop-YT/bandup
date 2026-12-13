import { setAudioModeAsync } from "expo-audio";

/**
 * Speaking tests switch Android into recording mode, which can leave playback on the quiet
 * earpiece. Reset to loud-speaker playback before every Listening clip.
 */
export async function resetPlaybackRouting() {
  try {
    await setAudioModeAsync({
      playsInSilentMode: true,
      allowsRecording: false,
      shouldRouteThroughEarpiece: false,
      shouldPlayInBackground: false,
      interruptionMode: "duckOthers",
    });
  } catch (e) {
    console.warn("[listening] couldn't reset audio mode", e);
  }
}

