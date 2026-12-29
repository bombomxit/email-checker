/** Lấy từ manifest của bản đang chạy, để số trên màn hình luôn khớp với trang Extensions. Chạy bằng dev server thì không có. */
export const appVersion = (): string | undefined => globalThis.chrome?.runtime?.getManifest?.().version;
