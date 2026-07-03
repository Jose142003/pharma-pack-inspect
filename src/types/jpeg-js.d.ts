declare module 'jpeg-js' {
  interface JpegDecodeOptions {
    colorTransform?: boolean;
    useTArray?: boolean;
    formatAsRGBA?: boolean;
    tolerantDecoding?: boolean;
    maxResolutionInMP?: number;
    maxMemoryUsageInMB?: number;
  }

  interface JpegImage {
    width: number;
    height: number;
    data: Uint8Array;
    exifBuffer?: ArrayBuffer;
    comments?: string[];
  }

  export function decode(
    jpegData: Uint8Array | ArrayLike<number>,
    opts?: JpegDecodeOptions
  ): JpegImage;
}
