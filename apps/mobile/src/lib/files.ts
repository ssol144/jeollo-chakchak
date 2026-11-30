import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { API_URL } from './config';
import { secure } from './storage';

/** 서버 파일(엑셀·백업)을 받아 공유 시트로 내보내기 (파일 앱 저장, 메일, 카카오톡 등) */
export async function downloadAndShare(path: string, filename: string, mimeType: string) {
  const token = await secure.get('jc_access');
  const file = await File.downloadFileAsync(`${API_URL}${path}`, new File(Paths.cache, filename), {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    idempotent: true,
  });
  if (await Sharing.isAvailableAsync())
    await Sharing.shareAsync(file.uri, { mimeType, dialogTitle: filename });
  return file.uri;
}

/** 파일 선택 (엑셀/CSV/백업 JSON) */
export async function pickFile(types: string[]) {
  const r = await DocumentPicker.getDocumentAsync({
    type: types,
    copyToCacheDirectory: true,
    multiple: false,
  });
  if (r.canceled || !r.assets?.[0]) return null;
  return r.assets[0];
}

export async function readText(uri: string) {
  return new File(uri).text();
}
