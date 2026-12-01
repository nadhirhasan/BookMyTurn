import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** Lets the customer pick a reference photo, scaled to at most 900 px and saved as JPEG (≈100–250 KB). */
export async function pickReferencePhoto(): Promise<{ uri: string; mime: string; data: string } | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1, allowsMultipleSelection: false });
  if (picked.canceled || !picked.assets?.[0]) return null;
  const a = picked.assets[0];
  const ctx = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > 900) ctx.resize(a.width >= a.height ? { width: 900, height: null } : { width: null, height: 900 });
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.82, base64: true });
  if (!saved.base64) return null;
  return { uri: saved.uri, mime: 'image/jpeg', data: saved.base64 };
}
