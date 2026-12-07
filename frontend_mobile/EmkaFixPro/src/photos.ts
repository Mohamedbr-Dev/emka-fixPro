import { Platform } from "react-native";
import { File } from "expo-file-system";
import type { ImagePickerAsset } from "expo-image-picker";

export const MAX_PHOTOS = 5; // same limit as the API

// Expo's fetch sends files as blobs, not as React Native's { uri, name, type }.
export async function appendPhotos(form: FormData, photos: ImagePickerAsset[]) {
  for (const [i, photo] of photos.entries()) {
    const type = photo.mimeType ?? "image/jpeg";
    const name = `photo${i + 1}.${type.split("/")[1]?.replace("jpeg", "jpg") ?? "jpg"}`;
    const content = Platform.OS === "web" ? await (await fetch(photo.uri)).blob() : new File(photo.uri);
    form.append("images", content as Blob, name);
  }
}
