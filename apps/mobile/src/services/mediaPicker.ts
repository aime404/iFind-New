import * as ImagePicker from "expo-image-picker";

export interface SelectedMedia {
  uri: string;
  mimeType: string;
}

/** Capture or pick an item photo using Expo ImagePicker (Android & iOS). */
export async function pickItemImage(source: "camera" | "gallery"): Promise<SelectedMedia | null> {
  const permission =
    source === "camera"
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();

  if (!permission.granted) {
    throw new Error("Media permission was denied.");
  }

  const result =
    source === "camera"
      ? await ImagePicker.launchCameraAsync({ quality: 0.85, allowsEditing: false })
      : await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.85,
        });

  if (result.canceled || result.assets.length === 0) {
    return null;
  }

  const asset = result.assets[0];
  return {
    uri: asset.uri,
    mimeType: asset.mimeType ?? "image/jpeg",
  };
}
