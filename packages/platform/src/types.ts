export interface Platform {
  saveFile(data: Blob, fileName: string): Promise<void>;
}
