// Minimal typing for Node's structured-cloneable File. The app project does not
// load Node globals, but the IndexedDB draft tests need a File implementation
// that fake-indexeddb can structured-clone (jsdom's File loses its properties).
declare module 'node:buffer' {
  export class File {
    constructor(
      fileBits: Iterable<string | ArrayBuffer | ArrayBufferView | Blob>,
      fileName: string,
      options?: { type?: string; endings?: 'transparent' | 'native'; lastModified?: number },
    )
    readonly name: string
    readonly type: string
    readonly size: number
    readonly lastModified: number
  }
}
