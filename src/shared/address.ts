/** Tách danh sách địa chỉ theo dấu phẩy, bỏ qua dấu phẩy nằm trong tên có ngoặc kép. */
export function splitAddresses(value = ''): string[] {
  return (value.match(/(?:"(?:\\.|[^"\\])*"|[^,;"])+/g) ?? []).map((item) => item.trim()).filter(Boolean);
}

export const emailOf = (address: string) => (/<([^<>]+)>\s*$/.exec(address)?.[1] ?? address).trim();

export const isEmail = (value: string) => /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/.test(value);

/** Trả về các địa chỉ viết sai. */
export const invalidAddresses = (value: string) => splitAddresses(value).filter((address) => !isEmail(emailOf(address)));
